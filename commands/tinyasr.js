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
    resolveUserLangArg,
    transcribeSmart
} = require('../core/tinyAsrEngine');
const { askTextAi, markdownToTelegramHtml } = require('../core/aiClient');
const { translateText, resolveLang } = require('./translate');

// ==========================================
// 🎙️ ULTRA MULTI-LANGUAGE VOICE & SONG TRANSCRIBER (/tinyasr, /stt, /transcribe)
// Hybrid Dual-Engine Architecture:
//   • 🚀 Ultra Pro Mode: Groq Whisper Large v3 (99+ Languages, Songs + Music, M4A/MP4/MP3/OGG/WAV/FLAC)
//   • ⚡ Offline Mode:   Telegram TinyASR WASM + TinyLID (97 Languages, 100% offline, zero API key)
//   • ☁️ Edge Backup:    Cloudflare Workers AI Whisper v3
// ==========================================

const MAX_AUDIO_BYTES = 19.5 * 1024 * 1024; // ~19.5MB Telegram Bot API getFile limit (20MB)

function getAudioTarget(msg) {
    const check = (m) => {
        if (!m) return null;
        if (m.voice) {
            return {
                fileId: m.voice.file_id,
                ext: 'oga',
                size: m.voice.file_size || 0,
                duration: m.voice.duration || 0,
                isSong: false,
                label: 'Voice Note'
            };
        }
        if (m.audio) {
            const name = String(m.audio.file_name || '');
            const mime = String(m.audio.mime_type || '');
            let ext = (name.match(/\.([a-z0-9]{2,5})$/i)?.[1] || '').toLowerCase();
            if (!ext) {
                if (/mp4|m4a|aac/i.test(mime)) ext = 'm4a';
                else if (/ogg|opus/i.test(mime)) ext = 'ogg';
                else if (/wav/i.test(mime)) ext = 'wav';
                else if (/flac/i.test(mime)) ext = 'flac';
                else ext = 'mp3';
            }
            return {
                fileId: m.audio.file_id,
                ext,
                size: m.audio.file_size || 0,
                duration: m.audio.duration || 0,
                isSong: true,
                label: m.audio.title || name || 'Song / Audio'
            };
        }
        if (m.video_note) {
            return {
                fileId: m.video_note.file_id,
                ext: 'mp4',
                size: m.video_note.file_size || 0,
                duration: m.video_note.duration || 0,
                isSong: false,
                label: 'Video Note'
            };
        }
        if (m.video) {
            return {
                fileId: m.video.file_id,
                ext: 'mp4',
                size: m.video.file_size || 0,
                duration: m.video.duration || 0,
                isSong: true,
                label: m.video.file_name || 'Video Audio'
            };
        }
        if (m.document) {
            const mime = String(m.document.mime_type || '');
            const name = String(m.document.file_name || '');
            if (/^(?:audio|video)\//i.test(mime) || /\.(ogg|oga|opus|mp3|wav|m4a|flac|aac|mp4|webm)$/i.test(name)) {
                const ext = (name.match(/\.([a-z0-9]{2,5})$/i)?.[1] || 'mp3').toLowerCase();
                return {
                    fileId: m.document.file_id,
                    ext,
                    size: m.document.file_size || 0,
                    duration: 0,
                    isSong: /\.(mp3|m4a|flac|aac|mp4)$/i.test(name),
                    label: name || 'Media File'
                };
            }
        }
        return null;
    };
    return check(msg.reply_to_message) || check(msg);
}

async function downloadTelegramAudioToTemp(bot, target) {
    if (target.size && target.size > MAX_AUDIO_BYTES) {
        throw new Error('File exceeds Telegram 20MB bot download limit. Please send a clip under 19MB.');
    }
    if (!fs.existsSync(TEMP_DIR)) fs.mkdirSync(TEMP_DIR, { recursive: true });
    const fileUrl = await bot.getFileLink(target.fileId);
    const outPath = path.join(TEMP_DIR, `asr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.${target.ext}`);

    const res = await downloadHttp.get(fileUrl, {
        responseType: 'arraybuffer',
        timeout: 60000,
        maxContentLength: MAX_AUDIO_BYTES + 1024 * 1024
    });
    const buf = Buffer.from(res.data);
    if (!buf.length) throw new Error('Downloaded audio is empty.');
    fs.writeFileSync(outPath, buf);
    return outPath;
}

