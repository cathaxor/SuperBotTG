const fs = require('fs');
const path = require('path');
const {
    TEMP_DIR,
    downloadHttp,
    escapeHtml,
    getFooter,
    truncate,
    formatDuration,
    safeEdit
} = require('../core/cmdHelper');
const {
    SUPPORTED_LANGS,
    resolveAsrLang,
    transcribeWithTinyAsr
} = require('../core/tinyAsrEngine');
const { askTextAi, markdownToTelegramHtml } = require('../core/aiClient');
const { translateText, resolveLang } = require('./translate');

// ==========================================
// 🎙️ TINYASR OFFLINE VOICE-TO-TEXT STUDIO (/tinyasr, /stt, /transcribe)
// Powered by TelegramMessenger/TinyASR (dkaraush/tinyasr) via Node WASM Worker:
//   • 100% Offline, Unlimited, Zero API Key required
//   • Dedicated Bengali (with English code-switching!), English, Hindi, Urdu, Arabic & more
//   • Auto spoken language detection via TinyLID (4MB)
//   • 1-Tap Switch Language, Translate, AI Summary & Copy buttons
// ==========================================

const MAX_AUDIO_BYTES = 18 * 1024 * 1024; // 18MB Telegram Bot API file cap

function getAudioTarget(msg) {
    const check = (m) => {
        if (!m) return null;
        if (m.voice) {
            return { fileId: m.voice.file_id, ext: 'oga', size: m.voice.file_size || 0, duration: m.voice.duration || 0, label: 'Voice Note' };
        }
        if (m.audio) {
            const name = String(m.audio.file_name || '');
            const ext = (name.match(/\.([a-z0-9]{2,5})$/i)?.[1] || 'mp3').toLowerCase();
            return { fileId: m.audio.file_id, ext, size: m.audio.file_size || 0, duration: m.audio.duration || 0, label: m.audio.title || name || 'Audio' };
        }
        if (m.video_note) {
            return { fileId: m.video_note.file_id, ext: 'mp4', size: m.video_note.file_size || 0, duration: m.video_note.duration || 0, label: 'Video Note' };
        }
        if (m.document) {
            const mime = String(m.document.mime_type || '');
            const name = String(m.document.file_name || '');
            if (/^audio\//i.test(mime) || /\.(ogg|oga|opus|mp3|wav|m4a|flac|aac)$/i.test(name)) {
                const ext = (name.match(/\.([a-z0-9]{2,5})$/i)?.[1] || 'ogg').toLowerCase();
                return { fileId: m.document.file_id, ext, size: m.document.file_size || 0, duration: 0, label: name || 'Audio File' };
            }
        }
        return null;
    };
    return check(msg.reply_to_message) || check(msg);
}

async function downloadTelegramAudioToTemp(bot, target) {
    if (target.size && target.size > MAX_AUDIO_BYTES) {
        throw new Error('Audio file is too large (max 18MB).');
    }
    if (!fs.existsSync(TEMP_DIR)) fs.mkdirSync(TEMP_DIR, { recursive: true });
    const fileUrl = await bot.getFileLink(target.fileId);
    const outPath = path.join(TEMP_DIR, `asr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.${target.ext}`);

    const res = await downloadHttp.get(fileUrl, {
        responseType: 'arraybuffer',
        timeout: 45000,
        maxContentLength: MAX_AUDIO_BYTES + 1024 * 1024
    });
    const buf = Buffer.from(res.data);
    if (!buf.length) throw new Error('Downloaded audio is empty.');
    fs.writeFileSync(outPath, buf);
    return outPath;
}

