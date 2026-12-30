const {
    http,
    BROWSER_UA,
    escapeHtml,
    getFooter,
    truncate,
    safeEdit
} = require('../core/cmdHelper');
const { askTextAi } = require('../core/aiClient');

// ==========================================
// 🌐 SMART TRANSLATOR (/tr, /translate)
// Multi-engine verified chain:
//   1. Google Dict API (clients5.google.com, ~250ms, zero-key)
//   2. AI Context Translator (Groq / Cohere / Cloudflare, ~370ms)
//   3. MyMemory API (zero-key fallback)
//   + 1-Tap Language Switcher & Voice Pronunciation (Google TTS)
// ==========================================

const LANG_MAP = {
    bn: { code: 'bn', name: 'বাংলা (Bengali)', flag: '🇧🇩' },
    en: { code: 'en', name: 'English', flag: '🇺🇸' },
    ar: { code: 'ar', name: 'العربية (Arabic)', flag: '🇸🇦' },
    hi: { code: 'hi', name: 'हिन्दी (Hindi)', flag: '🇮🇳' },
    ur: { code: 'ur', name: 'اردو (Urdu)', flag: '🇵🇰' },
    es: { code: 'es', name: 'Español (Spanish)', flag: '🇪🇸' },
    fr: { code: 'fr', name: 'Français (French)', flag: '🇫🇷' },
    de: { code: 'de', name: 'Deutsch (German)', flag: '🇩🇪' },
    ja: { code: 'ja', name: '日本語 (Japanese)', flag: '🇯🇵' },
    ko: { code: 'ko', name: '한국어 (Korean)', flag: '🇰🇷' },
    zh: { code: 'zh-CN', name: '中文 (Chinese)', flag: '🇨🇳' },
    ru: { code: 'ru', name: 'Русский (Russian)', flag: '🇷🇺' },
    tr: { code: 'tr', name: 'Türkçe (Turkish)', flag: '🇹🇷' },
    id: { code: 'id', name: 'Bahasa Indonesia', flag: '🇮🇩' },
    ms: { code: 'ms', name: 'Bahasa Melayu', flag: '🇲🇾' },
    pt: { code: 'pt', name: 'Português', flag: '🇧🇷' },
    it: { code: 'it', name: 'Italiano', flag: '🇮🇹' },
    th: { code: 'th', name: 'ไทย (Thai)', flag: '🇹🇭' },
    vi: { code: 'vi', name: 'Tiếng Việt', flag: '🇻🇳' },
    ne: { code: 'ne', name: 'नेपाली (Nepali)', flag: '🇳🇵' }
};

const LANG_ALIASES = {
    bangla: 'bn', bengali: 'bn', bd: 'bn',
    english: 'en', eng: 'en', us: 'en', uk: 'en',
    arabic: 'ar', arab: 'ar',
    hindi: 'hi', ind: 'hi',
    urdu: 'ur',
    spanish: 'es', french: 'fr', german: 'de',
    japanese: 'ja', jp: 'ja', korean: 'ko', kr: 'ko',
    chinese: 'zh', cn: 'zh', 'zh-cn': 'zh',
    russian: 'ru', turkish: 'tr', indonesian: 'id',
    malay: 'ms', portuguese: 'pt', italian: 'it',
    thai: 'th', vietnamese: 'vi', nepali: 'ne'
};

function resolveLang(token) {
    if (!token) return null;
    const key = String(token).trim().toLowerCase();
    const mapped = LANG_ALIASES[key] || key;
    return LANG_MAP[mapped] || null;
}

function detectSmartTarget(text) {
    // If input is mostly Bengali script -> translate to English; else -> Bengali
    return /[\u0980-\u09FF]/.test(String(text || '')) ? LANG_MAP.en : LANG_MAP.bn;
}