function buildAsrCard(bot, res, target) {
    const langInfo = res.langInfo || { code: 'auto', name: 'Auto-Detected', flag: '🌐' };
    const autoBadge = res.autoDetected
        ? (res.autoDetected.confidence ? ` <i>(Auto ${res.autoDetected.confidence}%)</i>` : ' <i>(Auto-Detected)</i>')
        : '';
    const durSec = Math.round(res.durationSec || target?.duration || 0);
    const speedX = res.rtf > 0 ? `${(1 / res.rtf).toFixed(1)}× realtime` : `${res.inferenceMs}ms`;
    const headerTitle = target?.isSong ? '🎵 ULTRA SONG &amp; AUDIO TRANSCRIPT' : '🎙️ MULTI-LANGUAGE VOICE TRANSCRIPT';
    const body = res.text
        ? `<blockquote>${escapeHtml(truncate(res.text, 3100))}</blockquote>`
        : `<i>(No clear vocals/speech detected in this audio.)</i>`;

    return (
        `<b>${headerTitle}</b>\n` +
        `━━━━━━━━━━━━━━━━━━━━━━\n` +
        `🗣️ <b>Language:</b> ${escapeHtml(langInfo.flag + ' ' + langInfo.name)}${autoBadge}\n` +
        `⏱️ <b>Duration:</b> <code>${formatDuration(durSec)}</code>  ·  ⚡ <code>${(res.inferenceMs / 1000).toFixed(2)}s</code> <i>(${speedX})</i>\n\n` +
        `${body}\n\n` +
        `⚙️ <i>${escapeHtml(res.engineLabel || 'Ultra ASR')}</i> • <i>${getFooter(bot)}</i>`
    );
}