function buildAsrCard(bot, res) {
    const langInfo = res.langInfo || SUPPORTED_LANGS.bn;
    const autoBadge = res.autoDetected
        ? ` <i>(Auto ${res.autoDetected.confidence}%)</i>`
        : '';
    const speedX = res.rtf > 0 ? `${(1 / res.rtf).toFixed(1)}× realtime` : `${res.inferenceMs}ms`;
    const body = res.text
        ? `<blockquote>${escapeHtml(truncate(res.text, 3100))}</blockquote>`
        : `<i>(No clear speech detected in this audio.)</i>`;

    return (
        `🎙️ <b>TINYASR OFFLINE TRANSCRIPT</b>\n` +
        `━━━━━━━━━━━━━━━━━━━━━━\n` +
        `🗣️ <b>Language:</b> ${escapeHtml(langInfo.flag + ' ' + langInfo.name)}${autoBadge}\n` +
        `⏱️ <b>Audio:</b> <code>${formatDuration(Math.round(res.durationSec || 0))}</code>  ·  ⚡ <code>${(res.inferenceMs / 1000).toFixed(2)}s</code> <i>(${speedX})</i>\n\n` +
        `${body}\n\n` +
        `⚙️ <i>Telegram TinyASR WASM (${escapeHtml(res.modelFile)})</i> • <i>${getFooter(bot)}</i>`
    );
}

function buildAsrKeyboard(sid, activeCode) {
    return {
        inline_keyboard: [
            [
                { text: activeCode === 'bn' ? '✅ 🇧🇩 বাংলা' : '🔄 🇧🇩 বাংলা', callback_data: `asr_re_${sid}_bn` },
                { text: activeCode === 'en' ? '✅ 🇺🇸 English' : '🔄 🇺🇸 English', callback_data: `asr_re_${sid}_en` },
                { text: activeCode === 'hi' ? '✅ 🇮🇳 हिन्दी' : '🔄 🇮🇳 हिन्दी', callback_data: `asr_re_${sid}_hi` }
            ],
            [
                { text: '🌐 Translate', callback_data: `asr_tr_${sid}` },
                { text: '📝 AI Summary', callback_data: `asr_sum_${sid}` },
                { text: '📋 Copy Text', callback_data: `asr_cp_${sid}` }
            ]
        ]
    };
}

