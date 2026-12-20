const { http, escapeHtml, getFooter } = require('../core/cmdHelper');

module.exports = (bot) => {
    bot.onText(/^\/short(?:\s+(\S+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const longUrl = match[1] ? match[1].trim() : '';

        if (!longUrl || !/^https?:\/\//i.test(longUrl)) {
            return bot.sendMessage(
                chatId,
                '🔗 <b>URL SHORTENER</b>\n› <b>Usage:</b> <code>/short https://example.com/long/url</code>',
                { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
            );
        }

        try {
            const res = await http.get(`https://tinyurl.com/api-create.php?url=${encodeURIComponent(longUrl)}`, { timeout: 12000 });
            const shortUrl = String(res.data || '').trim();
            if (!shortUrl.startsWith('http')) throw new Error('Invalid response');

            const replyText =
                `🔗 <b>URL Shortened Successfully!</b>\n` +
                `━━━━━━━━━━━━━━━━━━\n` +
                `🌐 <b>Original:</b> ${escapeHtml(longUrl.slice(0, 200))}\n` +
                `⚡ <b>Shortened:</b> <code>${escapeHtml(shortUrl)}</code>\n` +
                `<i>${getFooter(bot)}</i>`;

            bot.sendMessage(chatId, replyText, { parse_mode: 'HTML', disable_web_page_preview: true, reply_to_message_id: msg.message_id });
        } catch {
            bot.sendMessage(chatId, '❌ <b>Error:</b> Could not shorten the URL. Check the link and try again.', { parse_mode: 'HTML' });
        }
    });
};
