const { http, escapeHtml, getFooter, safeEdit, safeDelete, sendVideoSmart } = require('../core/cmdHelper');

module.exports = (bot) => {
    bot.onText(/^\/dl(?:\s+(\S+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const url = match[1];

        if (!url || !/^https?:\/\//i.test(url)) {
            return bot.sendMessage(
                chatId,
                `📥 <b>ALL-IN-ONE DOWNLOADER</b>\n› <b>Usage:</b> <code>/dl &lt;video_url&gt;</code>`,
                { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
            );
        }

        const loading = await bot.sendMessage(chatId, '📥 <b>Downloading Video...</b>\n<i>Please wait...</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            const res = await http.get(`https://insta-dlx.vercel.app/api/snapdownloader?url=${encodeURIComponent(url)}`);
            const data = res.data || {};
            const video = data.video || data.url || data.download || data.link;
            const title = escapeHtml(data.title || 'Downloaded Video');
            if (!video) throw new Error('Video link not found');

            await sendVideoSmart(bot, chatId, video, {
                caption: `🎬 <b>${title}</b>\n\n<i>${getFooter(bot)}</i>`,
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            });
            safeDelete(bot, chatId, loading.message_id);
        } catch {
            safeEdit(bot, chatId, loading.message_id, '❌ <b>Download Failed</b>\n<i>Server busy or unsupported link.</i>');
        }
    });
};