module.exports = (bot) => {
    const sessions = new Map();
    const SESSION_TTL = 20 * 60 * 1000;

    const saveSession = (data) => {
        const now = Date.now();
        for (const [k, v] of sessions.entries()) {
            if (now - v.ts > SESSION_TTL) sessions.delete(k);
        }
        if (sessions.size >= 40) {
            const oldest = sessions.keys().next().value;
            if (oldest) sessions.delete(oldest);
        }
        const id = Math.random().toString(36).slice(2, 8);
        sessions.set(id, { ...data, ts: now });
        return id;
    };

    const handleTinyAsr = async (msg, rawArg = '') => {
        const chatId = msg.chat.id;
        const messageId = msg.message_id;
        const target = getAudioTarget(msg);

        if (!target) {
            return bot.sendMessage(
                chatId,
                `🎙️ <b>TINYASR OFFLINE VOICE-TO-TEXT</b>\n` +
                `━━━━━━━━━━━━━━━━━━━━━━\n` +
                `› <b>Auto-Detect:</b> Reply to any Voice Note or Audio with <code>/tinyasr</code> or <code>/stt</code>\n` +
                `› <b>Force Language:</b> <code>/tinyasr bn</code>, <code>/tinyasr en</code>, <code>/tinyasr hi</code>, <code>/tinyasr ur</code>, <code>/tinyasr ar</code>\n` +
                `› <b>Supported:</b> Voice Notes (<code>.oga/.ogg</code>), <code>.mp3</code>, <code>.wav</code> &amp; Audio files\n\n` +
                `⚡ <i>Runs <b>Telegram TinyASR</b> completely offline in WASM (zero API key, supports বাংলা + English code-switching!).</i>`,
                { parse_mode: 'HTML', reply_to_message_id: messageId }
            );
        }

        const argToken = String(rawArg || '').trim().split(/\s+/)[0];
        const parsedLang = argToken ? resolveAsrLang(argToken) : 'auto';
        if (argToken && !parsedLang) {
            const codes = Object.keys(SUPPORTED_LANGS).map(c => `<code>${c}</code>`).join(', ');
            return bot.sendMessage(
                chatId,
                `⚠️ <b>Unsupported language:</b> <code>${escapeHtml(argToken)}</code>\n› <b>Available:</b> <code>auto</code>, ${codes}`,
                { parse_mode: 'HTML', reply_to_message_id: messageId }
            );
        }

        const waitMsg = await bot.sendMessage(chatId, '🎙️ <i>Downloading audio &amp; initializing TinyASR...</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: messageId
        });

        let tempAudioPath = null;
        try {
            tempAudioPath = await downloadTelegramAudioToTemp(bot, target);

            let lastEdit = 0;
            const res = await transcribeWithTinyAsr(tempAudioPath, {
                lang: parsedLang || 'auto',
                onStatus: (statusHtml) => {
                    const now = Date.now();
                    if (now - lastEdit > 1200) {
                        lastEdit = now;
                        safeEdit(bot, chatId, waitMsg.message_id, statusHtml);
                    }
                }
            });

            const sid = saveSession({
                target,
                text: res.text || '',
                langCode: res.langInfo?.code || 'bn'
            });

            await safeEdit(
                bot,
                chatId,
                waitMsg.message_id,
                buildAsrCard(bot, res),
                { reply_markup: buildAsrKeyboard(sid, res.langInfo?.code || 'bn') }
            );
        } catch (err) {
            await safeEdit(
                bot,
                chatId,
                waitMsg.message_id,
                `❌ <b>TinyASR Failed</b>\n<i>${escapeHtml(err?.message || 'Could not transcribe this audio.')}</i>`
            );
        } finally {
            if (tempAudioPath && fs.existsSync(tempAudioPath)) {
                try { fs.unlinkSync(tempAudioPath); } catch {}
            }
        }
    };

    // Main command aliases
    bot.onText(/^\/(?:tinyasr|stt|voice2text|transcribe)(?:@[a-zA-Z0-9_]+)?(?:\s+([\s\S]+))?$/i, (msg, match) => {
        handleTinyAsr(msg, match[1] || '');
    });

    // Also allow caption "/tinyasr" or "/stt" directly on an audio/voice message
    bot.on('message', (msg) => {
        if (!msg.caption || msg.from?.is_bot) return;
        const m = msg.caption.trim().match(/^\/(?:tinyasr|stt|voice2text|transcribe)(?:@[a-zA-Z0-9_]+)?(?:\s+([\s\S]+))?$/i);
        if (m) handleTinyAsr(msg, m[1] || '');
    });

    // Interactive callbacks
    bot.on('callback_query', async (query) => {
        const data = query.data || '';
        if (!data.startsWith('asr_')) return;

        const chatId = query.message?.chat?.id;
        const msgId = query.message?.message_id;

        if (data.startsWith('asr_cp_')) {
            const sid = data.slice('asr_cp_'.length);
            const sess = sessions.get(sid);
            if (!sess?.text) {
                return bot.answerCallbackQuery(query.id, { text: '⏳ Session expired or empty text.', show_alert: true }).catch(() => {});
            }
            bot.answerCallbackQuery(query.id, { text: '📋 Plain text sent below!' }).catch(() => {});
            await bot.sendMessage(chatId, `<code>${escapeHtml(truncate(sess.text, 3800))}</code>`, {
                parse_mode: 'HTML',
                reply_to_message_id: msgId
            }).catch(() => {});
            return;
        }

        if (data.startsWith('asr_tr_')) {
            const sid = data.slice('asr_tr_'.length);
            const sess = sessions.get(sid);
            if (!sess?.text) {
                return bot.answerCallbackQuery(query.id, { text: '⏳ Session expired or empty text.', show_alert: true }).catch(() => {});
            }
            const targetCode = sess.langCode === 'bn' ? 'en' : 'bn';
            const langInfo = resolveLang(targetCode);
            bot.answerCallbackQuery(query.id, { text: `Translating to ${langInfo.name}...` }).catch(() => {});
            try {
                const tr = await translateText(sess.text, langInfo);
                await bot.sendMessage(
                    chatId,
                    `🌐 <b>VOICE TRANSLATION (${escapeHtml(langInfo.flag + ' ' + langInfo.name)})</b>\n━━━━━━━━━━━━━━━━━━━━━━\n<blockquote>${escapeHtml(truncate(tr.translated, 3400))}</blockquote>\n\n<i>${getFooter(bot)}</i>`,
                    { parse_mode: 'HTML', reply_to_message_id: msgId }
                );
            } catch {
                bot.answerCallbackQuery(query.id, { text: '❌ Translation failed.', show_alert: true }).catch(() => {});
            }
            return;
        }

        if (data.startsWith('asr_sum_')) {
            const sid = data.slice('asr_sum_'.length);
            const sess = sessions.get(sid);
            if (!sess?.text) {
                return bot.answerCallbackQuery(query.id, { text: '⏳ Session expired or empty text.', show_alert: true }).catch(() => {});
            }
            bot.answerCallbackQuery(query.id, { text: '📝 Summarizing voice transcript...' }).catch(() => {});
            try {
                const ai = await askTextAi(
                    `Summarize this voice note transcript clearly in concise bullet points (reply in Bengali if the transcript is Bengali, otherwise English):\n\n${sess.text}`,
                    'You are a concise assistant summarizing a transcribed voice message.',
                    { maxTokens: 900, temperature: 0.3 }
                );
                await bot.sendMessage(
                    chatId,
                    `📝 <b>VOICE NOTE SUMMARY</b>\n━━━━━━━━━━━━━━━━━━━━━━\n${markdownToTelegramHtml(truncate(ai.text, 3400))}\n\n⚙️ <i>${escapeHtml(ai.engine)}</i> • <i>${getFooter(bot)}</i>`,
                    { parse_mode: 'HTML', reply_to_message_id: msgId }
                );
            } catch {
                bot.answerCallbackQuery(query.id, { text: '❌ AI Summary failed.', show_alert: true }).catch(() => {});
            }
            return;
        }

        if (data.startsWith('asr_re_')) {
            const parts = data.split('_');
            const sid = parts[2];
            const langCode = parts[3];
            const sess = sessions.get(sid);
            const langInfo = SUPPORTED_LANGS[langCode];
            if (!sess?.target || !langInfo) {
                return bot.answerCallbackQuery(query.id, { text: '⏳ Session expired. Reply with /tinyasr again!', show_alert: true }).catch(() => {});
            }

            bot.answerCallbackQuery(query.id, { text: `Re-transcribing in ${langInfo.name}...` }).catch(() => {});
            let tempPath = null;
            try {
                tempPath = await downloadTelegramAudioToTemp(bot, sess.target);
                const res = await transcribeWithTinyAsr(tempPath, {
                    lang: langInfo,
                    onStatus: (html) => safeEdit(bot, chatId, msgId, html)
                });
                sess.text = res.text || '';
                sess.langCode = langCode;
                sess.ts = Date.now();
                await safeEdit(bot, chatId, msgId, buildAsrCard(bot, res), {
                    reply_markup: buildAsrKeyboard(sid, langCode)
                });
            } catch (err) {
                bot.answerCallbackQuery(query.id, { text: `❌ ${err?.message || 'Failed'}`, show_alert: true }).catch(() => {});
            } finally {
                if (tempPath && fs.existsSync(tempPath)) {
                    try { fs.unlinkSync(tempPath); } catch {}
                }
            }
        }
    });
};
