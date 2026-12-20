const fs = require('fs');
const {
    escapeHtml,
    getFooter,
    formatSize,
    formatDuration,
    safeEdit,
    safeDelete
} = require('../core/cmdHelper');
const {
    YT_URL_REGEX,
    isYouTubeUrl,
    downloadYouTubeVideo,
    downloadYouTubeAudio
} = require('../core/ytEngine');

async function handleYouTubeVideoDownload(bot, msg, rawUrl, isAuto = false) {
    const chatId = msg.chat.id;
    const messageId = msg.message_id;

    if (!isYouTubeUrl(rawUrl)) {
        if (!isAuto) {
            return bot.sendMessage(
                chatId,
                `⚠️ <b>Invalid YouTube URL!</b>\nPlease send a valid YouTube video or Shorts link.`,
                { parse_mode: 'HTML', reply_to_message_id: messageId }
            );
        }
        return;
    }

    const isShort = /youtube\.com\/shorts\//i.test(rawUrl);
    const waitMsg = await bot.sendMessage(
        chatId,
        `${isAuto ? '👀 <b>YouTube Link Detected!</b>\n' : ''}⏳ <i>Downloading YouTube ${isShort ? 'Short' : 'Video'}... (Please wait)</i>`,
        { parse_mode: 'HTML', reply_to_message_id: messageId }
    );

    let filePath = null;

    try {
        const result = await downloadYouTubeVideo(rawUrl);
        filePath = result.filePath;

        await safeEdit(
            bot,
            chatId,
            waitMsg.message_id,
            `📤 <b>Uploading to Telegram (${formatSize(result.size)})...</b>\n🎬 <i>${escapeHtml(result.title)}</i>`
        );

        const caption =
            `🎬 <b>${escapeHtml(result.title)}</b>\n` +
            `━━━━━━━━━━━━━━━━━━━━━━\n` +
            `📺 <b>Channel:</b> ${escapeHtml(result.author)}\n` +
            `⏱️ <b>Duration:</b> <code>${formatDuration(result.duration)}</code> | 🎞️ <code>${escapeHtml(result.quality)}</code>\n` +
            `📦 <b>Size:</b> <code>${formatSize(result.size)}</code>\n` +
            `<i>${getFooter(bot)}</i>`;

        await bot.sendVideo(
            chatId,
            filePath,
            {
                caption,
                parse_mode: 'HTML',
                duration: result.duration || undefined,
                supports_streaming: true,
                reply_to_message_id: messageId
            },
            { filename: 'youtube_video.mp4', contentType: 'video/mp4' }
        );

        safeDelete(bot, chatId, waitMsg.message_id);
    } catch (err) {
        let reason = err.message || 'Unknown error';
        if (reason === 'FILE_TOO_LARGE') {
            reason = 'Video exceeds Telegram 50MB Bot upload limit. Try /yta for Audio Only!';
        } else if (reason === 'NO_PLAYABLE_FORMAT') {
            reason = 'No downloadable MP4 format found for this video.';
        } else if (reason === 'DOWNLOAD_TIMEOUT' || reason === 'YT_INFO_TIMEOUT') {
            reason = 'YouTube took too long to respond. Please try again shortly.';
        }

        await safeEdit(bot, chatId, waitMsg.message_id, `❌ <b>YouTube Download Failed!</b>\n<i>${escapeHtml(reason)}</i>`);
    } finally {
        if (filePath && fs.existsSync(filePath)) {
            try { fs.unlinkSync(filePath); } catch {}
        }
    }
}

