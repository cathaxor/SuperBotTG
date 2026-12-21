const { http, escapeHtml, getFooter, safeEdit, safeDelete } = require('../core/cmdHelper');

const ssCache = new Map();

function normalizeUrl(raw) {
    let u = String(raw || '').trim();
    if (!u) return '';
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    try {
        const parsed = new URL(u);
        if (!/^https?:$/.test(parsed.protocol)) return '';
        const h = parsed.hostname.toLowerCase();
        // Block private/local addresses for SSRF safety
        if (
            h === 'localhost' ||
            h === '0.0.0.0' ||
            /^127\./.test(h) ||
            /^10\./.test(h) ||
            /^192\.168\./.test(h) ||
            /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
            h.endsWith('.local')
        ) {
            return '';
        }
        return parsed.toString();
    } catch {
        return '';
    }
}

async function captureScreenshot(url, device = 'desktop', theme = 'light') {
    // Primary: Siputzx Live Screenshot API
    try {
        const apiUrl = `https://api.siputzx.my.id/api/tools/ssweb?url=${encodeURIComponent(url)}&device=${encodeURIComponent(device)}&theme=${encodeURIComponent(theme)}`;
        const res = await http.get(apiUrl, { responseType: 'arraybuffer', timeout: 35000 });
        const ct = String(res.headers['content-type'] || '');
        if (ct.startsWith('image/') && res.data && res.data.length > 2000) {
            return { buffer: Buffer.from(res.data), engine: 'Siputzx SSWeb' };
        }
    } catch {}

    // Backup: Thum.io live screenshot render
    const width = device === 'mobile' ? 430 : 1280;
    const backupUrl = `https://image.thum.io/get/width/${width}/crop/900/noanimate/${url}`;
    const res2 = await http.get(backupUrl, { responseType: 'arraybuffer', timeout: 35000 });
    const ct2 = String(res2.headers['content-type'] || '');
    if (ct2.startsWith('image/') && res2.data && res2.data.length > 2000) {
        return { buffer: Buffer.from(res2.data), engine: 'Thum.io Live' };
    }
    throw new Error('Screenshot service busy');
}

function buildSsKb(key, device, theme) {
    return {
        inline_keyboard: [[
            { text: `${device === 'desktop' ? '• ' : ''}🖥️ Desktop`, callback_data: `ssw_${key}_desktop_${theme}` },
            { text: `${device === 'mobile' ? '• ' : ''}📱 Mobile`, callback_data: `ssw_${key}_mobile_${theme}` },
            { text: theme === 'dark' ? '☀️ Light' : '🌙 Dark', callback_data: `ssw_${key}_${device}_${theme === 'dark' ? 'light' : 'dark'}` }
        ]]
    };
}

module.exports = (bot) => {
    bot.onText(/^\/(ssweb|screenshot)(?:@[a-zA-Z0-9_]+)?(?:\s+(.+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const raw = match[2] ? match[2].trim().split(/\s+/)[0] : '';
        if (!raw) {
            return bot.sendMessage(
                chatId,
                `📸 <b>WEBSITE SCREENSHOT STUDIO</b>\n` +
                `› <b>Usage:</b> <code>/ssweb &lt;url&gt;</code>\n` +
                `› <b>Example:</b> <code>/ssweb cathaxor.com</code>`,
                { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
            );
        }

        const url = normalizeUrl(raw);
        if (!url) {
            return bot.sendMessage(chatId, '⚠️ <b>Invalid or restricted URL.</b> Please pass a public website URL.', {
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            });
        }

        const wait = await bot.sendMessage(chatId, `📸 <i>Capturing live screenshot of <code>${escapeHtml(url)}</code>...</i>`, {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            const { buffer, engine } = await captureScreenshot(url, 'desktop', 'light');
            const key = Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5);
            ssCache.set(key, { url, createdAt: Date.now() });
            if (ssCache.size > 40) ssCache.delete(ssCache.keys().next().value);

            const caption =
                `📸 <b>LIVE WEBSITE SCREENSHOT</b>\n` +
                `<blockquote>🌐 <b>URL:</b> <code>${escapeHtml(url)}</code>\n` +
                `🖥️ <b>Mode:</b> Desktop · Light Theme</blockquote>\n` +
                `<i>${escapeHtml(engine)} • ${getFooter(bot)}</i>`;

            await bot.sendPhoto(chatId, buffer, {
                caption,
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id,
                reply_markup: buildSsKb(key, 'desktop', 'light')
            }, { filename: 'screenshot.png', contentType: 'image/png' });
            safeDelete(bot, chatId, wait.message_id);
        } catch {
            safeEdit(bot, chatId, wait.message_id, '❌ <b>Could not capture screenshot right now.</b> Check if the site is reachable and try again.');
        }
    });

    bot.on('callback_query', async (query) => {
        const data = query.data || '';
        if (!data.startsWith('ssw_') || !query.message) return;
        const [, key, device, theme] = data.split('_');
        const entry = ssCache.get(key);
        if (!entry) {
            return bot.answerCallbackQuery(query.id, { text: 'Session expired — run /ssweb again!', show_alert: true }).catch(() => {});
        }

        const chatId = query.message.chat.id;
        await bot.answerCallbackQuery(query.id, { text: `Capturing ${device} (${theme}) view...` }).catch(() => {});
        try {
            const { buffer, engine } = await captureScreenshot(entry.url, device, theme);
            const caption =
                `📸 <b>LIVE WEBSITE SCREENSHOT</b>\n` +
                `<blockquote>🌐 <b>URL:</b> <code>${escapeHtml(entry.url)}</code>\n` +
                `${device === 'mobile' ? '📱 Mobile' : '🖥️ Desktop'} · ${theme === 'dark' ? '🌙 Dark' : '☀️ Light'} Theme</blockquote>\n` +
                `<i>${escapeHtml(engine)} • ${getFooter(bot)}</i>`;
            await bot.sendPhoto(chatId, buffer, {
                caption,
                parse_mode: 'HTML',
                reply_markup: buildSsKb(key, device, theme)
            }, { filename: `screenshot_${device}.png`, contentType: 'image/png' });
        } catch {
            bot.sendMessage(chatId, '❌ <b>Screenshot retry failed.</b> Please try again in a moment.', { parse_mode: 'HTML' }).catch(() => {});
        }
    });
};
