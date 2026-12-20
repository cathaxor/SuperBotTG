const { tikdown, alldown } = require('nayan-media-downloaders');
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

async function resolveTikTokVideo(url) {
    // 1. Primary: Nayan tikdown (verified HD no-watermark)
    try {
        const r = await withTimeout(tikdown(url), TIMEOUTS.DOWNLOAD_API, 'API_TIMEOUT');
        const d = r?.data;
        const v = d?.video || d?.hd || d?.nowm;
        if (r?.status && v) {
            return {
                url: v,
                title: d.title || 'TikTok Video',
                author: d.author?.nickname || d.author?.unique_id || 'Unknown'
            };
        }
    } catch {}

    // 2. Fallback 1: PikoSave API (verified no-watermark)
    try {
        const res = await extractViaPikoSave(url);
        if (res.videoUrl) {
            return { url: res.videoUrl, title: res.title || 'TikTok Video', author: res.author || 'Unknown' };
        }
    } catch {}

    // 3. Fallback 2: TikWM API
    try {
        const r = await http.post('https://www.tikwm.com/api/', { url, hd: 1 }, { timeout: TIMEOUTS.DOWNLOAD_API });
        const d = r.data?.data;
        const v = d?.hdplay || d?.play || d?.wmplay;
        if (v) {
            return {
                url: v,
                title: d.title || 'TikTok Video',
                author: d.author?.nickname || d.author?.unique_id || 'Unknown'
            };
        }
    } catch {}

    // 4. Fallback 3: Nayan alldown
    try {
        const r = await withTimeout(alldown(url), TIMEOUTS.DOWNLOAD_API, 'API_TIMEOUT');
        const v = r?.data?.high || r?.data?.video || r?.data?.low || r?.data?.url;
        if (v) return { url: v, title: r?.data?.title || 'TikTok Video', author: 'TikTok' };
    } catch {}

    throw new Error('Could not extract TikTok video from this link.');
}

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

        const loading = await bot.sendMessage(chatId, '📥 <i>Extracting &amp; downloading TikTok video... (Please wait)</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            const media = await resolveTikTokVideo(url);
            await safeEdit(bot, chatId, loading.message_id, '📤 <b>Uploading TikTok video to Telegram...</b>');

            await sendVideoSmart(bot, chatId, media.url, {
                caption: `🎬 <b>${escapeHtml(media.title)}</b>\n👤 ${escapeHtml(media.author)}\n\n<i>${getFooter(bot)}</i>`,
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            });
            safeDelete(bot, chatId, loading.message_id);
        } catch (err) {
            const reason = err.message === 'FILE_TOO_LARGE'
                ? 'Video exceeds Telegram 50MB Bot limit.'
                : 'Invalid TikTok link, slideshow-only post, or video is private.';
            safeEdit(bot, chatId, loading.message_id, `❌ <b>TikTok Download Failed</b>\n<i>${escapeHtml(reason)}</i>`);
        }
    });
};
