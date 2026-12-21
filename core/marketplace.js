const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('../config');
const storage = require('./storage');
const botManager = require('./botManager');
const { http, escapeHtml } = require('./cmdHelper');

const COMMANDS_DIR = path.join(__dirname, '../commands');
const MARKET_FILE = path.join(storage.DATA_DIR, 'marketplace.json');

// Protected core modules that cannot be deleted via Code Studio
const PROTECTED_MODULES = new Set(['help', 'admin', 'vip', 'restart', 'addcmd']);
const VALID_REQ_STATUSES = new Set(['pending', 'in_progress', 'completed', 'rejected']);
const requestCooldowns = new Map();

function readMarketDb() {
    const db = storage.readJsonFile(MARKET_FILE, {});
    return {
        installCounts: db.installCounts && typeof db.installCounts === 'object' ? db.installCounts : {},
        communityPacks: Array.isArray(db.communityPacks) ? db.communityPacks : [],
        listedBots: Array.isArray(db.listedBots) ? db.listedBots : [],
        commandRequests: Array.isArray(db.commandRequests) ? db.commandRequests : []
    };
}

function saveMarketDb(db) {
    storage.writeJsonFile(MARKET_FILE, db);
}

// ==========================================
// 🧩 17 LIVE-VERIFIED OFFICIAL 1-CLICK PLUGINS
// Every external API below was live-tested (HTTP 200) or runs 100% natively offline!
// ==========================================
const OFFICIAL_PLUGINS = [
    {
        id: 'prayertimes',
        name: 'Prayer Times & Next Namaz',
        category: 'Islamic',
        icon: 'clock',
        commands: ['prayer', 'namaz', 'nextprayer'],
        author: 'SuperBotTG Official',
        verified: true,
        description: 'Live daily prayer times (Imsak/Sehri, Fajr, Dhuhr, Asr, Maghrib/Iftar, Isha), Hijri date & exact Next Prayer lookup for any city via AlAdhan API.',
        code: `const { http, escapeHtml, getFooter, safeEdit } = require('../core/cmdHelper');

async function fetchTimings(cityQuery) {
    const raw = (cityQuery || 'Dhaka').trim();
    if (raw.includes(',')) {
        const parts = raw.split(',').map(s => s.trim()).filter(Boolean);
        const res = await http.get(\`https://api.aladhan.com/v1/timingsByCity?city=\${encodeURIComponent(parts[0])}&country=\${encodeURIComponent(parts[1] || 'Bangladesh')}&method=1\`, { timeout: 30000 });
        if (res.data?.data?.timings) return res.data.data;
    }
    try {
        const res = await http.get(\`https://api.aladhan.com/v1/timingsByAddress?address=\${encodeURIComponent(raw)}&method=1\`, { timeout: 30000 });
        if (res.data?.data?.timings) return res.data.data;
    } catch {}
    const res2 = await http.get(\`https://api.aladhan.com/v1/timingsByCity?city=\${encodeURIComponent(raw)}&country=Bangladesh&method=1\`, { timeout: 30000 });
    return res2.data?.data;
}

function buildPrayerText(city, d, bot) {
    const t = d.timings;
    const hijri = d.date?.hijri ? \`\${d.date.hijri.day} \${d.date.hijri.month?.en || ''} \${d.date.hijri.year} AH\` : '';
    const greg = d.date?.readable || '';
    return (
        \`🕌 <b>PRAYER TIMES — \${escapeHtml(city.toUpperCase())}</b>\\n\` +
        \`📅 \${escapeHtml(greg)}\${hijri ? \` · <i>\${escapeHtml(hijri)}</i>\` : ''}\\n\\n\` +
        \`<blockquote>🌙 <b>Imsak (Sehri):</b> <code>\${t.Imsak || t.Fajr}</code>\\n\` +
        \`🌅 <b>Fajr:</b> <code>\${t.Fajr}</code>\\n\` +
        \`☀️ <b>Sunrise:</b> <code>\${t.Sunrise}</code>\\n\` +
        \`🕛 <b>Dhuhr:</b> <code>\${t.Dhuhr}</code>\\n\` +
        \`🌤️ <b>Asr:</b> <code>\${t.Asr}</code>\\n\` +
        \`🌇 <b>Maghrib (Iftar):</b> <code>\${t.Maghrib}</code>\\n\` +
        \`🌃 <b>Isha:</b> <code>\${t.Isha}</code></blockquote>\\n\\n\` +
        \`<i>AlAdhan API • \${getFooter(bot)}</i>\`
    );
}

module.exports = (bot) => {
    bot.onText(/^\\/(prayer|namaz)(?:@[a-zA-Z0-9_]+)?(?:\\s+(.+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const city = (match[2] || 'Dhaka').trim().slice(0, 45);
        const wait = await bot.sendMessage(chatId, \`🕌 <i>Fetching prayer times for \${escapeHtml(city)}...</i>\`, {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });
        try {
            const d = await fetchTimings(city);
            if (!d?.timings) throw new Error('City not found');
            const out = buildPrayerText(city, d, bot);
            const kb = {
                inline_keyboard: [[
                    { text: '⏭ Next Prayer', callback_data: \`pr_next_\${city.slice(0, 40)}\` },
                    { text: '🔄 Refresh', callback_data: \`pr_ref_\${city.slice(0, 40)}\` }
                ]]
            };
            await safeEdit(bot, chatId, wait.message_id, out, { reply_markup: kb });
        } catch {
            await safeEdit(bot, chatId, wait.message_id, \`❌ <b>Could not load prayer times</b> for <code>\${escapeHtml(city)}</code>.\`);
        }
    });

    bot.onText(/^\\/nextprayer(?:@[a-zA-Z0-9_]+)?(?:\\s+(.+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const city = (match[1] || 'Dhaka, Bangladesh').trim().slice(0, 50);
        const wait = await bot.sendMessage(chatId, \`⏳ <i>Checking next prayer for \${escapeHtml(city)}...</i>\`, {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });
        try {
            const res = await http.get(\`https://api.aladhan.com/v1/nextPrayerByAddress?address=\${encodeURIComponent(city)}&method=1\`, { timeout: 30000 });
            const d = res.data?.data;
            const entries = Object.entries(d?.timings || {});
            if (!entries.length) throw new Error('No data');
            const [name, time] = entries[0];
            const hijri = d.date?.hijri ? \`\${d.date.hijri.day} \${d.date.hijri.month?.en || ''} \${d.date.hijri.year} AH\` : '';
            const out =
                \`⏳ <b>NEXT PRAYER — \${escapeHtml(city.toUpperCase())}</b>\\n\\n\` +
                \`<blockquote>🕌 <b>Upcoming Waqt:</b> <b>\${escapeHtml(name)}</b>\\n\` +
                \`🕒 <b>Time:</b> <code>\${escapeHtml(time)}</code>\\n\` +
                \`📅 <b>Date:</b> \${escapeHtml(d.date?.readable || '')}\${hijri ? \` (\${escapeHtml(hijri)})\` : ''}</blockquote>\\n\\n\` +
                \`<i>AlAdhan API • \${getFooter(bot)}</i>\`;
            await safeEdit(bot, chatId, wait.message_id, out);
        } catch {
            await safeEdit(bot, chatId, wait.message_id, \`❌ <b>Could not find next prayer</b> for <code>\${escapeHtml(city)}</code>.\`);
        }
    });

    bot.on('callback_query', async (query) => {
        const data = query.data || '';
        if (!data.startsWith('pr_') || !query.message) return;
        const chatId = query.message.chat.id;
        const msgId = query.message.message_id;

        if (data.startsWith('pr_next_')) {
            const city = data.slice(8) || 'Dhaka';
            try {
                const res = await http.get(\`https://api.aladhan.com/v1/nextPrayerByAddress?address=\${encodeURIComponent(city)}&method=1\`, { timeout: 25000 });
                const entries = Object.entries(res.data?.data?.timings || {});
                if (!entries.length) throw new Error('No data');
                const [name, time] = entries[0];
                await bot.answerCallbackQuery(query.id, { text: \`Next Prayer in \${city}: \${name} at \${time}\`, show_alert: true }).catch(() => {});
            } catch {
                await bot.answerCallbackQuery(query.id, { text: 'Could not check next prayer right now.', show_alert: true }).catch(() => {});
            }
        } else if (data.startsWith('pr_ref_')) {
            const city = data.slice(7) || 'Dhaka';
            await bot.answerCallbackQuery(query.id, { text: 'Refreshing...' }).catch(() => {});
            try {
                const d = await fetchTimings(city);
                if (!d?.timings) return;
                const kb = {
                    inline_keyboard: [[
                        { text: '⏭ Next Prayer', callback_data: \`pr_next_\${city.slice(0, 40)}\` },
                        { text: '🔄 Refresh', callback_data: \`pr_ref_\${city.slice(0, 40)}\` }
                    ]]
                };
                await safeEdit(bot, chatId, msgId, buildPrayerText(city, d, bot), { reply_markup: kb });
            } catch {}
        }
    });
};
`
    },
    {
        id: 'prayercal',
        name: 'Monthly Prayer & Ramadan Calendar',
        category: 'Islamic',
        icon: 'calendar',
        commands: ['prayermonth', 'ramadan'],
        author: 'SuperBotTG Official',
        verified: true,
        description: 'Full paginated monthly Sehri (Imsak), Fajr, Dhuhr, Asr, Maghrib (Iftar) & Isha timetable for any city via AlAdhan Calendar API.',
        code: `const { http, escapeHtml, getFooter, safeEdit } = require('../core/cmdHelper');

const calCache = new Map();

function stripTz(t) {
    return String(t || '').replace(/\\s*\\([^)]*\\)/g, '').trim();
}

function renderCalPage(entry, page, bot) {
    const perPage = 6;
    const totalPages = Math.max(1, Math.ceil(entry.days.length / perPage));
    const p = Math.max(0, Math.min(page, totalPages - 1));
    const slice = entry.days.slice(p * perPage, (p + 1) * perPage);

    const rows = slice.map(d => {
        const g = d.date?.gregorian;
        const h = d.date?.hijri;
        const t = d.timings || {};
        const dayStr = \`\${g?.day || ''} \${(g?.month?.en || '').slice(0, 3)}\`;
        const hijriStr = h ? \`\${h.day} \${(h.month?.en || '').slice(0, 6)}\` : '';
        return (
            \`<b>\${escapeHtml(dayStr)}</b> <i>(\${escapeHtml(hijriStr)})</i>\\n\` +
            \`<code>Sehri \${stripTz(t.Imsak)} | Fajr \${stripTz(t.Fajr)} | Iftar \${stripTz(t.Maghrib)}</code>\\n\` +
            \`<code>Dhuhr \${stripTz(t.Dhuhr)} | Asr \${stripTz(t.Asr)} | Isha \${stripTz(t.Isha)}</code>\`
        );
    }).join('\\n\\n');

    const text =
        \`🗓️ <b>MONTHLY PRAYER SCHEDULE — \${escapeHtml(entry.city.toUpperCase())}</b>\\n\` +
        \`📆 \${escapeHtml(entry.monthLabel)} · Page \${p + 1}/\${totalPages}\\n\\n\` +
        \`<blockquote>\${rows}</blockquote>\\n\\n\` +
        \`<i>AlAdhan Calendar API • \${getFooter(bot)}</i>\`;

    const nav = [];
    if (p > 0) nav.push({ text: '◀ Prev', callback_data: \`pcal_\${entry.key}_\${p - 1}\` });
    nav.push({ text: \`📄 \${p + 1}/\${totalPages}\`, callback_data: 'pcal_noop' });
    if (p < totalPages - 1) nav.push({ text: 'Next ▶', callback_data: \`pcal_\${entry.key}_\${p + 1}\` });

    return { text, reply_markup: { inline_keyboard: [nav] } };
}

module.exports = (bot) => {
    bot.onText(/^\\/(prayermonth|ramadan)(?:@[a-zA-Z0-9_]+)?(?:\\s+(.+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const args = (match[2] || '').trim().split(/\\s+/).filter(Boolean);
        const now = new Date();
        let city = 'Dhaka';
        let month = now.getMonth() + 1;
        let year = now.getFullYear();

        if (args.length >= 1) {
            const nums = args.filter(a => /^\\d+$/.test(a));
            const words = args.filter(a => !/^\\d+$/.test(a));
            if (words.length) city = words.join(' ');
            if (nums.length >= 1) {
                const mVal = parseInt(nums[0], 10);
                if (mVal >= 1 && mVal <= 12) month = mVal;
            }
            if (nums.length >= 2) {
                const yVal = parseInt(nums[1], 10);
                if (yVal >= 2000 && yVal <= 2100) year = yVal;
            }
        }

        const wait = await bot.sendMessage(chatId, \`🗓️ <i>Loading monthly timetable for \${escapeHtml(city)} (\${month}/\${year})...</i>\`, {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            let days = null;
            if (city.includes(',')) {
                const [c, co] = city.split(',').map(s => s.trim());
                const res = await http.get(\`https://api.aladhan.com/v1/calendarByCity/\${year}/\${month}?city=\${encodeURIComponent(c)}&country=\${encodeURIComponent(co || 'Bangladesh')}&method=1\`, { timeout: 30000 });
                days = res.data?.data;
            } else {
                try {
                    const res = await http.get(\`https://api.aladhan.com/v1/calendarByAddress/\${year}/\${month}?address=\${encodeURIComponent(city)}&method=1\`, { timeout: 30000 });
                    days = res.data?.data;
                } catch {
                    const res2 = await http.get(\`https://api.aladhan.com/v1/calendarByCity/\${year}/\${month}?city=\${encodeURIComponent(city)}&country=Bangladesh&method=1\`, { timeout: 30000 });
                    days = res2.data?.data;
                }
            }
            if (!Array.isArray(days) || !days.length) throw new Error('No calendar data');

            const key = Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5);
            const firstMonth = days[0]?.date?.gregorian?.month?.en || \`Month \${month}\`;
            const entry = { key, city, monthLabel: \`\${firstMonth} \${year}\`, days, createdAt: Date.now() };
            calCache.set(key, entry);
            if (calCache.size > 30) calCache.delete(calCache.keys().next().value);

            const todayPage = (month === now.getMonth() + 1 && year === now.getFullYear())
                ? Math.floor((now.getDate() - 1) / 6)
                : 0;
            const rendered = renderCalPage(entry, todayPage, bot);
            await safeEdit(bot, chatId, wait.message_id, rendered.text, { reply_markup: rendered.reply_markup });
        } catch {
            await safeEdit(bot, chatId, wait.message_id, \`❌ <b>Could not fetch monthly calendar</b> for <code>\${escapeHtml(city)}</code>.\\n<i>Usage: <code>/prayermonth Dhaka 3 2026</code></i>\`);
        }
    });

    bot.on('callback_query', async (query) => {
        const data = query.data || '';
        if (!data.startsWith('pcal_') || !query.message) return;
        if (data === 'pcal_noop') return bot.answerCallbackQuery(query.id).catch(() => {});
        const parts = data.split('_');
        const entry = calCache.get(parts[1]);
        const page = parseInt(parts[2], 10) || 0;
        if (!entry) return bot.answerCallbackQuery(query.id, { text: 'Schedule expired — run /prayermonth again!', show_alert: true }).catch(() => {});
        await bot.answerCallbackQuery(query.id).catch(() => {});
        const rendered = renderCalPage(entry, page, bot);
        await safeEdit(bot, query.message.chat.id, query.message.message_id, rendered.text, { reply_markup: rendered.reply_markup });
    });
};
`
    },
    {
        id: 'qibla',
        name: 'Qibla Direction & Live Compass',
        category: 'Islamic',
        icon: 'compass',
        commands: ['qibla'],
        author: 'SuperBotTG Official',
        verified: true,
        description: 'Get exact Qibla bearing angle, distance to Kaaba & official AlAdhan Compass PNG image for any city, coordinates, or Telegram Location!',
        code: `const { http, escapeHtml, getFooter, safeEdit } = require('../core/cmdHelper');

function toCardinal(deg) {
    const dirs = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
    return dirs[Math.round(((deg % 360) / 22.5)) % 16];
}

function kaabaDistanceKm(lat1, lon1) {
    const R = 6371;
    const lat2 = 21.4225, lon2 = 39.8262;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

module.exports = (bot) => {
    bot.onText(/^\\/qibla(?:@[a-zA-Z0-9_]+)?(?:\\s+(.+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const input = (match[1] || '').trim();
        const loc = msg.reply_to_message?.location;

        const wait = await bot.sendMessage(chatId, '🧭 <i>Calculating Qibla direction &amp; generating compass...</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            let lat, lng, label;
            if (loc) {
                lat = loc.latitude;
                lng = loc.longitude;
                label = \`Location (\${lat.toFixed(4)}, \${lng.toFixed(4)})\`;
            } else if (/^-?\\d+(?:\\.\\d+)?[\\s,]+-?\\d+(?:\\.\\d+)?$/.test(input)) {
                const [a, b] = input.split(/[\\s,]+/).map(Number);
                lat = a;
                lng = b;
                label = \`Coordinates (\${lat.toFixed(4)}, \${lng.toFixed(4)})\`;
            } else {
                const city = input || 'Dhaka';
                const geo = await http.get(\`https://geocoding-api.open-meteo.com/v1/search?name=\${encodeURIComponent(city)}&count=1&language=en&format=json\`, { timeout: 20000 });
                const first = geo.data?.results?.[0];
                if (!first) throw new Error('City not found');
                lat = first.latitude;
                lng = first.longitude;
                label = [first.name, first.country].filter(Boolean).join(', ');
            }

            const qRes = await http.get(\`https://api.aladhan.com/v1/qibla/\${lat}/\${lng}\`, { timeout: 25000 });
            const dir = Number(qRes.data?.data?.direction);
            if (Number.isNaN(dir)) throw new Error('Qibla API error');

            const card = toCardinal(dir);
            const dist = kaabaDistanceKm(lat, lng).toLocaleString('en-US');
            const caption =
                \`🧭 <b>QIBLA DIRECTION — \${escapeHtml(label)}</b>\\n\\n\` +
                \`<blockquote>🕋 <b>Qibla Angle:</b> <code>\${dir.toFixed(2)}°</code> (<b>\${card}</b> from True North)\\n\` +
                \`📍 <b>Coordinates:</b> <code>\${lat.toFixed(4)}, \${lng.toFixed(4)}</code>\\n\` +
                \`📏 <b>Distance to Kaaba:</b> <code>\${dist} km</code></blockquote>\\n\\n\` +
                \`<i>AlAdhan Qibla API • \${getFooter(bot)}</i>\`;

            try {
                const imgRes = await http.get(\`https://api.aladhan.com/v1/qibla/\${lat}/\${lng}/compass\`, {
                    responseType: 'arraybuffer',
                    timeout: 30000
                });
                await bot.sendPhoto(chatId, Buffer.from(imgRes.data), {
                    caption,
                    parse_mode: 'HTML',
                    reply_to_message_id: msg.message_id
                }, { filename: 'qibla_compass.png', contentType: 'image/png' });
                bot.deleteMessage(chatId, wait.message_id).catch(() => {});
            } catch {
                await safeEdit(bot, chatId, wait.message_id, caption);
            }
        } catch {
            await safeEdit(bot, chatId, wait.message_id, '❌ <b>Location not found.</b>\\n<i>Try: <code>/qibla Dhaka</code>, <code>/qibla London</code>, or <code>/qibla 23.81 90.41</code></i>');
        }
    });
};
`
    },
    {
        id: 'asmaulhusna',
        name: '99 Names of Allah (Asma Al-Husna)',
        category: 'Islamic',
        icon: 'star',
        commands: ['asma', '99names'],
        author: 'SuperBotTG Official',
        verified: true,
        description: 'Interactive Explorer for all 99 Names of Allah (Arabic, Transliteration & Meaning) with Prev/Next, Random, Search & Directory via AlAdhan API.',
        code: `const { http, escapeHtml, getFooter, safeEdit } = require('../core/cmdHelper');

let cachedNames = null;

async function getAllNames() {
    if (Array.isArray(cachedNames) && cachedNames.length === 99) return cachedNames;
    const res = await http.get('https://api.aladhan.com/v1/asmaAlHusna', { timeout: 25000 });
    if (Array.isArray(res.data?.data) && res.data.data.length) {
        cachedNames = res.data.data;
        return cachedNames;
    }
    throw new Error('Failed to load Asma Al-Husna');
}

function renderSingleName(item, bot) {
    const n = Number(item.number);
    const prev = n > 1 ? n - 1 : 99;
    const next = n < 99 ? n + 1 : 1;
    const text =
        \`✨ <b>ASMA AL-HUSNA — #\${n} of 99</b>\\n\\n\` +
        \`<blockquote><b>\${escapeHtml(item.name)}</b>\\n\\n\` +
        \`🔤 <b>Transliteration:</b> <code>\${escapeHtml(item.transliteration)}</code>\\n\` +
        \`📖 <b>Meaning:</b> \${escapeHtml(item.en?.meaning || '')}</blockquote>\\n\\n\` +
        \`<i>AlAdhan API • \${getFooter(bot)}</i>\`;

    const reply_markup = {
        inline_keyboard: [
            [
                { text: '◀ Prev', callback_data: \`asma_n_\${prev}\` },
                { text: '🎲 Random', callback_data: 'asma_rand' },
                { text: 'Next ▶', callback_data: \`asma_n_\${next}\` }
            ],
            [
                { text: '📜 Browse All (1–99)', callback_data: \`asma_p_\${Math.floor((n - 1) / 10)}\` }
            ]
        ]
    };
    return { text, reply_markup };
}

function renderListPage(all, page, bot) {
    const perPage = 10;
    const totalPages = Math.ceil(all.length / perPage);
    const p = Math.max(0, Math.min(page, totalPages - 1));
    const slice = all.slice(p * perPage, (p + 1) * perPage);

    const rows = slice.map(x =>
        \`<b>\${x.number}.</b> \${escapeHtml(x.name)} — <b>\${escapeHtml(x.transliteration)}</b> (<i>\${escapeHtml(x.en?.meaning || '')}</i>)\`
    ).join('\\n');

    const text =
        \`📜 <b>99 NAMES OF ALLAH (ASMA AL-HUSNA)</b>\\n\` +
        \`Page \${p + 1}/\${totalPages} · <i>Send <code>/asma 1</code> to view details</i>\\n\\n\` +
        \`<blockquote>\${rows}</blockquote>\\n\\n\` +
        \`<i>AlAdhan API • \${getFooter(bot)}</i>\`;

    const nav = [];
    if (p > 0) nav.push({ text: '◀ Prev', callback_data: \`asma_p_\${p - 1}\` });
    nav.push({ text: '🎲 Random', callback_data: 'asma_rand' });
    if (p < totalPages - 1) nav.push({ text: 'Next ▶', callback_data: \`asma_p_\${p + 1}\` });

    return { text, reply_markup: { inline_keyboard: [nav] } };
}

module.exports = (bot) => {
    bot.onText(/^\\/(asma|99names)(?:@[a-zA-Z0-9_]+)?(?:\\s+(.+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const cmd = match[1].toLowerCase();
        const arg = (match[2] || '').trim();

        const wait = await bot.sendMessage(chatId, '✨ <i>Loading Asma Al-Husna...</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            const all = await getAllNames();

            if (cmd === '99names' && (!arg || /^\\d+$/.test(arg))) {
                const page = arg ? Math.max(0, parseInt(arg, 10) - 1) : 0;
                const view = renderListPage(all, page, bot);
                return safeEdit(bot, chatId, wait.message_id, view.text, { reply_markup: view.reply_markup });
            }

            if (!arg || arg.toLowerCase() === 'random') {
                const item = arg ? all[Math.floor(Math.random() * all.length)] : all[0];
                const view = renderSingleName(item, bot);
                return safeEdit(bot, chatId, wait.message_id, view.text, { reply_markup: view.reply_markup });
            }

            if (/^\\d+$/.test(arg)) {
                const num = parseInt(arg, 10);
                const item = all.find(x => Number(x.number) === num);
                if (!item) return safeEdit(bot, chatId, wait.message_id, '⚠️ Please enter a number between <code>1</code> and <code>99</code>.');
                const view = renderSingleName(item, bot);
                return safeEdit(bot, chatId, wait.message_id, view.text, { reply_markup: view.reply_markup });
            }

            const q = arg.toLowerCase();
            const matches = all.filter(x =>
                String(x.transliteration || '').toLowerCase().includes(q) ||
                String(x.en?.meaning || '').toLowerCase().includes(q) ||
                String(x.name || '').includes(arg)
            ).slice(0, 10);

            if (!matches.length) {
                return safeEdit(bot, chatId, wait.message_id, \`❌ No match found for <code>\${escapeHtml(arg)}</code>. Try <code>/asma mercy</code> or <code>/asma 1</code>.\`);
            }

            const rows = matches.map(x =>
                \`<b>#\${x.number}</b> \${escapeHtml(x.name)} — <b>\${escapeHtml(x.transliteration)}</b> (<i>\${escapeHtml(x.en?.meaning || '')}</i>)\`
            ).join('\\n');
            await safeEdit(bot, chatId, wait.message_id, \`🔍 <b>ASMA AL-HUSNA SEARCH: "\${escapeHtml(arg)}"</b>\\n\\n<blockquote>\${rows}</blockquote>\\n\\n<i>AlAdhan API • \${getFooter(bot)}</i>\`);
        } catch {
            await safeEdit(bot, chatId, wait.message_id, '❌ <b>Could not load Asma Al-Husna right now.</b>');
        }
    });

    bot.on('callback_query', async (query) => {
        const data = query.data || '';
        if (!data.startsWith('asma_') || !query.message) return;
        try {
            const all = await getAllNames();
            await bot.answerCallbackQuery(query.id).catch(() => {});
            let view;
            if (data === 'asma_rand') {
                view = renderSingleName(all[Math.floor(Math.random() * all.length)], bot);
            } else if (data.startsWith('asma_n_')) {
                const num = parseInt(data.slice(7), 10) || 1;
                view = renderSingleName(all.find(x => Number(x.number) === num) || all[0], bot);
            } else if (data.startsWith('asma_p_')) {
                const page = parseInt(data.slice(7), 10) || 0;
                view = renderListPage(all, page, bot);
            }
            if (view) {
                await safeEdit(bot, query.message.chat.id, query.message.message_id, view.text, { reply_markup: view.reply_markup });
            }
        } catch {
            await bot.answerCallbackQuery(query.id, { text: 'Error loading data.' }).catch(() => {});
        }
    });
};
`
    },
    {
        id: 'hijri',
        name: 'Hijri Calendar, Converter & Holidays',
        category: 'Islamic',
        icon: 'calendar',
        commands: ['hijri', 'gtoh', 'htog', 'holidays', 'islamicmonths'],
        author: 'SuperBotTG Official',
        verified: true,
        description: 'Live Hijri date hub, Gregorian ⇄ Hijri converter (/gtoh, /htog), Next Islamic Holiday, Special Days & all 12 Islamic Months via AlAdhan API.',
        code: `const { http, escapeHtml, getFooter, safeEdit } = require('../core/cmdHelper');

function todayDDMMYYYY() {
    const d = new Date();
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return \`\${dd}-\${mm}-\${d.getFullYear()}\`;
}

function hijriTabsKb(active) {
    const mk = (id, label) => ({ text: \`\${active === id ? '• ' : ''}\${label}\`, callback_data: \`hj_\${id}\` });
    return {
        inline_keyboard: [
            [mk('today', '📅 Today'), mk('next', '🌙 Next Holiday')],
            [mk('months', '📜 12 Months'), mk('special', '✨ Special Days')]
        ]
    };
}

async function buildTodayCard(bot) {
    const [gRes, nRes] = await Promise.all([
        http.get(\`https://api.aladhan.com/v1/gToH/\${todayDDMMYYYY()}\`, { timeout: 25000 }),
        http.get('https://api.aladhan.com/v1/nextHijriHoliday', { timeout: 25000 }).catch(() => null)
    ]);
    const d = gRes.data?.data;
    const h = d?.hijri;
    const g = d?.gregorian;
    const nh = nRes?.data?.data?.hijri;
    const nextStr = nh?.holidays?.length
        ? \`\${nh.holidays.join(', ')} — \${nh.day} \${nh.month?.en} \${nh.year} AH\`
        : '';

    return (
        \`🌙 <b>ISLAMIC HIJRI CALENDAR</b>\\n\\n\` +
        \`<blockquote>🕌 <b>Hijri Date:</b> <code>\${escapeHtml(h.day)} \${escapeHtml(h.month?.en || '')} \${escapeHtml(h.year)} AH</code>\\n\` +
        \`🔤 <b>Arabic:</b> \${escapeHtml(h.weekday?.ar || '')} · \${escapeHtml(h.month?.ar || '')}\\n\` +
        \`📅 <b>Gregorian:</b> <code>\${escapeHtml(g.weekday?.en || '')}, \${escapeHtml(g.day)} \${escapeHtml(g.month?.en || '')} \${escapeHtml(g.year)}</code>\` +
        (nextStr ? \`\\n🎉 <b>Next Holiday:</b> \${escapeHtml(nextStr)}\` : '') +
        \`</blockquote>\\n\\n\` +
        \`💡 <b>Converters:</b> <code>/gtoh 21-12-2026</code> · <code>/htog 01-09-1448</code>\\n\` +
        \`<i>AlAdhan Calendar API • \${getFooter(bot)}</i>\`
    );
}

async function buildMonthsCard(bot) {
    const res = await http.get('https://api.aladhan.com/v1/islamicMonths', { timeout: 25000 });
    const list = Object.values(res.data?.data || {});
    const rows = list.map(m => \`<b>\${m.number}.</b> \${escapeHtml(m.en)} — <code>\${escapeHtml(m.ar)}</code>\`).join('\\n');
    return \`📜 <b>12 ISLAMIC (HIJRI) MONTHS</b>\\n\\n<blockquote>\${rows}</blockquote>\\n\\n<i>AlAdhan API • \${getFooter(bot)}</i>\`;
}

async function buildNextHolidayCard(bot) {
    const res = await http.get('https://api.aladhan.com/v1/nextHijriHoliday', { timeout: 25000 });
    const d = res.data?.data;
    const h = d?.hijri;
    const g = d?.gregorian;
    const names = (h?.holidays || []).join(', ') || 'Upcoming Islamic Event';
    return (
        \`🌙 <b>NEXT ISLAMIC HOLIDAY</b>\\n\\n\` +
        \`<blockquote>🎉 <b>Event:</b> <b>\${escapeHtml(names)}</b>\\n\` +
        \`🕌 <b>Hijri Date:</b> <code>\${escapeHtml(h?.day || '')} \${escapeHtml(h?.month?.en || '')} \${escapeHtml(h?.year || '')} AH</code>\\n\` +
        \`📅 <b>Gregorian:</b> <code>\${escapeHtml(g?.weekday?.en || '')}, \${escapeHtml(g?.day || '')} \${escapeHtml(g?.month?.en || '')} \${escapeHtml(g?.year || '')}</code></blockquote>\\n\\n\` +
        \`<i>AlAdhan API • \${getFooter(bot)}</i>\`
    );
}

async function buildSpecialDaysCard(bot) {
    const res = await http.get('https://api.aladhan.com/v1/specialDays', { timeout: 25000 });
    const list = (res.data?.data || []).slice(0, 15);
    const rows = list.map(s => \`• <b>\${s.day}/\${s.month} AH</b> — \${escapeHtml(s.name)}\`).join('\\n');
    return \`✨ <b>SPECIAL ISLAMIC DAYS</b>\\n\\n<blockquote>\${rows}</blockquote>\\n\\n<i>AlAdhan API • \${getFooter(bot)}</i>\`;
}

module.exports = (bot) => {
    bot.onText(/^\\/hijri(?:@[a-zA-Z0-9_]+)?$/i, async (msg) => {
        const wait = await bot.sendMessage(msg.chat.id, '🌙 <i>Loading Hijri calendar...</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });
        try {
            const text = await buildTodayCard(bot);
            await safeEdit(bot, msg.chat.id, wait.message_id, text, { reply_markup: hijriTabsKb('today') });
        } catch {
            await safeEdit(bot, msg.chat.id, wait.message_id, '❌ <b>Could not fetch Hijri date right now.</b>');
        }
    });

    bot.onText(/^\\/(gtoh|htog)(?:@[a-zA-Z0-9_]+)?(?:\\s+([\\d-]+))?$/i, async (msg, match) => {
        const mode = match[1].toLowerCase();
        const dateStr = (match[2] || '').trim();
        if (!/^\\d{1,2}-\\d{1,2}-\\d{4}$/.test(dateStr)) {
            const ex = mode === 'gtoh' ? '/gtoh 21-12-2026' : '/htog 01-09-1448';
            return bot.sendMessage(msg.chat.id, \`📅 <b>DATE CONVERTER</b>\\n› <b>Usage:</b> <code>\${ex}</code> (DD-MM-YYYY)\`, {
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            });
        }
        const wait = await bot.sendMessage(msg.chat.id, '🔄 <i>Converting date...</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });
        try {
            const ep = mode === 'gtoh' ? 'gToH' : 'hToG';
            const res = await http.get(\`https://api.aladhan.com/v1/\${ep}/\${encodeURIComponent(dateStr)}\`, { timeout: 25000 });
            const d = res.data?.data;
            const h = d?.hijri;
            const g = d?.gregorian;
            const out =
                \`🔄 <b>DATE CONVERSION RESULT</b>\\n\\n\` +
                \`<blockquote>📅 <b>Gregorian:</b> <code>\${escapeHtml(g.weekday?.en || '')}, \${escapeHtml(g.day)} \${escapeHtml(g.month?.en || '')} \${escapeHtml(g.year)}</code>\\n\` +
                \`🕌 <b>Hijri:</b> <code>\${escapeHtml(h.day)} \${escapeHtml(h.month?.en || '')} \${escapeHtml(h.year)} AH</code> (\${escapeHtml(h.month?.ar || '')})</blockquote>\\n\\n\` +
                \`<i>AlAdhan API • \${getFooter(bot)}</i>\`;
            await safeEdit(bot, msg.chat.id, wait.message_id, out);
        } catch {
            await safeEdit(bot, msg.chat.id, wait.message_id, '❌ <b>Invalid date.</b> Use <code>DD-MM-YYYY</code> format.');
        }
    });

    bot.onText(/^\\/holidays(?:@[a-zA-Z0-9_]+)?$/i, async (msg) => {
        const wait = await bot.sendMessage(msg.chat.id, '🌙 <i>Fetching upcoming Islamic holiday...</i>', { parse_mode: 'HTML', reply_to_message_id: msg.message_id });
        try {
            const text = await buildNextHolidayCard(bot);
            await safeEdit(bot, msg.chat.id, wait.message_id, text, { reply_markup: hijriTabsKb('next') });
        } catch {
            await safeEdit(bot, msg.chat.id, wait.message_id, '❌ <b>Could not fetch Islamic holidays.</b>');
        }
    });

    bot.onText(/^\\/islamicmonths(?:@[a-zA-Z0-9_]+)?$/i, async (msg) => {
        const wait = await bot.sendMessage(msg.chat.id, '📜 <i>Loading 12 Islamic months...</i>', { parse_mode: 'HTML', reply_to_message_id: msg.message_id });
        try {
            const text = await buildMonthsCard(bot);
            await safeEdit(bot, msg.chat.id, wait.message_id, text, { reply_markup: hijriTabsKb('months') });
        } catch {
            await safeEdit(bot, msg.chat.id, wait.message_id, '❌ <b>Could not load Islamic months.</b>');
        }
    });

    bot.on('callback_query', async (query) => {
        const data = query.data || '';
        if (!data.startsWith('hj_') || !query.message) return;
        const tab = data.slice(3);
        await bot.answerCallbackQuery(query.id).catch(() => {});
        try {
            let text;
            if (tab === 'today') text = await buildTodayCard(bot);
            else if (tab === 'next') text = await buildNextHolidayCard(bot);
            else if (tab === 'months') text = await buildMonthsCard(bot);
            else if (tab === 'special') text = await buildSpecialDaysCard(bot);
            if (text) await safeEdit(bot, query.message.chat.id, query.message.message_id, text, { reply_markup: hijriTabsKb(tab) });
        } catch {}
    });
};
`
    },
    {
        id: 'quran',
        name: 'Al-Quran Studio (Arabic, Bangla & Audio)',
        category: 'Islamic',
        icon: 'book-open',
        commands: ['quran', 'ayah', 'surah'],
        author: 'SuperBotTG Official',
        verified: true,
        description: 'Read any Quran Ayah or Surah in Uthmani Arabic, Bangla & English with 1-tap Mishary Alafasy Tilawat Audio, Random Ayah & Search via AlQuran Cloud (AlAdhan Network).',
        code: `const { http, escapeHtml, getFooter, truncate, safeEdit } = require('../core/cmdHelper');

let surahListCache = null;

async function getSurahList() {
    if (Array.isArray(surahListCache) && surahListCache.length === 114) return surahListCache;
    const res = await http.get('https://api.alquran.cloud/v1/surah', { timeout: 25000 });
    if (Array.isArray(res.data?.data)) {
        surahListCache = res.data.data;
        return surahListCache;
    }
    throw new Error('Surah list unavailable');
}

async function fetchAyahView(ref, bot) {
    const url = \`https://api.alquran.cloud/v1/ayah/\${encodeURIComponent(ref)}/editions/quran-uthmani,bn.bengali,en.asad,ar.alafasy\`;
    const res = await http.get(url, { timeout: 30000 });
    const eds = res.data?.data;
    if (!Array.isArray(eds) || eds.length < 3) throw new Error('Ayah not found');

    const [ar, bn, en, audio] = eds;
    const absNum = Number(ar.number);
    const surah = ar.surah || {};
    const prev = absNum > 1 ? absNum - 1 : 6236;
    const next = absNum < 6236 ? absNum + 1 : 1;

    const text =
        \`📖 <b>AL-QURAN — \${escapeHtml(surah.englishName || '')} (\${surah.number}:\${ar.numberInSurah})</b>\\n\` +
        \`<i>\${escapeHtml(surah.name || '')} • \${escapeHtml(surah.revelationType || '')} • Juz \${ar.juz || '-'}</i>\\n\\n\` +
        \`<blockquote><b>\${escapeHtml(ar.text)}</b>\\n\\n\` +
        \`🇧🇩 <b>বাংলা:</b> \${escapeHtml(truncate(bn.text, 900))}\\n\\n\` +
        \`🌐 <b>English:</b> <i>\${escapeHtml(truncate(en.text, 900))}</i></blockquote>\\n\\n\` +
        \`<i>AlQuran Cloud (AlAdhan Network) • \${getFooter(bot)}</i>\`;

    const kb = [
        [
            { text: '◀ Prev', callback_data: \`qr_a_\${prev}\` },
            { text: '🎲 Random', callback_data: 'qr_rand' },
            { text: 'Next ▶', callback_data: \`qr_a_\${next}\` }
        ]
    ];
    if (audio?.audio) {
        kb.unshift([{ text: '🎧 Play Tilawat (Alafasy)', callback_data: \`qr_aud_\${absNum}\` }]);
    }
    return { text, reply_markup: { inline_keyboard: kb }, audioUrl: audio?.audio || '', title: \`\${surah.englishName || 'Quran'} \${surah.number}:\${ar.numberInSurah}\` };
}

function renderSurahIndex(list, page, bot) {
    const perPage = 15;
    const totalPages = Math.ceil(list.length / perPage);
    const p = Math.max(0, Math.min(page, totalPages - 1));
    const slice = list.slice(p * perPage, (p + 1) * perPage);

    const rows = slice.map(s =>
        \`<b>\${s.number}.</b> \${escapeHtml(s.englishName)} (\${escapeHtml(s.name)}) · <code>\${s.numberOfAyahs} Ayahs</code>\`
    ).join('\\n');

    const text =
        \`📚 <b>AL-QURAN — 114 SURAHS</b> (Page \${p + 1}/\${totalPages})\\n\` +
        \`<i>Read any Surah: <code>/surah 1</code> or Ayah: <code>/quran 2:255</code></i>\\n\\n\` +
        \`<blockquote>\${rows}</blockquote>\\n\\n\` +
        \`<i>AlQuran Cloud • \${getFooter(bot)}</i>\`;

    const nav = [];
    if (p > 0) nav.push({ text: '◀ Prev', callback_data: \`qr_sp_\${p - 1}\` });
    nav.push({ text: \`📄 \${p + 1}/\${totalPages}\`, callback_data: 'qr_noop' });
    if (p < totalPages - 1) nav.push({ text: 'Next ▶', callback_data: \`qr_sp_\${p + 1}\` });

    return { text, reply_markup: { inline_keyboard: [nav] } };
}

module.exports = (bot) => {
    bot.onText(/^\\/(quran|ayah)(?:@[a-zA-Z0-9_]+)?(?:\\s+(.+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const arg = (match[2] || '').trim();

        const wait = await bot.sendMessage(chatId, '📖 <i>Fetching from Al-Quran Cloud...</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            if (/^search\\s+/i.test(arg)) {
                const kw = arg.replace(/^search\\s+/i, '').trim();
                const res = await http.get(\`https://api.alquran.cloud/v1/search/\${encodeURIComponent(kw)}/all/en.asad\`, { timeout: 25000 });
                const matches = (res.data?.data?.matches || []).slice(0, 6);
                if (!matches.length) return safeEdit(bot, chatId, wait.message_id, \`❌ No Quran matches found for <code>\${escapeHtml(kw)}</code>.\`);
                const rows = matches.map(m =>
                    \`<b>\${escapeHtml(m.surah?.englishName || '')} (\${m.surah?.number}:\${m.numberInSurah})</b>\\n<i>\${escapeHtml(truncate(m.text, 180))}</i>\`
                ).join('\\n\\n');
                return safeEdit(bot, chatId, wait.message_id, \`🔍 <b>QURAN SEARCH: "\${escapeHtml(kw)}"</b> (\${res.data.data.count} matches)\\n\\n<blockquote>\${rows}</blockquote>\\n\\n<i>Open any verse: <code>/quran 2:255</code></i>\`);
            }

            const ref = (!arg || arg.toLowerCase() === 'random')
                ? String(Math.floor(Math.random() * 6236) + 1)
                : arg;
            const view = await fetchAyahView(ref, bot);
            await safeEdit(bot, chatId, wait.message_id, view.text, { reply_markup: view.reply_markup });
        } catch {
            await safeEdit(bot, chatId, wait.message_id, '❌ <b>Ayah not found.</b>\\n<i>Examples: <code>/quran 2:255</code>, <code>/quran random</code>, or <code>/quran search mercy</code></i>');
        }
    });

    bot.onText(/^\\/surah(?:@[a-zA-Z0-9_]+)?(?:\\s+(\\d+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const num = match[1] ? parseInt(match[1], 10) : null;

        const wait = await bot.sendMessage(chatId, '📚 <i>Loading Surah from Al-Quran Cloud...</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            if (!num) {
                const list = await getSurahList();
                const view = renderSurahIndex(list, 0, bot);
                return safeEdit(bot, chatId, wait.message_id, view.text, { reply_markup: view.reply_markup });
            }
            if (num < 1 || num > 114) {
                return safeEdit(bot, chatId, wait.message_id, '⚠️ Enter a Surah number between <code>1</code> and <code>114</code>.');
            }
            const res = await http.get(\`https://api.alquran.cloud/v1/surah/\${num}/editions/quran-uthmani,bn.bengali\`, { timeout: 30000 });
            const [ar, bn] = res.data?.data || [];
            if (!ar?.ayahs?.length) throw new Error('Surah unavailable');

            const limit = Math.min(ar.ayahs.length, 7);
            const blocks = [];
            for (let i = 0; i < limit; i++) {
                blocks.push(\`<b>[\${num}:\${ar.ayahs[i].numberInSurah}]</b> \${escapeHtml(ar.ayahs[i].text)}\\n🇧🇩 <i>\${escapeHtml(bn.ayahs[i]?.text || '')}</i>\`);
            }
            const more = ar.ayahs.length > limit ? \`\\n\\n<i>Showing first \${limit} of \${ar.ayahs.length} Ayahs — read any verse with <code>/quran \${num}:\${limit + 1}</code></i>\` : '';
            const out =
                \`📖 <b>SURAH \${escapeHtml(ar.englishName.toUpperCase())} (\${escapeHtml(ar.name)})</b>\\n\` +
                \`<i>#\${ar.number} • \${escapeHtml(ar.englishNameTranslation)} • \${ar.numberOfAyahs} Ayahs (\${escapeHtml(ar.revelationType)})</i>\\n\\n\` +
                \`<blockquote>\${truncate(blocks.join('\\n\\n'), 3200)}</blockquote>\${more}\\n\\n\` +
                \`<i>AlQuran Cloud • \${getFooter(bot)}</i>\`;

            const firstAbs = ar.ayahs[0].number;
            const kb = {
                inline_keyboard: [[
                    { text: '📖 Open Ayah 1 (Full + Audio)', callback_data: \`qr_a_\${firstAbs}\` },
                    { text: '📚 All 114 Surahs', callback_data: 'qr_sp_0' }
                ]]
            };
            await safeEdit(bot, chatId, wait.message_id, out, { reply_markup: kb });
        } catch {
            await safeEdit(bot, chatId, wait.message_id, '❌ <b>Could not load Surah right now.</b>');
        }
    });

    bot.on('callback_query', async (query) => {
        const data = query.data || '';
        if (!data.startsWith('qr_') || !query.message) return;
        if (data === 'qr_noop') return bot.answerCallbackQuery(query.id).catch(() => {});
        const chatId = query.message.chat.id;
        const msgId = query.message.message_id;

        try {
            if (data === 'qr_rand' || data.startsWith('qr_a_')) {
                const ref = data === 'qr_rand' ? String(Math.floor(Math.random() * 6236) + 1) : data.slice(5);
                await bot.answerCallbackQuery(query.id, { text: 'Loading Ayah...' }).catch(() => {});
                const view = await fetchAyahView(ref, bot);
                return safeEdit(bot, chatId, msgId, view.text, { reply_markup: view.reply_markup });
            }
            if (data.startsWith('qr_aud_')) {
                const ref = data.slice(7);
                await bot.answerCallbackQuery(query.id, { text: '🎧 Sending Mishary Alafasy Tilawat...' }).catch(() => {});
                const res = await http.get(\`https://api.alquran.cloud/v1/ayah/\${encodeURIComponent(ref)}/ar.alafasy\`, { timeout: 25000 });
                const d = res.data?.data;
                if (!d?.audio) return;
                const audioRes = await http.get(d.audio, { responseType: 'arraybuffer', timeout: 30000 });
                await bot.sendAudio(chatId, Buffer.from(audioRes.data), {
                    caption: \`🎧 <b>\${escapeHtml(d.surah?.englishName || 'Al-Quran')} (\${d.surah?.number}:\${d.numberInSurah})</b>\\n<i>Reciter: Mishary Rashid Alafasy</i>\`,
                    parse_mode: 'HTML',
                    title: \`\${d.surah?.englishName || 'Quran'} \${d.surah?.number}:\${d.numberInSurah}\`,
                    performer: 'Mishary Rashid Alafasy'
                }, { filename: \`ayah_\${ref}.mp3\`, contentType: 'audio/mpeg' });
                return;
            }
            if (data.startsWith('qr_sp_')) {
                const page = parseInt(data.slice(6), 10) || 0;
                await bot.answerCallbackQuery(query.id).catch(() => {});
                const list = await getSurahList();
                const view = renderSurahIndex(list, page, bot);
                return safeEdit(bot, chatId, msgId, view.text, { reply_markup: view.reply_markup });
            }
        } catch {
            await bot.answerCallbackQuery(query.id, { text: 'Temporarily unavailable, try again.' }).catch(() => {});
        }
    });
};
`
    },
    {
        id: 'crypto',
        name: 'Live Crypto Tracker (USD & BDT)',
        category: 'Finance',
        icon: 'activity',
        commands: ['crypto', 'btc'],
        author: 'SuperBotTG Official',
        verified: true,
        description: 'Real-time BTC, ETH, TON, SOL, BNB & USDT prices in USD and BDT with 24h change via CoinGecko.',
        code: `const { http, escapeHtml, getFooter, safeEdit } = require('../core/cmdHelper');

const COIN_MAP = {
    btc: 'bitcoin', bitcoin: 'bitcoin',
    eth: 'ethereum', ethereum: 'ethereum',
    ton: 'the-open-network', toncoin: 'the-open-network',
    sol: 'solana', solana: 'solana',
    bnb: 'binancecoin',
    usdt: 'tether',
    doge: 'dogecoin',
    trx: 'tron'
};

module.exports = (bot) => {
    bot.onText(/^\\/(crypto|btc)(?:\\s+(\\S+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const sym = (match[2] || '').toLowerCase().trim();
        const wait = await bot.sendMessage(chatId, '₿ <i>Fetching live crypto market rates...</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });
        try {
            const ids = sym ? (COIN_MAP[sym] || sym) : 'bitcoin,ethereum,the-open-network,solana,binancecoin,tether';
            const res = await http.get(\`https://api.coingecko.com/api/v3/simple/price?ids=\${encodeURIComponent(ids)}&vs_currencies=usd,bdt&include_24hr_change=true\`, { timeout: 60000 });
            const data = res.data || {};
            const keys = Object.keys(data);
            if (!keys.length) throw new Error('Coin not found');

            const rows = keys.map(k => {
                const v = data[k];
                const chg = Number(v.usd_24h_change || 0);
                const arrow = chg >= 0 ? '🟢 +' : '🔴 ';
                const usd = Number(v.usd || 0).toLocaleString('en-US', { maximumFractionDigits: 4 });
                const bdt = Number(v.bdt || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
                return \`<b>\${escapeHtml(k.toUpperCase())}</b>: <code>$\${usd}</code> (৳\${bdt}) · \${arrow}\${chg.toFixed(2)}%\`;
            }).join('\\n');

            const out =
                \`₿ <b>LIVE CRYPTO MARKET</b>\\n\\n\` +
                \`<blockquote>\${rows}</blockquote>\\n\\n\` +
                \`💡 <i>Try: <code>/crypto ton</code> or <code>/crypto sol</code></i>\\n<i>\${getFooter(bot)}</i>\`;
            await safeEdit(bot, chatId, wait.message_id, out);
        } catch {
            await safeEdit(bot, chatId, wait.message_id, '❌ <b>Crypto Lookup Failed.</b> Try <code>/crypto btc</code> or <code>/crypto ton</code>.');
        }
    });
};
`
    },
    {
        id: 'currency',
        name: 'Global Currency Converter',
        category: 'Finance',
        icon: 'globe',
        commands: ['rate', 'fx'],
        author: 'SuperBotTG Official',
        verified: true,
        description: 'Convert live exchange rates across 160+ currencies (USD, BDT, EUR, GBP, SAR, AED, INR).',
        code: `const { http, escapeHtml, getFooter, safeEdit } = require('../core/cmdHelper');

module.exports = (bot) => {
    bot.onText(/^\\/(rate|fx)(?:\\s+([\\d.]+))?(?:\\s+([a-zA-Z]{3}))?(?:\\s+([a-zA-Z]{3}))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const amount = parseFloat(match[2] || '1');
        const from = (match[3] || 'USD').toUpperCase();
        const to = (match[4] || 'BDT').toUpperCase();

        if (!match[2] && !match[3]) {
            return bot.sendMessage(
                chatId,
                \`💱 <b>LIVE CURRENCY CONVERTER</b>\\n› <b>Usage:</b> <code>/rate &lt;amount&gt; &lt;from&gt; &lt;to&gt;</code>\\n› <b>Example:</b> <code>/rate 100 USD BDT</code>\`,
                { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
            );
        }

        const wait = await bot.sendMessage(chatId, \`💱 <i>Converting \${amount} \${from} → \${to}...</i>\`, {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });
        try {
            const res = await http.get(\`https://open.er-api.com/v6/latest/\${encodeURIComponent(from)}\`, { timeout: 60000 });
            const rate = res.data?.rates?.[to];
            if (!rate) throw new Error('Unknown currency code');
            const converted = (amount * rate).toLocaleString('en-US', { maximumFractionDigits: 2 });
            const out =
                \`💱 <b>CURRENCY CONVERSION</b>\\n\\n\` +
                \`<blockquote><b>\${amount.toLocaleString()} \${escapeHtml(from)}</b> = <b><code>\${converted} \${escapeHtml(to)}</code></b>\\n\` +
                \`📊 <b>1 \${escapeHtml(from)}</b> = <code>\${Number(rate).toFixed(4)} \${escapeHtml(to)}</code></blockquote>\\n\\n\` +
                \`<i>\${getFooter(bot)}</i>\`;
            await safeEdit(bot, chatId, wait.message_id, out);
        } catch {
            await safeEdit(bot, chatId, wait.message_id, '❌ <b>Invalid currency code.</b> Use 3-letter ISO codes like USD, BDT, EUR, SAR, GBP.');
        }
    });
};
`
    },
    {
        id: 'technews',
        name: 'Live Tech & Dev News',
        category: 'News',
        icon: 'megaphone',
        commands: ['technews', 'hn'],
        author: 'SuperBotTG Official',
        verified: true,
        description: 'Fetch top trending global technology & programming stories live from Hacker News.',
        code: `const { http, escapeHtml, getFooter, safeEdit } = require('../core/cmdHelper');

module.exports = (bot) => {
    bot.onText(/^\\/(technews|hn)$/i, async (msg) => {
        const chatId = msg.chat.id;
        const wait = await bot.sendMessage(chatId, '📰 <i>Fetching latest trending tech stories...</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });
        try {
            const idsRes = await http.get('https://hacker-news.firebaseio.com/v0/topstories.json', { timeout: 60000 });
            const topIds = (idsRes.data || []).slice(0, 7);
            const items = await Promise.all(
                topIds.map(id => http.get(\`https://hacker-news.firebaseio.com/v0/item/\${id}.json\`, { timeout: 30000 }).then(r => r.data).catch(() => null))
            );
            const valid = items.filter(Boolean);
            const lines = valid.map((s, idx) => {
                const url = s.url || \`https://news.ycombinator.com/item?id=\${s.id}\`;
                return \`<b>\${idx + 1}.</b> <a href="\${escapeHtml(url)}">\${escapeHtml(s.title)}</a> (▲ \${s.score || 0})\`;
            }).join('\\n\\n');

            const out = \`📰 <b>TOP TECH &amp; DEV HEADLINES</b>\\n\\n<blockquote>\${lines}</blockquote>\\n\\n<i>\${getFooter(bot)}</i>\`;
            await safeEdit(bot, chatId, wait.message_id, out);
        } catch {
            await safeEdit(bot, chatId, wait.message_id, '❌ <b>Could not fetch tech headlines right now.</b>');
        }
    });
};
`
    },
    {
        id: 'giveaway',
        name: 'Interactive Giveaway Picker',
        category: 'Group',
        icon: 'sparkles',
        commands: ['giveaway'],
        author: 'SuperBotTG Official',
        verified: true,
        description: 'Host interactive giveaways with a live "Join Giveaway" button and 1-tap random winner picker!',
        code: `const { escapeHtml, getFooter } = require('../core/cmdHelper');

const activeGiveaways = new Map();

module.exports = (bot) => {
    bot.onText(/^\\/giveaway(?:\\s+([\\s\\S]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const prize = match[1] ? match[1].trim() : '';
        if (!prize) {
            return bot.sendMessage(
                chatId,
                '🎉 <b>INTERACTIVE GIVEAWAY</b>\\n› <b>Usage:</b> <code>/giveaway Telegram Premium 1 Month</code>',
                { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
            );
        }

        const gid = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
        activeGiveaways.set(gid, {
            prize,
            hostId: msg.from.id,
            hostName: msg.from.first_name || 'Host',
            entries: new Map(),
            ended: false
        });

        const text =
            \`🎉 <b>LIVE GIVEAWAY!</b>\\n\\n\` +
            \`<blockquote>🎁 <b>Prize:</b> \${escapeHtml(prize)}\\n\` +
            \`👤 <b>Hosted by:</b> \${escapeHtml(msg.from.first_name || 'Host')}\\n\` +
            \`👥 <b>Participants:</b> <code>0</code></blockquote>\\n\\n\` +
            \`<i>Tap the button below to enter!</i>\\n<i>\${getFooter(bot)}</i>\`;

        await bot.sendMessage(chatId, text, {
            parse_mode: 'HTML',
            reply_markup: {
                inline_keyboard: [
                    [{ text: '🎉 Join Giveaway (0)', callback_data: \`gw_join_\${gid}\` }],
                    [{ text: '🏆 Pick Winner (Host)', callback_data: \`gw_draw_\${gid}\` }]
                ]
            }
        });
    });

    bot.on('callback_query', async (q) => {
        const data = q.data || '';
        if (!data.startsWith('gw_')) return;

        const [, action, gid] = data.split('_');
        const gw = activeGiveaways.get(gid);
        if (!gw) {
            return bot.answerCallbackQuery(q.id, { text: 'Giveaway expired or ended.', show_alert: true }).catch(() => {});
        }

        if (action === 'join') {
            if (gw.ended) return bot.answerCallbackQuery(q.id, { text: 'This giveaway has already ended!' }).catch(() => {});
            if (gw.entries.has(q.from.id)) {
                return bot.answerCallbackQuery(q.id, { text: '✅ You are already entered!' }).catch(() => {});
            }
            const label = q.from.username ? \`@\${q.from.username}\` : (q.from.first_name || \`User \${q.from.id}\`);
            gw.entries.set(q.from.id, label);
            bot.answerCallbackQuery(q.id, { text: '🎉 You joined the giveaway! Good luck!' }).catch(() => {});

            const count = gw.entries.size;
            const text =
                \`🎉 <b>LIVE GIVEAWAY!</b>\\n\\n\` +
                \`<blockquote>🎁 <b>Prize:</b> \${escapeHtml(gw.prize)}\\n\` +
                \`👤 <b>Hosted by:</b> \${escapeHtml(gw.hostName)}\\n\` +
                \`👥 <b>Participants:</b> <code>\${count}</code></blockquote>\\n\\n\` +
                \`<i>Tap the button below to enter!</i>\\n<i>\${getFooter(bot)}</i>\`;

            return bot.editMessageText(text, {
                chat_id: q.message.chat.id,
                message_id: q.message.message_id,
                parse_mode: 'HTML',
                reply_markup: {
                    inline_keyboard: [
                        [{ text: \`🎉 Join Giveaway (\${count})\`, callback_data: \`gw_join_\${gid}\` }],
                        [{ text: '🏆 Pick Winner (Host)', callback_data: \`gw_draw_\${gid}\` }]
                    ]
                }
            }).catch(() => {});
        }

        if (action === 'draw') {
            if (q.from.id !== gw.hostId && !(typeof bot.isOwner === 'function' && bot.isOwner(q.from.id))) {
                return bot.answerCallbackQuery(q.id, { text: 'Only the giveaway host can pick the winner!', show_alert: true }).catch(() => {});
            }
            const list = [...gw.entries.entries()];
            if (!list.length) {
                return bot.answerCallbackQuery(q.id, { text: 'No participants have joined yet!', show_alert: true }).catch(() => {});
            }
            gw.ended = true;
            const [winId, winName] = list[Math.floor(Math.random() * list.length)];
            bot.answerCallbackQuery(q.id, { text: \`Winner selected: \${winName}\` }).catch(() => {});

            const text =
                \`🏆 <b>GIVEAWAY ENDED!</b>\\n\\n\` +
                \`<blockquote>🎁 <b>Prize:</b> \${escapeHtml(gw.prize)}\\n\` +
                \`👑 <b>Winner:</b> <a href="tg://user?id=\${winId}">\${escapeHtml(winName)}</a> (<code>\${winId}</code>)\\n\` +
                \`👥 <b>Total Entries:</b> <code>\${list.length}</code></blockquote>\\n\\n\` +
                \`🎊 <b>Congratulations!</b>\\n<i>\${getFooter(bot)}</i>\`;

            activeGiveaways.delete(gid);
            return bot.editMessageText(text, {
                chat_id: q.message.chat.id,
                message_id: q.message.message_id,
                parse_mode: 'HTML'
            }).catch(() => {});
        }
    });
};
`
    },
    {
        id: 'fonts',
        name: 'Stylish Unicode Fonts Studio',
        category: 'Utility',
        icon: 'palette',
        commands: ['font', 'stylish'],
        author: 'SuperBotTG Official',
        verified: true,
        description: 'Convert any text into 8 stylish Unicode fonts (Bold, Script, Bubble, Monospace, Fraktur, Small Caps) for Telegram bios.',
        code: `const { escapeHtml, getFooter } = require('../core/cmdHelper');

const mapText = (str, upperBase, lowerBase, digitBase = null) =>
    [...str].map(ch => {
        const c = ch.charCodeAt(0);
        if (c >= 65 && c <= 90) return String.fromCodePoint(upperBase + (c - 65));
        if (c >= 97 && c <= 122) return String.fromCodePoint(lowerBase + (c - 97));
        if (digitBase && c >= 48 && c <= 57) return String.fromCodePoint(digitBase + (c - 48));
        return ch;
    }).join('');

const SMALL_CAPS = { a:'ᴀ',b:'ʙ',c:'ᴄ',d:'ᴅ',e:'ᴇ',f:'ꜰ',g:'ɢ',h:'ʜ',i:'ɪ',j:'ᴊ',k:'ᴋ',l:'ʟ',m:'ᴍ',n:'ɴ',o:'ᴏ',p:'ᴘ',q:'ǫ',r:'ʀ',s:'ꜱ',t:'ᴛ',u:'ᴜ',v:'ᴠ',w:'ᴡ',x:'x',y:'ʏ',z:'ᴢ' };

module.exports = (bot) => {
    bot.onText(/^\\/(font|stylish)(?:\\s+([\\s\\S]+))?$/i, (msg, match) => {
        const input = match[2] ? match[2].trim().slice(0, 80) : '';
        if (!input) {
            return bot.sendMessage(
                msg.chat.id,
                '🎨 <b>STYLISH FONTS STUDIO</b>\\n› <b>Usage:</b> <code>/font SuperBotTG</code>',
                { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
            );
        }

        const styles = [
            ['Bold Sans', mapText(input, 0x1D5D4, 0x1D5EE, 0x1D7EC)],
            ['Bold Italic', mapText(input, 0x1D468, 0x1D482)],
            ['Monospace', mapText(input, 0x1D670, 0x1D68A, 0x1D7F6)],
            ['Double Struck', mapText(input, 0x1D538, 0x1D552, 0x1D7D8)],
            ['Bubble', mapText(input, 0x24B6, 0x24D0)],
            ['Small Caps', [...input.toLowerCase()].map(c => SMALL_CAPS[c] || c).join('')],
            ['Fullwidth', [...input].map(c => { const n = c.charCodeAt(0); return n >= 33 && n <= 126 ? String.fromCodePoint(n + 0xFEE0) : c; }).join('')]
        ];

        const body = styles.map(([name, val]) => \`<b>\${name}:</b>\\n<code>\${escapeHtml(val)}</code>\`).join('\\n\\n');
        bot.sendMessage(
            msg.chat.id,
            \`🎨 <b>STYLISH FONTS</b> <i>(Tap to copy)</i>\\n\\n<blockquote>\${body}</blockquote>\\n\\n<i>\${getFooter(bot)}</i>\`,
            { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
        );
    });
};
`
    },
    {
        id: 'funpack',
        name: 'Group Fun & Icebreaker Pack',
        category: 'Fun',
        icon: 'zap',
        commands: ['truth', 'dare', '8ball', 'love'],
        author: 'SuperBotTG Official',
        verified: true,
        description: 'Boost group engagement with /truth, /dare, Magic /8ball predictions, and /love compatibility meter!',
        code: `const { escapeHtml } = require('../core/cmdHelper');

const TRUTHS = [
    'What is the funniest bug you ever shipped to production?',
    'Who in this group texts the fastest?',
    'What app do you spend the most hours on every day?',
    'Have you ever pretended your Wi-Fi dropped to leave a call?',
    'What is your most-used emoji right now?',
    'What is one secret talent nobody here knows about?'
];
const DARES = [
    'Send the 5th photo in your gallery (or describe it honestly!).',
    'Talk only in uppercase for your next 3 messages.',
    'Send a voice note saying "SuperBotTG is awesome!"',
    'Compliment the person who texted right before you.',
    'Share your current battery percentage right now.'
];
const BALL8 = [
    '🟢 Yes — 100% definitely!',
    '🟢 Signs point to yes.',
    '🟡 Ask again in 5 minutes.',
    '🟡 Unclear — focus and try again.',
    '🔴 Very doubtful.',
    '🔴 Don\\'t count on it.'
];

module.exports = (bot) => {
    bot.onText(/^\\/truth$/i, (msg) => {
        const q = TRUTHS[Math.floor(Math.random() * TRUTHS.length)];
        bot.sendMessage(msg.chat.id, \`🎯 <b>TRUTH</b>\\n<blockquote>\${q}</blockquote>\`, { parse_mode: 'HTML', reply_to_message_id: msg.message_id });
    });

    bot.onText(/^\\/dare$/i, (msg) => {
        const d = DARES[Math.floor(Math.random() * DARES.length)];
        bot.sendMessage(msg.chat.id, \`🔥 <b>DARE</b>\\n<blockquote>\${d}</blockquote>\`, { parse_mode: 'HTML', reply_to_message_id: msg.message_id });
    });

    bot.onText(/^\\/8ball(?:\\s+([\\s\\S]+))?$/i, (msg, match) => {
        const q = match[1] ? match[1].trim() : '';
        if (!q) return bot.sendMessage(msg.chat.id, '🎱 <b>Usage:</b> <code>/8ball Will I become rich?</code>', { parse_mode: 'HTML' });
        const ans = BALL8[Math.floor(Math.random() * BALL8.length)];
        bot.sendMessage(msg.chat.id, \`🎱 <b>MAGIC 8-BALL</b>\\n<blockquote><b>Q:</b> \${escapeHtml(q)}\\n<b>A:</b> \${ans}</blockquote>\`, { parse_mode: 'HTML', reply_to_message_id: msg.message_id });
    });

    bot.onText(/^\\/love(?:\\s+(.+))?$/i, (msg, match) => {
        const raw = match[1] ? match[1].trim() : '';
        const parts = raw.split(/\\s*(?:\\+|\\||&|and)\\s*/i).filter(Boolean);
        if (parts.length < 2) {
            return bot.sendMessage(msg.chat.id, '💘 <b>Usage:</b> <code>/love Alex + Sam</code>', { parse_mode: 'HTML' });
        }
        const seed = (parts[0] + parts[1]).toLowerCase().split('').reduce((a, c) => a + c.charCodeAt(0), 0);
        const pct = (seed * 17) % 101;
        const bar = '█'.repeat(Math.round(pct / 10)) + '░'.repeat(10 - Math.round(pct / 10));
        bot.sendMessage(
            msg.chat.id,
            \`💘 <b>COMPATIBILITY METER</b>\\n<blockquote>\${escapeHtml(parts[0])} ❤️ \${escapeHtml(parts[1])}\\n<code>[\${bar}] \${pct}%</code></blockquote>\`,
            { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
        );
    });
};
`
    },
    {
        id: 'worldtime',
        name: 'World Clock & Timezones',
        category: 'Utility',
        icon: 'globe',
        commands: ['time', 'clock'],
        author: 'SuperBotTG Official',
        verified: true,
        description: 'Instant live world clock across Dhaka, London, New York, Dubai, Riyadh, Tokyo, Singapore & UTC (100% offline).',
        code: `const { escapeHtml, getFooter } = require('../core/cmdHelper');

const ZONES = [
    ['🇧🇩 Dhaka', 'Asia/Dhaka'],
    ['🇸🇦 Riyadh', 'Asia/Riyadh'],
    ['🇦🇪 Dubai', 'Asia/Dubai'],
    ['🇬🇧 London', 'Europe/London'],
    ['🇺🇸 New York', 'America/New_York'],
    ['🇸🇬 Singapore', 'Asia/Singapore'],
    ['🇯🇵 Tokyo', 'Asia/Tokyo'],
    ['🌐 UTC', 'UTC']
];

module.exports = (bot) => {
    bot.onText(/^\\/(time|clock)$/i, (msg) => {
        const now = new Date();
        const rows = ZONES.map(([label, tz]) => {
            const str = now.toLocaleString('en-US', {
                timeZone: tz,
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
                hour12: true,
                month: 'short',
                day: '2-digit'
            });
            return \`<b>\${label}:</b> <code>\${escapeHtml(str)}</code>\`;
        }).join('\\n');

        bot.sendMessage(
            msg.chat.id,
            \`🕒 <b>LIVE WORLD CLOCK</b>\\n\\n<blockquote>\${rows}</blockquote>\\n\\n<i>\${getFooter(bot)}</i>\`,
            { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
        );
    });
};
`
    },
    {
        id: 'stickersearch',
        name: 'Telegram Sticker Pack Finder',
        category: 'Fun',
        icon: 'sparkles',
        commands: ['sticker', 'stickers'],
        author: 'SuperBotTG Official',
        verified: true,
        description: 'Search Telegram sticker packs via Combot (Siputzx API) with 1-tap Add Sticker Pack links & instant WebP sticker previews!',
        code: `const { http, escapeHtml, getFooter, safeEdit } = require('../core/cmdHelper');

const stickerCache = new Map();

module.exports = (bot) => {
    bot.onText(/^\\/(sticker|stickers)(?:@[a-zA-Z0-9_]+)?(?:\\s+([\\s\\S]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const query = match[2] ? match[2].trim() : '';
        if (!query) {
            return bot.sendMessage(
                chatId,
                '🎭 <b>TELEGRAM STICKER PACK FINDER</b>\\n› <b>Usage:</b> <code>/sticker &lt;keyword&gt;</code>\\n› <b>Example:</b> <code>/sticker cat</code>',
                { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
            );
        }

        const wait = await bot.sendMessage(chatId, \`🎭 <i>Searching Telegram sticker packs for <code>\${escapeHtml(query)}</code>...</i>\`, {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            const res = await http.get(\`https://api.siputzx.my.id/api/sticker/combot-search?q=\${encodeURIComponent(query)}\`, { timeout: 25000 });
            const packs = (res.data?.data?.results || []).slice(0, 6);
            if (!packs.length) throw new Error('No packs');

            const key = Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5);
            stickerCache.set(key, { packs, createdAt: Date.now() });
            if (stickerCache.size > 30) stickerCache.delete(stickerCache.keys().next().value);

            const rows = packs.map((p, i) =>
                \`<b>\${i + 1}. \${escapeHtml(p.title || p.id)}</b> — <code>\${p.total_stickers || '?'} stickers</code>\`
            ).join('\\n');

            const kb = packs.map((p, i) => [
                { text: \`➕ Add: \${(p.title || p.id).slice(0, 22)}\`, url: \`https://t.me/addstickers/\${p.id}\` },
                ...(p.sticker_urls?.length ? [{ text: '👀 Preview', callback_data: \`stk_pv_\${key}_\${i}\` }] : [])
            ]);

            const out =
                \`🎭 <b>STICKER PACKS: "\${escapeHtml(query)}"</b>\\n\\n\` +
                \`<blockquote>\${rows}</blockquote>\\n\\n\` +
                \`<i>Tap any pack to add directly to Telegram! • \${getFooter(bot)}</i>\`;
            await safeEdit(bot, chatId, wait.message_id, out, { reply_markup: { inline_keyboard: kb } });
        } catch {
            await safeEdit(bot, chatId, wait.message_id, \`❌ <b>No sticker packs found</b> for <code>\${escapeHtml(query)}</code>.\`);
        }
    });

    bot.on('callback_query', async (query) => {
        const data = query.data || '';
        if (!data.startsWith('stk_pv_') || !query.message) return;
        const parts = data.split('_');
        const entry = stickerCache.get(parts[2]);
        const idx = parseInt(parts[3], 10);
        const pack = entry?.packs?.[idx];
        const sampleUrl = pack?.sticker_urls?.[0];
        if (!sampleUrl) return bot.answerCallbackQuery(query.id, { text: 'Preview expired — search again!', show_alert: true }).catch(() => {});

        await bot.answerCallbackQuery(query.id, { text: 'Sending sample sticker...' }).catch(() => {});
        try {
            const img = await http.get(sampleUrl, { responseType: 'arraybuffer', timeout: 20000 });
            await bot.sendSticker(query.message.chat.id, Buffer.from(img.data), {}, { filename: 'preview.webp', contentType: 'image/webp' });
        } catch {
            bot.sendMessage(query.message.chat.id, \`🔗 <a href="https://t.me/addstickers/\${escapeHtml(pack.id)}">Open Sticker Pack</a>\`, { parse_mode: 'HTML' }).catch(() => {});
        }
    });
};
`
    },
    {
        id: 'bratmaker',
        name: 'Viral Brat Meme & Sticker Maker',
        category: 'Fun',
        icon: 'palette',
        commands: ['brat'],
        author: 'SuperBotTG Official',
        verified: true,
        description: 'Turn any text into the viral Brat meme PNG image or send as a Telegram Sticker in 1 tap via Siputzx Maker API!',
        code: `const { http, escapeHtml, getFooter, safeEdit, safeDelete } = require('../core/cmdHelper');

const bratCache = new Map();

module.exports = (bot) => {
    bot.onText(/^\\/brat(?:@[a-zA-Z0-9_]+)?(?:\\s+([\\s\\S]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const text = match[1] ? match[1].trim().slice(0, 120) : '';
        if (!text) {
            return bot.sendMessage(
                chatId,
                '🟢 <b>BRAT MEME &amp; STICKER MAKER</b>\\n› <b>Usage:</b> <code>/brat &lt;your text&gt;</code>\\n› <b>Example:</b> <code>/brat SuperBotTG is fire</code>',
                { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
            );
        }

        const wait = await bot.sendMessage(chatId, '🟢 <i>Generating Brat image...</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            const res = await http.get(\`https://api.siputzx.my.id/api/m/brat?text=\${encodeURIComponent(text)}\`, {
                responseType: 'arraybuffer',
                timeout: 25000
            });
            const buf = Buffer.from(res.data);
            if (buf.length < 500) throw new Error('Empty image');

            const key = Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5);
            bratCache.set(key, { buf, createdAt: Date.now() });
            if (bratCache.size > 25) bratCache.delete(bratCache.keys().next().value);

            await bot.sendPhoto(chatId, buf, {
                caption: \`🟢 <b>BRAT GENERATOR</b>\\n<i>\${getFooter(bot)}</i>\`,
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id,
                reply_markup: { inline_keyboard: [[{ text: '🎭 Send as Sticker', callback_data: \`brt_stk_\${key}\` }]] }
            }, { filename: 'brat.png', contentType: 'image/png' });
            safeDelete(bot, chatId, wait.message_id);
        } catch {
            safeEdit(bot, chatId, wait.message_id, '❌ <b>Brat generator temporarily busy.</b> Try again in a few seconds.');
        }
    });

    bot.on('callback_query', async (query) => {
        const data = query.data || '';
        if (!data.startsWith('brt_stk_') || !query.message) return;
        const entry = bratCache.get(data.slice(8));
        if (!entry) return bot.answerCallbackQuery(query.id, { text: 'Expired — run /brat again!', show_alert: true }).catch(() => {});
        await bot.answerCallbackQuery(query.id, { text: 'Sending sticker...' }).catch(() => {});
        await bot.sendSticker(query.message.chat.id, entry.buf, {}, { filename: 'brat.png', contentType: 'image/png' }).catch(() => {});
    });
};
`
    },
    {
        id: 'socialcards',
        name: 'Fake Tweet & Spotify Card Studio',
        category: 'Fun',
        icon: 'layers',
        commands: ['tweet', 'spocard'],
        author: 'SuperBotTG Official',
        verified: true,
        description: 'Generate realistic Verified Tweet Cards (/tweet) and HD Spotify Now-Playing Cards (/spocard) via Siputzx Canvas Studio!',
        code: `const { http, escapeHtml, getFooter, safeEdit, safeDelete } = require('../core/cmdHelper');

const DEFAULT_AVATAR = 'https://avatars.githubusercontent.com/u/210572817?v=4';

module.exports = (bot) => {
    // /tweet Name | @handle | Your tweet text
    bot.onText(/^\\/tweet(?:@[a-zA-Z0-9_]+)?(?:\\s+([\\s\\S]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const raw = match[1] ? match[1].trim() : '';
        if (!raw) {
            return bot.sendMessage(
                chatId,
                '🐦 <b>FAKE TWEET CARD STUDIO</b>\\n' +
                '› <b>Quick:</b> <code>/tweet SuperBotTG is awesome!</code>\\n' +
                '› <b>Custom:</b> <code>/tweet Name | username | Tweet message | light</code>',
                { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
            );
        }

        const parts = raw.split('|').map(s => s.trim()).filter(Boolean);
        let displayName = msg.from?.first_name || 'SuperBot User';
        let username = (msg.from?.username || 'superbottg').replace(/^@/, '');
        let comment = raw;
        let theme = 'dark';

        if (parts.length >= 3) {
            displayName = parts[0];
            username = parts[1].replace(/^@/, '');
            comment = parts[2];
            if (parts[3] && /light|dim|dark/i.test(parts[3])) theme = parts[3].toLowerCase();
        } else if (parts.length === 2) {
            displayName = parts[0];
            username = parts[0].toLowerCase().replace(/[^a-z0-9_]/g, '') || 'user';
            comment = parts[1];
        }

        const wait = await bot.sendMessage(chatId, '🐦 <i>Rendering Tweet card...</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            const url = \`https://api.siputzx.my.id/api/canvas/tweet?displayName=\${encodeURIComponent(displayName)}&username=\${encodeURIComponent(username)}&comment=\${encodeURIComponent(comment.slice(0, 240))}&avatar=\${encodeURIComponent(DEFAULT_AVATAR)}&verified=true&theme=\${encodeURIComponent(theme)}\`;
            const res = await http.get(url, { responseType: 'arraybuffer', timeout: 25000 });
            const buf = Buffer.from(res.data);
            if (buf.length < 1000) throw new Error('Render failed');

            await bot.sendPhoto(chatId, buf, {
                caption: \`🐦 <b>TWEET CARD</b> · <code>@\${escapeHtml(username)}</code>\\n<i>\${getFooter(bot)}</i>\`,
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            }, { filename: 'tweet.png', contentType: 'image/png' });
            safeDelete(bot, chatId, wait.message_id);
        } catch {
            safeEdit(bot, chatId, wait.message_id, '❌ <b>Could not generate Tweet card right now.</b>');
        }
    });

    // /spocard Song Title | Artist | Album
    bot.onText(/^\\/spocard(?:@[a-zA-Z0-9_]+)?(?:\\s+([\\s\\S]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const raw = match[1] ? match[1].trim() : '';
        if (!raw) {
            return bot.sendMessage(
                chatId,
                '🎵 <b>SPOTIFY NOW-PLAYING CARD</b>\\n' +
                '› <b>Usage:</b> <code>/spocard Song Name | Artist | Album</code>\\n' +
                '› <b>Example:</b> <code>/spocard Starboy | The Weeknd | Starboy</code>',
                { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
            );
        }

        const parts = raw.split('|').map(s => s.trim()).filter(Boolean);
        const title = parts[0] || 'Untitled';
        const artist = parts[1] || (msg.from?.first_name || 'Artist');
        const album = parts[2] || title;

        const wait = await bot.sendMessage(chatId, '🎵 <i>Rendering Spotify card...</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            const url = \`https://api.siputzx.my.id/api/canvas/spotify?title=\${encodeURIComponent(title)}&artist=\${encodeURIComponent(artist)}&album=\${encodeURIComponent(album)}&start=45000&end=210000&image=\${encodeURIComponent(DEFAULT_AVATAR)}\`;
            const res = await http.get(url, { responseType: 'arraybuffer', timeout: 25000 });
            const buf = Buffer.from(res.data);
            if (buf.length < 1000) throw new Error('Render failed');

            await bot.sendPhoto(chatId, buf, {
                caption: \`🎵 <b>\${escapeHtml(title)}</b> — \${escapeHtml(artist)}\\n<i>\${getFooter(bot)}</i>\`,
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            }, { filename: 'spotify_card.png', contentType: 'image/png' });
            safeDelete(bot, chatId, wait.message_id);
        } catch {
            safeEdit(bot, chatId, wait.message_id, '❌ <b>Could not generate Spotify card right now.</b>');
        }
    });
};
`
    },
    {
        id: 'quizarcade',
        name: 'Flag, Logo & Math Quiz Arcade',
        category: 'Group',
        icon: 'zap',
        commands: ['flagquiz', 'logoquiz', 'mathquiz'],
        author: 'SuperBotTG Official',
        verified: true,
        description: 'Boost group activity with interactive Flag Guess (/flagquiz), Brand Logo Quiz (/logoquiz) & Speed Math Challenge (/mathquiz) via Siputzx Games API!',
        code: `const { http, escapeHtml, getFooter, safeEdit, safeDelete } = require('../core/cmdHelper');

const activeQuiz = new Map(); // chatId -> { type, answer, question, startedAt }

async function launchQuiz(bot, chatId, type, replyToId = null) {
    const wait = await bot.sendMessage(chatId, '🎮 <i>Loading quiz round...</i>', {
        parse_mode: 'HTML',
        reply_to_message_id: replyToId || undefined
    });

    try {
        if (type === 'math') {
            const res = await http.get('https://api.siputzx.my.id/api/games/maths?level=medium', { timeout: 20000 });
            const d = res.data?.data;
            if (!d?.str || d.result === undefined) throw new Error('No math data');
            activeQuiz.set(chatId, { type: 'math', answer: String(d.result).trim(), startedAt: Date.now() });
            const kb = { inline_keyboard: [[{ text: '💡 Reveal Answer', callback_data: 'qz_reveal' }, { text: '⏭ Next Math', callback_data: 'qz_next_math' }]] };
            return safeEdit(bot, chatId, wait.message_id,
                \`🧮 <b>SPEED MATH QUIZ</b>\\n\\n<blockquote>❓ Solve: <code>\${escapeHtml(d.str)} = ?</code></blockquote>\\n\\n💬 <i>Type the number directly in chat to win!</i>\\n<i>\${getFooter(bot)}</i>\`,
                { reply_markup: kb }
            );
        }

        if (type === 'flag') {
            const res = await http.get('https://api.siputzx.my.id/api/games/tebakbendera', { timeout: 20000 });
            const d = res.data?.data;
            if (!d?.img || !d?.name) throw new Error('No flag data');
            activeQuiz.set(chatId, { type: 'flag', answer: String(d.name).trim(), startedAt: Date.now() });
            const img = await http.get(d.img, { responseType: 'arraybuffer', timeout: 20000 });
            const kb = { inline_keyboard: [[{ text: '💡 Reveal Answer', callback_data: 'qz_reveal' }, { text: '⏭ Next Flag', callback_data: 'qz_next_flag' }]] };
            await bot.sendPhoto(chatId, Buffer.from(img.data), {
                caption: \`🏳️ <b>GUESS THE FLAG!</b>\\n\\n💬 <i>Type the country/state name in chat to score!</i>\\n<i>\${getFooter(bot)}</i>\`,
                parse_mode: 'HTML',
                reply_to_message_id: replyToId || undefined,
                reply_markup: kb
            }, { filename: 'flag.png', contentType: 'image/png' });
            return safeDelete(bot, chatId, wait.message_id);
        }

        // logo
        const res = await http.get('https://api.siputzx.my.id/api/games/tebaklogo', { timeout: 20000 });
        const d = res.data?.data?.data || res.data?.data;
        if (!d?.image || !d?.jawaban) throw new Error('No logo data');
        activeQuiz.set(chatId, { type: 'logo', answer: String(d.jawaban).trim(), startedAt: Date.now() });
        const img = await http.get(d.image, { responseType: 'arraybuffer', timeout: 20000 });
        const kb = { inline_keyboard: [[{ text: '💡 Reveal Answer', callback_data: 'qz_reveal' }, { text: '⏭ Next Logo', callback_data: 'qz_next_logo' }]] };
        await bot.sendPhoto(chatId, Buffer.from(img.data), {
            caption: \`🎯 <b>GUESS THE BRAND LOGO!</b>\\n\\n💬 <i>Type the brand name in chat to win!</i>\\n<i>\${getFooter(bot)}</i>\`,
            parse_mode: 'HTML',
            reply_to_message_id: replyToId || undefined,
            reply_markup: kb
        }, { filename: 'logo.png', contentType: 'image/png' });
        return safeDelete(bot, chatId, wait.message_id);
    } catch {
        safeEdit(bot, chatId, wait.message_id, '❌ <b>Quiz server temporarily busy.</b> Try again in a moment!');
    }
}

module.exports = (bot) => {
    bot.onText(/^\\/(flagquiz|logoquiz|mathquiz)(?:@[a-zA-Z0-9_]+)?$/i, async (msg, match) => {
        const cmd = match[1].toLowerCase();
        const type = cmd === 'flagquiz' ? 'flag' : cmd === 'logoquiz' ? 'logo' : 'math';
        await launchQuiz(bot, msg.chat.id, type, msg.message_id);
    });

    bot.on('message', (msg) => {
        if (!msg.text || msg.text.startsWith('/')) return;
        const q = activeQuiz.get(msg.chat.id);
        if (!q) return;
        if (Date.now() - q.startedAt > 5 * 60 * 1000) {
            activeQuiz.delete(msg.chat.id);
            return;
        }
        const guess = msg.text.trim().toLowerCase();
        const ans = q.answer.toLowerCase();
        if (guess === ans) {
            const elapsed = ((Date.now() - q.startedAt) / 1000).toFixed(1);
            const nextType = q.type;
            activeQuiz.delete(msg.chat.id);
            const winner = escapeHtml(msg.from?.first_name || 'Player');
            bot.sendMessage(
                msg.chat.id,
                \`🏆 <b>CORRECT!</b> \${winner} solved it in <code>\${elapsed}s</code>!\\n✅ Answer: <b>\${escapeHtml(q.answer)}</b>\`,
                {
                    parse_mode: 'HTML',
                    reply_to_message_id: msg.message_id,
                    reply_markup: { inline_keyboard: [[{ text: '🎮 Play Next Round', callback_data: \`qz_next_\${nextType}\` }]] }
                }
            ).catch(() => {});
        }
    });

    bot.on('callback_query', async (query) => {
        const data = query.data || '';
        if (!data.startsWith('qz_') || !query.message) return;
        const chatId = query.message.chat.id;

        if (data === 'qz_reveal') {
            const q = activeQuiz.get(chatId);
            if (!q) return bot.answerCallbackQuery(query.id, { text: 'No active quiz round!', show_alert: true }).catch(() => {});
            const ans = q.answer;
            const t = q.type;
            activeQuiz.delete(chatId);
            await bot.answerCallbackQuery(query.id, { text: \`Answer: \${ans}\`, show_alert: true }).catch(() => {});
            return bot.sendMessage(chatId, \`💡 <b>Answer Revealed:</b> <code>\${escapeHtml(ans)}</code>\`, {
                parse_mode: 'HTML',
                reply_markup: { inline_keyboard: [[{ text: '🎮 Next Round', callback_data: \`qz_next_\${t}\` }]] }
            }).catch(() => {});
        }

        if (data.startsWith('qz_next_')) {
            const type = data.slice(8);
            await bot.answerCallbackQuery(query.id).catch(() => {});
            return launchQuiz(bot, chatId, type);
        }
    });
};
`
    }
];

