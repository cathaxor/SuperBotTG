const axios = require('axios');
const fs = require('fs');
const path = require('path');

const TEMP_DIR = path.join(__dirname, '../temp');
const MAX_TG_BYTES = 49 * 1024 * 1024; // ~49MB safe Telegram Bot API upload limit

// Generous timeouts so slow APIs and large media downloads never fail prematurely
const TIMEOUTS = {
    API: 90000,           // 90s for general / AI / utility APIs
    DOWNLOAD_API: 150000, // 2.5 min for media extraction APIs
    MEDIA_STREAM: 300000  // 5 min for downloading & streaming large video/audio files
};

const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// Shared pre-configured Axios instance for standard APIs (90s default timeout)
const http = axios.create({
    timeout: TIMEOUTS.API,
    maxRedirects: 10,
    headers: {
        'User-Agent': BROWSER_UA,
        'Accept': 'application/json, text/plain, */*'
    }
});

// Dedicated Axios instance for heavy media downloads & streaming (5m timeout)
const downloadHttp = axios.create({
    timeout: TIMEOUTS.MEDIA_STREAM,
    maxRedirects: 10,
    maxContentLength: 55 * 1024 * 1024,
    maxBodyLength: 55 * 1024 * 1024,
    headers: {
        'User-Agent': BROWSER_UA,
        'Accept': '*/*'
    }
});

const escapeHtml = (str = '') =>
    String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const getFooter = (bot) => {
    const raw = typeof bot?.getSettings === 'function' ? bot.getSettings().brandFooter : '';
    return escapeHtml(raw || '⚡ Powered by SuperBotTG');
};

const truncate = (str = '', max = 3800) => {
    const s = String(str);
    return s.length > max ? s.slice(0, max) + '\n\n... [Truncated]' : s;
};

const formatSize = (bytes) => {
    if (!bytes || Number.isNaN(Number(bytes))) return 'Unknown';
    return `${(Number(bytes) / (1024 * 1024)).toFixed(2)} MB`;
};

const formatDuration = (sec) => {
    const s = Math.floor(Number(sec) || 0);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    return `${m}:${String(r).padStart(2, '0')}`;
};

// Wrap any promise (such as third-party downloader libraries) with a generous timeout
function withTimeout(promise, ms = TIMEOUTS.DOWNLOAD_API, label = 'REQUEST_TIMEOUT') {
    let timer;
    const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(label)), ms);
    });
    return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

const safeEdit = (bot, chatId, messageId, text, extra = {}) =>
    bot.editMessageText(text, {
        chat_id: chatId,
        message_id: messageId,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
        ...extra
    }).catch(() =>
        bot.editMessageText(text.replace(/<[^>]+>/g, ''), {
            chat_id: chatId,
            message_id: messageId,
            disable_web_page_preview: true
        }).catch(() => {})
    );

const safeDelete = (bot, chatId, messageId) =>
    bot.deleteMessage(chatId, messageId).catch(() => {});

// Download a media URL to a temporary file with 5-minute timeout & 49MB Telegram cap guard
async function downloadUrlToTempFile(url, ext = 'mp4', extraHeaders = {}) {
    if (!fs.existsSync(TEMP_DIR)) fs.mkdirSync(TEMP_DIR, { recursive: true });
    const tempPath = path.join(TEMP_DIR, `dl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`);

    const res = await downloadHttp.get(url, {
        responseType: 'stream',
        timeout: TIMEOUTS.MEDIA_STREAM,
        headers: {
            'User-Agent': BROWSER_UA,
            ...extraHeaders
        }
    });

    const contentType = String(res.headers['content-type'] || '');
    if (/text\/html|application\/json|text\/plain/i.test(contentType)) {
        res.data.destroy();
        throw new Error('INVALID_MEDIA_RESPONSE');
    }

    const contentLen = Number(res.headers['content-length'] || 0);
    if (contentLen > MAX_TG_BYTES) {
        res.data.destroy();
        throw new Error('FILE_TOO_LARGE');
    }

    return new Promise((resolve, reject) => {
        const writer = fs.createWriteStream(tempPath);
        let downloaded = 0;
        let aborted = false;

        const cleanup = () => {
            try { if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath); } catch {}
        };

        res.data.on('data', (chunk) => {
            downloaded += chunk.length;
            if (downloaded > MAX_TG_BYTES && !aborted) {
                aborted = true;
                res.data.destroy(new Error('FILE_TOO_LARGE'));
                writer.destroy();
                cleanup();
            }
        });

        res.data.on('error', (err) => {
            writer.destroy();
            cleanup();
            reject(err);
        });

        writer.on('error', (err) => {
            res.data.destroy();
            cleanup();
            reject(err);
        });

        writer.on('finish', () => {
            if (!aborted) {
                if (downloaded < 1024) {
                    cleanup();
                    return reject(new Error('EMPTY_MEDIA_FILE'));
                }
                resolve({ filePath: tempPath, size: downloaded });
            }
        });

        res.data.pipe(writer);
    });
}