function langLabel(code = '') {
    const clean = String(code || '').toLowerCase();
    const direct = LANG_MAP[clean] || LANG_MAP[clean.split('-')[0]];
    return direct ? `${direct.flag} ${direct.name}` : (clean ? clean.toUpperCase() : 'Auto');
}

// 1. Primary: Google clients5 Chrome Dict API (~250ms, zero-key)
async function translateViaGoogleDict(text, targetCode) {
    const res = await http.get('https://clients5.google.com/translate_a/t', {
        params: {
            client: 'dict-chrome-ex',
            sl: 'auto',
            tl: targetCode,
            q: text.slice(0, 3500)
        },
        headers: { 'User-Agent': BROWSER_UA },
        timeout: 10000
    });

    const data = res.data;
    if (Array.isArray(data)) {
        // Format: [["translated text", "en"]] or ["translated text"]
        if (Array.isArray(data[0]) && typeof data[0][0] === 'string') {
            return {
                translated: data.map(row => (Array.isArray(row) ? row[0] : row)).join(''),
                detectedLang: typeof data[0][1] === 'string' ? data[0][1] : 'auto',
                engine: 'Google Translate'
            };
        }
        if (typeof data[0] === 'string') {
            return {
                translated: data.join(''),
                detectedLang: 'auto',
                engine: 'Google Translate'
            };
        }
    }
    throw new Error('GOOGLE_DICT_EMPTY');
}

// 2. Backup 1: AI Context Translator (Groq LPU / Cohere / Cloudflare)
async function translateViaAi(text, targetInfo) {
    const sys = `You are a professional native translator. Translate the user's text accurately and naturally into ${targetInfo.name} (${targetInfo.code}). Preserve line breaks and formatting. Output ONLY the translated text with zero explanations or quotes.`;
    const res = await askTextAi(text.slice(0, 3500), sys, { maxTokens: 1600, temperature: 0.2, timeout: 15000 });
    return {
        translated: res.text,
        detectedLang: /[\u0980-\u09FF]/.test(text) ? 'bn' : 'auto',
        engine: res.engine
    };
}

// 3. Backup 2: MyMemory API (zero-key final fallback, <= 500 chars per request)
async function translateViaMyMemory(text, targetCode) {
    const srcGuess = /[\u0980-\u09FF]/.test(text) ? 'bn' : 'en';
    const pair = `${srcGuess === targetCode ? 'en' : srcGuess}|${targetCode}`;
    const res = await http.get('https://api.mymemory.translated.net/get', {
        params: { q: text.slice(0, 490), langpair: pair },
        timeout: 10000
    });
    const out = res.data?.responseData?.translatedText;
    if (!out || /INVALID LANGUAGE/i.test(out)) throw new Error('MYMEMORY_EMPTY');
    return { translated: out, detectedLang: srcGuess, engine: 'MyMemory' };
}

async function translateText(text, targetInfo) {
    const clean = String(text || '').trim();
    if (!clean) throw new Error('EMPTY_TEXT');

    try {
        return await translateViaGoogleDict(clean, targetInfo.code);
    } catch {}

    try {
        return await translateViaAi(clean, targetInfo);
    } catch {}

    try {
        return await translateViaMyMemory(clean, targetInfo.code);
    } catch {}

    throw new Error('Translation service is temporarily busy. Please try again.');
}

async function fetchVoiceMp3(text, langCode) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    const tl = langCode === 'zh-CN' ? 'zh-CN' : langCode.split('-')[0];
    const res = await http.get('https://translate.googleapis.com/translate_tts', {
        params: { ie: 'UTF-8', client: 'tw-ob', tl, q: clean },
        responseType: 'arraybuffer',
        headers: { 'User-Agent': BROWSER_UA },
        timeout: 12000
    });
    const buf = Buffer.from(res.data);
    if (buf.length < 512) throw new Error('TTS_EMPTY');
    return buf;
}