function getCatalogForBot(botId, account) {
    const db = readMarketDb();
    const botSummary = botId ? botManager.getBotSummary(botId) : null;
    const disabled = new Set(botSummary?.settings?.disabledCommands || []);
    const customTriggers = new Set(
        (botId ? storage.getCustomCommands(botId) : []).map(c => String(c.trigger || '').toLowerCase())
    );

    const official = OFFICIAL_PLUGINS.map(p => {
        const fileExists = fs.existsSync(path.join(COMMANDS_DIR, `${p.id}.js`));
        const enabledOnBot = fileExists && p.commands.some(c => !disabled.has(c));
        return {
            id: p.id,
            type: 'official',
            name: p.name,
            category: p.category,
            icon: p.icon,
            commands: p.commands,
            author: p.author,
            verified: true,
            description: p.description,
            fileInstalled: fileExists,
            installedOnBot: enabledOnBot,
            installs: db.installCounts[p.id] || 0
        };
    });

    const community = db.communityPacks.map(p => {
        const triggers = (p.commands || []).map(c => String(c.trigger || '').toLowerCase());
        const installedOnBot = triggers.length > 0 && triggers.every(t => customTriggers.has(t));
        return {
            ...p,
            type: 'community',
            installedOnBot,
            canDelete: account && (account.role === 'superadmin' || account.id === p.ownerAccountId)
        };
    });

    // Enrich Community Bot Directory with live status
    const allBots = botManager.getAllBotsSummary();
    const botMap = new Map(allBots.map(b => [b.id, b]));
    const botsDirectory = db.listedBots
        .map(entry => {
            const live = botMap.get(entry.botId);
            if (!live) return null;
            return {
                ...entry,
                botUsername: live.botUsername,
                status: live.status,
                totalCommands: live.stats.totalCommands,
                usersCount: live.stats.users,
                canRemove: account && (account.role === 'superadmin' || account.id === entry.ownerAccountId)
            };
        })
        .filter(Boolean)
        .sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));

    const visibleRequests = account
        ? (account.role === 'superadmin'
            ? db.commandRequests
            : db.commandRequests.filter(r => r.requesterAccountId === account.id))
        : [];
    const pendingRequestsCount = visibleRequests.filter(r => r.status === 'pending').length;

    return {
        official,
        community,
        botsDirectory,
        requests: visibleRequests,
        pendingRequestsCount
    };
}

