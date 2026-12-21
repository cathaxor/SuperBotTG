const { http, escapeHtml, getFooter, safeEdit, safeDelete } = require('../core/cmdHelper');
const { buildPdfFromImages } = require('../core/pdfBuilder');

// ==========================================
// 📑 MULTI-PHOTO TO PDF MAKER (INTERACTIVE BUTTON WIZARD)
// Zero external APIs — converts 1 to 30 Telegram photos/images into a crisp PDF!
// ==========================================
const MAX_PAGES = 30;
const SESSION_TTL_MS = 15 * 60 * 1000;
const getSessionKey = (chatId, userId) => `${chatId}_${userId}`;

const formatKb = (bytes) => {
    const b = Number(bytes) || 0;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB`;
};

const sanitizePdfName = (raw = '') => {
    const clean = String(raw || '')
        .replace(/\.pdf$/i, '')
        .replace(/[^a-zA-Z0-9 _-]/g, '')
        .trim()
        .slice(0, 48);
    return (clean || `SuperBotTG_${Date.now().toString().slice(-5)}`) + '.pdf';
};

const extractImageRef = (msg) => {
    if (!msg) return null;
    if (Array.isArray(msg.photo) && msg.photo.length > 0) {
        const best = msg.photo[msg.photo.length - 1];
        return { fileId: best.file_id, uniqueId: best.file_unique_id, size: best.file_size || 0, label: 'Photo' };
    }
    if (msg.document && /^image\/(jpeg|jpg|png)$/i.test(msg.document.mime_type || '')) {
        return {
            fileId: msg.document.file_id,
            uniqueId: msg.document.file_unique_id,
            size: msg.document.file_size || 0,
            label: msg.document.file_name || 'Image'
        };
    }
    return null;
};

module.exports = (bot) => {
    const sessions = new Map();

    const isDisabled = () => {
        const disabled = typeof bot.getSettings === 'function' ? (bot.getSettings().disabledCommands || []) : [];
        return disabled.includes('topdf');
    };

    const getSession = (chatId, userId) => {
        const key = getSessionKey(chatId, userId);
        const s = sessions.get(key);
        if (!s) return null;
        if (Date.now() - s.updatedAt > SESSION_TTL_MS) {
            if (s.flushTimer) clearTimeout(s.flushTimer);
            sessions.delete(key);
            return null;
        }
        return s;
    };

    const clearSession = (chatId, userId) => {
        const key = getSessionKey(chatId, userId);
        const s = sessions.get(key);
        if (s?.flushTimer) clearTimeout(s.flushTimer);
        sessions.delete(key);
    };

    const buildWizardView = (session) => {
        const count = session.images.length;
        const layoutLabel = session.layout === 'a4' ? '🖨️ A4 Print' : '📱 Auto-Fit';
        const pdfName = session.fileName || 'Document.pdf';

        if (count === 0) {
            const text =
                `📑 <b>PHOTO TO PDF STUDIO</b>\n` +
                `<i>Turn notes, books &amp; documents into a clean PDF!</i>\n\n` +
                `<blockquote>📤 Send <b>1 to ${MAX_PAGES} Photos</b> (or JPG/PNG files) now — albums supported!\n` +
                `📄 <b>Filename:</b> <code>${escapeHtml(pdfName)}</code>\n` +
                `📐 <b>Layout:</b> <code>${layoutLabel}</code>\n\n` +
                `✅ After sending your photos, tap <b>Create PDF</b>!</blockquote>\n\n` +
                `<i>${getFooter(bot)}</i>`;

            return {
                text,
                reply_markup: {
                    inline_keyboard: [
                        [
                            { text: '📝 Set PDF Name', callback_data: 'pdf_rename' },
                            { text: `📐 ${layoutLabel}`, callback_data: 'pdf_layout' }
                        ],
                        [{ text: '❌ Cancel', callback_data: 'pdf_cancel' }]
                    ]
                }
            };
        }

        const totalBytes = session.images.reduce((acc, im) => acc + (Number(im.size) || 0), 0);
        const text =
            `📑 <b>PDF QUEUE</b>  ·  <code>${count} Page${count > 1 ? 's' : ''} Ready</code>\n\n` +
            `<blockquote>📄 <b>Filename:</b> <code>${escapeHtml(pdfName)}</code>\n` +
            `📐 <b>Layout:</b> <code>${layoutLabel}</code>\n` +
            `🖼️ <b>Pages Queued:</b> <code>${count} / ${MAX_PAGES}</code>  ·  📏 <code>~${formatKb(totalBytes)}</code></blockquote>\n\n` +
            `👉 Send more photos to add pages, or tap <b>✅ Create PDF Now</b>!`;

        return {
            text,
            reply_markup: {
                inline_keyboard: [
                    [{ text: `✅ Create PDF (${count} Page${count > 1 ? 's' : ''})`, callback_data: 'pdf_build' }],
                    [
                        { text: '📝 Set PDF Name', callback_data: 'pdf_rename' },
                        { text: `📐 ${layoutLabel}`, callback_data: 'pdf_layout' }
                    ],
                    [
                        { text: '↩️ Undo Last', callback_data: 'pdf_undo' },
                        { text: '🗑️ Clear All', callback_data: 'pdf_clear' },
                        { text: '❌ Cancel', callback_data: 'pdf_cancel' }
                    ]
                ]
            }
        };
    };

    const generateAndSendPdf = async (chatId, userId, statusMsgId = null) => {
        const session = getSession(chatId, userId);
        if (!session || session.images.length === 0) {
            return bot.sendMessage(chatId, '⚠️ Send at least 1 photo first!', { parse_mode: 'HTML' });
        }

        const images = [...session.images];
        const fileName = sanitizePdfName(session.fileName);
        const layout = session.layout;
        clearSession(chatId, userId);

        let waitId = statusMsgId;
        const progressText = `⏳ <b>Building your PDF...</b>\n<i>Processing ${images.length} page(s) (${layout === 'a4' ? 'A4 Print' : 'Auto-Fit'})...</i>`;
        if (waitId) {
            await safeEdit(bot, chatId, waitId, progressText);
        } else {
            const m = await bot.sendMessage(chatId, progressText, { parse_mode: 'HTML' });
            waitId = m?.message_id;
        }

        try {
            bot.sendChatAction(chatId, 'upload_document').catch(() => {});
            const buffers = [];
            for (const im of images) {
                const fileUrl = await bot.getFileLink(im.fileId);
                const res = await http.get(fileUrl, { responseType: 'arraybuffer', timeout: 45000 });
                buffers.push(Buffer.from(res.data));
            }

            const pdfBuffer = buildPdfFromImages(buffers, { layout, title: fileName });
            const caption =
                `📑 <b>PDF CREATED SUCCESSFULLY</b>\n\n` +
                `<blockquote>📄 <b>File:</b> <code>${escapeHtml(fileName)}</code>\n` +
                `🖼️ <b>Pages:</b> <code>${images.length}</code>  ·  📏 <b>Size:</b> <code>${formatKb(pdfBuffer.length)}</code>\n` +
                `📐 <b>Layout:</b> <code>${layout === 'a4' ? 'A4 Print Ready' : 'Auto-Fit Mobile'}</code></blockquote>\n` +
                `<i>${getFooter(bot)}</i>`;

            await bot.sendDocument(
                chatId,
                pdfBuffer,
                {
                    caption,
                    parse_mode: 'HTML',
                    reply_markup: { inline_keyboard: [[{ text: '📑 Create Another PDF', callback_data: 'pdf_new' }]] }
                },
                { filename: fileName, contentType: 'application/pdf' }
            );
            if (waitId) safeDelete(bot, chatId, waitId);
        } catch (err) {
            console.error('[ToPDF Error]:', err.message);
            const errTxt = '❌ <b>Failed to build PDF!</b>\n<i>Make sure all images are standard JPG or PNG photos and try again.</i>';
            if (waitId) safeEdit(bot, chatId, waitId, errTxt);
            else bot.sendMessage(chatId, errTxt, { parse_mode: 'HTML' }).catch(() => {});
        }
    };

    const startSession = async (chatId, userId, customName = '', initialImg = null, replyToMsgId = null) => {
        clearSession(chatId, userId);
        const session = {
            state: 'collecting',
            layout: 'fit',
            fileName: customName ? sanitizePdfName(customName) : 'Document.pdf',
            images: initialImg ? [initialImg] : [],
            updatedAt: Date.now()
        };
        sessions.set(getSessionKey(chatId, userId), session);

        const view = buildWizardView(session);
        await bot.sendMessage(chatId, view.text, {
            parse_mode: 'HTML',
            reply_to_message_id: replyToMsgId || undefined,
            reply_markup: view.reply_markup
        });
    };

    // ==========================================
    // 📑 COMMAND: /topdf [filename], /pdf [filename]
    // ==========================================
    bot.onText(/^\/(topdf|pdf)(?:@[a-zA-Z0-9_]+)?(?:\s+([\s\S]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const userId = msg.from.id;
        const customName = match[2] ? match[2].trim() : '';
        const repliedImg = msg.reply_to_message ? extractImageRef(msg.reply_to_message) : null;

        return startSession(chatId, userId, customName, repliedImg, msg.message_id);
    });

    // ==========================================
    // 📨 MESSAGE LISTENER (Collect Photos / Albums / Custom PDF Name)
    // ==========================================
    bot.on('message', async (msg) => {
        if (!msg.from || isDisabled()) return;

        const chatId = msg.chat.id;
        const userId = msg.from.id;
        const imgRef = extractImageRef(msg);

        // 1-step photo with caption `/topdf [name]`
        if (imgRef && msg.caption) {
            const capMatch = msg.caption.trim().match(/^\/(topdf|pdf)(?:@[a-zA-Z0-9_]+)?(?:\s+([\s\S]+))?$/i);
            if (capMatch) {
                return startSession(chatId, userId, capMatch[2] || '', imgRef, msg.message_id);
            }
        }

        if (msg.text && msg.text.startsWith('/')) return;

        const session = getSession(chatId, userId);
        if (!session) return;
        session.updatedAt = Date.now();

        // Waiting for user to type custom PDF filename
        if (session.state === 'awaiting_name' && msg.text) {
            session.fileName = sanitizePdfName(msg.text);
            session.state = 'collecting';
            const view = buildWizardView(session);
            return bot.sendMessage(chatId, `✅ <b>Filename set to</b> <code>${escapeHtml(session.fileName)}</code>!\n\n${view.text}`, {
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id,
                reply_markup: view.reply_markup
            });
        }

        // Collecting images
        if (session.state === 'collecting' && imgRef) {
            if (session.images.length >= MAX_PAGES) {
                return bot.sendMessage(
                    chatId,
                    `⚠️ <b>Maximum ${MAX_PAGES} pages reached!</b> Tap <b>Create PDF</b> now.`,
                    {
                        parse_mode: 'HTML',
                        reply_markup: { inline_keyboard: [[{ text: `✅ Create PDF (${session.images.length} Pages)`, callback_data: 'pdf_build' }]] }
                    }
                );
            }
            if (!session.images.some(x => x.uniqueId === imgRef.uniqueId)) {
                session.images.push(imgRef);
            }

            // Debounce multi-photo albums so 10 photos sent together render 1 crisp card!
            if (session.flushTimer) clearTimeout(session.flushTimer);
            const delay = msg.media_group_id ? 450 : 90;
            session.flushTimer = setTimeout(() => {
                session.flushTimer = null;
                if (!sessions.has(getSessionKey(chatId, userId))) return;
                const view = buildWizardView(session);
                bot.sendMessage(chatId, view.text, {
                    parse_mode: 'HTML',
                    reply_to_message_id: msg.message_id,
                    reply_markup: view.reply_markup
                }).catch(() => {});
            }, delay);
        }
    });

    // ==========================================
    // 🔘 INLINE BUTTON CALLBACKS
    // ==========================================
    bot.on('callback_query', async (query) => {
        const data = query.data || '';
        if (!data.startsWith('pdf_') || !query.message) return;

        const chatId = query.message.chat.id;
        const msgId = query.message.message_id;
        const userId = query.from.id;

        if (data === 'pdf_new') {
            await bot.answerCallbackQuery(query.id, { text: '📑 Ready for photos!' }).catch(() => {});
            return startSession(chatId, userId);
        }

        if (data === 'pdf_cancel') {
            clearSession(chatId, userId);
            await bot.answerCallbackQuery(query.id, { text: '🛑 Cancelled' }).catch(() => {});
            return safeEdit(bot, chatId, msgId, '🛑 <b>PDF Studio Closed.</b>\n<i>Type <code>/topdf</code> anytime to start again.</i>');
        }

        const session = getSession(chatId, userId);
        if (!session) {
            return bot.answerCallbackQuery(query.id, { text: 'Session expired — type /topdf to start fresh!', show_alert: true }).catch(() => {});
        }
        session.updatedAt = Date.now();

        if (data === 'pdf_layout') {
            session.layout = session.layout === 'fit' ? 'a4' : 'fit';
            await bot.answerCallbackQuery(query.id, { text: `Layout: ${session.layout === 'a4' ? 'A4 Print' : 'Auto-Fit'}` }).catch(() => {});
            const view = buildWizardView(session);
            return safeEdit(bot, chatId, msgId, view.text, { reply_markup: view.reply_markup });
        }

        if (data === 'pdf_rename') {
            session.state = 'awaiting_name';
            await bot.answerCallbackQuery(query.id, { text: '📝 Send the PDF filename now!' }).catch(() => {});
            return safeEdit(
                bot,
                chatId,
                msgId,
                `📝 <b>SET PDF FILENAME</b>\n\n<blockquote>Send any name now (e.g. <code>Physics Notes</code>).\nCurrent: <code>${escapeHtml(session.fileName)}</code></blockquote>`,
                { reply_markup: { inline_keyboard: [[{ text: '◀️ Back', callback_data: 'pdf_back' }]] } }
            );
        }

        if (data === 'pdf_back') {
            session.state = 'collecting';
            await bot.answerCallbackQuery(query.id).catch(() => {});
            const view = buildWizardView(session);
            return safeEdit(bot, chatId, msgId, view.text, { reply_markup: view.reply_markup });
        }

        if (data === 'pdf_undo') {
            session.images.pop();
            await bot.answerCallbackQuery(query.id, { text: '↩️ Removed last page' }).catch(() => {});
            const view = buildWizardView(session);
            return safeEdit(bot, chatId, msgId, view.text, { reply_markup: view.reply_markup });
        }

        if (data === 'pdf_clear') {
            session.images = [];
            await bot.answerCallbackQuery(query.id, { text: '🗑️ Cleared all pages' }).catch(() => {});
            const view = buildWizardView(session);
            return safeEdit(bot, chatId, msgId, view.text, { reply_markup: view.reply_markup });
        }

        if (data === 'pdf_build') {
            if (!session.images.length) {
                return bot.answerCallbackQuery(query.id, { text: '⚠️ Send at least 1 photo first!', show_alert: true }).catch(() => {});
            }
            await bot.answerCallbackQuery(query.id, { text: '📑 Creating PDF...' }).catch(() => {});
            return generateAndSendPdf(chatId, userId, msgId);
        }
    });
};
