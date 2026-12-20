const { alldown, ndown } = require('nayan-media-downloaders');
const {
    http,
    TIMEOUTS,
    escapeHtml,
    getFooter,
    withTimeout,
    safeEdit,
    safeDelete,
    extractViaPikoSave,
    sendVideoSmart
} = require('../core/cmdHelper');

async function resolveFacebookVideo(url) {
    // 1. Primary: PikoSave API (fast HD/SD direct download)
    try {
        const res = await extractViaPikoSave(url);
        if (res.videoUrl) return { url: res.videoUrl, title: res.title || 'Facebook Video', quality: res.quality };
    } catch {}

    // 2. Fallback 1: Siputzx Facebook API
    try {
        const r = await http.get(`https://api.siputzx.my.id/api/d/facebook?url=${encodeURIComponent(url)}`, {
            timeout: TIMEOUTS.DOWNLOAD_API
        });
        const list = r.data?.data?.downloads || [];
        const pick = list.find(x => /hd|720|1080/i.test(x.quality || '')) || list[0];
        if (pick?.url) {
            return { url: pick.url, title: r.data?.data?.title || 'Facebook Video', quality: pick.quality || 'HD' };
        }
    } catch {}

    // 3. Fallback 2: Nayan alldown
    try {
        const r = await withTimeout(alldown(url), TIMEOUTS.DOWNLOAD_API, 'API_TIMEOUT');
        const v = r?.data?.high || r?.data?.hd || r?.data?.video || r?.data?.low || r?.data?.sd || r?.data?.url;
        if (v) return { url: v, title: r?.data?.title || 'Facebook Video', quality: r?.data?.high ? 'HD' : 'SD' };
    } catch {}

    // 4. Fallback 3: Nayan ndown
    try {
        const r = await withTimeout(ndown(url), TIMEOUTS.DOWNLOAD_API, 'API_TIMEOUT');
        const list = Array.isArray(r?.data) ? r.data : [];
        const pick = list.find(x => /hd|720/i.test(x.resolution || '')) || list[0];
        if (pick?.url) return { url: pick.url, title: 'Facebook Video', quality: pick.resolution || 'HD' };
    } catch {}

    throw new Error('Could not extract a downloadable Facebook video from this link.');
}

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

        const loading = await bot.sendMessage(chatId, '📥 <i>Extracting &amp; downloading Facebook video... (Please wait)</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            const media = await resolveFacebookVideo(url);
            await safeEdit(bot, chatId, loading.message_id, '📤 <b>Uploading Facebook video to Telegram...</b>');

            await sendVideoSmart(bot, chatId, media.url, {
                caption: `📘 <b>${escapeHtml(media.title)}</b>\n🎞️ <code>${escapeHtml(media.quality || 'MP4')}</code>\n\n<i>${getFooter(bot)}</i>`,
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            });
            safeDelete(bot, chatId, loading.message_id);
        } catch (err) {
            const reason = err.message === 'FILE_TOO_LARGE'
                ? 'Video exceeds Telegram 50MB Bot limit.'
                : 'Video may be private, expired, or unsupported.';
            safeEdit(bot, chatId, loading.message_id, `❌ <b>Facebook Download Failed</b>\n<i>${escapeHtml(reason)}</i>`);
        }
    });
};
