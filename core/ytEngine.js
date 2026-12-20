const fs = require('fs');
const path = require('path');
const { TEMP_DIR, MAX_TG_BYTES, TIMEOUTS, withTimeout } = require('./cmdHelper');

let ytdlLibPromise = null;

async function loadYtdlLib() {
    if (!ytdlLibPromise) {
        ytdlLibPromise = import('@distube/ytdl-core');
    }
    return ytdlLibPromise;
}

const YT_URL_REGEX = /(https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com\/(?:watch\?[^\s]+|shorts\/[a-zA-Z0-9_-]{11}[^\s]*|live\/[a-zA-Z0-9_-]{11}[^\s]*)|youtu\.be\/[a-zA-Z0-9_-]{11}[^\s]*))/i;

function normalizeYouTubeUrl(rawUrl) {
    const clean = String(rawUrl || '').trim();
    const shortsMatch = clean.match(/youtube\.com\/(?:shorts|live)\/([a-zA-Z0-9_-]{11})/i);
    if (shortsMatch) return `https://www.youtube.com/watch?v=${shortsMatch[1]}`;
    const shortLink = clean.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/i);
    if (shortLink) return `https://www.youtube.com/watch?v=${shortLink[1]}`;
    return clean;
}

function isYouTubeUrl(rawUrl) {
    return YT_URL_REGEX.test(String(rawUrl || '').trim());
}

function streamToTempFile(stream, destPath, timeoutMs = TIMEOUTS.MEDIA_STREAM) {
    return new Promise((resolve, reject) => {
        if (!fs.existsSync(TEMP_DIR)) fs.mkdirSync(TEMP_DIR, { recursive: true });
        const writer = fs.createWriteStream(destPath);
        let downloaded = 0;
        let settled = false;

        const cleanup = () => {
            try { if (fs.existsSync(destPath)) fs.unlinkSync(destPath); } catch {}
        };

        const finishErr = (err) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            try { stream.destroy(); } catch {}
            try { writer.destroy(); } catch {}
            cleanup();
            reject(err);
        };

        const timer = setTimeout(() => {
            finishErr(new Error('DOWNLOAD_TIMEOUT'));
        }, timeoutMs);

        stream.on('data', (chunk) => {
            downloaded += chunk.length;
            if (downloaded > MAX_TG_BYTES) {
                finishErr(new Error('FILE_TOO_LARGE'));
            }
        });

        stream.on('error', finishErr);
        writer.on('error', finishErr);
        writer.on('finish', () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            if (downloaded < 1024) {
                cleanup();
                return reject(new Error('EMPTY_STREAM'));
            }
            resolve(downloaded);
        });

        stream.pipe(writer);
    });
}

// Fetch YouTube info prioritizing clients that expose direct muxed MP4 + high-bitrate audio URLs
async function fetchYouTubeInfo(rawUrl, needMuxedVideo = true) {
    const url = normalizeYouTubeUrl(rawUrl);
    const { Ytdl, Client, parseVideoId } = await loadYtdlLib();

    const videoId = parseVideoId(url);
    if (!videoId) throw new Error('INVALID_YOUTUBE_URL');

    const clientGroups = needMuxedVideo
        ? [[Client.WebEmbedded, Client.Tv], [Client.Mweb], [Client.VisionOS]]
        : [[Client.WebEmbedded, Client.Tv, Client.VisionOS], [Client.Mweb]];

    let lastErr = null;
    for (const clients of clientGroups) {
        try {
            const yt = new Ytdl({ clients });
            const info = await withTimeout(yt.getInfo(url), TIMEOUTS.DOWNLOAD_API, 'YT_INFO_TIMEOUT');
            const formats = Array.isArray(info?.formats) ? info.formats : [];

            if (needMuxedVideo) {
                const muxed = formats.filter(f => f.hasVideo && f.hasAudio && f.url);
                if (muxed.length > 0) return { yt, info, formats };
            } else {
                const audio = formats.filter(f => f.hasAudio && f.url);
                if (audio.length > 0) return { yt, info, formats };
            }
        } catch (err) {
            lastErr = err;
        }
    }

    if (lastErr) throw lastErr;
    throw new Error(needMuxedVideo ? 'NO_PLAYABLE_FORMAT' : 'NO_AUDIO_FORMAT');
}

async function downloadYouTubeVideo(rawUrl) {
    const { yt, info, formats } = await fetchYouTubeInfo(rawUrl, true);
    const details = info.videoDetails || {};

    const muxedFormats = formats.filter(f => f.hasVideo && f.hasAudio && f.url);
    const mp4Muxed = muxedFormats.filter(f => f.container === 'mp4' || f.mimeType?.includes('mp4'));
    const pool = mp4Muxed.length > 0 ? mp4Muxed : muxedFormats;

    const chosen = pool
        .filter(f => !f.contentLength || Number(f.contentLength) <= MAX_TG_BYTES)
        .sort((a, b) => (parseInt(b.qualityLabel) || 0) - (parseInt(a.qualityLabel) || 0))[0]
        || pool[0];

    if (!chosen) throw new Error('NO_PLAYABLE_FORMAT');
    if (chosen.contentLength && Number(chosen.contentLength) > MAX_TG_BYTES) {
        throw new Error('FILE_TOO_LARGE');
    }

    const outPath = path.join(TEMP_DIR, `yt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.mp4`);
    const stream = yt.download(info, { format: chosen });
    const size = await streamToTempFile(stream, outPath, TIMEOUTS.MEDIA_STREAM);

    return {
        filePath: outPath,
        size,
        title: details.title || 'YouTube Video',
        author: details.author?.name || 'YouTube',
        duration: Number(details.lengthSeconds || 0),
        quality: chosen.qualityLabel || 'MP4'
    };
}

async function downloadYouTubeAudio(rawUrl) {
    const { yt, info, formats } = await fetchYouTubeInfo(rawUrl, false);
    const details = info.videoDetails || {};

    const audioOnly = formats.filter(f => f.hasAudio && !f.hasVideo && f.url);
    const pool = audioOnly.length > 0 ? audioOnly : formats.filter(f => f.hasAudio && f.url);

    // Prefer MP4/M4A container (native Telegram audio support) sorted by bitrate
    const m4aPool = pool.filter(f => f.container === 'mp4' || f.mimeType?.includes('mp4'));
    const candidates = m4aPool.length > 0 ? m4aPool : pool;

    const chosen = candidates
        .filter(f => !f.contentLength || Number(f.contentLength) <= MAX_TG_BYTES)
        .sort((a, b) => (b.audioBitrate || 0) - (a.audioBitrate || 0))[0]
        || candidates[0];

    if (!chosen) throw new Error('NO_AUDIO_FORMAT');
    if (chosen.contentLength && Number(chosen.contentLength) > MAX_TG_BYTES) {
        throw new Error('FILE_TOO_LARGE');
    }

    const ext = chosen.container === 'mp4' ? 'm4a' : (chosen.container || 'm4a');
    const outPath = path.join(TEMP_DIR, `yta_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.${ext}`);
    const stream = yt.download(info, { format: chosen });
    const size = await streamToTempFile(stream, outPath, TIMEOUTS.MEDIA_STREAM);

    return {
        filePath: outPath,
        ext,
        size,
        title: details.title || 'YouTube Audio',
        author: details.author?.name || 'YouTube',
        duration: Number(details.lengthSeconds || 0),
        bitrate: chosen.audioBitrate || 128
    };
}

module.exports = {
    YT_URL_REGEX,
    normalizeYouTubeUrl,
    isYouTubeUrl,
    downloadYouTubeVideo,
    downloadYouTubeAudio
};
