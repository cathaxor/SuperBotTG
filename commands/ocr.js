const {
    http,
    escapeHtml,
    getFooter,
    truncate,
    safeEdit
} = require('../core/cmdHelper');
const { askTextAi, askVisionAi, markdownToTelegramHtml } = require('../core/aiClient');
const { translateText, resolveLang } = require('./translate');

// ==========================================
// 📸 PHOTO-TO-TEXT OCR & AI STUDY SOLVER (/ocr, /solve)
// Powered by:
//   1. Cloudflare Workers AI Vision (Mistral Small 3.1 24B / Llama-4 Scout Vision)
//      — reads Bangla, English, Arabic, math equations & handwritten notes!
//   2. Zero-Key OCR.space Engine 2 backup + Groq/Cohere/Cloudflare Text AI Solver
//   + 1-Tap Buttons: Solve with AI | বাংলায় বোঝাও | English | Translate | Copy Text
// ==========================================

const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8MB safety cap

function getImageTargetFromMsg(msg) {
    const check = (m) => {
        if (!m) return null;
        if (Array.isArray(m.photo) && m.photo.length > 0) {
            const best = m.photo[m.photo.length - 1];
            return { fileId: best.file_id, mime: 'image/jpeg', size: best.file_size || 0 };
        }
        if (m.document && /^image\/(jpeg|jpg|png|webp)$/i.test(m.document.mime_type || '')) {
            return { fileId: m.document.file_id, mime: m.document.mime_type, size: m.document.file_size || 0 };
        }
        return null;
    };
    return check(msg.reply_to_message) || check(msg);
}

async function downloadTelegramImageAsDataUrl(bot, imgInfo) {
    if (imgInfo.size && imgInfo.size > MAX_IMAGE_BYTES) {
        throw new Error('Image is too large (max 8MB). Please send a compressed photo.');
    }
    const fileUrl = await bot.getFileLink(imgInfo.fileId);
    const res = await http.get(fileUrl, {
        responseType: 'arraybuffer',
        timeout: 25000,
        maxContentLength: MAX_IMAGE_BYTES + 1024 * 1024
    });
    const buf = Buffer.from(res.data);
    if (!buf.length) throw new Error('Empty image downloaded.');
    if (buf.length > MAX_IMAGE_BYTES) throw new Error('Image exceeds 8MB limit.');

    const headerMime = String(res.headers['content-type'] || imgInfo.mime || 'image/jpeg').split(';')[0].trim();
    const mime = /^image\/(jpeg|jpg|png|webp)$/i.test(headerMime) ? headerMime : 'image/jpeg';
    return {
        dataUrl: `data:${mime};base64,${buf.toString('base64')}`,
        mime,
        bytes: buf.length
    };
}

// Zero-key OCR.space Engine 2 backup (~0.9s)
async function ocrViaOcrSpace(dataUrl) {
    const form = new FormData();
    form.append('base64Image', dataUrl);
    form.append('language', 'eng');
    form.append('isOverlayRequired', 'false');
    form.append('OCREngine', '2');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
        const res = await fetch('https://api.ocr.space/parse/image', {
            method: 'POST',
            headers: { apikey: (process.env.OCR_SPACE_API_KEY || 'helloworld').trim() },
            body: form,
            signal: controller.signal
        });
        const json = await res.json();
        const parsed = (json?.ParsedResults || []).map(x => x.ParsedText || '').join('\n').trim();
        if (!parsed) throw new Error(json?.ErrorMessage?.[0] || 'OCR_SPACE_EMPTY');
        return { text: parsed, engine: 'OCR.space Engine 2' };
    } finally {
        clearTimeout(timer);
    }
}