function installOfficialPlugin(pluginId, botId) {
    const plugin = OFFICIAL_PLUGINS.find(p => p.id === pluginId);
    if (!plugin) return { ok: false, error: 'Plugin not found in catalog.' };

    const filePath = path.join(COMMANDS_DIR, `${plugin.id}.js`);
    let hotResult = { ok: true };

    if (!fs.existsSync(filePath)) {
        fs.writeFileSync(filePath, plugin.code, 'utf8');
        hotResult = botManager.hotReloadModule(plugin.id, 'MARKET');
        if (!hotResult.ok) {
            return { ok: false, error: `Plugin failed to load: ${hotResult.error?.message || 'Unknown error'}` };
        }
    }

    // Ensure commands are enabled on the target bot
    if (botId) {
        const settings = storage.getBotSettings(botId);
        const disabled = new Set(settings.disabledCommands || []);
        plugin.commands.forEach(c => disabled.delete(c));
        storage.saveBotSettings(botId, { disabledCommands: [...disabled] });
    }

    const db = readMarketDb();
    db.installCounts[plugin.id] = (db.installCounts[plugin.id] || 0) + 1;
    saveMarketDb(db);

    return {
        ok: true,
        pluginId: plugin.id,
        commands: plugin.commands,
        message: `${plugin.name} installed & live immediately!`
    };
}