// Universal multi-platform extractor via PikoSave API (YouTube, FB, TikTok, IG, X, Pinterest, SoundCloud)
async function extractViaPikoSave(url) {
    const res = await http.post(
        'https://pikosave.com/api/v1/extract',
        { url },
        {
            timeout: TIMEOUTS.DOWNLOAD_API,
            headers: {
                'Content-Type': 'application/json',
                'Origin': 'https://pikosave.com',
                'Referer': 'https://pikosave.com/'
            }
        }
    );
    const data = res.data?.data;
    if (!res.data?.success || !data) throw new Error('PikoSave returned no media');

    const variants = Array.isArray(data.videoVariants) ? data.videoVariants : [];
    const underLimit = variants.filter(v => v?.downloadUrl && (!v.fileSize || Number(v.fileSize) <= MAX_TG_BYTES));
    const preferred =
        underLimit.find(v => v.recommended && !v.watermark) ||
        underLimit.find(v => !v.watermark && v.format === 'mp4') ||
        underLimit[0] ||
        variants.find(v => v?.downloadUrl);

    const audioFormats = data.audio?.audioFormats || {};
    const audioUrl =
        audioFormats['mp3-192'] ||
        audioFormats['mp3-128'] ||
        audioFormats['m4a'] ||
        audioFormats['mp3-320'] ||
        data.audio?.downloadUrl ||
        null;

    return {
        title: data.title || 'Media Download',
        author: data.author?.nickname || data.author?.username || '',
        duration: Number(data.duration || 0),
        videoUrl: preferred?.downloadUrl || null,
        quality: preferred?.resolution || preferred?.label || 'MP4',
        audioUrl,
        platform: data.platform || ''
    };
}

// Try Telegram direct URL upload first, then fallback to safe local temp-file download & upload (5m timeout)
async function sendVideoSmart(bot, chatId, videoUrl, opts = {}, extraHeaders = {}) {
    try {
        return await bot.sendVideo(chatId, videoUrl, { supports_streaming: true, ...opts });
    } catch {
        const { filePath } = await downloadUrlToTempFile(videoUrl, 'mp4', extraHeaders);
        try {
            return await bot.sendVideo(
                chatId,
                filePath,
                { supports_streaming: true, ...opts },
                { filename: 'video.mp4', contentType: 'video/mp4' }
            );
        } finally {
            try { if (fs.existsSync(filePath)) fs.unlinkSync(filePath); } catch {}
        }
    }
}

async function sendAudioSmart(bot, chatId, audioUrl, opts = {}, extraHeaders = {}) {
    try {
        return await bot.sendAudio(chatId, audioUrl, opts);
    } catch {
        const { filePath } = await downloadUrlToTempFile(audioUrl, 'mp3', extraHeaders);
        try {
            return await bot.sendAudio(
                chatId,
                filePath,
                opts,
                { filename: 'audio.mp3', contentType: 'audio/mpeg' }
            );
        } finally {
            try { if (fs.existsSync(filePath)) fs.unlinkSync(filePath); } catch {}
        }
    }
}

async function sendPhotoSmart(bot, chatId, photoUrl, opts = {}, extraHeaders = {}) {
    try {
        return await bot.sendPhoto(chatId, photoUrl, opts);
    } catch {
        const res = await downloadHttp.get(photoUrl, {
            responseType: 'arraybuffer',
            timeout: TIMEOUTS.DOWNLOAD_API,
            headers: { 'User-Agent': BROWSER_UA, ...extraHeaders }
        });
        return await bot.sendPhoto(
            chatId,
            Buffer.from(res.data),
            opts,
            { filename: 'image.jpg', contentType: 'image/jpeg' }
        );
    }
}

module.exports = {
    TEMP_DIR,
    MAX_TG_BYTES,
    TIMEOUTS,
    BROWSER_UA,
    http,
    downloadHttp,
    escapeHtml,
    getFooter,
    truncate,
    formatSize,
    formatDuration,
    withTimeout,
    safeEdit,
    safeDelete,
    downloadUrlToTempFile,
    extractViaPikoSave,
    sendVideoSmart,
    sendAudioSmart,
    sendPhotoSmart
};
