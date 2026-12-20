const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// ==========================================
// 🗄️ TELEGRAM FILE STORE (Per-Bot Isolated DB)
// ==========================================
const getSessionKey = (chatId, userId) => `${chatId}_${userId}`;

const escapeHtml = (str = '') =>
    String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const formatBytes = (bytes) => {
    const b = Number(bytes) || 0;
    if (b === 0) return 'N/A';
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB`;
};

// Extract Telegram media metadata from a message
const extractFilePayload = (msg) => {
    if (!msg) return null;

    if (msg.document) {
        return {
            fileId: msg.document.file_id,
            fileUniqueId: msg.document.file_unique_id,
            fileType: 'document',
            fileName: msg.document.file_name || 'Document',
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
            fileName: msg.animation.file_name || `animation_${msg.animation.file_unique_id}.mp4`,
            mimeType: msg.animation.mime_type || 'video/mp4',
            fileSize: msg.animation.file_size || 0
        };
    }
    if (msg.photo && msg.photo.length > 0) {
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

module.exports = (bot) => {
    const uploadSessions = {};
    let cachedBotUsername = null;

    const readStore = () => {
        const parsed = typeof bot.readBotJson === 'function' ? bot.readBotJson('filestore.json', { files: {} }) : { files: {} };
        return parsed && typeof parsed === 'object' && parsed.files ? parsed : { files: {} };
    };
    const writeStore = (data) => {
        if (typeof bot.writeBotJson === 'function') bot.writeBotJson('filestore.json', data);
    };

    const getBotUsername = async () => {
        if (cachedBotUsername) return cachedBotUsername;
        try {
            const me = await bot.getMe();
            cachedBotUsername = me.username || null;
        } catch {
            cachedBotUsername = null;
        }
        return cachedBotUsername;
    };

    const deliverStoredFile = async (chatId, hash, replyToMsgId = null) => {
        const cleanHash = String(hash || '').trim().toUpperCase();
        const store = readStore();
        const entry = store.files[cleanHash];

        if (!entry) {
            return bot.sendMessage(
                chatId,
                `❌ <b>File Not Found!</b>\nNo stored file matches hash <code>${escapeHtml(cleanHash)}</code>.`,
                { parse_mode: 'HTML', reply_to_message_id: replyToMsgId || undefined }
            );
        }

        entry.downloads = (entry.downloads || 0) + 1;
        store.files[cleanHash] = entry;
        writeStore(store);

        const caption =
            `📦 <b>${escapeHtml(entry.fileName)}</b>\n` +
            `━━━━━━━━━━━━━━━━━━━━━━\n` +
            `🔑 <b>Hash:</b> <code>${cleanHash}</code>\n` +
            `📏 <b>Size:</b> <code>${formatBytes(entry.fileSize)}</code> | 📥 <b>Downloads:</b> <code>${entry.downloads}</code>` +
            (entry.note ? `\n📝 <b>Note:</b> <i>${escapeHtml(entry.note)}</i>` : '') +
            `\n⚡ <i>CatHaxor File Store</i>`;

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
            console.error('[FileStore Deliver Error]:', err.message);
            return bot.sendMessage(
                chatId,
                `❌ <b>Failed to deliver file:</b> <code>${escapeHtml(err.message)}</code>`,
                { parse_mode: 'HTML' }
            );
        }
    };

    const saveMediaToStore = async (chatId, uploader, mediaMsg, note = '') => {
        const payload = extractFilePayload(mediaMsg);
        if (!payload) {
            return bot.sendMessage(
                chatId,
                `⚠️ <b>Unsupported Message!</b>\nPlease send or reply to a Document, Video, Photo, Audio, Voice, GIF, or Sticker.`,
                { parse_mode: 'HTML' }
            );
        }

        const hash = generateFileHash(payload.fileUniqueId);
        const store = readStore();
        const alreadyExists = Boolean(store.files[hash]);

        if (!alreadyExists) {
            store.files[hash] = {
                hash,
                fileId: payload.fileId,
                fileUniqueId: payload.fileUniqueId,
                fileType: payload.fileType,
                fileName: payload.fileName,
                mimeType: payload.mimeType,
                fileSize: payload.fileSize,
                note: note || mediaMsg.caption || '',
                uploaderId: uploader.id,
                uploaderName: uploader.first_name || 'Unknown',
                createdAt: new Date().toISOString(),
                downloads: 0
            };
            writeStore(store);
        } else if (note) {
            store.files[hash].note = note;
            writeStore(store);
        }

        const entry = store.files[hash];
        const botUser = await getBotUsername();
        const shareLink = botUser ? `https://t.me/${botUser}?start=file_${hash}` : null;

        let out = alreadyExists
            ? `♻️ <b>FILE ALREADY IN STORE (HASH MATCHED)</b>\n`
            : `✅ <b>FILE SAVED TO TG FILE STORE</b>\n`;

        out += `━━━━━━━━━━━━━━━━━━━━━━\n`;
        out += `📄 <b>File:</b> <code>${escapeHtml(entry.fileName)}</code>\n`;
        out += `📂 <b>Type:</b> <code>${entry.fileType.toUpperCase()}</code> | 📏 <b>Size:</b> <code>${formatBytes(entry.fileSize)}</code>\n`;
        out += `🔑 <b>Hash ID:</b> <code>${hash}</code>\n`;
        if (entry.note) out += `📝 <b>Note:</b> <i>${escapeHtml(entry.note)}</i>\n`;
        out += `━━━━━━━━━━━━━━━━━━━━━━\n`;
        out += `📥 <b>Retrieve:</b> <code>/get ${hash}</code>\n`;
        if (shareLink) {
            out += `🔗 <b>Share Link:</b>\n<code>${shareLink}</code>\n`;
        }
        out += `\n💡 <i>Save this hash or share link to access the file anytime.</i>`;

        const buttons = [
            [
                { text: '📥 Get File Now', callback_data: `fs_get_${hash}` },
                { text: 'ℹ️ File Info', callback_data: `fs_info_${hash}` }
            ]
        ];
        if (shareLink) {
            buttons.push([{ text: '🔗 Open Share Link', url: shareLink }]);
        }

        return bot.sendMessage(chatId, out, {
            parse_mode: 'HTML',
            disable_web_page_preview: true,
            reply_markup: { inline_keyboard: buttons }
        });
    };

    // ==========================================
    // 📥 COMMAND: /store, /savefile, /filestore
    // ==========================================
    bot.onText(/^\/(store|savefile|filestore)(?:\s+([\s\S]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const userId = msg.from.id;
        const note = match[2] ? match[2].trim() : '';

        // 1) Direct reply mode: reply to any media message with /store [note]
        if (msg.reply_to_message) {
            return saveMediaToStore(chatId, msg.from, msg.reply_to_message, note);
        }

        // 2) Interactive upload mode: wait for the user's next file message
        const sKey = getSessionKey(chatId, userId);
        uploadSessions[sKey] = { note, startedAt: Date.now() };

        return bot.sendMessage(
            chatId,
            `🗄️ <b>TG FILE STORE — READY TO UPLOAD</b>\n` +
            `━━━━━━━━━━━━━━━━━━━━━━\n` +
            `📤 Send any <b>Document, Video, Photo, Audio, Voice, or GIF</b> now.\n` +
            `🔑 I will store it and generate a permanent <b>Hash ID</b> &amp; <b>Share Link</b>.\n\n` +
            `💡 <i>Tip: You can also reply to any file with <code>/store [optional note]</code>.</i>\n` +
            `🛑 Type <code>/cancel</code> to abort.`,
            { parse_mode: 'HTML' }
        );
    });

    // Cancel interactive upload session
    bot.onText(/^\/cancel$/, (msg) => {
        const sKey = getSessionKey(msg.chat.id, msg.from.id);
        if (uploadSessions[sKey]) {
            delete uploadSessions[sKey];
            bot.sendMessage(msg.chat.id, `🛑 <b>File Store Upload Cancelled.</b>`, { parse_mode: 'HTML' });
        }
    });

    // Listen for uploaded media during an active /store session
    bot.on('message', async (msg) => {
        if (!msg.from) return;
        if (msg.text && msg.text.startsWith('/')) return;

        const chatId = msg.chat.id;
        const sKey = getSessionKey(chatId, msg.from.id);
        const session = uploadSessions[sKey];
        if (!session) return;

        const payload = extractFilePayload(msg);
        if (!payload) return;

        delete uploadSessions[sKey];
        await saveMediaToStore(chatId, msg.from, msg, session.note);
    });

    // ==========================================
    // 📤 COMMAND: /get [hash], /file [hash]
    // ==========================================
    bot.onText(/^\/(get|file)(?:\s+([a-zA-Z0-9]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const hash = match[2];

        if (!hash) {
            return bot.sendMessage(
                chatId,
                `⚠️ <b>Usage:</b> <code>/get &lt;HASH&gt;</code>\nExample: <code>/get 4A9F2C81B0E3</code>`,
                { parse_mode: 'HTML' }
            );
        }

        await deliverStoredFile(chatId, hash, msg.message_id);
    });

    // ==========================================
    // 🔗 DEEP LINK HANDLER: /start file_<hash>
    // ==========================================
    bot.onText(/^\/start\s+file_([a-zA-Z0-9]+)$/i, async (msg, match) => {
        const hash = match[1];
        await deliverStoredFile(msg.chat.id, hash, msg.message_id);
    });

    // ==========================================
    // ℹ️ COMMAND: /fileinfo [hash]
    // ==========================================
    bot.onText(/^\/fileinfo(?:\s+([a-zA-Z0-9]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const hash = match[1] ? match[1].toUpperCase() : null;

        if (!hash) {
            return bot.sendMessage(
                chatId,
                `⚠️ <b>Usage:</b> <code>/fileinfo &lt;HASH&gt;</code>`,
                { parse_mode: 'HTML' }
            );
        }

        const store = readStore();
        const entry = store.files[hash];
        if (!entry) {
            return bot.sendMessage(chatId, `❌ <b>Not Found:</b> Hash <code>${escapeHtml(hash)}</code> does not exist.`, { parse_mode: 'HTML' });
        }

        const botUser = await getBotUsername();
        const shareLink = botUser ? `https://t.me/${botUser}?start=file_${hash}` : 'N/A';

        let info = `ℹ️ <b>STORED FILE DETAILS</b>\n`;
        info += `━━━━━━━━━━━━━━━━━━━━━━\n`;
        info += `🔑 <b>Hash:</b> <code>${hash}</code>\n`;
        info += `📄 <b>Name:</b> <code>${escapeHtml(entry.fileName)}</code>\n`;
        info += `📂 <b>Type:</b> <code>${entry.fileType.toUpperCase()}</code>\n`;
        info += `📏 <b>Size:</b> <code>${formatBytes(entry.fileSize)}</code>\n`;
        info += `👤 <b>Uploader:</b> ${escapeHtml(entry.uploaderName)} (<code>${entry.uploaderId}</code>)\n`;
        info += `📥 <b>Downloads:</b> <code>${entry.downloads || 0}</code>\n`;
        info += `📅 <b>Saved:</b> <code>${new Date(entry.createdAt).toLocaleString('en-US', { timeZone: 'Asia/Dhaka' })}</code>\n`;
        if (entry.note) info += `📝 <b>Note:</b> <i>${escapeHtml(entry.note)}</i>\n`;
        info += `🔗 <b>Link:</b> <code>${shareLink}</code>`;

        bot.sendMessage(chatId, info, {
            parse_mode: 'HTML',
            disable_web_page_preview: true,
            reply_markup: {
                inline_keyboard: [[{ text: '📥 Download File', callback_data: `fs_get_${hash}` }]]
            }
        });
    });

    // ==========================================
    // 📋 COMMAND: /myfiles (User's Stored Files)
    // ==========================================
    bot.onText(/^\/myfiles$/i, (msg) => {
        const chatId = msg.chat.id;
        const userId = msg.from.id;
        const store = readStore();

        const myList = Object.values(store.files)
            .filter(f => Number(f.uploaderId) === Number(userId))
            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        if (myList.length === 0) {
            return bot.sendMessage(
                chatId,
                `📂 <b>YOUR FILE STORE IS EMPTY</b>\n\nReply to any file with <code>/store</code> or type <code>/store</code> to upload your first file!`,
                { parse_mode: 'HTML' }
            );
        }

        const shown = myList.slice(0, 15);
        let text = `🗄️ <b>YOUR STORED FILES</b> (${myList.length} total)\n━━━━━━━━━━━━━━━━━━━━━━\n\n`;

        shown.forEach((f, idx) => {
            text += `${idx + 1}. <b>${escapeHtml(f.fileName)}</b>\n`;
            text += `   🔑 <code>${f.hash}</code> | 📏 ${formatBytes(f.fileSize)} | 📥 ${f.downloads || 0}\n`;
        });

        if (myList.length > 15) {
            text += `\n<i>Showing latest 15 of ${myList.length} files.</i>\n`;
        }
        text += `\n💡 <i>Use <code>/get &lt;HASH&gt;</code> to retrieve or <code>/delfile &lt;HASH&gt;</code> to delete.</i>`;

        bot.sendMessage(chatId, text, { parse_mode: 'HTML' });
    });

    // ==========================================
    // 🗑️ COMMAND: /delfile [hash]
    // ==========================================
    bot.onText(/^\/delfile(?:\s+([a-zA-Z0-9]+))?$/i, (msg, match) => {
        const chatId = msg.chat.id;
        const userId = Number(msg.from.id);
        const hash = match[1] ? match[1].toUpperCase() : null;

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

        bot.sendMessage(chatId, `🗑️ <b>Deleted!</b> File with hash <code>${escapeHtml(hash)}</code> has been removed from File Store.`, { parse_mode: 'HTML' });
    });

    // ==========================================
    // 🔘 INLINE BUTTON CALLBACKS
    // ==========================================
    bot.on('callback_query', async (query) => {
        const data = query.data || '';
        if (!data.startsWith('fs_get_') && !data.startsWith('fs_info_')) return;

        bot.answerCallbackQuery(query.id).catch(() => {});
        const chatId = query.message.chat.id;

        if (data.startsWith('fs_get_')) {
            const hash = data.replace('fs_get_', '');
            await deliverStoredFile(chatId, hash);
        } else if (data.startsWith('fs_info_')) {
            const hash = data.replace('fs_info_', '').toUpperCase();
            const store = readStore();
            const entry = store.files[hash];
            if (!entry) {
                return bot.sendMessage(chatId, `❌ <b>File no longer exists.</b>`, { parse_mode: 'HTML' });
            }
            bot.sendMessage(
                chatId,
                `ℹ️ <b>${escapeHtml(entry.fileName)}</b>\n🔑 Hash: <code>${hash}</code>\n📂 Type: <code>${entry.fileType}</code> | 📏 ${formatBytes(entry.fileSize)}\n📥 Downloads: <code>${entry.downloads || 0}</code>`,
                { parse_mode: 'HTML' }
            );
        }
    });
};