function buildTranslateCard(bot, original, result, targetInfo) {
    const src = langLabel(result.detectedLang);
    const dst = `${targetInfo.flag} ${targetInfo.name}`;
    const origPreview = original.length > 300 ? original.slice(0, 297) + '...' : original;

    return (
        `🌐 <b>SMART TRANSLATOR</b>\n` +
        `━━━━━━━━━━━━━━━━━━━━━━\n` +
        `🔤 <b>${escapeHtml(src)}</b>  ➔  <b>${escapeHtml(dst)}</b>\n\n` +
        `<blockquote>${escapeHtml(truncate(result.translated, 2800))}</blockquote>\n\n` +
        `📝 <i>Original:</i> <code>${escapeHtml(origPreview)}</code>\n` +
        `⚙️ <i>Engine: ${escapeHtml(result.engine)}</i> • <i>${getFooter(bot)}</i>`
    );
}

function buildTranslateKeyboard(sid, activeCode) {
    const mk = (code, label) => ({
        text: activeCode === code ? `✅ ${label}` : label,
        callback_data: `tr_lang_${sid}_${code}`
    });
    return {
        inline_keyboard: [
            [mk('bn', '🇧🇩 বাংলা'), mk('en', '🇺🇸 English'), mk('ar', '🇸🇦 العربية'), mk('hi', '🇮🇳 हिन्दी')],
            [
                { text: '🔊 Listen Voice', callback_data: `tr_tts_${sid}` },
                { text: '📋 Copy Text', callback_data: `tr_copy_${sid}` }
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
        if (sessions.size >= 180) {
            const oldest = sessions.keys().next().value;
            if (oldest) sessions.delete(oldest);
        }
        const id = Math.random().toString(36).slice(2, 8);
        sessions.set(id, { ...data, ts: now });
        return id;
    };

    bot.onText(/^\/(?:tr|translate)(?:\s+([\s\S]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const messageId = msg.message_id;
        const argStr = (match[1] || '').trim();
        const repliedText = (msg.reply_to_message?.text || msg.reply_to_message?.caption || '').trim();

        let targetInfo = null;
        let textToTranslate = '';

        if (argStr) {
            const parts = argStr.split(/\s+/);
            const maybeLang = resolveLang(parts[0]);
            if (maybeLang) {
                targetInfo = maybeLang;
                textToTranslate = argStr.slice(parts[0].length).trim() || repliedText;
            } else {
                textToTranslate = argStr;
            }
        } else if (repliedText) {
            textToTranslate = repliedText;
        }

        if (!textToTranslate) {
            return bot.sendMessage(
                chatId,
                `🌐 <b>SMART TRANSLATOR</b>\n` +
                `━━━━━━━━━━━━━━━━━━━━━━\n` +
                `› <b>Quick Reply:</b> Reply to any message with <code>/tr</code> (auto 🇧🇩 Bangla ⇄ 🇺🇸 English)\n` +
                `› <b>Target Language:</b> <code>/tr bn Hello world</code> or <code>/tr ar Good morning</code>\n` +
                `› <b>Supported:</b> <code>bn</code>, <code>en</code>, <code>ar</code>, <code>hi</code>, <code>ur</code>, <code>es</code>, <code>fr</code>, <code>de</code>, <code>ja</code>, <code>ko</code>, <code>zh</code>, <code>ru</code>, <code>tr</code>, <code>id</code> + more!\n\n` +
                `💡 <i>Includes 1-tap language switcher &amp; 🔊 Voice pronunciation!</i>`,
                { parse_mode: 'HTML', reply_to_message_id: messageId }
            );
        }

        if (!targetInfo) {
            targetInfo = detectSmartTarget(textToTranslate);
        }

        const waitMsg = await bot.sendMessage(
            chatId,
            `🌐 <i>Translating to ${escapeHtml(targetInfo.flag + ' ' + targetInfo.name)}...</i>`,
            { parse_mode: 'HTML', reply_to_message_id: messageId }
        );

        try {
            const result = await translateText(textToTranslate, targetInfo);
            const sid = saveSession({
                original: textToTranslate,
                translated: result.translated,
                langCode: targetInfo.code,
                userId: msg.from?.id
            });

            await safeEdit(
                bot,
                chatId,
                waitMsg.message_id,
                buildTranslateCard(bot, textToTranslate, result, targetInfo),
                { reply_markup: buildTranslateKeyboard(sid, targetInfo.code) }
            );
        } catch (err) {
            await safeEdit(bot, chatId, waitMsg.message_id, `❌ <b>Translation Failed</b>\n<i>${escapeHtml(err.message)}</i>`);
        }
    });

    bot.on('callback_query', async (query) => {
        const data = query.data || '';
        if (!data.startsWith('tr_')) return;

        const chatId = query.message?.chat?.id;
        const msgId = query.message?.message_id;

        if (data.startsWith('tr_lang_')) {
            const parts = data.split('_');
            const sid = parts[2];
            const langKey = parts[3];
            const sess = sessions.get(sid);
            if (!sess) {
                return bot.answerCallbackQuery(query.id, { text: '⏳ Session expired. Run /tr again!', show_alert: true }).catch(() => {});
            }
            const targetInfo = resolveLang(langKey);
            if (!targetInfo) return;

            bot.answerCallbackQuery(query.id, { text: `Translating to ${targetInfo.name}...` }).catch(() => {});
            try {
                const result = await translateText(sess.original, targetInfo);
                sess.translated = result.translated;
                sess.langCode = targetInfo.code;
                sess.ts = Date.now();

                await safeEdit(
                    bot,
                    chatId,
                    msgId,
                    buildTranslateCard(bot, sess.original, result, targetInfo),
                    { reply_markup: buildTranslateKeyboard(sid, targetInfo.code) }
                );
            } catch {
                bot.answerCallbackQuery(query.id, { text: '❌ Translation failed, try again.', show_alert: true }).catch(() => {});
            }
            return;
        }

        if (data.startsWith('tr_tts_')) {
            const sid = data.slice('tr_tts_'.length);
            const sess = sessions.get(sid);
            if (!sess) {
                return bot.answerCallbackQuery(query.id, { text: '⏳ Session expired. Run /tr again!', show_alert: true }).catch(() => {});
            }
            bot.answerCallbackQuery(query.id, { text: '🔊 Generating voice...' }).catch(() => {});
            try {
                const mp3 = await fetchVoiceMp3(sess.translated, sess.langCode);
                await bot.sendVoice(
                    chatId,
                    mp3,
                    {
                        caption: `🔊 <b>Pronunciation (${escapeHtml(sess.langCode.toUpperCase())})</b>`,
                        parse_mode: 'HTML',
                        reply_to_message_id: msgId
                    },
                    { filename: 'translation.mp3', contentType: 'audio/mpeg' }
                );
            } catch {
                bot.sendMessage(chatId, '⚠️ <i>Voice pronunciation is not available for this text/language.</i>', {
                    parse_mode: 'HTML',
                    reply_to_message_id: msgId
                }).catch(() => {});
            }
            return;
        }

        if (data.startsWith('tr_copy_')) {
            const sid = data.slice('tr_copy_'.length);
            const sess = sessions.get(sid);
            if (!sess) {
                return bot.answerCallbackQuery(query.id, { text: '⏳ Session expired. Run /tr again!', show_alert: true }).catch(() => {});
            }
            bot.answerCallbackQuery(query.id, { text: '📋 Plain text sent below!' }).catch(() => {});
            await bot.sendMessage(chatId, `<code>${escapeHtml(truncate(sess.translated, 3800))}</code>`, {
                parse_mode: 'HTML',
                reply_to_message_id: msgId
            }).catch(() => {});
        }
    });
};

module.exports.translateText = translateText;
module.exports.resolveLang = resolveLang;
