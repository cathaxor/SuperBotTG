const { http, escapeHtml, getFooter, safeEdit, safeDelete, sendVideoSmart } = require('../core/cmdHelper');

module.exports = (bot) => {
    bot.onText(/^\/fbdl(?:\s+(\S+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const url = match[1];

        if (!url || !/^https?:\/\//i.test(url)) {
            return bot.sendMessage(
                chatId,
                `📘 <b>FACEBOOK VIDEO DOWNLOADER</b>\n› <b>Usage:</b> <code>/fbdl &lt;facebook_url&gt;</code>`,
                { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
            );
        }

        const loading = await bot.sendMessage(chatId, '📥 <i>Downloading Facebook Video...</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            const res = await http.get(`https://fb-dlx.vercel.app/api/fbvideodl?url=${encodeURIComponent(url)}`);
            const data = res.data;
            if (!data?.success || !Array.isArray(data?.data?.formats)) throw new Error('API failed');

            const formats = data.data.formats;
            const hd = formats.find(f => f.video_ext === 'mp4' && /hd|720|1080/i.test(f.resolution || ''));
            const mp4 = hd || formats.find(f => f.video_ext === 'mp4') || formats[0];
            if (!mp4?.url) throw new Error('Video not found');

            const title = escapeHtml(data.data.title || 'Facebook Video');
            await sendVideoSmart(bot, chatId, mp4.url, {
                caption: `🎬 <b>${title}</b>\n\n<i>${getFooter(bot)}</i>`,
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            });
            safeDelete(bot, chatId, loading.message_id);
        } catch {
            safeEdit(bot, chatId, loading.message_id, '❌ <b>Facebook Download Failed</b>\n<i>Video may be private or link invalid.</i>');
        }
    });
};
