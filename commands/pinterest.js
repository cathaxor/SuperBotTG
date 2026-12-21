const { http, escapeHtml, getFooter, truncate, safeEdit, safeDelete } = require('../core/cmdHelper');

const imgGalleryCache = new Map();

function buildGalleryKb(key, index, total, sourceUrl) {
    const nav = [];
    if (index > 0) nav.push({ text: '◀ Prev', callback_data: `imgal_${key}_${index - 1}` });
    nav.push({ text: `🖼️ ${index + 1}/${total}`, callback_data: 'imgal_noop' });
    if (index < total - 1) nav.push({ text: 'Next ▶', callback_data: `imgal_${key}_${index + 1}` });

    const rows = [nav];
    if (sourceUrl && /^https?:\/\//i.test(sourceUrl)) {
        rows.push([{ text: '🔗 Open Original Source', url: sourceUrl }]);
    }
    return { inline_keyboard: rows };
}

async function sendGalleryItem(bot, chatId, entry, index, replyToId = null) {
    const item = entry.items[index];
    const caption =
        `${entry.badge}  ·  <code>${index + 1}/${entry.items.length}</code>\n` +
        `<blockquote>🔍 <b>Query:</b> <code>${escapeHtml(entry.query)}</code>` +
        (item.title ? `\n📝 ${escapeHtml(truncate(item.title, 140))}` : '') +
        `</blockquote>\n` +
        `<i>Siputzx Media Search • ${getFooter(bot)}</i>`;

    const kb = buildGalleryKb(entry.key, index, entry.items.length, item.source || item.url);

    // Download buffer directly so Telegram never rejects hotlink-protected CDN images
    const imgRes = await http.get(item.url, { responseType: 'arraybuffer', timeout: 20000 });
    const buf = Buffer.from(imgRes.data);
    return bot.sendPhoto(chatId, buf, {
        caption,
        parse_mode: 'HTML',
        reply_to_message_id: replyToId || undefined,
        reply_markup: kb
    }, { filename: 'image.jpg', contentType: imgRes.headers['content-type'] || 'image/jpeg' });
}

module.exports = (bot) => {
    bot.onText(/^\/(pinterest|pinsearch|imgsearch|bimg)(?:@[a-zA-Z0-9_]+)?(?:\s+([\s\S]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const cmd = match[1].toLowerCase();
        const query = match[2] ? match[2].trim() : '';

        if (!query) {
            return bot.sendMessage(
                chatId,
                `🖼️ <b>HD PINTEREST &amp; IMAGE SEARCH</b>\n` +
                `› <b>Pinterest:</b> <code>/pinterest cyberpunk wallpaper</code>\n` +
                `› <b>Bing HD:</b> <code>/imgsearch dhaka skyline</code>`,
                { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
            );
        }

        const isPinterest = cmd === 'pinterest' || cmd === 'pinsearch';
        const wait = await bot.sendMessage(
            chatId,
            `🔍 <i>Searching ${isPinterest ? 'Pinterest' : 'Bing HD Images'} for <code>${escapeHtml(query)}</code>...</i>`,
            { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
        );

        try {
            let items = [];
            const fetchPin = async () => {
                const res = await http.get(`https://api.siputzx.my.id/api/s/pinterest?query=${encodeURIComponent(query)}&type=image`, { timeout: 25000 });
                const list = Array.isArray(res.data?.data) ? res.data.data : [];
                return list
                    .filter(x => x && x.image_url)
                    .slice(0, 12)
                    .map(x => ({ url: x.image_url, source: x.pin || x.image_url, title: x.grid_title || '' }));
            };
            const fetchBimg = async () => {
                const res = await http.get(`https://api.siputzx.my.id/api/s/bimg?query=${encodeURIComponent(query)}`, { timeout: 25000 });
                const list = Array.isArray(res.data?.data) ? res.data.data : [];
                return list
                    .filter(u => typeof u === 'string' && /^https?:\/\//i.test(u))
                    .slice(0, 12)
                    .map(u => ({ url: u, source: u, title: '' }));
            };

            if (isPinterest) {
                try { items = await fetchPin(); } catch {}
                if (!items.length) {
                    await new Promise(r => setTimeout(r, 1200));
                    try { items = await fetchPin(); } catch {}
                }
                if (!items.length) {
                    try { items = await fetchBimg(); } catch {}
                }
            } else {
                try { items = await fetchBimg(); } catch {}
                if (!items.length) {
                    await new Promise(r => setTimeout(r, 1200));
                    try { items = await fetchPin(); } catch {}
                }
            }

            if (!items.length) throw new Error('No images found');

            const key = Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5);
            const entry = {
                key,
                query,
                badge: isPinterest ? '📌 <b>PINTEREST HD</b>' : '🖼️ <b>HD IMAGE SEARCH</b>',
                items,
                createdAt: Date.now()
            };
            imgGalleryCache.set(key, entry);
            if (imgGalleryCache.size > 40) imgGalleryCache.delete(imgGalleryCache.keys().next().value);

            // Try first few images in case one upstream CDN rejects download
            let sent = false;
            for (let i = 0; i < Math.min(3, items.length); i++) {
                try {
                    await sendGalleryItem(bot, chatId, entry, i, msg.message_id);
                    sent = true;
                    break;
                } catch {}
            }
            if (!sent) throw new Error('Image CDN unreachable');
            safeDelete(bot, chatId, wait.message_id);
        } catch {
            safeEdit(bot, chatId, wait.message_id, `❌ <b>No images loaded</b> for <code>${escapeHtml(query)}</code>. Try a different keyword.`);
        }
    });

    bot.on('callback_query', async (query) => {
        const data = query.data || '';
        if (!data.startsWith('imgal_') || !query.message) return;
        if (data === 'imgal_noop') return bot.answerCallbackQuery(query.id).catch(() => {});

        const [, key, idxStr] = data.split('_');
        const entry = imgGalleryCache.get(key);
        const index = parseInt(idxStr, 10);
        if (!entry || Number.isNaN(index) || !entry.items[index]) {
            return bot.answerCallbackQuery(query.id, { text: 'Gallery expired — search again!', show_alert: true }).catch(() => {});
        }

        const chatId = query.message.chat.id;
        await bot.answerCallbackQuery(query.id, { text: `Loading photo ${index + 1}/${entry.items.length}...` }).catch(() => {});
        try {
            await sendGalleryItem(bot, chatId, entry, index);
            safeDelete(bot, chatId, query.message.message_id);
        } catch {
            bot.answerCallbackQuery(query.id, { text: 'This image failed to load — try Next ▶', show_alert: true }).catch(() => {});
        }
    });
};