function buildAsrKeyboard(sid, activeCode, activeMode) {
    return {
        inline_keyboard: [
            [
                { text: activeMode === 'pro' ? '✅ 🚀 Ultra Pro (99+ Lang)' : '🚀 Ultra Pro (99+ Lang)', callback_data: `asr_eng_${sid}_pro` },
                { text: activeMode === 'offline' ? '✅ ⚡ TinyASR Offline' : '⚡ TinyASR Offline', callback_data: `asr_eng_${sid}_offline` }
            ],
            [
                { text: activeCode === 'bn' ? '✅ 🇧🇩 বাংলা' : '🇧🇩 বাংলা', callback_data: `asr_re_${sid}_bn` },
                { text: activeCode === 'en' ? '✅ 🇺🇸 EN' : '🇺🇸 EN', callback_data: `asr_re_${sid}_en` },
                { text: activeCode === 'hi' ? '✅ 🇮🇳 HI' : '🇮🇳 HI', callback_data: `asr_re_${sid}_hi` },
                { text: activeCode === 'ar' ? '✅ 🇸🇦 AR' : '🇸🇦 AR', callback_data: `asr_re_${sid}_ar` }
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
                `🎙️ <b>ULTRA VOICE &amp; SONG TRANSCRIBER (99+ LANGS)</b>\n` +
                `━━━━━━━━━━━━━━━━━━━━━━\n` +
                `› <b>Auto-Detect (Any Language / Song):</b> Reply to any Voice Note, Song (<code>.m4a</code>/<code>.mp3</code>), Audio, Video Note or Video with <code>/tinyasr</code> or <code>/stt</code>\n` +
                `› <b>Force Any Language:</b> <code>/tinyasr bn</code>, <code>/tinyasr en</code>, <code>/tinyasr hi</code>, <code>/tinyasr ur</code>, <code>/tinyasr ar</code>, <code>/tinyasr ja</code>, <code>/tinyasr ko</code>, <code>/tinyasr es</code>...\n` +
                `› <b>100% Offline WASM Mode:</b> <code>/tinyasr offline</code> or <code>/tinyasr offline bn</code>\n\n` +
                `🚀 <i>Dual Engine: <b>Whisper Large v3 (99+ Lang &amp; Songs)</b> + <b>Telegram TinyASR Offline WASM (97 Langs)</b>!</i>`,
                { parse_mode: 'HTML', reply_to_message_id: messageId }
            );
        }

        // Parse optional args: e.g. "offline bn", "pro en", "bn", "ja"
        const tokens = String(rawArg || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
        let mode = 'auto';
        let lang = 'auto';

        for (const tok of tokens) {
            if (tok === 'offline' || tok === 'wasm' || tok === 'local') {
                mode = 'offline';
            } else if (tok === 'pro' || tok === 'ultra' || tok === 'whisper') {
                mode = 'pro';
            } else {
                const resolved = resolveUserLangArg(tok);
                if (resolved) lang = resolved;
            }
        }

        const waitMsg = await bot.sendMessage(
            chatId,
            target.isSong
                ? '🎵 <i>Downloading song/audio &amp; preparing 99+ language detector...</i>'
                : '🎙️ <i>Downloading audio &amp; initializing multi-language detector...</i>',
            { parse_mode: 'HTML', reply_to_message_id: messageId }
        );

        let tempAudioPath = null;
        try {
            tempAudioPath = await downloadTelegramAudioToTemp(bot, target);

            let lastEdit = 0;
            const res = await transcribeSmart(tempAudioPath, {
                lang,
                mode,
                isSong: target.isSong,
                onStatus: (statusHtml) => {
                    const now = Date.now();
                    if (now - lastEdit > 1200) {
                        lastEdit = now;
                        safeEdit(bot, chatId, waitMsg.message_id, statusHtml);
                    }
                }
            });

            const activeCode = res.langInfo?.code || 'auto';
            const activeMode = res.engineMode || 'pro';
            const sid = saveSession({
                target,
                text: res.text || '',
                langCode: activeCode,
                mode: activeMode
            });

            await safeEdit(
                bot,
                chatId,
                waitMsg.message_id,
                buildAsrCard(bot, res, target),
                { reply_markup: buildAsrKeyboard(sid, activeCode, activeMode) }
            );
        } catch (err) {
            await safeEdit(
                bot,
                chatId,
                waitMsg.message_id,
                `❌ <b>Transcription Failed</b>\n<i>${escapeHtml(err?.message || 'Could not transcribe this audio.')}</i>`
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

    // Also allow caption "/tinyasr" or "/stt" directly on an audio/voice/video message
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
                    `🌐 <b>AUDIO TRANSLATION (${escapeHtml(langInfo.flag + ' ' + langInfo.name)})</b>\n━━━━━━━━━━━━━━━━━━━━━━\n<blockquote>${escapeHtml(truncate(tr.translated, 3400))}</blockquote>\n\n<i>${getFooter(bot)}</i>`,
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
            bot.answerCallbackQuery(query.id, { text: '📝 Summarizing transcript...' }).catch(() => {});
            try {
                const prompt = sess.target?.isSong
                    ? `Briefly explain the meaning/theme of these song lyrics in natural Bengali (বাংলা) with 3-4 crisp bullet points:\n\n${sess.text}`
                    : `Summarize this voice transcript clearly in concise bullet points (reply in Bengali if Bengali, otherwise English):\n\n${sess.text}`;
                const ai = await askTextAi(prompt, 'You are a helpful bilingual assistant.', { maxTokens: 900, temperature: 0.3 });
                await bot.sendMessage(
                    chatId,
                    `📝 <b>${sess.target?.isSong ? 'SONG MEANING &amp; SUMMARY' : 'VOICE NOTE SUMMARY'}</b>\n━━━━━━━━━━━━━━━━━━━━━━\n${markdownToTelegramHtml(truncate(ai.text, 3400))}\n\n⚙️ <i>${escapeHtml(ai.engine)}</i> • <i>${getFooter(bot)}</i>`,
                    { parse_mode: 'HTML', reply_to_message_id: msgId }
                );
            } catch {
                bot.answerCallbackQuery(query.id, { text: '❌ AI Summary failed.', show_alert: true }).catch(() => {});
            }
            return;
        }

        if (data.startsWith('asr_eng_') || data.startsWith('asr_re_')) {
            const isEng = data.startsWith('asr_eng_');
            const parts = data.split('_');
            const sid = parts[2];
            const val = parts[3];
            const sess = sessions.get(sid);
            if (!sess?.target) {
                return bot.answerCallbackQuery(query.id, { text: '⏳ Session expired. Reply with /tinyasr again!', show_alert: true }).catch(() => {});
            }

            const nextMode = isEng ? val : (sess.mode || 'pro');
            const nextLang = isEng ? 'auto' : val;
            bot.answerCallbackQuery(query.id, {
                text: isEng
                    ? (val === 'offline' ? '⚡ Running TinyASR Offline...' : '🚀 Running Ultra Pro 99+ Lang...')
                    : `Re-transcribing in ${val.toUpperCase()}...`
            }).catch(() => {});

            let tempPath = null;
            try {
                tempPath = await downloadTelegramAudioToTemp(bot, sess.target);
                const res = await transcribeSmart(tempPath, {
                    lang: nextLang,
                    mode: nextMode,
                    isSong: sess.target.isSong,
                    onStatus: (html) => safeEdit(bot, chatId, msgId, html)
                });
                sess.text = res.text || '';
                sess.langCode = res.langInfo?.code || nextLang;
                sess.mode = res.engineMode || nextMode;
                sess.ts = Date.now();

                await safeEdit(bot, chatId, msgId, buildAsrCard(bot, res, sess.target), {
                    reply_markup: buildAsrKeyboard(sid, sess.langCode, sess.mode)
                });
            } catch (err) {
                bot.answerCallbackQuery(query.id, { text: `❌ ${String(err?.message || 'Failed').slice(0, 120)}`, show_alert: true }).catch(() => {});
            } finally {
                if (tempPath && fs.existsSync(tempPath)) {
                    try { fs.unlinkSync(tempPath); } catch {}
                }
            }
        }
    });
};
