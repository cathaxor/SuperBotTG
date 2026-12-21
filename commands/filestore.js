const crypto = require('crypto');
const { escapeHtml, getFooter } = require('../core/cmdHelper');

// ==========================================
// 🗄️ TELEGRAM FILE STORE (Per-Bot Isolated DB)
// Supports:
//  1) /store or /file              -> Interactive Multi-File Upload Mode
//  2) Reply to any media + /store  -> Instant Save (works with /file too!)
//  3) Send media with caption /store or /file [note] -> Instant Save!
//  4) /get <HASH> or /file <HASH> or Share Link (?start=file_<HASH>)
//  5) /myfiles (interactive 1-click download/delete buttons)
//  6) /fileinfo <HASH> & /delfile <HASH>
// ==========================================
const SESSION_TTL_MS = 10 * 60 * 1000; // 10 minutes per upload session
const getSessionKey = (chatId, userId) => `${chatId}_${userId}`;

const formatBytes = (bytes) => {
    const b = Number(bytes) || 0;
    if (b <= 0) return 'N/A';
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MB`;
    return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
};

const extractHashFromInput = (raw = '') => {
    const s = String(raw || '').trim();
    if (!s) return null;
    // Matches full Telegram share link (?start=file_XXXX), file_XXXX, or direct hash
    const linkMatch = s.match(/(?:start=)?file_([a-zA-Z0-9]{6,32})/i);
    if (linkMatch) return linkMatch[1].toUpperCase();
    const direct = s.match(/^([a-zA-Z0-9]{6,32})$/);
    return direct ? direct[1].toUpperCase() : null;
};

// Extract Telegram media metadata from ANY supported media message
const extractFilePayload = (msg) => {
    if (!msg) return null;

    if (msg.document) {
        return {
            fileId: msg.document.file_id,
            fileUniqueId: msg.document.file_unique_id,
            fileType: 'document',
            fileName: msg.document.file_name || `document_${msg.document.file_unique_id}`,
            mimeType: msg.document.mime_type || 'application/octet-stream',
            fileSize: msg.document.file_size || 0
        };
    }
    if (msg.video) {
        return {
            fileId: msg.video.file_id,
            fileUniqueId: msg.video.file_unique_id,
            fileType: 'video',
            fileName: msg.video.file_name || `video_${msg.video.file_unique_id}.mp4`,
            mimeType: msg.video.mime_type || 'video/mp4',
            fileSize: msg.video.file_size || 0
        };
    }
    if (msg.video_note) {
        return {
            fileId: msg.video_note.file_id,
            fileUniqueId: msg.video_note.file_unique_id,
            fileType: 'video_note',
            fileName: `videonote_${msg.video_note.file_unique_id}.mp4`,
            mimeType: 'video/mp4',
            fileSize: msg.video_note.file_size || 0
        };
    }
    if (msg.audio) {
        return {
            fileId: msg.audio.file_id,
            fileUniqueId: msg.audio.file_unique_id,
            fileType: 'audio',
            fileName: msg.audio.file_name || msg.audio.title || `audio_${msg.audio.file_unique_id}.mp3`,
            mimeType: msg.audio.mime_type || 'audio/mpeg',
            fileSize: msg.audio.file_size || 0
        };
    }
    if (msg.voice) {
        return {
            fileId: msg.voice.file_id,
            fileUniqueId: msg.voice.file_unique_id,
            fileType: 'voice',
            fileName: `voice_${msg.voice.file_unique_id}.ogg`,
            mimeType: msg.voice.mime_type || 'audio/ogg',
            fileSize: msg.voice.file_size || 0
        };
    }
    if (msg.animation) {
        return {
            fileId: msg.animation.file_id,
            fileUniqueId: msg.animation.file_unique_id,
            fileType: 'animation',
            fileName: msg.animation.file_name || `gif_${msg.animation.file_unique_id}.mp4`,
            mimeType: msg.animation.mime_type || 'video/mp4',
            fileSize: msg.animation.file_size || 0
        };
    }
    if (Array.isArray(msg.photo) && msg.photo.length > 0) {
        const best = msg.photo[msg.photo.length - 1];
        return {
            fileId: best.file_id,
            fileUniqueId: best.file_unique_id,
            fileType: 'photo',
            fileName: `photo_${best.file_unique_id}.jpg`,
            mimeType: 'image/jpeg',
            fileSize: best.file_size || 0
        };
    }
    if (msg.sticker) {
        return {
            fileId: msg.sticker.file_id,
            fileUniqueId: msg.sticker.file_unique_id,
            fileType: 'sticker',
            fileName: `sticker_${msg.sticker.file_unique_id}.webp`,
            mimeType: 'image/webp',
            fileSize: msg.sticker.file_size || 0
        };
    }

    return null;
};

// Deterministic 12-char SHA-256 hash based on Telegram's file_unique_id
const generateFileHash = (fileUniqueId) => {
    return crypto
        .createHash('sha256')
        .update(`cathaxor_fs:${fileUniqueId}`)
        .digest('hex')
        .slice(0, 12)
        .toUpperCase();
};

const TYPE_ICONS = {
    document: '📄',
    video: '🎬',
    video_note: '⏺️',
    audio: '🎵',
    voice: '🎙️',
    animation: '🎞️',
    photo: '🖼️',
    sticker: '✨'
};

module.exports = (bot) => {
    const uploadSessions = new Map();
    let cachedBotUsername = null;

    const isStoreDisabled = () => {
        const disabled = typeof bot.getSettings === 'function' ? (bot.getSettings().disabledCommands || []) : [];
        return disabled.includes('store');
    };

    const readStore = () => {
        const parsed = typeof bot.readBotJson === 'function'
            ? bot.readBotJson('filestore.json', { files: {} })
            : { files: {} };
        return parsed && typeof parsed === 'object' && parsed.files && typeof parsed.files === 'object'
            ? parsed
            : { files: {} };
    };

    const writeStore = (data) => {
        if (typeof bot.writeBotJson === 'function') bot.writeBotJson('filestore.json', data);
    };

    const getBotUsername = async () => {
        if (cachedBotUsername) return cachedBotUsername;
        if (bot.botUsername) {
            cachedBotUsername = bot.botUsername;
            return cachedBotUsername;
        }
        try {
            const me = await bot.getMe();
            cachedBotUsername = me?.username || null;
        } catch {
            cachedBotUsername = null;
        }
        return cachedBotUsername;
    };

    const getActiveSession = (chatId, userId) => {
        const sKey = getSessionKey(chatId, userId);
        const session = uploadSessions.get(sKey);
        if (!session) return null;
        if (Date.now() - session.updatedAt > SESSION_TTL_MS) {
            uploadSessions.delete(sKey);
            return null;
        }
        return session;
    };

    const openUploadMode = async (chatId, userId, note = '', replyToMsgId = null) => {
        const sKey = getSessionKey(chatId, userId);
        uploadSessions.set(sKey, {
            note: String(note || '').trim(),
            startedAt: Date.now(),
            updatedAt: Date.now(),
            savedCount: 0
        });

        const text =
            `🗄️ <b>TG FILE STORE — UPLOAD MODE ACTIVE</b>\n\n` +
            `<blockquote>📤 Send any <b>Document, Video, Photo, Audio, Voice, GIF, Sticker, or Video Note</b> now!\n` +
            `📦 You can send <b>1 or multiple files</b> in a row — each file gets a permanent <b>SHA-256 Hash ID</b> &amp; <b>Share Link</b>.` +
            (note ? `\n📝 <b>Default Note:</b> <i>${escapeHtml(note)}</i>` : '') +
            `</blockquote>\n\n` +
            `💡 <b>Quick Shortcuts:</b>\n` +
            `• Reply to any file with <code>/store</code> or <code>/file</code>\n` +
            `• Attach a file with caption <code>/store [note]</code>\n` +
            `• Retrieve anytime: <code>/get &lt;HASH&gt;</code> or <code>/file &lt;HASH&gt;</code>\n\n` +
            `<i>${getFooter(bot)}</i>`;

        return bot.sendMessage(chatId, text, {
            parse_mode: 'HTML',
            reply_to_message_id: replyToMsgId || undefined,
            reply_markup: {
                inline_keyboard: [[
                    { text: '📂 My Stored Files', callback_data: 'fs_my_0' },
                    { text: '✅ Done / Cancel', callback_data: 'fs_cancel' }
                ]]
            }
        });
    };

    const deliverStoredFile = async (chatId, rawInput, replyToMsgId = null) => {
        const cleanHash = extractHashFromInput(rawInput) || String(rawInput || '').trim().toUpperCase();
        const store = readStore();
        const entry = store.files[cleanHash];

        if (!entry) {
            return bot.sendMessage(
                chatId,
                `❌ <b>File Not Found</b>\n\n<blockquote>No stored file matches hash <code>${escapeHtml(cleanHash)}</code>.\nCheck your saved hashes with <code>/myfiles</code>.</blockquote>`,
                { parse_mode: 'HTML', reply_to_message_id: replyToMsgId || undefined }
            );
        }

        entry.downloads = (entry.downloads || 0) + 1;
        store.files[cleanHash] = entry;
        writeStore(store);

        const icon = TYPE_ICONS[entry.fileType] || '📦';
        const caption =
            `${icon} <b>${escapeHtml(entry.fileName)}</b>\n\n` +
            `<blockquote>🔑 <b>Hash:</b> <code>${cleanHash}</code>\n` +
            `📏 <b>Size:</b> <code>${formatBytes(entry.fileSize)}</code>  ·  📥 <b>Downloads:</b> <code>${entry.downloads}</code>` +
            (entry.note ? `\n📝 <b>Note:</b> <i>${escapeHtml(entry.note)}</i>` : '') +
            `</blockquote>\n<i>${getFooter(bot)}</i>`;

        const sendOpts = {
            caption,
            parse_mode: 'HTML',
            reply_to_message_id: replyToMsgId || undefined
        };

        try {
            switch (entry.fileType) {
                case 'document':
                    return await bot.sendDocument(chatId, entry.fileId, sendOpts);
                case 'video':
                    return await bot.sendVideo(chatId, entry.fileId, sendOpts);
                case 'video_note':
                    await bot.sendVideoNote(chatId, entry.fileId, { reply_to_message_id: replyToMsgId || undefined });
                    return await bot.sendMessage(chatId, caption, { parse_mode: 'HTML' });
                case 'audio':
                    return await bot.sendAudio(chatId, entry.fileId, sendOpts);
                case 'voice':
                    return await bot.sendVoice(chatId, entry.fileId, sendOpts);
                case 'animation':
                    return await bot.sendAnimation(chatId, entry.fileId, sendOpts);
                case 'photo':
                    return await bot.sendPhoto(chatId, entry.fileId, sendOpts);
                case 'sticker':
                    await bot.sendSticker(chatId, entry.fileId, { reply_to_message_id: replyToMsgId || undefined });
                    return await bot.sendMessage(chatId, caption, { parse_mode: 'HTML' });
                default:
                    return await bot.sendDocument(chatId, entry.fileId, sendOpts);
            }
        } catch (err) {
            // Retry without reply_to_message_id if original message was deleted
            if (replyToMsgId && /reply message not found|replied message/i.test(err.message || '')) {
                return deliverStoredFile(chatId, cleanHash, null);
            }
            console.error('[FileStore Deliver Error]:', err.message);
            return bot.sendMessage(
                chatId,
                `❌ <b>Failed to deliver file:</b> <code>${escapeHtml(err.message)}</code>\n<i>Note: Files saved on one bot token cannot be fetched by a different bot token.</i>`,
                { parse_mode: 'HTML' }
            );
        }
    };

    const saveMediaToStore = async (chatId, uploader, mediaMsg, note = '', isSessionMode = false) => {
        const payload = extractFilePayload(mediaMsg);
        if (!payload) {
            return bot.sendMessage(
                chatId,
                `⚠️ <b>Unsupported Message</b>\nPlease send or reply to a Document, Video, Photo, Audio, Voice, GIF, Sticker, or Video Note.`,
                { parse_mode: 'HTML', reply_to_message_id: mediaMsg?.message_id || undefined }
            );
        }

        const hash = generateFileHash(payload.fileUniqueId);
        const store = readStore();
        const alreadyExists = Boolean(store.files[hash]);

        // Clean caption if it starts with /store or /file command
        let rawCaption = String(mediaMsg.caption || '').trim();
        if (/^\/(store|savefile|filestore|file)(?:@[a-zA-Z0-9_]+)?(?:\s|$)/i.test(rawCaption)) {
            rawCaption = rawCaption.replace(/^\/(store|savefile|filestore|file)(?:@[a-zA-Z0-9_]+)?\s*/i, '').trim();
        }
        const finalNote = String(note || rawCaption || '').trim().slice(0, 300);

        if (!alreadyExists) {
            store.files[hash] = {
                hash,
                fileId: payload.fileId,
                fileUniqueId: payload.fileUniqueId,
                fileType: payload.fileType,
                fileName: payload.fileName,
                mimeType: payload.mimeType,
                fileSize: payload.fileSize,
                note: finalNote,
                uploaderId: uploader.id,
                uploaderName: uploader.first_name || 'Unknown',
                createdAt: new Date().toISOString(),
                downloads: 0
            };
            writeStore(store);
        } else {
            // Refresh fileId (keeps fresh Telegram handle) & update note if provided
            store.files[hash].fileId = payload.fileId;
            if (finalNote) store.files[hash].note = finalNote;
            writeStore(store);
        }

        const entry = store.files[hash];
        const botUser = await getBotUsername();
        const shareLink = botUser ? `https://t.me/${botUser}?start=file_${hash}` : null;
        const icon = TYPE_ICONS[entry.fileType] || '📦';

        const header = alreadyExists
            ? `♻️ <b>FILE ALREADY IN STORE</b>  ·  <code>${hash}</code>`
            : `✅ <b>SAVED TO TG FILE STORE</b>  ·  <code>${hash}</code>`;

        let out =
            `${header}\n\n` +
            `<blockquote>${icon} <b>File:</b> <code>${escapeHtml(entry.fileName)}</code>\n` +
            `📂 <b>Type:</b> <code>${entry.fileType.toUpperCase()}</code>  ·  📏 <b>Size:</b> <code>${formatBytes(entry.fileSize)}</code>\n` +
            `🔑 <b>Hash ID:</b> <code>${hash}</code>` +
            (entry.note ? `\n📝 <b>Note:</b> <i>${escapeHtml(entry.note)}</i>` : '') +
            `</blockquote>\n\n` +
            `📥 <b>Retrieve:</b> <code>/get ${hash}</code>\n` +
            (shareLink ? `🔗 <b>Share Link:</b>\n<code>${shareLink}</code>\n` : '');

        if (isSessionMode) {
            out += `\n📤 <i>Upload Mode still active — send more files or tap <b>Done</b>.</i>`;
        } else {
            out += `\n<i>${getFooter(bot)}</i>`;
        }

        const buttons = [
            [
                { text: '📥 Get File Now', callback_data: `fs_get_${hash}` },
                { text: 'ℹ️ File Info', callback_data: `fs_info_${hash}` },
                { text: '🗑️ Delete', callback_data: `fs_del_${hash}` }
            ]
        ];
        const row2 = [];
        if (shareLink) row2.push({ text: '🔗 Open Share Link', url: shareLink });
        if (isSessionMode) row2.push({ text: '✅ Done Uploading', callback_data: 'fs_cancel' });
        if (row2.length) buttons.push(row2);

        return bot.sendMessage(chatId, out, {
            parse_mode: 'HTML',
            disable_web_page_preview: true,
            reply_to_message_id: mediaMsg?.message_id || undefined,
            reply_markup: { inline_keyboard: buttons }
        });
    };

    const buildMyFilesView = (userId, page = 0) => {
        const store = readStore();
        const myList = Object.values(store.files)
            .filter(f => Number(f.uploaderId) === Number(userId))
            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        if (myList.length === 0) {
            return {
                text:
                    `📂 <b>YOUR FILE STORE IS EMPTY</b>\n\n` +
                    `<blockquote>Tap <b>Upload File</b> below, reply to any file with <code>/store</code>, or attach a file with caption <code>/store</code>!</blockquote>`,
                reply_markup: {
                    inline_keyboard: [[{ text: '📤 Upload First File', callback_data: 'fs_start_up' }]]
                }
            };
        }

        const PER_PAGE = 8;
        const totalPages = Math.max(1, Math.ceil(myList.length / PER_PAGE));
        const safePage = Math.max(0, Math.min(page, totalPages - 1));
        const slice = myList.slice(safePage * PER_PAGE, (safePage + 1) * PER_PAGE);

        let text =
            `🗄️ <b>YOUR STORED FILES</b>  ·  <code>${myList.length} total</code>\n` +
            `<i>Page ${safePage + 1}/${totalPages} — Tap any button below to receive the file instantly!</i>\n\n` +
            `<blockquote>`;

        slice.forEach((f, idx) => {
            const num = safePage * PER_PAGE + idx + 1;
            const icon = TYPE_ICONS[f.fileType] || '📦';
            text += `${num}. ${icon} <b>${escapeHtml(f.fileName.slice(0, 38))}</b>\n`;
            text += `   <code>${f.hash}</code> · ${formatBytes(f.fileSize)} · 📥 ${f.downloads || 0}\n`;
        });
        text += `</blockquote>\n<i>${getFooter(bot)}</i>`;

        // Quick 1-click download buttons (2 per row)
        const kb = [];
        for (let i = 0; i < slice.length; i += 2) {
            const row = [];
            for (const f of slice.slice(i, i + 2)) {
                const label = f.fileName.length > 16 ? f.fileName.slice(0, 14) + '..' : f.fileName;
                row.push({ text: `📥 ${label}`, callback_data: `fs_get_${f.hash}` });
            }
            kb.push(row);
        }

        const navRow = [];
        if (safePage > 0) navRow.push({ text: '◀️ Prev', callback_data: `fs_my_${safePage - 1}` });
        navRow.push({ text: '📤 Upload More', callback_data: 'fs_start_up' });
        if (safePage < totalPages - 1) navRow.push({ text: 'Next ▶️', callback_data: `fs_my_${safePage + 1}` });
        kb.push(navRow);

        return { text, reply_markup: { inline_keyboard: kb } };
    };

    // ==========================================
    // 📥 COMMAND: /store, /savefile, /filestore
    // ==========================================
    bot.onText(/^\/(store|savefile|filestore)(?:@[a-zA-Z0-9_]+)?(?:\s+([\s\S]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const userId = msg.from.id;
        const note = match[2] ? match[2].trim() : '';

        // 1) Direct reply mode: reply to any media message with /store [note]
        if (msg.reply_to_message && extractFilePayload(msg.reply_to_message)) {
            return saveMediaToStore(chatId, msg.from, msg.reply_to_message, note, false);
        }

        // 2) Interactive upload mode
        return openUploadMode(chatId, userId, note, msg.message_id);
    });

    // ==========================================
    // 📤 COMMAND: /get [hash], /file [hash or upload!]
    // ==========================================
    bot.onText(/^\/(get|file)(?:@[a-zA-Z0-9_]+)?(?:\s+([\s\S]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const userId = msg.from.id;
        const cmdUsed = match[1].toLowerCase();
        const arg = match[2] ? match[2].trim() : '';

        // Smart /file behavior:
        // - Reply to a file with /file [note] -> Saves it directly!
        // - Type /file with no hash -> Opens interactive Upload Mode!
        // - Type /file <HASH or link> -> Delivers the stored file!
        if (cmdUsed === 'file') {
            if (msg.reply_to_message && extractFilePayload(msg.reply_to_message)) {
                return saveMediaToStore(chatId, msg.from, msg.reply_to_message, arg, false);
            }
            if (!arg) {
                return openUploadMode(chatId, userId, '', msg.message_id);
            }
            const hash = extractHashFromInput(arg);
            if (hash) {
                return deliverStoredFile(chatId, hash, msg.message_id);
            }
            // If user wrote `/file my notes` (not a hash), treat as note & open upload mode
            return openUploadMode(chatId, userId, arg, msg.message_id);
        }

        // /get <HASH or link>
        if (!arg) {
            return bot.sendMessage(
                chatId,
                `📥 <b>RETRIEVE STORED FILE</b>\n\n<blockquote><b>Usage:</b> <code>/get &lt;HASH&gt;</code>\n<b>Example:</b> <code>/get 4A9F2C81B0E3</code>\n\n💡 You can also paste a full Share Link, or use <code>/store</code> to upload a new file.</blockquote>`,
                {
                    parse_mode: 'HTML',
                    reply_to_message_id: msg.message_id,
                    reply_markup: {
                        inline_keyboard: [[
                            { text: '📤 Upload a File', callback_data: 'fs_start_up' },
                            { text: '📂 My Files', callback_data: 'fs_my_0' }
                        ]]
                    }
                }
            );
        }

        const hash = extractHashFromInput(arg) || arg.split(/\s+/)[0];
        return deliverStoredFile(chatId, hash, msg.message_id);
    });

    // Cancel or finish interactive upload session
    bot.onText(/^\/(cancel|done)(?:@[a-zA-Z0-9_]+)?$/i, (msg) => {
        const sKey = getSessionKey(msg.chat.id, msg.from.id);
        const session = uploadSessions.get(sKey);
        if (session) {
            uploadSessions.delete(sKey);
            const summary = session.savedCount > 0
                ? `✅ <b>Upload Session Complete!</b> Saved <code>${session.savedCount}</code> file(s). Type <code>/myfiles</code> anytime to browse them.`
                : `🛑 <b>File Store Upload Cancelled.</b>`;
            bot.sendMessage(msg.chat.id, summary, { parse_mode: 'HTML' });
        }
    });

    // ==========================================
    // 📨 MESSAGE LISTENER:
    //  A) Media sent WITH caption /store or /file [note] (instant 1-step save!)
    //  B) Media sent during an active interactive Upload Session (supports batches!)
    // ==========================================
    bot.on('message', async (msg) => {
        if (!msg.from) return;
        if (isStoreDisabled()) return;

        const chatId = msg.chat.id;
        const userId = msg.from.id;
        const payload = extractFilePayload(msg);

        // A) Instant 1-step caption upload: user attached a file and wrote `/store` or `/file` in caption!
        if (payload && msg.caption) {
            const capMatch = msg.caption.trim().match(/^\/(store|savefile|filestore|file)(?:@[a-zA-Z0-9_]+)?(?:\s+([\s\S]+))?$/i);
            if (capMatch) {
                const capNote = capMatch[2] ? capMatch[2].trim() : '';
                return saveMediaToStore(chatId, msg.from, msg, capNote, false);
            }
        }

        // Ignore slash commands in text
        if (msg.text && msg.text.startsWith('/')) return;

        // B) Active interactive upload session
        const session = getActiveSession(chatId, userId);
        if (!session) return;

        if (!payload) {
            // Gently remind user if they sent plain text while Upload Mode is waiting for a file
            if (msg.text && !session.reminded) {
                session.reminded = true;
                bot.sendMessage(
                    chatId,
                    `📤 <b>Upload Mode is waiting for a file!</b>\nSend a Document, Photo, Video, Audio, Voice, GIF, or Sticker — or tap <b>Done</b> to exit.`,
                    {
                        parse_mode: 'HTML',
                        reply_markup: { inline_keyboard: [[{ text: '✅ Done / Cancel', callback_data: 'fs_cancel' }]] }
                    }
                ).catch(() => {});
            }
            return;
        }

        session.savedCount = (session.savedCount || 0) + 1;
        session.updatedAt = Date.now();
        session.reminded = false;
        await saveMediaToStore(chatId, msg.from, msg, session.note, true);
    });

    // ==========================================
    // 🔗 DEEP LINK HANDLER: /start file_<hash>
    // (Keep exact regex prefix so botManager does not register `start` under filestore)
    // ==========================================
    bot.onText(/^\/start\s+file_([a-zA-Z0-9]+)$/i, async (msg, match) => {
        const hash = match[1];
        await deliverStoredFile(msg.chat.id, hash, msg.message_id);
    });

    // ==========================================
    // ℹ️ COMMAND: /fileinfo [hash]
    // ==========================================
    bot.onText(/^\/fileinfo(?:@[a-zA-Z0-9_]+)?(?:\s+([\s\S]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const hash = extractHashFromInput(match[1] || '');

        if (!hash) {
            return bot.sendMessage(
                chatId,
                `⚠️ <b>Usage:</b> <code>/fileinfo &lt;HASH&gt;</code>`,
                { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
            );
        }

        const store = readStore();
        const entry = store.files[hash];
        if (!entry) {
            return bot.sendMessage(chatId, `❌ <b>Not Found:</b> Hash <code>${escapeHtml(hash)}</code> does not exist.`, { parse_mode: 'HTML' });
        }

        const botUser = await getBotUsername();
        const shareLink = botUser ? `https://t.me/${botUser}?start=file_${hash}` : 'N/A';
        const icon = TYPE_ICONS[entry.fileType] || '📦';

        const info =
            `ℹ️ <b>STORED FILE DETAILS</b>  ·  <code>${hash}</code>\n\n` +
            `<blockquote>${icon} <b>Name:</b> <code>${escapeHtml(entry.fileName)}</code>\n` +
            `📂 <b>Type:</b> <code>${entry.fileType.toUpperCase()}</code>  ·  📏 <b>Size:</b> <code>${formatBytes(entry.fileSize)}</code>\n` +
            `👤 <b>Uploader:</b> ${escapeHtml(entry.uploaderName)} (<code>${entry.uploaderId}</code>)\n` +
            `📥 <b>Downloads:</b> <code>${entry.downloads || 0}</code>\n` +
            `📅 <b>Saved:</b> <code>${new Date(entry.createdAt).toLocaleString('en-US', { timeZone: 'Asia/Dhaka' })}</code>` +
            (entry.note ? `\n📝 <b>Note:</b> <i>${escapeHtml(entry.note)}</i>` : '') +
            `</blockquote>\n\n` +
            `🔗 <b>Share Link:</b>\n<code>${shareLink}</code>`;

        const kb = [[
            { text: '📥 Download File', callback_data: `fs_get_${hash}` },
            { text: '🗑️ Delete', callback_data: `fs_del_${hash}` }
        ]];
        if (shareLink !== 'N/A') kb.push([{ text: '🔗 Open Share Link', url: shareLink }]);

        bot.sendMessage(chatId, info, {
            parse_mode: 'HTML',
            disable_web_page_preview: true,
            reply_to_message_id: msg.message_id,
            reply_markup: { inline_keyboard: kb }
        });
    });

    // ==========================================
    // 📋 COMMAND: /myfiles (User's Stored Files)
    // ==========================================
    bot.onText(/^\/myfiles(?:@[a-zA-Z0-9_]+)?$/i, (msg) => {
        const view = buildMyFilesView(msg.from.id, 0);
        bot.sendMessage(msg.chat.id, view.text, {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id,
            reply_markup: view.reply_markup
        });
    });

    // ==========================================
    // 🗑️ COMMAND: /delfile [hash]
    // ==========================================
    bot.onText(/^\/delfile(?:@[a-zA-Z0-9_]+)?(?:\s+([\s\S]+))?$/i, (msg, match) => {
        const chatId = msg.chat.id;
        const userId = Number(msg.from.id);
        const hash = extractHashFromInput(match[1] || '');

        if (!hash) {
            return bot.sendMessage(chatId, `⚠️ <b>Usage:</b> <code>/delfile &lt;HASH&gt;</code>`, { parse_mode: 'HTML' });
        }

        const store = readStore();
        const entry = store.files[hash];
        if (!entry) {
            return bot.sendMessage(chatId, `❌ <b>Not Found:</b> Hash <code>${escapeHtml(hash)}</code> does not exist.`, { parse_mode: 'HTML' });
        }

        const isAdmin = typeof bot.isAdmin === 'function' ? bot.isAdmin(userId) : false;
        if (Number(entry.uploaderId) !== userId && !isAdmin) {
            return bot.sendMessage(chatId, `⛔ <b>Access Denied:</b> Only the uploader or an Admin can delete this file.`, { parse_mode: 'HTML' });
        }

        delete store.files[hash];
        writeStore(store);
        bot.sendMessage(chatId, `🗑️ <b>Deleted!</b> File <code>${escapeHtml(entry.fileName)}</code> (<code>${escapeHtml(hash)}</code>) removed from File Store.`, { parse_mode: 'HTML' });
    });

    // ==========================================
    // 🔘 INLINE BUTTON CALLBACKS
    // ==========================================
    bot.on('callback_query', async (query) => {
        const data = query.data || '';
        if (!data.startsWith('fs_')) return;

        const chatId = query.message?.chat?.id;
        const messageId = query.message?.message_id;
        const userId = Number(query.from?.id || 0);
        if (!chatId) return bot.answerCallbackQuery(query.id).catch(() => {});

        if (data === 'fs_start_up') {
            await bot.answerCallbackQuery(query.id, { text: '📤 Upload Mode Ready!' }).catch(() => {});
            return openUploadMode(chatId, userId);
        }

        if (data === 'fs_cancel') {
            const sKey = getSessionKey(chatId, userId);
            const session = uploadSessions.get(sKey);
            uploadSessions.delete(sKey);
            const msgText = session && session.savedCount > 0
                ? `✅ Upload complete (${session.savedCount} saved)!`
                : '🛑 Upload mode closed.';
            await bot.answerCallbackQuery(query.id, { text: msgText }).catch(() => {});
            return bot.sendMessage(
                chatId,
                session && session.savedCount > 0
                    ? `✅ <b>Upload Session Closed!</b> Saved <code>${session.savedCount}</code> file(s). Use <code>/myfiles</code> to manage them.`
                    : `🛑 <b>File Store Upload Mode Closed.</b>`,
                { parse_mode: 'HTML' }
            );
        }

        if (data.startsWith('fs_my_')) {
            const page = parseInt(data.replace('fs_my_', ''), 10) || 0;
            await bot.answerCallbackQuery(query.id).catch(() => {});
            const view = buildMyFilesView(userId, page);
            if (messageId) {
                return bot.editMessageText(view.text, {
                    chat_id: chatId,
                    message_id: messageId,
                    parse_mode: 'HTML',
                    reply_markup: view.reply_markup
                }).catch(() => bot.sendMessage(chatId, view.text, { parse_mode: 'HTML', reply_markup: view.reply_markup }));
            }
            return bot.sendMessage(chatId, view.text, { parse_mode: 'HTML', reply_markup: view.reply_markup });
        }

        if (data.startsWith('fs_get_')) {
            const hash = data.replace('fs_get_', '');
            await bot.answerCallbackQuery(query.id, { text: '📥 Sending file...' }).catch(() => {});
            return deliverStoredFile(chatId, hash);
        }

        if (data.startsWith('fs_info_')) {
            const hash = data.replace('fs_info_', '').toUpperCase();
            await bot.answerCallbackQuery(query.id).catch(() => {});
            const store = readStore();
            const entry = store.files[hash];
            if (!entry) {
                return bot.sendMessage(chatId, `❌ <b>File no longer exists.</b>`, { parse_mode: 'HTML' });
            }
            const botUser = await getBotUsername();
            const shareLink = botUser ? `https://t.me/${botUser}?start=file_${hash}` : '';
            return bot.sendMessage(
                chatId,
                `ℹ️ <b>${escapeHtml(entry.fileName)}</b>\n<blockquote>🔑 <b>Hash:</b> <code>${hash}</code>\n📂 <b>Type:</b> <code>${entry.fileType.toUpperCase()}</code> · 📏 ${formatBytes(entry.fileSize)}\n📥 <b>Downloads:</b> <code>${entry.downloads || 0}</code>` +
                (shareLink ? `\n🔗 <code>${shareLink}</code>` : '') + `</blockquote>`,
                { parse_mode: 'HTML', disable_web_page_preview: true }
            );
        }

        if (data.startsWith('fs_del_')) {
            const hash = data.replace('fs_del_', '').toUpperCase();
            const store = readStore();
            const entry = store.files[hash];
            if (!entry) {
                return bot.answerCallbackQuery(query.id, { text: 'File already deleted.', show_alert: true }).catch(() => {});
            }
            const isAdmin = typeof bot.isAdmin === 'function' ? bot.isAdmin(userId) : false;
            if (Number(entry.uploaderId) !== userId && !isAdmin) {
                return bot.answerCallbackQuery(query.id, { text: '⛔ Only the uploader or Admin can delete this file!', show_alert: true }).catch(() => {});
            }
            delete store.files[hash];
            writeStore(store);
            await bot.answerCallbackQuery(query.id, { text: '🗑️ File deleted!' }).catch(() => {});
            return bot.sendMessage(chatId, `🗑️ <b>Deleted:</b> <code>${escapeHtml(entry.fileName)}</code> (<code>${hash}</code>)`, { parse_mode: 'HTML' });
        }
    });
};
