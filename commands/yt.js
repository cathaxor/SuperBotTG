const fs = require('fs');
const path = require('path');
const ytdl = require('@distube/ytdl-core');

const TEMP_DIR = path.join(__dirname, '../temp');
const MAX_TG_BYTES = 49 * 1024 * 1024; // ~49MB safe Telegram Bot API upload limit

const YT_URL_REGEX = /(https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com\/(?:watch\?[^\s]+|shorts\/[a-zA-Z0-9_-]{11}[^\s]*)|youtu\.be\/[a-zA-Z0-9_-]{11}[^\s]*))/i;

const escapeHtml = (str = '') =>
    String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const formatDuration = (sec) => {
    const s = Number(sec) || 0;
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    return `${m}:${String(r).padStart(2, '0')}`;
};

const formatSize = (bytes) => {
    if (!bytes) return 'Unknown';
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const normalizeYouTubeUrl = (rawUrl) => {
    const clean = String(rawUrl || '').trim();
    const shortsMatch = clean.match(/youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/i);
    if (shortsMatch) {
        return `https://www.youtube.com/watch?v=${shortsMatch[1]}`;
    }
    return clean;
};

const downloadToFile = (stream, destPath) => {
    return new Promise((resolve, reject) => {
        if (!fs.existsSync(TEMP_DIR)) fs.mkdirSync(TEMP_DIR, { recursive: true });
        const writer = fs.createWriteStream(destPath);
        let downloaded = 0;
        let aborted = false;

        stream.on('data', (chunk) => {
            downloaded += chunk.length;
            if (downloaded > MAX_TG_BYTES && !aborted) {
                aborted = true;
                stream.destroy(new Error('FILE_TOO_LARGE'));
                writer.destroy();
            }
        });

        stream.on('error', (err) => { writer.destroy(); reject(err); });
        writer.on('error', (err) => { stream.destroy(); reject(err); });
        writer.on('finish', () => { if (!aborted) resolve(downloaded); });
        stream.pipe(writer);
    });
};

async function handleYouTubeVideoDownload(bot, msg, rawUrl, isAuto = false) {
    const chatId = msg.chat.id;
    const messageId = msg.message_id;
    const url = normalizeYouTubeUrl(rawUrl);

    if (!ytdl.validateURL(url)) {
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
    const footer = bot.getSettings ? bot.getSettings().brandFooter : '⚡ CatHaxor YTDL';
    const waitMsg = await bot.sendMessage(
        chatId,
        `${isAuto ? '👀 <b>YouTube Link Detected!</b>\n' : ''}⏳ <i>Fetching YouTube ${isShort ? 'Short' : 'Video'} info...</i>`,
        { parse_mode: 'HTML', reply_to_message_id: messageId }
    );

    let outPath = null;

    try {
        const info = await ytdl.getInfo(url);
        const details = info.videoDetails;
        const title = escapeHtml(details.title || 'YouTube Video');
        const author = escapeHtml(details.author?.name || 'Unknown');
        const durationSec = Number(details.lengthSeconds || 0);
        const durationStr = formatDuration(durationSec);

        const muxedFormats = ytdl.filterFormats(info.formats, 'videoandaudio')
            .filter(f => f.container === 'mp4' || f.mimeType?.includes('mp4'));

        let chosen = muxedFormats
            .filter(f => !f.contentLength || Number(f.contentLength) <= MAX_TG_BYTES)
            .sort((a, b) => (parseInt(b.qualityLabel) || 0) - (parseInt(a.qualityLabel) || 0))[0];

        if (!chosen) {
            chosen = ytdl.chooseFormat(info.formats, { quality: 'lowest', filter: 'videoandaudio' });
        }

        if (!chosen) throw new Error('NO_PLAYABLE_FORMAT');
        if (chosen.contentLength && Number(chosen.contentLength) > MAX_TG_BYTES) {
            throw new Error('FILE_TOO_LARGE');
        }

        await bot.editMessageText(
            `📥 <b>Downloading ${isShort ? 'YouTube Short' : 'YouTube Video'}...</b>\n` +
            `━━━━━━━━━━━━━━━━━━━━━━\n` +
            `🎬 <b>Title:</b> ${title}\n` +
            `📺 <b>Channel:</b> ${author}\n` +
            `⏱️ <b>Duration:</b> <code>${durationStr}</code> | <b>Quality:</b> <code>${chosen.qualityLabel || 'MP4'}</code>`,
            { chat_id: chatId, message_id: waitMsg.message_id, parse_mode: 'HTML' }
        ).catch(() => {});

        outPath = path.join(TEMP_DIR, `yt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.mp4`);
        const stream = ytdl.downloadFromInfo(info, { format: chosen });
        const finalBytes = await downloadToFile(stream, outPath);

        await bot.editMessageText(
            `📤 <b>Uploading to Telegram (${formatSize(finalBytes)})...</b>`,
            { chat_id: chatId, message_id: waitMsg.message_id, parse_mode: 'HTML' }
        ).catch(() => {});

        const caption =
            `🎬 <b>${title}</b>\n` +
            `━━━━━━━━━━━━━━━━━━━━━━\n` +
            `📺 <b>Channel:</b> ${author}\n` +
            `⏱️ <b>Duration:</b> <code>${durationStr}</code> | 🎞️ <code>${chosen.qualityLabel || 'MP4'}</code>\n` +
            `📦 <b>Size:</b> <code>${formatSize(finalBytes)}</code>\n` +
            `<i>${escapeHtml(footer)}</i>`;

        await bot.sendVideo(chatId, outPath, {
            caption,
            parse_mode: 'HTML',
            duration: durationSec || undefined,
            supports_streaming: true,
            reply_to_message_id: messageId
        });

        await bot.deleteMessage(chatId, waitMsg.message_id).catch(() => {});

    } catch (err) {
        let reason = err.message || 'Unknown error';
        if (reason === 'FILE_TOO_LARGE') {
            reason = 'Video exceeds Telegram 50MB Bot limit. Try /yta for Audio Only!';
        } else if (reason === 'NO_PLAYABLE_FORMAT') {
            reason = 'No downloadable MP4 format found for this video.';
        }

        await bot.editMessageText(
            `❌ <b>YouTube Download Failed!</b>\n<i>${escapeHtml(reason)}</i>`,
            { chat_id: chatId, message_id: waitMsg.message_id, parse_mode: 'HTML' }
        ).catch(() => {});
    } finally {
        if (outPath && fs.existsSync(outPath)) {
            try { fs.unlinkSync(outPath); } catch (_) {}
        }
    }
}

module.exports = (bot) => {

    // ==========================================
    // 👀 AUTO-DETECT YOUTUBE & SHORTS LINKS
    // ==========================================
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

    // ==========================================
    // 🎬 COMMAND: /yt, /ytdl, /ytshorts
    // ==========================================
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
                `💡 <i>Supports regular YouTube videos, Shorts, and youtu.be links (max 49MB).</i>`,
                { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
            );
        }
        await handleYouTubeVideoDownload(bot, msg, rawUrl, false);
    });

    // ==========================================
    // 🎵 COMMAND: /yta, /ytmp3 (AUDIO ONLY)
    // ==========================================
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

        const url = normalizeYouTubeUrl(rawUrl);
        if (!ytdl.validateURL(url)) {
            return bot.sendMessage(chatId, `⚠️ <b>Invalid YouTube URL!</b>`, { parse_mode: 'HTML', reply_to_message_id: messageId });
        }

        const waitMsg = await bot.sendMessage(chatId, `⏳ <i>Extracting YouTube audio track...</i>`, { parse_mode: 'HTML', reply_to_message_id: messageId });
        let outPath = null;

        try {
            const info = await ytdl.getInfo(url);
            const details = info.videoDetails;
            const rawTitle = details.title || 'YouTube Audio';
            const title = escapeHtml(rawTitle);
            const author = details.author?.name || 'YouTube';
            const durationSec = Number(details.lengthSeconds || 0);
            const footer = bot.getSettings ? bot.getSettings().brandFooter : '⚡ CatHaxor YTDL Audio';

            const audioFormats = ytdl.filterFormats(info.formats, 'audioonly');
            const chosen = audioFormats
                .filter(f => !f.contentLength || Number(f.contentLength) <= MAX_TG_BYTES)
                .sort((a, b) => (b.audioBitrate || 0) - (a.audioBitrate || 0))[0]
                || ytdl.chooseFormat(info.formats, { quality: 'highestaudio', filter: 'audioonly' });

            if (!chosen) throw new Error('NO_AUDIO_FORMAT');

            const ext = chosen.container === 'mp4' ? 'm4a' : (chosen.container || 'mp3');
            outPath = path.join(TEMP_DIR, `yta_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.${ext}`);

            await bot.editMessageText(`📥 <b>Downloading Audio...</b>\n🎵 <i>${title}</i>`, { chat_id: chatId, message_id: waitMsg.message_id, parse_mode: 'HTML' }).catch(() => {});

            const stream = ytdl.downloadFromInfo(info, { format: chosen });
            const finalBytes = await downloadToFile(stream, outPath);

            await bot.sendAudio(chatId, outPath, {
                caption: `🎵 <b>${title}</b>\n📦 <b>Size:</b> <code>${formatSize(finalBytes)}</code>\n<i>${escapeHtml(footer)}</i>`,
                parse_mode: 'HTML',
                title: rawTitle.slice(0, 64),
                performer: author.slice(0, 64),
                duration: durationSec || undefined,
                reply_to_message_id: messageId
            });

            await bot.deleteMessage(chatId, waitMsg.message_id).catch(() => {});
        } catch (err) {
            const reason = err.message === 'FILE_TOO_LARGE' ? 'Audio exceeds Telegram 50MB Bot limit.' : (err.message || 'Audio extraction failed.');
            await bot.editMessageText(`❌ <b>Audio Download Failed!</b>\n<i>${escapeHtml(reason)}</i>`, { chat_id: chatId, message_id: waitMsg.message_id, parse_mode: 'HTML' }).catch(() => {});
        } finally {
            if (outPath && fs.existsSync(outPath)) {
                try { fs.unlinkSync(outPath); } catch (_) {}
            }
        }
    });
};
