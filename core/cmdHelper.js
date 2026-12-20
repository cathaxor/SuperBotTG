const axios = require('axios');

// Shared pre-configured Axios instance with safe timeout & browser User-Agent
const http = axios.create({
    timeout: 25000,
    headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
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

// Try Telegram direct URL upload first, then automatic Axios stream fallback
async function sendVideoSmart(bot, chatId, videoUrl, opts = {}) {
    try {
        return await bot.sendVideo(chatId, videoUrl, { supports_streaming: true, ...opts });
    } catch {
        const res = await http.get(videoUrl, { responseType: 'stream', timeout: 45000 });
        return await bot.sendVideo(chatId, res.data, { supports_streaming: true, ...opts });
    }
}

async function sendAudioSmart(bot, chatId, audioUrl, opts = {}) {
    try {
        return await bot.sendAudio(chatId, audioUrl, opts);
    } catch {
        const res = await http.get(audioUrl, { responseType: 'stream', timeout: 45000 });
        return await bot.sendAudio(chatId, res.data, opts);
    }
}

module.exports = {
    http,
    escapeHtml,
    getFooter,
    truncate,
    safeEdit,
    safeDelete,
    sendVideoSmart,
    sendAudioSmart
};
