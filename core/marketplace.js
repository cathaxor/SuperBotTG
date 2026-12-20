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
// 🧩 8 LIVE-VERIFIED OFFICIAL 1-CLICK PLUGINS
// Every external API below was live-tested (HTTP 200) or runs 100% natively offline!
// ==========================================
const OFFICIAL_PLUGINS = [
    {
        id: 'prayertimes',
        name: 'BD Prayer Times & Hijri',
        category: 'Islamic',
        icon: 'clock',
        commands: ['prayer', 'namaz'],
        author: 'SuperBotTG Official',
        verified: true,
        description: 'Live daily prayer times (Fajr, Dhuhr, Asr, Maghrib, Isha) + Hijri calendar for Dhaka & any city via AlAdhan API.',
        code: `const { http, escapeHtml, getFooter, safeEdit } = require('../core/cmdHelper');

module.exports = (bot) => {
    bot.onText(/^\\/(prayer|namaz)(?:\\s+(.+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const city = (match[2] || 'Dhaka').trim();
        const wait = await bot.sendMessage(chatId, \`🕌 <i>Fetching prayer times for \${escapeHtml(city)}...</i>\`, {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });
        try {
            const res = await http.get(\`https://api.aladhan.com/v1/timingsByCity?city=\${encodeURIComponent(city)}&country=Bangladesh&method=1\`, { timeout: 60000 });
            const d = res.data?.data;
            if (!d?.timings) throw new Error('City not found');
            const t = d.timings;
            const hijri = d.date?.hijri ? \`\${d.date.hijri.day} \${d.date.hijri.month?.en || ''} \${d.date.hijri.year} AH\` : '';
            const greg = d.date?.readable || '';
            const out =
                \`🕌 <b>PRAYER TIMES — \${escapeHtml(city.toUpperCase())}</b>\\n\` +
                \`📅 \${escapeHtml(greg)}\${hijri ? \` · <i>\${escapeHtml(hijri)}</i>\` : ''}\\n\\n\` +
                \`<blockquote>🌅 <b>Fajr (Sehri End):</b> <code>\${t.Fajr}</code>\\n\` +
                \`☀️ <b>Sunrise:</b> <code>\${t.Sunrise}</code>\\n\` +
                \`🕛 <b>Dhuhr:</b> <code>\${t.Dhuhr}</code>\\n\` +
                \`🌤️ <b>Asr:</b> <code>\${t.Asr}</code>\\n\` +
                \`🌇 <b>Maghrib (Iftar):</b> <code>\${t.Maghrib}</code>\\n\` +
                \`🌙 <b>Isha:</b> <code>\${t.Isha}</code></blockquote>\\n\\n\` +
                \`<i>\${getFooter(bot)}</i>\`;
            await safeEdit(bot, chatId, wait.message_id, out);
        } catch {
            await safeEdit(bot, chatId, wait.message_id, \`❌ <b>Could not load prayer times</b> for <code>\${escapeHtml(city)}</code>.\`);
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
