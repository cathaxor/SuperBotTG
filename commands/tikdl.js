const { http, escapeHtml, getFooter, safeEdit, safeDelete, sendVideoSmart } = require('../core/cmdHelper');

module.exports = (bot) => {
    bot.onText(/^\/tikdl(?:\s+(\S+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const url = match[1];

        if (!url || !/^https?:\/\//i.test(url)) {
            return bot.sendMessage(
                chatId,
                `🎵 <b>TIKTOK NO-WATERMARK DOWNLOADER</b>\n› <b>Usage:</b> <code>/tikdl &lt;tiktok_url&gt;</code>`,
                { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
            );
        }

        const loading = await bot.sendMessage(chatId, '📥 <i>Downloading TikTok Video...</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            const res = await http.get(`https://tiktok-dlx.vercel.app/api/snaptik?url=${encodeURIComponent(url)}`);
            const data = res.data || {};
            const video = data.no_watermark_hd || data.no_watermark || data.watermark;
            if (!video) throw new Error('Video link not found');

            const title = escapeHtml(data.title || 'TikTok Video');
            const author = escapeHtml(data.author || 'Unknown');

            await sendVideoSmart(bot, chatId, video, {
                caption: `🎬 <b>${title}</b>\n👤 ${author}\n\n<i>${getFooter(bot)}</i>`,
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            });
            safeDelete(bot, chatId, loading.message_id);
        } catch {
            safeEdit(bot, chatId, loading.message_id, '❌ <b>TikTok Download Failed</b>\n<i>Invalid TikTok link or API busy.</i>');
        }
    });
};
