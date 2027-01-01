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
    transcribeWithTinyAsr
} = require('../core/tinyAsrEngine');

// ==========================================
// 🎙️ 100% OFFLINE TELEGRAM TINYASR (/tinyasr, /stt, /voice2text, /transcribe)
// Powered strictly by dkaraush/tinyasr (TelegramMessenger/TinyASR)
//   • ZERO external APIs, ZERO API keys, ZERO mixed-language hallucinations
//   • Official TinyLID + Silero VAD auto-detection across 75+ languages
//   • Supports Voice Notes (.oga), MP3, M4A, MP4, WAV, FLAC, Video Notes & Videos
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
                label: m.audio.title || name || 'Audio'
            };
        }
        if (m.video_note) {
            return {
                fileId: m.video_note.file_id,
                ext: 'mp4',
                size: m.video_note.file_size || 0,
                duration: m.video_note.duration || 0,
                label: 'Video Note'
            };
        }
        if (m.video) {
            return {
                fileId: m.video.file_id,
                ext: 'mp4',
                size: m.video.file_size || 0,
                duration: m.video.duration || 0,
                label: m.video.file_name || 'Video'
            };
        }
        if (m.document) {
            const mime = String(m.document.mime_type || '');
            const name = String(m.document.file_name || '');
            if (/^(?:audio|video)\//i.test(mime) || /\.(ogg|oga|opus|mp3|wav|m4a|flac|aac|mp4|webm|amr)$/i.test(name)) {
                const ext = (name.match(/\.([a-z0-9]{2,5})$/i)?.[1] || 'mp3').toLowerCase();
                return {
                    fileId: m.document.file_id,
                    ext,
                    size: m.document.file_size || 0,
                    duration: 0,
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
        ? (res.autoDetected.confidence ? ` <i>(Auto ${res.autoDetected.confidence}%)</i>` : ' <i>(Auto)</i>')
        : '';
    const durSec = Math.round(res.durationSec || target?.duration || 0);
    const speedX = res.rtf > 0 ? `${(1 / res.rtf).toFixed(1)}× realtime` : `${res.inferenceMs}ms`;
    const body = res.text
        ? `<blockquote>${escapeHtml(truncate(res.text, 3200))}</blockquote>`
        : `<i>(No clear speech detected in this audio for ${escapeHtml(langInfo.name)}. Try tapping another language button below.)</i>`;

    return (
        `🎙️ <b>TINYASR OFFLINE TRANSCRIPT</b>\n` +
        `━━━━━━━━━━━━━━━━━━━━━━\n` +
        `🗣️ <b>Language:</b> ${escapeHtml(langInfo.flag + ' ' + langInfo.name)}${autoBadge}\n` +
        `⏱️ <b>Duration:</b> <code>${formatDuration(durSec)}</code>  ·  ⚡ <code>${(res.inferenceMs / 1000).toFixed(2)}s</code> <i>(${speedX})</i>\n\n` +
        `${body}\n\n` +
        `⚙️ <i>${escapeHtml(res.engineLabel || 'TinyASR Offline WASM')}</i> • <i>${getFooter(bot)}</i>`
    );
}

function buildAsrKeyboard(sid, activeCode) {
    return {
        inline_keyboard: [
            [
                { text: activeCode === 'bn' ? '✅ 🇧🇩 বাংলা' : '🇧🇩 বাংলা', callback_data: `asr_re_${sid}_bn` },
                { text: activeCode === 'en' ? '✅ 🇺🇸 EN' : '🇺🇸 EN', callback_data: `asr_re_${sid}_en` },
                { text: activeCode === 'hi' ? '✅ 🇮🇳 HI' : '🇮🇳 HI', callback_data: `asr_re_${sid}_hi` },
                { text: activeCode === 'ur' ? '✅ 🇵🇰 UR' : '🇵🇰 UR', callback_data: `asr_re_${sid}_ur` }
            ],
            [
                { text: activeCode === 'ar' ? '✅ 🇸🇦 AR' : '🇸🇦 AR', callback_data: `asr_re_${sid}_ar` },
                { text: '🔄 Auto Detect', callback_data: `asr_re_${sid}_auto` },
                { text: '📋 Copy Text', callback_data: `asr_cp_${sid}` }
            ]
        ]
    };
}

module.exports = (bot) => {
    const sessions = new Map();
    const SESSION_TTL = 25 * 60 * 1000;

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
                `🎙️ <b>TINYASR — 100% OFFLINE VOICE TO TEXT</b>\n` +
                `━━━━━━━━━━━━━━━━━━━━━━\n` +
                `› <b>Auto-Detect (75+ Languages):</b> Reply to any Voice Note, Audio (<code>.mp3</code>/<code>.m4a</code>/<code>.wav</code>/<code>.ogg</code>), Video Note or Video with <code>/tinyasr</code> or <code>/stt</code>\n` +
                `› <b>Specific Language:</b> <code>/tinyasr bn</code>, <code>/tinyasr en</code>, <code>/tinyasr hi</code>, <code>/tinyasr ur</code>, <code>/tinyasr ar</code>, <code>/tinyasr ja</code>, <code>/tinyasr es</code>...\n` +
                `› <b>Caption Support:</b> Send audio/voice directly with caption <code>/tinyasr</code>\n\n` +
                `⚡ <i>Runs 100% locally via <b>Telegram TinyASR WASM + TinyLID + Silero VAD</b> — Zero external APIs!</i>`,
                { parse_mode: 'HTML', reply_to_message_id: messageId }
            );
        }

        const firstToken = String(rawArg || '').trim().split(/\s+/)[0] || '';
        const lang = resolveUserLangArg(firstToken) || 'auto';

        const waitMsg = await bot.sendMessage(
            chatId,
            '🎙️ <i>Downloading audio &amp; starting offline TinyASR...</i>',
            { parse_mode: 'HTML', reply_to_message_id: messageId }
        );

        let tempAudioPath = null;
        try {
            tempAudioPath = await downloadTelegramAudioToTemp(bot, target);

            let lastEdit = 0;
            const res = await transcribeWithTinyAsr(tempAudioPath, {
                lang,
                beam: 4,
                onStatus: (statusHtml) => {
                    const now = Date.now();
                    if (now - lastEdit > 1200) {
                        lastEdit = now;
                        safeEdit(bot, chatId, waitMsg.message_id, statusHtml);
                    }
                }
            });

            const activeCode = res.langInfo?.code || (lang === 'auto' ? 'bn' : lang);
            const sid = saveSession({
                target,
                text: res.text || '',
                langCode: activeCode
            });

            await safeEdit(
                bot,
                chatId,
                waitMsg.message_id,
                buildAsrCard(bot, res, target),
                { reply_markup: buildAsrKeyboard(sid, activeCode) }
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

    // Also allow caption "/tinyasr" or "/stt" directly on an audio/voice/video message
    bot.on('message', (msg) => {
        if (!msg.caption || msg.from?.is_bot) return;
        const m = msg.caption.trim().match(/^\/(?:tinyasr|stt|voice2text|transcribe)(?:@[a-zA-Z0-9_]+)?(?:\s+([\s\S]+))?$/i);
        if (m) handleTinyAsr(msg, m[1] || '');
    });

    // Interactive callbacks (100% Pure Offline TinyASR — Zero External APIs)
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
            await bot.sendMessage(chatId, `<code>${escapeHtml(truncate(sess.text, 3900))}</code>`, {
                parse_mode: 'HTML',
                reply_to_message_id: msgId
            }).catch(() => {});
            return;
        }

        if (data.startsWith('asr_re_')) {
            const parts = data.split('_');
            const sid = parts[2];
            const nextLang = parts[3] || 'auto';
            const sess = sessions.get(sid);
            if (!sess?.target) {
                return bot.answerCallbackQuery(query.id, { text: '⏳ Session expired. Reply with /tinyasr again!', show_alert: true }).catch(() => {});
            }

            if (sess.busy) {
                return bot.answerCallbackQuery(query.id, { text: '⏳ Already transcribing, please wait...' }).catch(() => {});
            }
            sess.busy = true;

            bot.answerCallbackQuery(query.id, {
                text: nextLang === 'auto'
                    ? '🔄 Running TinyLID Auto-Detect...'
                    : `⚡ Re-transcribing offline in ${nextLang.toUpperCase()}...`
            }).catch(() => {});

            let tempPath = null;
            try {
                await safeEdit(
                    bot,
                    chatId,
                    msgId,
                    nextLang === 'auto'
                        ? '🔄 <i>Re-running TinyLID offline language detection...</i>'
                        : `⚡ <i>Re-transcribing offline with TinyASR (${escapeHtml(nextLang.toUpperCase())})...</i>`
                );

                tempPath = await downloadTelegramAudioToTemp(bot, sess.target);
                let lastEdit = 0;
                const res = await transcribeWithTinyAsr(tempPath, {
                    lang: nextLang,
                    beam: 4,
                    onStatus: (html) => {
                        const now = Date.now();
                        if (now - lastEdit > 1200) {
                            lastEdit = now;
                            safeEdit(bot, chatId, msgId, html);
                        }
                    }
                });

                sess.text = res.text || '';
                sess.langCode = res.langInfo?.code || nextLang;
                sess.ts = Date.now();

                await safeEdit(bot, chatId, msgId, buildAsrCard(bot, res, sess.target), {
                    reply_markup: buildAsrKeyboard(sid, sess.langCode)
                });
            } catch (err) {
                // Always restore message + buttons on error (never get stuck on loading!)
                await safeEdit(
                    bot,
                    chatId,
                    msgId,
                    `❌ <b>TinyASR Failed</b>\n<i>${escapeHtml(err?.message || 'Could not transcribe this audio.')}</i>\n\n<i>Tap another language button below to retry.</i>`,
                    { reply_markup: buildAsrKeyboard(sid, sess.langCode || 'auto') }
                );
            } finally {
                sess.busy = false;
                if (tempPath && fs.existsSync(tempPath)) {
                    try { fs.unlinkSync(tempPath); } catch {}
                }
            }
        }
    });
};