async function runImageOcr(dataUrl) {
    const prompt =
        'Extract ALL visible text from this image verbatim (preserve Bengali, English, Arabic, numbers, math formulas, and line breaks accurately). ' +
        'Output ONLY the extracted text with zero commentary, headers, or extra notes. If there is no readable text, reply exactly: NO_TEXT_FOUND';

    const vision = await askVisionAi(dataUrl, prompt, { maxTokens: 1800, temperature: 0.1 });
    if (vision?.text) {
        if (/^NO_TEXT_FOUND$/i.test(vision.text.trim())) {
            throw new Error('No readable text was found in this image.');
        }
        return vision;
    }

    // Fallback to zero-key OCR.space if Cloudflare Vision isn't configured
    try {
        return await ocrViaOcrSpace(dataUrl);
    } catch {
        throw new Error('Could not extract text from this image. Make sure the text is clear and well-lit.');
    }
}

async function runStudySolve({ dataUrl = null, textQuestion = '', extraHint = '', lang = 'auto' }) {
    const langDirective =
        lang === 'bn'
            ? 'Explain clearly step-by-step in natural Bengali (বাংলা), keeping math symbols/equations clean.'
            : lang === 'en'
                ? 'Explain clearly step-by-step in crisp English.'
                : 'Reply in Bengali (বাংলা) if the question or hint is in Bengali, otherwise reply in clear English (or Bengali-friendly explanation).';

    const hintLine = extraHint ? `\nUser instruction/note: ${extraHint}` : '';

    if (dataUrl) {
        const visionPrompt =
            `You are an expert tutor for Math, Physics, Chemistry, Programming, and Academic Exams. ` +
            `Carefully read the question/problem shown in this image and solve it completely step-by-step using clean plain Unicode math (like ×, ÷, ², √ — avoid LaTeX backslashes). ` +
            `End with a clear "**Final Answer:**" line. ${langDirective}${hintLine}`;

        const vision = await askVisionAi(dataUrl, visionPrompt, { maxTokens: 2048, temperature: 0.25 });
        if (vision?.text) return vision;

        // If Vision AI unavailable (e.g. self-hoster without CF key), run OCR.space -> Text AI Solver!
        const ocr = await ocrViaOcrSpace(dataUrl);
        const sys = `You are an expert academic tutor. Solve the student's question accurately step-by-step and end with a clear Final Answer. ${langDirective}`;
        const solved = await askTextAi(`Extracted Question from Image:\n${ocr.text}${hintLine}`, sys, { maxTokens: 2048, temperature: 0.3 });
        return { text: solved.text, engine: `${ocr.engine} + ${solved.engine}`, extractedText: ocr.text };
    }

    const sys = `You are an expert academic tutor for Math, Science, Coding & Exams. Solve the question step-by-step and end with a bold Final Answer. ${langDirective}`;
    return await askTextAi(`${textQuestion}${hintLine}`, sys, { maxTokens: 2048, temperature: 0.3 });
}

function buildOcrCard(bot, extracted, engine) {
    return (
        `📸 <b>PHOTO-TO-TEXT (OCR)</b>\n` +
        `━━━━━━━━━━━━━━━━━━━━━━\n` +
        `<pre>${escapeHtml(truncate(extracted, 3300))}</pre>\n\n` +
        `⚙️ <i>${escapeHtml(engine)}</i> • <i>${getFooter(bot)}</i>`
    );
}

function buildOcrKeyboard(sid) {
    return {
        inline_keyboard: [
            [
                { text: '🧠 Solve with AI', callback_data: `ocr_solve_${sid}_auto` },
                { text: '📋 Plain Copy Text', callback_data: `ocr_copy_${sid}` }
            ],
            [
                { text: '🇧🇩 Translate বাংলা', callback_data: `ocr_tr_${sid}_bn` },
                { text: '🇺🇸 Translate English', callback_data: `ocr_tr_${sid}_en` }
            ]
        ]
    };
}

function buildSolveCard(bot, answer, engine, lang) {
    const tag = lang === 'bn' ? '🇧🇩 বাংলা সল্যুশন' : lang === 'en' ? '🇺🇸 English Solution' : '🧠 AI Study Solver';
    return (
        `🎓 <b>${tag}</b>\n` +
        `━━━━━━━━━━━━━━━━━━━━━━\n` +
        `${markdownToTelegramHtml(truncate(answer, 3400))}\n\n` +
        `⚙️ <i>${escapeHtml(engine)}</i> • <i>${getFooter(bot)}</i>`
    );
}

