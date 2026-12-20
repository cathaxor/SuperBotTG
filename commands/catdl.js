const { alldown, tikdown, instagram } = require('nayan-media-downloaders');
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

async function extractAutoMedia(link) {
    // 1. Primary: PikoSave (fast & reliable for FB, TikTok, IG, X)
    try {
        const res = await extractViaPikoSave(link);
        if (res.videoUrl) return { url: res.videoUrl, title: res.title || 'Auto Downloaded Video' };
    } catch {}

    // 2. Fallback 1: Nayan alldown (3-minute generous timeout)
    try {
        const res = await withTimeout(alldown(link), TIMEOUTS.DOWNLOAD_API, 'API_TIMEOUT');
        const v = res?.data?.high || res?.data?.hd || res?.data?.video || res?.data?.low || res?.data?.sd || res?.data?.url;
        if (v) return { url: v, title: res?.data?.title || 'Auto Downloaded Video' };
    } catch {}

    // 3. Platform-specific fallbacks
    if (/tiktok\.com|vt\.tiktok\.com/i.test(link)) {
        try {
            const r = await withTimeout(tikdown(link), TIMEOUTS.DOWNLOAD_API, 'API_TIMEOUT');
            if (r?.data?.video) return { url: r.data.video, title: r.data.title || 'TikTok Video' };
        } catch {}
    }

    if (/facebook\.com|fb\.watch|fb\.gg/i.test(link)) {
        try {
            const r = await http.get(`https://api.siputzx.my.id/api/d/facebook?url=${encodeURIComponent(link)}`, { timeout: TIMEOUTS.DOWNLOAD_API });
            const pick = r.data?.data?.downloads?.[0];
            if (pick?.url) return { url: pick.url, title: r.data?.data?.title || 'Facebook Video' };
        } catch {}
    }

    if (/instagram\.com/i.test(link)) {
        try {
            const r = await withTimeout(instagram(link), TIMEOUTS.DOWNLOAD_API, 'API_TIMEOUT');
            const v = r?.data?.video || (Array.isArray(r?.data) ? r.data[0]?.url : null);
            if (v) return { url: v, title: 'Instagram Video' };
        } catch {}
    }

    throw new Error('API_EXTRACT_FAILED');
}

module.exports = (bot) => {
    bot.on('message', async (msg) => {
        const settings = typeof bot.getSettings === 'function' ? bot.getSettings() : { autoDownloader: true, disabledCommands: [] };
        if (settings.autoDownloader === false) return;
        if (Array.isArray(settings.disabledCommands) && settings.disabledCommands.includes('catdl')) return;

        const chatId = msg.chat.id;
        const text = msg.text;
        const messageId = msg.message_id;

        if (!text || msg.from?.is_bot) return;
        if (text.startsWith('/') && !text.startsWith('/catdl')) return;

        const urls = text.match(/(https?:\/\/[^\s]+)/g);
        if (!urls) return;

        // YouTube disabled here — handled exclusively by commands/yt.js (@distube/ytdl-core v5)
        const supportedLinks = ['facebook.com', 'fb.watch', 'fb.gg', 'instagram.com', 'tiktok.com', 'vt.tiktok.com', 'reels'];
        let linkToDownload = urls.find(url => supportedLinks.some(domain => url.toLowerCase().includes(domain)));
        if (!linkToDownload) return;

        if (linkToDownload.includes('instagram.com')) {
            linkToDownload = linkToDownload.split('?')[0];
        }

        const waitMsg = await bot.sendMessage(
            chatId,
            '👀 <b>Media Link Detected!</b>\n⏳ <i>Extracting video, please wait...</i>',
            { parse_mode: 'HTML', reply_to_message_id: messageId }
        );

        try {
            const media = await extractAutoMedia(linkToDownload);

            await safeEdit(bot, chatId, waitMsg.message_id, '📥 <b>Downloading &amp; Uploading to Telegram...</b>');

            await sendVideoSmart(bot, chatId, media.url, {
                caption: `🎬 <b>Title:</b> ${escapeHtml(media.title)}\n━━━━━━━━━━━━━━━━━━━━━━\n<i>${getFooter(bot)}</i>`,
                parse_mode: 'HTML',
                reply_to_message_id: messageId
            });

            safeDelete(bot, chatId, waitMsg.message_id);
        } catch (err) {
            let reason = 'The link might be private, broken, or unsupported.';
            if (err.message === 'FILE_TOO_LARGE') {
                reason = 'Video exceeds Telegram 50MB Bot upload limit.';
            } else if (err.message === 'API_TIMEOUT') {
                reason = 'Download server took too long to respond.';
            } else if (err.message === 'API_EXTRACT_FAILED') {
                reason = 'Could not extract a downloadable video from this link.';
            }

            await safeEdit(bot, chatId, waitMsg.message_id, `❌ <b>Auto Download Failed!</b>\n<i>${escapeHtml(reason)}</i>`);
        }
    });
};