module.exports = (bot) => {

    // 👀 AUTO-DETECT YOUTUBE & SHORTS LINKS
    bot.on('message', async (msg) => {
        if (!msg.text || !msg.from || msg.from.is_bot) return;
        if (msg.text.startsWith('/')) return;

        const settings = typeof bot.getSettings === 'function' ? bot.getSettings() : { autoDownloader: true, disabledCommands: [] };
        if (settings.autoDownloader === false) return;
        if (Array.isArray(settings.disabledCommands) && settings.disabledCommands.includes('yt')) return;

        const match = msg.text.match(YT_URL_REGEX);
        if (!match) return;

        await handleYouTubeVideoDownload(bot, msg, match[1], true);
    });

    // 🎬 COMMAND: /yt, /ytdl, /ytshorts
    bot.onText(/^\/(yt|ytdl|ytshorts)(?:\s+(\S+))?/i, async (msg, match) => {
        const rawUrl = match[2];
        if (!rawUrl) {
            return bot.sendMessage(
                msg.chat.id,
                `🎬 <b>YOUTUBE VIDEO &amp; SHORTS DOWNLOADER</b>\n` +
                `━━━━━━━━━━━━━━━━━━━━━━\n` +
                `› <b>Auto-Detect:</b> Just paste any YouTube or Shorts link directly!\n` +
                `› <b>Video / Shorts:</b> <code>/yt &lt;youtube_link&gt;</code>\n` +
                `› <b>Audio Only:</b> <code>/yta &lt;youtube_link&gt;</code>\n\n` +
                `💡 <i>Supports YouTube videos, Shorts, live clips &amp; youtu.be links (max 49MB).</i>`,
                { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
            );
        }
        await handleYouTubeVideoDownload(bot, msg, rawUrl, false);
    });

    // 🎵 COMMAND: /yta, /ytmp3 (AUDIO ONLY)
    bot.onText(/^\/(yta|ytmp3)(?:\s+(\S+))?/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const messageId = msg.message_id;
        const rawUrl = match[2];

        if (!rawUrl) {
            return bot.sendMessage(
                chatId,
                `🎵 <b>YOUTUBE AUDIO DOWNLOADER</b>\n━━━━━━━━━━━━━━━━━━━━━━\n› <b>Usage:</b> <code>/yta &lt;youtube_link&gt;</code>`,
                { parse_mode: 'HTML', reply_to_message_id: messageId }
            );
        }

        if (!isYouTubeUrl(rawUrl)) {
            return bot.sendMessage(chatId, `⚠️ <b>Invalid YouTube URL!</b>`, { parse_mode: 'HTML', reply_to_message_id: messageId });
        }

        const waitMsg = await bot.sendMessage(chatId, `⏳ <i>Extracting &amp; downloading YouTube audio...</i>`, {
            parse_mode: 'HTML',
            reply_to_message_id: messageId
        });

        let filePath = null;

        try {
            const result = await downloadYouTubeAudio(rawUrl);
            filePath = result.filePath;

            await safeEdit(bot, chatId, waitMsg.message_id, `📤 <b>Uploading Audio (${formatSize(result.size)})...</b>\n🎵 <i>${escapeHtml(result.title)}</i>`);

            const cleanName = result.title.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 48) || 'youtube_audio';

            await bot.sendAudio(
                chatId,
                filePath,
                {
                    caption:
                        `🎵 <b>${escapeHtml(result.title)}</b>\n` +
                        `📺 ${escapeHtml(result.author)} | 📦 <code>${formatSize(result.size)}</code>\n` +
                        `<i>${getFooter(bot)}</i>`,
                    parse_mode: 'HTML',
                    title: result.title.slice(0, 64),
                    performer: result.author.slice(0, 64),
                    duration: result.duration || undefined,
                    reply_to_message_id: messageId
                },
                { filename: `${cleanName}.${result.ext || 'm4a'}`, contentType: 'audio/mp4' }
            );

            safeDelete(bot, chatId, waitMsg.message_id);
        } catch (err) {
            const reason = err.message === 'FILE_TOO_LARGE'
                ? 'Audio exceeds Telegram 50MB Bot limit.'
                : (err.message || 'Audio extraction failed.');
            await safeEdit(bot, chatId, waitMsg.message_id, `❌ <b>Audio Download Failed!</b>\n<i>${escapeHtml(reason)}</i>`);
        } finally {
            if (filePath && fs.existsSync(filePath)) {
                try { fs.unlinkSync(filePath); } catch {}
            }
        }
    });
};
