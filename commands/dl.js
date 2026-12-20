const fs = require('fs');
const { alldown, tikdown, instagram, twitterdown } = require('nayan-media-downloaders');
const {
    http,
    TIMEOUTS,
    escapeHtml,
    getFooter,
    formatSize,
    withTimeout,
    safeEdit,
    safeDelete,
    extractViaPikoSave,
    sendVideoSmart
} = require('../core/cmdHelper');
const { isYouTubeUrl, downloadYouTubeVideo } = require('../core/ytEngine');

async function resolveUniversalVideo(rawUrl) {
    let url = rawUrl;
    if (url.includes('instagram.com')) url = url.split('?')[0];

    // 1. Primary: PikoSave universal extractor (FB, TikTok, IG, X, Pinterest, etc.)
    try {
        const res = await extractViaPikoSave(url);
        if (res.videoUrl) return { url: res.videoUrl, title: res.title || 'Downloaded Video' };
    } catch {}

    // 2. Fallback 1: Nayan universal alldown
    try {
        const r = await withTimeout(alldown(url), TIMEOUTS.DOWNLOAD_API, 'API_TIMEOUT');
        const v = r?.data?.high || r?.data?.hd || r?.data?.video || r?.data?.low || r?.data?.sd || r?.data?.url;
        if (v) return { url: v, title: r?.data?.title || 'Downloaded Video' };
    } catch {}

    // 3. Platform-specific fallbacks
    if (/tiktok\.com|vt\.tiktok\.com/i.test(url)) {
        try {
            const r = await withTimeout(tikdown(url), TIMEOUTS.DOWNLOAD_API, 'API_TIMEOUT');
            if (r?.data?.video) return { url: r.data.video, title: r.data.title || 'TikTok Video' };
        } catch {}
    }

    if (/facebook\.com|fb\.watch|fb\.gg/i.test(url)) {
        try {
            const r = await http.get(`https://api.siputzx.my.id/api/d/facebook?url=${encodeURIComponent(url)}`, { timeout: TIMEOUTS.DOWNLOAD_API });
            const pick = r.data?.data?.downloads?.[0];
            if (pick?.url) return { url: pick.url, title: r.data?.data?.title || 'Facebook Video' };
        } catch {}
    }

    if (/instagram\.com/i.test(url)) {
        try {
            const r = await withTimeout(instagram(url), TIMEOUTS.DOWNLOAD_API, 'API_TIMEOUT');
            const v = r?.data?.video || (Array.isArray(r?.data) ? r.data[0]?.url : null);
            if (v) return { url: v, title: 'Instagram Reel / Video' };
        } catch {}
    }

    if (/twitter\.com|x\.com/i.test(url)) {
        try {
            const r = await withTimeout(twitterdown(url), TIMEOUTS.DOWNLOAD_API, 'API_TIMEOUT');
            const v = r?.data?.HD || r?.data?.SD || r?.data?.video;
            if (v) return { url: v, title: 'X / Twitter Video' };
        } catch {}
    }

    throw new Error('Unsupported link or video is private.');
}

module.exports = (bot) => {
    bot.onText(/^\/dl(?:\s+(\S+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const url = match[1];

        if (!url || !/^https?:\/\//i.test(url)) {
            return bot.sendMessage(
                chatId,
                `📥 <b>ALL-IN-ONE DOWNLOADER</b>\n` +
                `━━━━━━━━━━━━━━━━━━━━━━\n` +
                `› <b>Usage:</b> <code>/dl &lt;video_url&gt;</code>\n` +
                `💡 <i>Supports YouTube, TikTok, Facebook, Instagram, X/Twitter &amp; Pinterest.</i>`,
                { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
            );
        }

        const loading = await bot.sendMessage(chatId, '📥 <b>Downloading Media...</b>\n<i>Please wait, larger videos may take a moment...</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        let ytFilePath = null;

        try {
            // Route YouTube links natively through @distube/ytdl-core v5
            if (isYouTubeUrl(url)) {
                const ytRes = await downloadYouTubeVideo(url);
                ytFilePath = ytRes.filePath;
                await safeEdit(bot, chatId, loading.message_id, `📤 <b>Uploading to Telegram (${formatSize(ytRes.size)})...</b>`);
                await bot.sendVideo(
                    chatId,
                    ytFilePath,
                    {
                        caption: `🎬 <b>${escapeHtml(ytRes.title)}</b>\n📦 <code>${formatSize(ytRes.size)}</code>\n\n<i>${getFooter(bot)}</i>`,
                        parse_mode: 'HTML',
                        duration: ytRes.duration || undefined,
                        supports_streaming: true,
                        reply_to_message_id: msg.message_id
                    },
                    { filename: 'video.mp4', contentType: 'video/mp4' }
                );
                safeDelete(bot, chatId, loading.message_id);
                return;
            }

            const media = await resolveUniversalVideo(url);
            await safeEdit(bot, chatId, loading.message_id, '📤 <b>Uploading Video to Telegram...</b>');

            await sendVideoSmart(bot, chatId, media.url, {
                caption: `🎬 <b>${escapeHtml(media.title)}</b>\n\n<i>${getFooter(bot)}</i>`,
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            });
            safeDelete(bot, chatId, loading.message_id);
        } catch (err) {
            const reason = err.message === 'FILE_TOO_LARGE'
                ? 'Video exceeds Telegram 50MB Bot upload limit.'
                : (err.message || 'Server busy or unsupported link.');
            safeEdit(bot, chatId, loading.message_id, `❌ <b>Download Failed</b>\n<i>${escapeHtml(reason)}</i>`);
        } finally {
            if (ytFilePath && fs.existsSync(ytFilePath)) {
                try { fs.unlinkSync(ytFilePath); } catch {}
            }
        }
    });
};