function uninstallOfficialPlugin(pluginId, botId, removeFromDisk = false) {
    const plugin = OFFICIAL_PLUGINS.find(p => p.id === pluginId);
    if (!plugin) return { ok: false, error: 'Plugin not found.' };

    if (removeFromDisk) {
        const filePath = path.join(COMMANDS_DIR, `${plugin.id}.js`);
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
        botManager.hotReloadModule(plugin.id, 'MARKET');
        return { ok: true, message: `${plugin.name} module removed from server.` };
    }

    if (botId) {
        const settings = storage.getBotSettings(botId);
        const disabled = new Set(settings.disabledCommands || []);
        plugin.commands.forEach(c => disabled.add(c));
        storage.saveBotSettings(botId, { disabledCommands: [...disabled] });
    }
    return { ok: true, message: `${plugin.name} disabled on this bot.` };
}

function publishCommunityPack(account, { name, category, description, trigger, response, mediaUrl, buttonText, buttonUrl }) {
    const cleanName = String(name || '').trim().slice(0, 50);
    const cleanTrigger = String(trigger || '').replace(/^\//, '').trim().toLowerCase();
    const cleanDesc = String(description || '').trim().slice(0, 140);
    const cleanResp = String(response || '').trim().slice(0, 3000);

    if (cleanName.length < 3) return { ok: false, error: 'Pack name must be at least 3 characters.' };
    if (!/^[a-z0-9_]{2,24}$/.test(cleanTrigger)) {
        return { ok: false, error: 'Command trigger must be 2–24 chars (a-z, 0-9, _).' };
    }
    if (!cleanResp) return { ok: false, error: 'Please enter a command response message.' };

    const buttons = [];
    if (buttonText && buttonUrl && /^https?:\/\//i.test(buttonUrl.trim())) {
        buttons.push({ text: String(buttonText).trim().slice(0, 40), url: buttonUrl.trim() });
    }

    const db = readMarketDb();
    const pack = {
        id: 'pack_' + crypto.randomBytes(5).toString('hex'),
        name: cleanName,
        category: String(category || 'Utility').trim().slice(0, 24),
        description: cleanDesc || `Custom /${cleanTrigger} command template`,
        author: account.displayName || account.username,
        ownerAccountId: account.id,
        commands: [
            {
                trigger: cleanTrigger,
                description: cleanDesc || cleanName,
                response: cleanResp,
                mediaUrl: mediaUrl && /^https?:\/\//i.test(mediaUrl.trim()) ? mediaUrl.trim() : '',
                buttons,
                enabled: true
            }
        ],
        installs: 0,
        createdAt: new Date().toISOString()
    };

    db.communityPacks.unshift(pack);
    saveMarketDb(db);
    return { ok: true, pack };
}

function installCommunityPack(packId, botId) {
    const db = readMarketDb();
    const pack = db.communityPacks.find(p => p.id === packId);
    if (!pack) return { ok: false, error: 'Community pack not found.' };

    const existing = storage.getCustomCommands(botId);
    let updated = [...existing];
    for (const cmd of pack.commands || []) {
        const trig = String(cmd.trigger || '').toLowerCase();
        if (!trig) continue;
        updated = updated.filter(c => c.trigger !== trig);
        updated.push({
            ...cmd,
            trigger: trig,
            updatedAt: new Date().toISOString()
        });
    }
    storage.saveCustomCommands(botId, updated);
    pack.installs = (pack.installs || 0) + 1;
    saveMarketDb(db);

    return { ok: true, message: `Installed "${pack.name}" into your bot!` };
}

function deleteCommunityPack(packId, account) {
    const db = readMarketDb();
    const pack = db.communityPacks.find(p => p.id === packId);
    if (!pack) return { ok: false, error: 'Pack not found.' };
    if (account.role !== 'superadmin' && pack.ownerAccountId !== account.id) {
        return { ok: false, error: 'You can only delete your own published packs.' };
    }
    db.communityPacks = db.communityPacks.filter(p => p.id !== packId);
    saveMarketDb(db);
    return { ok: true };
}

// --- Community Bot Directory (Anyone can showcase their hosted bot!) ---
function listBotInDirectory(account, { botId, category, tagline }) {
    const bot = botManager.getBotSummary(botId);
    if (!bot) return { ok: false, error: 'Bot not found.' };
    if (account.role !== 'superadmin' && bot.ownerAccountId !== account.id) {
        return { ok: false, error: 'You can only list your own bot.' };
    }
    if (!bot.botUsername || bot.botUsername === 'pending') {
        return { ok: false, error: 'Start your bot first so Telegram verifies its @username.' };
    }

    const cleanTagline = String(tagline || '').trim().slice(0, 140);
    if (cleanTagline.length < 6) {
        return { ok: false, error: 'Please write a short tagline (at least 6 characters).' };
    }

    const db = readMarketDb();
    const existing = db.listedBots.find(b => b.botId === botId);
    const entry = {
        botId,
        botUsername: bot.botUsername,
        displayName: bot.settings?.botName || bot.botFirstName || `@${bot.botUsername}`,
        category: String(category || 'All-in-One').trim().slice(0, 24),
        tagline: cleanTagline,
        ownerAccountId: account.id,
        ownerUsername: account.displayName || account.username,
        featured: existing ? Boolean(existing.featured) : (account.role === 'superadmin'),
        listedAt: new Date().toISOString()
    };

    db.listedBots = db.listedBots.filter(b => b.botId !== botId);
    db.listedBots.unshift(entry);
    saveMarketDb(db);
    return { ok: true, entry };
}

function removeBotFromDirectory(botId, account) {
    const db = readMarketDb();
    const entry = db.listedBots.find(b => b.botId === botId);
    if (!entry) return { ok: false, error: 'Bot listing not found.' };
    if (account.role !== 'superadmin' && entry.ownerAccountId !== account.id) {
        return { ok: false, error: 'Permission denied.' };
    }
    db.listedBots = db.listedBots.filter(b => b.botId !== botId);
    saveMarketDb(db);
    return { ok: true };
}

function toggleFeaturedBot(botId) {
    const db = readMarketDb();
    const entry = db.listedBots.find(b => b.botId === botId);
    if (!entry) return { ok: false, error: 'Bot listing not found.' };
    entry.featured = !entry.featured;
    saveMarketDb(db);
    return { ok: true, featured: entry.featured };
}

// ==========================================
// 💻 WEB CODE STUDIO (SUPERADMIN ONLY)
// ==========================================
function listStudioFiles() {
    if (!fs.existsSync(COMMANDS_DIR)) return [];
    const diagMap = new Map(botManager.getCommandDiagnostics().map(d => [d.file, d]));
    const mainRt = botManager.getRuntime('main');
    const regMap = mainRt?.bot?.moduleRegistry instanceof Map ? mainRt.bot.moduleRegistry : new Map();

    return fs.readdirSync(COMMANDS_DIR)
        .filter(f => f.endsWith('.js') && !f.startsWith('.'))
        .sort((a, b) => a.localeCompare(b))
        .map(file => {
            const modName = file.slice(0, -3);
            const st = fs.statSync(path.join(COMMANDS_DIR, file));
            const diag = diagMap.get(`commands/${file}`) || null;
            const modInfo = regMap.get(modName);
            return {
                name: modName,
                file,
                size: st.size,
                updatedAt: st.mtime.toISOString(),
                commands: modInfo ? [...(modInfo.commands || [])] : [],
                protected: PROTECTED_MODULES.has(modName),
                status: diag ? 'error' : (file.startsWith('_') ? 'disabled' : 'ok'),
                error: diag ? `${diag.kind}: ${diag.message}${diag.line ? ` (line ${diag.line})` : ''}` : null
            };
        });
}

function readStudioFile(modName) {
    const clean = String(modName || '').replace(/\.js$/, '').trim();
    if (!/^[a-zA-Z0-9_-]{1,40}$/.test(clean)) return { ok: false, error: 'Invalid filename.' };
    const full = path.join(COMMANDS_DIR, `${clean}.js`);
    if (!fs.existsSync(full)) return { ok: false, error: 'Command file not found.' };
    return { ok: true, name: clean, file: `${clean}.js`, code: fs.readFileSync(full, 'utf8') };
}

function saveStudioFile(modName, code) {
    const clean = String(modName || '').replace(/\.js$/, '').trim();
    if (!/^[a-zA-Z0-9_-]{2,32}$/.test(clean)) {
        return { ok: false, error: 'Filename must be 2–32 chars (letters, numbers, _ or - only).' };
    }
    if (typeof code !== 'string' || !code.trim()) {
        return { ok: false, error: 'Code cannot be empty.' };
    }

    const full = path.join(COMMANDS_DIR, `${clean}.js`);
    fs.writeFileSync(full, code, 'utf8');

    // Trigger instant live validation + hot-reload across running bots!
    const res = botManager.hotReloadModule(clean, 'STUDIO');
    if (!res.ok) {
        const e = res.error || {};
        return {
            ok: false,
            saved: true,
            error: `${e.kind || 'CodeError'}: ${e.message || 'Failed to load'}${e.line ? ` (Line ${e.line})` : ''}`,
            hint: e.hint || ''
        };
    }

    return {
        ok: true,
        name: clean,
        file: `${clean}.js`,
        commands: res.commands || [],
        affectedBots: res.affectedBots || 0,
        message: `Saved commands/${clean}.js & hot-loaded live across ${res.affectedBots} bot(s)!`
    };
}

function deleteStudioFile(modName) {
    const clean = String(modName || '').replace(/\.js$/, '').trim();
    if (!/^[a-zA-Z0-9_-]{1,40}$/.test(clean)) return { ok: false, error: 'Invalid filename.' };
    if (PROTECTED_MODULES.has(clean)) {
        return { ok: false, error: `Cannot delete core system module "${clean}.js".` };
    }
    const full = path.join(COMMANDS_DIR, `${clean}.js`);
    if (!fs.existsSync(full)) return { ok: false, error: 'File not found.' };

    fs.unlinkSync(full);
    botManager.hotReloadModule(clean, 'STUDIO');
    return { ok: true, message: `Deleted commands/${clean}.js and unloaded live.` };
}

// ==========================================
// 📩 CUSTOM COMMAND REQUESTS (DIRECT TO ADMIN TELEGRAM ID + WEB INBOX)
// ==========================================
async function sendTelegramAlert(chatId, html, replyMarkup = null) {
    const targetId = Number(chatId);
    if (!targetId || Number.isNaN(targetId)) return { ok: false, reason: 'Invalid chatId' };

    const opts = {
        parse_mode: 'HTML',
        disable_web_page_preview: true
    };
    if (replyMarkup) opts.reply_markup = replyMarkup;

    // 1. Prefer live Main Bot instance
    try {
        const mainRt = botManager.getRuntime('main');
        if (mainRt && mainRt.bot && typeof mainRt.bot.sendMessage === 'function') {
            await mainRt.bot.sendMessage(targetId, html, opts);
            return { ok: true, via: 'mainBot' };
        }
    } catch (err) {
        console.warn(`\x1b[33m[CMD-REQ]\x1b[0m Main Bot sendMessage fallback: ${err.message}`);
    }

    // 2. Direct Telegram API fallback using BOT_TOKEN (works even if polling is paused)
    if (config.botToken) {
        try {
            const payload = {
                chat_id: targetId,
                text: html,
                parse_mode: 'HTML',
                disable_web_page_preview: true
            };
            if (replyMarkup) payload.reply_markup = replyMarkup;
            const res = await http.post(`https://api.telegram.org/bot${config.botToken}/sendMessage`, payload, { timeout: 15000 });
            if (res.data?.ok) return { ok: true, via: 'directApi' };
        } catch (err) {
            return { ok: false, reason: err.message };
        }
    }
    return { ok: false, reason: 'Main bot not running' };
}

function buildPublicDashButton(dashboardUrl, label = 'Open Web Dashboard') {
    if (!dashboardUrl || !/^https?:\/\//i.test(dashboardUrl)) return null;
    // Telegram rejects localhost / private IPs in inline URL buttons
    if (/localhost|127\.0\.0\.1|0\.0\.0\.0|192\.168\.|10\./i.test(dashboardUrl)) return null;
    return {
        inline_keyboard: [[{ text: `🌐 ${label}`, url: dashboardUrl }]]
    };
}

function listCommandRequests(account) {
    const db = readMarketDb();
    const list = account.role === 'superadmin'
        ? db.commandRequests
        : db.commandRequests.filter(r => r.requesterAccountId === account.id);
    const pendingCount = list.filter(r => r.status === 'pending').length;
    return { ok: true, requests: list, pendingCount };
}

async function submitCommandRequest(account, payload = {}, meta = {}) {
    const now = Date.now();
    if (account.role !== 'superadmin') {
        const last = requestCooldowns.get(account.id) || 0;
        if (now - last < 60000) {
            const waitSec = Math.ceil((60000 - (now - last)) / 1000);
            return { ok: false, error: `Please wait ${waitSec}s before sending another command request.` };
        }
    }

    const title = String(payload.title || '').trim().slice(0, 80);
    const rawCmd = String(payload.commandName || '').replace(/^\//, '').trim().toLowerCase();
    const commandName = rawCmd.replace(/[^a-z0-9_]/g, '').slice(0, 24);
    const category = String(payload.category || 'Utility').trim().slice(0, 30);
    const description = String(payload.description || '').trim().slice(0, 1500);
    const contactTelegram = String(payload.contactTelegram || '').trim().slice(0, 64);
    const refRaw = String(payload.referenceUrl || '').trim();
    const referenceUrl = /^https?:\/\//i.test(refRaw) ? refRaw.slice(0, 300) : '';
    const botId = String(payload.botId || '').trim();

    if (title.length < 3) {
        return { ok: false, error: 'Please enter a short request title (at least 3 characters).' };
    }
    if (description.length < 10) {
        return { ok: false, error: 'Please describe what you want the command to do (at least 10 characters).' };
    }

    // Resolve requester's bot & Telegram UID (so Admin knows who sent it & can ping back)
    let targetBotUsername = '';
    let requesterTelegramUid = null;

    if (botId) {
        const summary = botManager.getBotSummary(botId);
        if (summary && (account.role === 'superadmin' || summary.ownerAccountId === account.id)) {
            targetBotUsername = summary.botUsername || '';
            if (summary.ownerTelegramId) requesterTelegramUid = Number(summary.ownerTelegramId);
        }
    }
    if (!requesterTelegramUid) {
        const userBots = botManager.getBotsForAccount(account.id) || [];
        const withUid = userBots.find(b => b.ownerTelegramId);
        if (withUid) requesterTelegramUid = Number(withUid.ownerTelegramId);
    }
    if (!requesterTelegramUid && /^\d{5,15}$/.test(contactTelegram)) {
        requesterTelegramUid = Number(contactTelegram);
    }

    const reqId = 'REQ-' + crypto.randomBytes(3).toString('hex').toUpperCase();
    const record = {
        id: reqId,
        title,
        commandName: commandName || 'custom',
        category,
        description,
        referenceUrl,
        contactTelegram,
        targetBotId: botId || '',
        targetBotUsername,
        requesterAccountId: account.id,
        requesterUsername: account.displayName || account.username,
        requesterTelegramUid: requesterTelegramUid || null,
        status: 'pending',
        adminNote: '',
        notifiedAdminTelegram: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
    };

    // Instant Telegram DM to Superadmin OWNER_ID!
    const adminUid = Number(config.ownerId);
    if (adminUid && !meta.skipTelegram) {
        const contactParts = [];
        if (contactTelegram) contactParts.push(escapeHtml(contactTelegram));
        if (requesterTelegramUid && String(requesterTelegramUid) !== contactTelegram) {
            contactParts.push(`UID: <code>${requesterTelegramUid}</code>`);
        }
        const contactLine = contactParts.length ? contactParts.join(' · ') : 'Not provided';
        const botLine = targetBotUsername ? `@${escapeHtml(targetBotUsername)}` : 'Not specified';

        const alertHtml =
            `📩 <b>NEW CUSTOM COMMAND REQUEST</b>  <code>#${reqId}</code>\n\n` +
            `<blockquote>⚡ <b>Title:</b> ${escapeHtml(title)}\n` +
            `🔧 <b>Command:</b> <code>/${escapeHtml(record.commandName)}</code>  ·  <b>Category:</b> ${escapeHtml(category)}\n` +
            `👤 <b>Requester:</b> ${escapeHtml(record.requesterUsername)} (${contactLine})\n` +
            `🤖 <b>Bot:</b> ${botLine}` +
            (referenceUrl ? `\n🔗 <b>Ref:</b> ${escapeHtml(referenceUrl)}` : '') +
            `</blockquote>\n\n` +
            `📝 <b>Requirement Details:</b>\n` +
            `<i>${escapeHtml(description)}</i>\n\n` +
            `🛠️ <i>Review, reply, or code it live in Web Dashboard → Admin Panel / Marketplace → Requests.</i>`;

        const markup = buildPublicDashButton(meta.dashboardUrl, 'Open Admin Requests');
        const sent = await sendTelegramAlert(adminUid, alertHtml, markup);
        record.notifiedAdminTelegram = Boolean(sent.ok);
    }

    const db = readMarketDb();
    db.commandRequests.unshift(record);
    saveMarketDb(db);
    requestCooldowns.set(account.id, now);

    console.log(
        `\x1b[36m[CMD-REQ]\x1b[0m New request #${reqId} (/${record.commandName}) from ${record.requesterUsername}` +
        (record.notifiedAdminTelegram ? ` \x1b[32m→ Admin TG UID ${adminUid} notified!\x1b[0m` : ' (saved to Admin Inbox)')
    );

    return {
        ok: true,
        request: record,
        message: record.notifiedAdminTelegram
            ? `Request #${reqId} sent directly to Admin Telegram & Dashboard!`
            : `Request #${reqId} submitted to Admin Inbox!`
    };
}

async function updateCommandRequest(reqId, payload = {}, meta = {}) {
    const db = readMarketDb();
    const record = db.commandRequests.find(r => r.id === reqId);
    if (!record) return { ok: false, error: 'Command request not found.' };

    const status = String(payload.status || record.status).trim().toLowerCase();
    if (!VALID_REQ_STATUSES.has(status)) {
        return { ok: false, error: 'Invalid status. Use pending, in_progress, completed, or rejected.' };
    }

    const adminNote = payload.adminNote !== undefined
        ? String(payload.adminNote || '').trim().slice(0, 600)
        : record.adminNote;

    record.status = status;
    record.adminNote = adminNote;
    record.updatedAt = new Date().toISOString();
    saveMarketDb(db);

    // Best-effort Telegram status update back to requester if we have their numeric UID (and they aren't the admin testing)
    let notifiedUser = false;
    if (record.requesterTelegramUid && !meta.skipTelegram) {
        const badgeMap = {
            pending: '🕒 PENDING',
            in_progress: '⚙️ IN PROGRESS',
            completed: '✅ COMPLETED',
            rejected: '❌ REJECTED'
        };
        const userHtml =
            `🔔 <b>COMMAND REQUEST UPDATE</b>  <code>#${record.id}</code>\n\n` +
            `<blockquote>⚡ <b>Title:</b> ${escapeHtml(record.title)}\n` +
            `🔧 <b>Command:</b> <code>/${escapeHtml(record.commandName)}</code>\n` +
            `📌 <b>Status:</b> <b>${badgeMap[status] || status.toUpperCase()}</b>` +
            (adminNote ? `\n💬 <b>Admin Reply:</b> ${escapeHtml(adminNote)}` : '') +
            `</blockquote>\n\n` +
            `<i>Check your Web Dashboard → Marketplace → Requests for details.</i>`;
        const markup = buildPublicDashButton(meta.dashboardUrl, 'Open Marketplace');
        const sent = await sendTelegramAlert(record.requesterTelegramUid, userHtml, markup);
        notifiedUser = Boolean(sent.ok);
    }

    return {
        ok: true,
        request: record,
        notifiedUser,
        message: `Request #${record.id} updated to ${status.replace('_', ' ').toUpperCase()}${notifiedUser ? ' & user notified on Telegram!' : '!'}`
    };
}

function deleteCommandRequest(reqId, account) {
    const db = readMarketDb();
    const record = db.commandRequests.find(r => r.id === reqId);
    if (!record) return { ok: false, error: 'Command request not found.' };

    const isSuper = account.role === 'superadmin';
    if (!isSuper && (record.requesterAccountId !== account.id || record.status !== 'pending')) {
        return { ok: false, error: 'You can only cancel your own pending requests.' };
    }

    db.commandRequests = db.commandRequests.filter(r => r.id !== reqId);
    saveMarketDb(db);
    return { ok: true, message: `Request #${reqId} removed.` };
}

module.exports = {
    OFFICIAL_PLUGINS,
    getCatalogForBot,
    installOfficialPlugin,
    uninstallOfficialPlugin,
    publishCommunityPack,
    installCommunityPack,
    deleteCommunityPack,
    listBotInDirectory,
    removeBotFromDirectory,
    toggleFeaturedBot,
    listStudioFiles,
    readStudioFile,
    saveStudioFile,
    deleteStudioFile,
    listCommandRequests,
    submitCommandRequest,
    updateCommandRequest,
    deleteCommandRequest
};