function buildSolveKeyboard(sid, hasImage, activeLang) {
    const rows = [
        [
            { text: activeLang === 'bn' ? '✅ 🇧🇩 বাংলায় বোঝাও' : '🇧🇩 বাংলায় বোঝাও', callback_data: `ocr_solve_${sid}_bn` },
            { text: activeLang === 'en' ? '✅ 🇺🇸 English' : '🇺🇸 English', callback_data: `ocr_solve_${sid}_en` }
        ]
    ];
    if (hasImage) {
        rows.push([{ text: '📝 Extract Text Only (OCR)', callback_data: `ocr_only_${sid}` }]);
    }
    return { inline_keyboard: rows };
}

module.exports = (bot) => {
    const sessions = new Map();
    const SESSION_TTL = 15 * 60 * 1000;

    const saveSession = (data) => {
        const now = Date.now();
        for (const [k, v] of sessions.entries()) {
            if (now - v.ts > SESSION_TTL) sessions.delete(k);
        }
        // Keep max 40 image sessions in memory to stay super lightweight on 256MB hosts
        if (sessions.size >= 40) {
            const oldest = sessions.keys().next().value;
            if (oldest) sessions.delete(oldest);
        }
        const id = Math.random().toString(36).slice(2, 8);
        sessions.set(id, { ...data, ts: now });
        return id;
    };

    const handleOcrCommand = async (msg) => {
        const chatId = msg.chat.id;
        const messageId = msg.message_id;
        const imgInfo = getImageTargetFromMsg(msg);

        if (!imgInfo) {
            return bot.sendMessage(
                chatId,
                `📸 <b>PHOTO-TO-TEXT (OCR)</b>\n` +
                `━━━━━━━━━━━━━━━━━━━━━━\n` +
                `› <b>How to use:</b> Reply to any photo/screenshot/handwritten note with <code>/ocr</code> (or send a photo with caption <code>/ocr</code>).\n` +
                `› <b>Want AI solution too?</b> Reply to any question photo with <code>/solve</code>!\n\n` +
                `💡 <i>Supports বাংলা, English, Arabic, math equations &amp; 1-tap AI Solve / Translate!</i>`,
                { parse_mode: 'HTML', reply_to_message_id: messageId }
            );
        }

        const waitMsg = await bot.sendMessage(chatId, '📸 <i>Reading text from photo... (Please wait)</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: messageId
        });

        try {
            const { dataUrl } = await downloadTelegramImageAsDataUrl(bot, imgInfo);
            const res = await runImageOcr(dataUrl);
            const sid = saveSession({
                imgInfo,
                extractedText: res.text,
                textQuestion: ''
            });

            await safeEdit(
                bot,
                chatId,
                waitMsg.message_id,
                buildOcrCard(bot, res.text, res.engine),
                { reply_markup: buildOcrKeyboard(sid) }
            );
        } catch (err) {
            await safeEdit(bot, chatId, waitMsg.message_id, `❌ <b>OCR Failed</b>\n<i>${escapeHtml(err.message)}</i>`);
        }
    };

    const handleSolveCommand = async (msg, argText = '') => {
        const chatId = msg.chat.id;
        const messageId = msg.message_id;
        const imgInfo = getImageTargetFromMsg(msg);
        const repliedText = (msg.reply_to_message?.text || msg.reply_to_message?.caption || '').trim();
        const extraHint = String(argText || '').trim();

        if (!imgInfo && !extraHint && !repliedText) {
            return bot.sendMessage(
                chatId,
                `🎓 <b>AI STUDY &amp; PHOTO SOLVER</b>\n` +
                `━━━━━━━━━━━━━━━━━━━━━━\n` +
                `› <b>Photo Question:</b> Reply to any math/science/MCQ photo with <code>/solve</code> (or caption <code>/solve বাংলায় বোঝাও</code>)\n` +
                `› <b>Text Question:</b> <code>/solve 2x^2 + 5x - 3 = 0</code>\n` +
                `› <b>Extract Text Only:</b> Reply to any photo with <code>/ocr</code>\n\n` +
                `💡 <i>Step-by-step tutor explanations in বাংলা &amp; English!</i>`,
                { parse_mode: 'HTML', reply_to_message_id: messageId }
            );
        }

        const waitMsg = await bot.sendMessage(
            chatId,
            imgInfo ? '🧠 <i>Scanning photo &amp; solving step-by-step...</i>' : '🧠 <i>Solving step-by-step...</i>',
            { parse_mode: 'HTML', reply_to_message_id: messageId }
        );

        try {
            let dataUrl = null;
            if (imgInfo) {
                const dl = await downloadTelegramImageAsDataUrl(bot, imgInfo);
                dataUrl = dl.dataUrl;
            }
            const lang = /বাংলা|bangla|\bbn\b/i.test(extraHint) ? 'bn' : (/\benglish\b|\ben\b/i.test(extraHint) ? 'en' : 'auto');
            const textQuestion = !imgInfo ? (extraHint || repliedText) : '';
            const res = await runStudySolve({ dataUrl, textQuestion, extraHint: imgInfo ? extraHint : '', lang });

            const sid = saveSession({
                imgInfo: imgInfo || null,
                extractedText: res.extractedText || '',
                textQuestion: textQuestion || '',
                extraHint: imgInfo ? extraHint : ''
            });

            await safeEdit(
                bot,
                chatId,
                waitMsg.message_id,
                buildSolveCard(bot, res.text, res.engine, lang),
                { reply_markup: buildSolveKeyboard(sid, !!imgInfo, lang) }
            );
        } catch (err) {
            const msgErr = err.message === 'NO_AI_PROVIDER_AVAILABLE'
                ? 'AI solver unavailable. Please configure AI keys in .env.'
                : (err.message || 'Could not solve this problem.');
            await safeEdit(bot, chatId, waitMsg.message_id, `❌ <b>Solve Failed</b>\n<i>${escapeHtml(msgErr)}</i>`);
        }
    };

    // Standard text commands
    bot.onText(/^\/ocr(?:\s+[\s\S]*)?$/i, (msg) => handleOcrCommand(msg));
    bot.onText(/^\/solve(?:\s+([\s\S]+))?$/i, (msg, match) => handleSolveCommand(msg, match[1] || ''));

    // Also support sending a photo directly with caption "/ocr" or "/solve ..."
    bot.on('message', (msg) => {
        if (!msg.caption || msg.from?.is_bot) return;
        const cap = msg.caption.trim();
        if (/^\/ocr(?:@\w+)?(?:\s|$)/i.test(cap)) {
            handleOcrCommand(msg);
        } else if (/^\/solve(?:@\w+)?(?:\s+([\s\S]+))?$/i.test(cap)) {
            const m = cap.match(/^\/solve(?:@\w+)?(?:\s+([\s\S]+))?$/i);
            handleSolveCommand(msg, m?.[1] || '');
        }
    });

    // Interactive callbacks
    bot.on('callback_query', async (query) => {
        const data = query.data || '';
        if (!data.startsWith('ocr_')) return;

        const chatId = query.message?.chat?.id;
        const msgId = query.message?.message_id;

        if (data.startsWith('ocr_copy_')) {
            const sid = data.slice('ocr_copy_'.length);
            const sess = sessions.get(sid);
            if (!sess?.extractedText) {
                return bot.answerCallbackQuery(query.id, { text: '⏳ Session expired. Run /ocr again!', show_alert: true }).catch(() => {});
            }
            bot.answerCallbackQuery(query.id, { text: '📋 Plain text sent below!' }).catch(() => {});
            await bot.sendMessage(chatId, `<code>${escapeHtml(truncate(sess.extractedText, 3800))}</code>`, {
                parse_mode: 'HTML',
                reply_to_message_id: msgId
            }).catch(() => {});
            return;
        }

        if (data.startsWith('ocr_tr_')) {
            const parts = data.split('_');
            const sid = parts[2];
            const langCode = parts[3];
            const sess = sessions.get(sid);
            if (!sess?.extractedText) {
                return bot.answerCallbackQuery(query.id, { text: '⏳ Session expired. Run /ocr again!', show_alert: true }).catch(() => {});
            }
            const langInfo = resolveLang(langCode);
            if (!langInfo) return;
            bot.answerCallbackQuery(query.id, { text: `Translating to ${langInfo.name}...` }).catch(() => {});
            try {
                const tr = await translateText(sess.extractedText, langInfo);
                await bot.sendMessage(
                    chatId,
                    `🌐 <b>OCR TRANSLATION (${escapeHtml(langInfo.flag + ' ' + langInfo.name)})</b>\n━━━━━━━━━━━━━━━━━━━━━━\n<blockquote>${escapeHtml(truncate(tr.translated, 3400))}</blockquote>\n\n<i>${getFooter(bot)}</i>`,
                    { parse_mode: 'HTML', reply_to_message_id: msgId }
                );
            } catch {
                bot.answerCallbackQuery(query.id, { text: '❌ Translation failed.', show_alert: true }).catch(() => {});
            }
            return;
        }

        if (data.startsWith('ocr_only_')) {
            const sid = data.slice('ocr_only_'.length);
            const sess = sessions.get(sid);
            if (!sess?.imgInfo) {
                return bot.answerCallbackQuery(query.id, { text: '⏳ Session expired. Reply with /ocr again!', show_alert: true }).catch(() => {});
            }
            bot.answerCallbackQuery(query.id, { text: '📸 Extracting text...' }).catch(() => {});
            try {
                const { dataUrl } = await downloadTelegramImageAsDataUrl(bot, sess.imgInfo);
                const res = await runImageOcr(dataUrl);
                sess.extractedText = res.text;
                sess.ts = Date.now();
                await safeEdit(
                    bot,
                    chatId,
                    msgId,
                    buildOcrCard(bot, res.text, res.engine),
                    { reply_markup: buildOcrKeyboard(sid) }
                );
            } catch {
                bot.answerCallbackQuery(query.id, { text: '❌ OCR failed.', show_alert: true }).catch(() => {});
            }
            return;
        }

        if (data.startsWith('ocr_solve_')) {
            const parts = data.split('_');
            const sid = parts[2];
            const lang = parts[3] || 'auto';
            const sess = sessions.get(sid);
            if (!sess) {
                return bot.answerCallbackQuery(query.id, { text: '⏳ Session expired. Run /solve again!', show_alert: true }).catch(() => {});
            }
            bot.answerCallbackQuery(query.id, { text: '🧠 Solving with AI...' }).catch(() => {});
            try {
                let dataUrl = null;
                if (sess.imgInfo) {
                    const dl = await downloadTelegramImageAsDataUrl(bot, sess.imgInfo);
                    dataUrl = dl.dataUrl;
                }
                const res = await runStudySolve({
                    dataUrl,
                    textQuestion: !dataUrl ? (sess.textQuestion || sess.extractedText) : '',
                    extraHint: sess.extraHint || '',
                    lang
                });
                sess.ts = Date.now();
                await safeEdit(
                    bot,
                    chatId,
                    msgId,
                    buildSolveCard(bot, res.text, res.engine, lang),
                    { reply_markup: buildSolveKeyboard(sid, !!sess.imgInfo, lang) }
                );
            } catch {
                bot.answerCallbackQuery(query.id, { text: '❌ Solver failed, try again.', show_alert: true }).catch(() => {});
            }
        }
    });
};

module.exports.runImageOcr = runImageOcr;
module.exports.runStudySolve = runStudySolve;
