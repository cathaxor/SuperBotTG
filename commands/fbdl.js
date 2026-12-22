const {
    escapeHtml,
    getFooter,
    safeEdit,
    safeDelete
} = require('../core/cmdHelper');
const {
    isFacebookUrl,
    resolveFacebookVideo,
    sendFacebookVideo
} = require('../core/fbEngine');

module.exports = (bot) => {
    bot.onText(/^\/fbdl(?:\s+(\S+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const url = match[1];

        if (!url || !/^https?:\/\//i.test(url) || !isFacebookUrl(url)) {
            return bot.sendMessage(
                chatId,
                `📘 <b>FACEBOOK VIDEO DOWNLOADER</b>\n› <b>Usage:</b> <code>/fbdl &lt;facebook_url&gt;</code>\n💡 <i>Supports Facebook Videos, Reels, Watch, Share &amp; fb.watch links.</i>`,
                { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
            );
        }

        const loading = await bot.sendMessage(chatId, '📥 <i>Extracting &amp; verifying Facebook video... (Please wait)</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            const media = await resolveFacebookVideo(url);
            await safeEdit(bot, chatId, loading.message_id, '📤 <b>Uploading Facebook video to Telegram...</b>');

            await sendFacebookVideo(bot, chatId, media, {
                caption: `📘 <b>${escapeHtml(media.title)}</b>\n🎞️ <code>${escapeHtml(media.quality || 'MP4')}</code>\n\n<i>${getFooter(bot)}</i>`,
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            });
            safeDelete(bot, chatId, loading.message_id);
        } catch (err) {
            const reason = err.message === 'FILE_TOO_LARGE'
                ? 'Video exceeds Telegram 50MB Bot limit.'
                : (err.message || 'Video may be private, friends-only, expired, or unsupported.');
            safeEdit(bot, chatId, loading.message_id, `❌ <b>Facebook Download Failed</b>\n<i>${escapeHtml(reason)}</i>`);
        }
    });
};
