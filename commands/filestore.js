const crypto = require('crypto');
const { escapeHtml, getFooter } = require('../core/cmdHelper');

// ==========================================
// 🗄️ TELEGRAM FILE STORE — MODERN BUTTON WIZARD
// Per-Bot Isolated DB (filestore.json)
// ==========================================
const SESSION_TTL_MS = 15 * 60 * 1000; // 15 minutes
const getSessionKey = (chatId, userId) => `${chatId}_${userId}`;

const MODE_CONFIG = {
    auto:     { label: 'Auto-Detect (Any Media)', short: '⚡ Auto-Detect', icon: '⚡', types: null },
    document: { label: 'Documents & Files',       short: '📄 Document',    icon: '📄', types: ['document'] },
    video:    { label: 'Videos & Video Notes',    short: '🎬 Video',       icon: '🎬', types: ['video', 'video_note'] },
    photo:    { label: 'Photos & Images',         short: '🖼️ Photo',       icon: '🖼️', types: ['photo'] },
    audio:    { label: 'Audio & Voice Notes',     short: '🎵 Audio/Voice', icon: '🎵', types: ['audio', 'voice'] },
    media:    { label: 'GIFs & Stickers',         short: '🎞️ GIF/Sticker', icon: '🎞️', types: ['animation', 'sticker'] }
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

const FILTER_MAP = {
    all:   { label: 'All',      types: null },
    doc:   { label: 'Docs',     types: ['document'] },
    video: { label: 'Video',    types: ['video', 'video_note'] },
    photo: { label: 'Photo',    types: ['photo'] },
    audio: { label: 'Audio',    types: ['audio', 'voice'] }
};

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
    const linkMatch = s.match(/(?:start=)?file_([a-zA-Z0-9]{6,32})/i);
    if (linkMatch) return linkMatch[1].toUpperCase();
    const direct = s.match(/^([a-zA-Z0-9]{6,32})$/);
    return direct ? direct[1].toUpperCase() : null;
};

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

const cleanCommandCaption = (caption = '') => {
    const raw = String(caption || '').trim();
    if (!raw) return '';
    if (/^\/(store|savefile|filestore|file)(?:@[a-zA-Z0-9_]+)?(?:\s|$)/i.test(raw)) {
        return raw.replace(/^\/(store|savefile|filestore|file)(?:@[a-zA-Z0-9_]+)?\s*/i, '').trim();
    }
    return raw;
};

const generateFileHash = (fileUniqueId) => {
    return crypto
        .createHash('sha256')
        .update(`cathaxor_fs:${fileUniqueId}`)
        .digest('hex')
        .slice(0, 12)
        .toUpperCase();
};

module.exports = (bot) => {
    // Active wizard sessions per (chatId, userId)
    // session = { state: 'collecting'|'awaiting_note'|'awaiting_hash'|'editing_saved_note',
    //             mode: 'auto'|'document'|..., items: [{ payload, caption }], note: '',
    //             panelMsgId: number|null, editHash?: string, updatedAt: number, flushTimer?: Timeout }
    const sessions = new Map();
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

    const getSession = (chatId, userId) => {
        const sKey = getSessionKey(chatId, userId);
        const s = sessions.get(sKey);
        if (!s) return null;
        if (Date.now() - s.updatedAt > SESSION_TTL_MS) {
            if (s.flushTimer) clearTimeout(s.flushTimer);
            sessions.delete(sKey);
            return null;
        }
        return s;
    };

    const clearSession = (chatId, userId) => {
        const sKey = getSessionKey(chatId, userId);
        const s = sessions.get(sKey);
        if (s?.flushTimer) clearTimeout(s.flushTimer);
        sessions.delete(sKey);
    };

    const upsertPanelMessage = async (chatId, existingMsgId, text, replyMarkup, replyToMsgId = null) => {
        if (existingMsgId) {
            try {
                await bot.editMessageText(text, {
                    chat_id: chatId,
                    message_id: existingMsgId,
                    parse_mode: 'HTML',
                    disable_web_page_preview: true,
                    reply_markup: replyMarkup
                });
                return existingMsgId;
            } catch (err) {
                if (/message is not modified/i.test(err?.message || '')) return existingMsgId;
            }
        }
        const sent = await bot.sendMessage(chatId, text, {
            parse_mode: 'HTML',
            disable_web_page_preview: true,
            reply_to_message_id: replyToMsgId || undefined,
            reply_markup: replyMarkup
        });
        return sent?.message_id || null;
    };

    // ==========================================
    // 🏠 VIEW 1: SMART FILE STORE HUB (MODE PICKER)
    // ==========================================
    const buildHubView = (userId) => {
        const store = readStore();
        const myCount = Object.values(store.files).filter(f => Number(f.uploaderId) === Number(userId)).length;
        const totalCount = Object.keys(store.files).length;

        const text =
            `🗄️ <b>TG FILE STORE — SMART VAULT</b>\n` +
            `<i>Choose a file type or use Auto-Detect to save anything!</i>\n\n` +
            `<blockquote>⚡ <b>Auto-Detect:</b> Detects Audio, Video, Photo, Document, Voice, GIF &amp; Sticker automatically.\n` +
            `📝 <b>Custom Notes:</b> Add or edit a note before or after saving.\n` +
            `✅ <b>Batch Ready:</b> Drop 1 or multiple files, then tap <b>Done &amp; Save</b>!\n` +
            `📊 <b>Your Files:</b> <code>${myCount}</code>  ·  <b>Vault Total:</b> <code>${totalCount}</code></blockquote>\n\n` +
            `<i>${getFooter(bot)}</i>`;

        const reply_markup = {
            inline_keyboard: [
                [{ text: '⚡ Auto-Detect (Upload Any File)', callback_data: 'fs_mode_auto' }],
                [
                    { text: '📄 Document', callback_data: 'fs_mode_document' },
                    { text: '🎬 Video', callback_data: 'fs_mode_video' }
                ],
                [
                    { text: '🖼️ Photo', callback_data: 'fs_mode_photo' },
                    { text: '🎵 Audio / Voice', callback_data: 'fs_mode_audio' }
                ],
                [
                    { text: '🎞️ GIF / Sticker', callback_data: 'fs_mode_media' }
                ],
                [
                    { text: `📂 My Files (${myCount})`, callback_data: 'fs_my_all_0' },
                    { text: '🔍 Find by Hash', callback_data: 'fs_find' }
                ]
            ]
        };

        return { text, reply_markup };
    };

    // ==========================================
    // 📦 VIEW 2: ACTIVE UPLOAD & STAGING QUEUE CARD
    // ==========================================
    const buildStagingView = (session) => {
        const cfg = MODE_CONFIG[session.mode] || MODE_CONFIG.auto;
        const count = session.items.length;

        if (count === 0) {
            const text =
                `📤 <b>UPLOAD READY</b>  ·  <code>${escapeHtml(cfg.short)}</code>\n\n` +
                `<blockquote>🎯 <b>Mode:</b> ${escapeHtml(cfg.label)}\n` +
                `📥 Send <b>1 or multiple files</b> now — I will detect them automatically!\n` +
                (session.note ? `📝 <b>Note Preset:</b> <i>${escapeHtml(session.note)}</i>\n` : '') +
                `✅ Once sent, tap <b>Done &amp; Save</b> (or add a note first).</blockquote>\n\n` +
                `<i>${getFooter(bot)}</i>`;

            const kb = [
                [
                    { text: session.note ? '✏️ Edit Note' : '📝 Add Note First', callback_data: 'fs_asknote' },
                    { text: '🔄 Change Type', callback_data: 'fs_hub' }
                ],
                [{ text: '❌ Cancel', callback_data: 'fs_cancel' }]
            ];
            return { text, reply_markup: { inline_keyboard: kb } };
        }

        const totalSize = session.items.reduce((acc, it) => acc + (Number(it.payload.fileSize) || 0), 0);
        const previewLines = session.items.slice(0, 8).map((it, idx) => {
            const ic = TYPE_ICONS[it.payload.fileType] || '📦';
            const name = it.payload.fileName.length > 34 ? it.payload.fileName.slice(0, 31) + '...' : it.payload.fileName;
            return `${idx + 1}. ${ic} <b>${escapeHtml(name)}</b> <i>(${it.payload.fileType.toUpperCase()} · ${formatBytes(it.payload.fileSize)})</i>`;
        });
        if (count > 8) previewLines.push(`<i>+ ${count - 8} more file(s) queued...</i>`);

        const noteDisplay = session.note
            ? `📝 <b>Note:</b> <i>${escapeHtml(session.note)}</i>`
            : `📝 <b>Note:</b> <i>None (tap button below to add)</i>`;

        const text =
            `📦 <b>UPLOAD QUEUE</b>  ·  <code>${count} File${count > 1 ? 's' : ''} Ready</code>\n` +
            `<i>Mode: ${escapeHtml(cfg.short)}  •  Total: ${formatBytes(totalSize)}</i>\n\n` +
            `<blockquote>${previewLines.join('\n')}\n\n${noteDisplay}</blockquote>\n\n` +
            `👉 Send more files to add to this batch, or tap <b>Done &amp; Save</b> now!`;

        const kb = [
            [{ text: `✅ Done & Save (${count} File${count > 1 ? 's' : ''})`, callback_data: 'fs_done' }],
            [
                { text: session.note ? '✏️ Edit Note' : '📝 Add Note', callback_data: 'fs_asknote' },
                { text: '🗑️ Clear Queue', callback_data: 'fs_clearq' }
            ],
            [
                { text: '🔄 Change Mode', callback_data: 'fs_hub' },
                { text: '❌ Cancel', callback_data: 'fs_cancel' }
            ]
        ];
        return { text, reply_markup: { inline_keyboard: kb } };
    };

    const startWizardSession = async (chatId, userId, mode = 'auto', note = '', editMsgId = null, replyToMsgId = null) => {
        const sKey = getSessionKey(chatId, userId);
        const existing = sessions.get(sKey);
        if (existing?.flushTimer) clearTimeout(existing.flushTimer);

        const session = {
            state: 'collecting',
            mode: MODE_CONFIG[mode] ? mode : 'auto',
            items: existing?.items ? existing.items : [],
            note: note !== undefined && note !== '' ? String(note).trim().slice(0, 300) : (existing?.note || ''),
            panelMsgId: editMsgId || null,
            updatedAt: Date.now()
        };
        sessions.set(sKey, session);

        const view = buildStagingView(session);
        session.panelMsgId = await upsertPanelMessage(chatId, editMsgId, view.text, view.reply_markup, replyToMsgId);
        return session;
    };

    // ==========================================
    // 💾 COMMIT QUEUED OR SINGLE FILE(S) TO STORE
    // ==========================================
    const persistEntries = (uploader, items, sharedNote = '') => {
        const store = readStore();
        const saved = [];

        for (const it of items) {
            const payload = it.payload;
            const hash = generateFileHash(payload.fileUniqueId);
            const alreadyExists = Boolean(store.files[hash]);
            const itemNote = String(sharedNote || it.caption || '').trim().slice(0, 300);

            if (!alreadyExists) {
                store.files[hash] = {
                    hash,
                    fileId: payload.fileId,
                    fileUniqueId: payload.fileUniqueId,
                    fileType: payload.fileType,
                    fileName: payload.fileName,
                    mimeType: payload.mimeType,
                    fileSize: payload.fileSize,
                    note: itemNote,
                    uploaderId: uploader.id,
                    uploaderName: uploader.first_name || 'Unknown',
                    createdAt: new Date().toISOString(),
                    downloads: 0
                };
            } else {
                store.files[hash].fileId = payload.fileId;
                if (itemNote) store.files[hash].note = itemNote;
            }
            saved.push({ entry: store.files[hash], alreadyExists });
        }

        writeStore(store);
        return saved;
    };

    const sendSavedResultCard = async (chatId, savedList, editMsgId = null, replyToMsgId = null) => {
        const botUser = await getBotUsername();

        // Single file saved -> rich detailed card
        if (savedList.length === 1) {
            const { entry, alreadyExists } = savedList[0];
            const hash = entry.hash;
            const shareLink = botUser ? `https://t.me/${botUser}?start=file_${hash}` : null;
            const icon = TYPE_ICONS[entry.fileType] || '📦';
            const header = alreadyExists
                ? `♻️ <b>FILE ALREADY IN STORE</b>  ·  <code>${hash}</code>`
                : `✅ <b>SAVED TO TG FILE STORE</b>  ·  <code>${hash}</code>`;

            const text =
                `${header}\n\n` +
                `<blockquote>${icon} <b>File:</b> <code>${escapeHtml(entry.fileName)}</code>\n` +
                `📂 <b>Detected Type:</b> <code>${entry.fileType.toUpperCase()}</code>  ·  📏 <b>Size:</b> <code>${formatBytes(entry.fileSize)}</code>\n` +
                `🔑 <b>Hash ID:</b> <code>${hash}</code>` +
                (entry.note ? `\n📝 <b>Note:</b> <i>${escapeHtml(entry.note)}</i>` : '') +
                `</blockquote>\n\n` +
                `📥 <b>Retrieve:</b> <code>/get ${hash}</code>\n` +
                (shareLink ? `🔗 <b>Share Link:</b>\n<code>${shareLink}</code>\n` : '') +
                `\n<i>${getFooter(bot)}</i>`;

            const kb = [
                [
                    { text: '📥 Get File Now', callback_data: `fs_get_${hash}` },
                    { text: entry.note ? '✏️ Edit Note' : '📝 Add Note', callback_data: `fs_note_${hash}` }
                ],
                [
                    { text: 'ℹ️ File Info', callback_data: `fs_info_${hash}` },
                    { text: '🗑️ Delete', callback_data: `fs_del_${hash}` }
                ]
            ];
            if (shareLink) kb.push([{ text: '🔗 Open Share Link', url: shareLink }]);
            kb.push([
                { text: '📤 Upload Another', callback_data: 'fs_hub' },
                { text: '📂 My Files', callback_data: 'fs_my_all_0' }
            ]);

            return upsertPanelMessage(chatId, editMsgId, text, { inline_keyboard: kb }, replyToMsgId);
        }

        // Batch of multiple files saved -> summary card with quick download buttons
        let lines = [];
        savedList.slice(0, 12).forEach(({ entry }, idx) => {
            const ic = TYPE_ICONS[entry.fileType] || '📦';
            const link = botUser ? `https://t.me/${botUser}?start=file_${entry.hash}` : `/get ${entry.hash}`;
            lines.push(
                `${idx + 1}. ${ic} <b>${escapeHtml(entry.fileName.slice(0, 32))}</b> (${formatBytes(entry.fileSize)})\n` +
                `   🔑 <code>${entry.hash}</code> · <a href="${link}">Open Link</a>`
            );
        });
        if (savedList.length > 12) lines.push(`<i>+ ${savedList.length - 12} more files saved!</i>`);

        const sharedNote = savedList[0]?.entry?.note || '';
        const text =
            `✅ <b>BATCH SAVED TO FILE STORE</b>  ·  <code>${savedList.length} Files</code>\n\n` +
            `<blockquote>${lines.join('\n')}` +
            (sharedNote ? `\n\n📝 <b>Note:</b> <i>${escapeHtml(sharedNote)}</i>` : '') +
            `</blockquote>\n\n` +
            `<i>Tap any file below to download instantly, or browse all in My Files.</i>`;

        const kb = [];
        const btnSlice = savedList.slice(0, 6);
        for (let i = 0; i < btnSlice.length; i += 2) {
            const row = [];
            for (const { entry } of btnSlice.slice(i, i + 2)) {
                const lbl = entry.fileName.length > 15 ? entry.fileName.slice(0, 13) + '..' : entry.fileName;
                row.push({ text: `📥 ${lbl}`, callback_data: `fs_get_${entry.hash}` });
            }
            kb.push(row);
        }
        kb.push([
            { text: '📤 Upload More', callback_data: 'fs_hub' },
            { text: '📂 My Files', callback_data: 'fs_my_all_0' }
        ]);

        return upsertPanelMessage(chatId, editMsgId, text, { inline_keyboard: kb }, replyToMsgId);
    };

    // ==========================================
    // 📤 DELIVER STORED FILE BY HASH
    // ==========================================
    const deliverStoredFile = async (chatId, rawInput, replyToMsgId = null) => {
        const cleanHash = extractHashFromInput(rawInput) || String(rawInput || '').trim().toUpperCase();
        const store = readStore();
        const entry = store.files[cleanHash];

        if (!entry) {
            return bot.sendMessage(
                chatId,
                `❌ <b>File Not Found</b>\n\n<blockquote>No stored file matches hash <code>${escapeHtml(cleanHash)}</code>.</blockquote>`,
                {
                    parse_mode: 'HTML',
                    reply_to_message_id: replyToMsgId || undefined,
                    reply_markup: {
                        inline_keyboard: [[
                            { text: '📂 My Files', callback_data: 'fs_my_all_0' },
                            { text: '📤 Upload File', callback_data: 'fs_hub' }
                        ]]
                    }
                }
            );
        }

        entry.downloads = (entry.downloads || 0) + 1;
        store.files[cleanHash] = entry;
        writeStore(store);

        const icon = TYPE_ICONS[entry.fileType] || '📦';
        const caption =
            `${icon} <b>${escapeHtml(entry.fileName)}</b>\n\n` +
            `<blockquote>🔑 <b>Hash:</b> <code>${cleanHash}</code>\n` +
            `📂 <b>Type:</b> <code>${entry.fileType.toUpperCase()}</code>  ·  📏 <b>Size:</b> <code>${formatBytes(entry.fileSize)}</code>\n` +
            `📥 <b>Downloads:</b> <code>${entry.downloads}</code>` +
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
            if (replyToMsgId && /reply message not found|replied message/i.test(err.message || '')) {
                return deliverStoredFile(chatId, cleanHash, null);
            }
            console.error('[FileStore Deliver Error]:', err.message);
            return bot.sendMessage(
                chatId,
                `❌ <b>Failed to deliver file:</b> <code>${escapeHtml(err.message)}</code>`,
                { parse_mode: 'HTML' }
            );
        }
    };

    // ==========================================
    // 📂 VIEW 3: MY FILES WITH TYPE FILTER BUTTONS
    // ==========================================
    const buildMyFilesView = (userId, filterKey = 'all', page = 0) => {
        const filter = FILTER_MAP[filterKey] || FILTER_MAP.all;
        const store = readStore();
        const allMine = Object.values(store.files)
            .filter(f => Number(f.uploaderId) === Number(userId))
            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        const filtered = filter.types
            ? allMine.filter(f => filter.types.includes(f.fileType))
            : allMine;

        const filterRow = [
            { text: `${filterKey === 'all' ? '• ' : ''}All`, callback_data: 'fs_my_all_0' },
            { text: `${filterKey === 'doc' ? '• ' : ''}📄`, callback_data: 'fs_my_doc_0' },
            { text: `${filterKey === 'video' ? '• ' : ''}🎬`, callback_data: 'fs_my_video_0' },
            { text: `${filterKey === 'photo' ? '• ' : ''}🖼️`, callback_data: 'fs_my_photo_0' },
            { text: `${filterKey === 'audio' ? '• ' : ''}🎵`, callback_data: 'fs_my_audio_0' }
        ];

        if (filtered.length === 0) {
            const msg = allMine.length === 0
                ? `📂 <b>YOUR FILE STORE IS EMPTY</b>\n\n<blockquote>Tap <b>Upload File</b> below to pick a category or Auto-Detect &amp; save your first file!</blockquote>`
                : `📂 <b>NO ${filter.label.toUpperCase()} FILES YET</b>\n\n<blockquote>You have <code>${allMine.length}</code> file(s) in other categories. Switch tabs or upload a new file!</blockquote>`;
            return {
                text: msg,
                reply_markup: {
                    inline_keyboard: [
                        filterRow,
                        [{ text: '📤 Upload File', callback_data: 'fs_hub' }]
                    ]
                }
            };
        }

        const PER_PAGE = 6;
        const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
        const safePage = Math.max(0, Math.min(page, totalPages - 1));
        const slice = filtered.slice(safePage * PER_PAGE, (safePage + 1) * PER_PAGE);

        let text =
            `🗄️ <b>YOUR STORED FILES</b>  ·  <code>${filtered.length} ${filter.label}</code>\n` +
            `<i>Page ${safePage + 1}/${totalPages} — Tap any file button to download or manage!</i>\n\n` +
            `<blockquote>`;

        slice.forEach((f, idx) => {
            const num = safePage * PER_PAGE + idx + 1;
            const icon = TYPE_ICONS[f.fileType] || '📦';
            text += `${num}. ${icon} <b>${escapeHtml(f.fileName.slice(0, 34))}</b>\n`;
            text += `   🔑 <code>${f.hash}</code> · ${formatBytes(f.fileSize)} · 📥 ${f.downloads || 0}` +
                    (f.note ? `\n   📝 <i>${escapeHtml(f.note.slice(0, 42))}</i>` : '') + `\n`;
        });
        text += `</blockquote>\n<i>${getFooter(bot)}</i>`;

        const kb = [filterRow];
        for (let i = 0; i < slice.length; i += 2) {
            const row = [];
            for (const f of slice.slice(i, i + 2)) {
                const lbl = f.fileName.length > 14 ? f.fileName.slice(0, 12) + '..' : f.fileName;
                row.push({ text: `📥 ${lbl}`, callback_data: `fs_card_${f.hash}` });
            }
            kb.push(row);
        }

        const navRow = [];
        if (safePage > 0) navRow.push({ text: '◀️ Prev', callback_data: `fs_my_${filterKey}_${safePage - 1}` });
        navRow.push({ text: '📤 Upload', callback_data: 'fs_hub' });
        if (safePage < totalPages - 1) navRow.push({ text: 'Next ▶️', callback_data: `fs_my_${filterKey}_${safePage + 1}` });
        kb.push(navRow);

        return { text, reply_markup: { inline_keyboard: kb } };
    };

    const buildFileDetailCard = async (entry) => {
        const botUser = await getBotUsername();
        const shareLink = botUser ? `https://t.me/${botUser}?start=file_${entry.hash}` : null;
        const icon = TYPE_ICONS[entry.fileType] || '📦';

        const text =
            `ℹ️ <b>STORED FILE CARD</b>  ·  <code>${entry.hash}</code>\n\n` +
            `<blockquote>${icon} <b>Name:</b> <code>${escapeHtml(entry.fileName)}</code>\n` +
            `📂 <b>Type:</b> <code>${entry.fileType.toUpperCase()}</code>  ·  📏 <b>Size:</b> <code>${formatBytes(entry.fileSize)}</code>\n` +
            `👤 <b>Uploader:</b> ${escapeHtml(entry.uploaderName)} (<code>${entry.uploaderId}</code>)\n` +
            `📥 <b>Downloads:</b> <code>${entry.downloads || 0}</code>\n` +
            `📅 <b>Saved:</b> <code>${new Date(entry.createdAt).toLocaleString('en-US', { timeZone: 'Asia/Dhaka' })}</code>` +
            (entry.note ? `\n📝 <b>Note:</b> <i>${escapeHtml(entry.note)}</i>` : '') +
            `</blockquote>` +
            (shareLink ? `\n\n🔗 <b>Share Link:</b>\n<code>${shareLink}</code>` : '');

        const kb = [
            [
                { text: '📥 Download Now', callback_data: `fs_get_${entry.hash}` },
                { text: entry.note ? '✏️ Edit Note' : '📝 Add Note', callback_data: `fs_note_${entry.hash}` }
            ],
            [
                { text: '🗑️ Delete File', callback_data: `fs_del_${entry.hash}` },
                { text: '📂 Back to My Files', callback_data: 'fs_my_all_0' }
            ]
        ];
        if (shareLink) kb.splice(1, 0, [{ text: '🔗 Open Share Link', url: shareLink }]);
        return { text, reply_markup: { inline_keyboard: kb } };
    };

    // Helper: stage a replied or captioned media item -> if note already given, save immediately; else show Done + Add Note card!
    const handleDirectMediaCommand = async (chatId, user, mediaMsg, note = '', replyToMsgId = null) => {
        const payload = extractFilePayload(mediaMsg);
        if (!payload) {
            const hub = buildHubView(user.id);
            return bot.sendMessage(chatId, hub.text, {
                parse_mode: 'HTML',
                reply_to_message_id: replyToMsgId || undefined,
                reply_markup: hub.reply_markup
            });
        }

        const cleanNote = String(note || '').trim();
        if (cleanNote) {
            // Note already supplied inline -> save instantly!
            const saved = persistEntries(user, [{ payload, caption: cleanNote }], cleanNote);
            return sendSavedResultCard(chatId, saved, null, replyToMsgId || mediaMsg.message_id);
        }

        // No note supplied -> put in staging card with [ ✅ Done & Save ] + [ 📝 Add Note ]!
        const sKey = getSessionKey(chatId, user.id);
        const existing = sessions.get(sKey);
        if (existing?.flushTimer) clearTimeout(existing.flushTimer);

        const session = {
            state: 'collecting',
            mode: 'auto',
            items: [{ payload, caption: cleanCommandCaption(mediaMsg.caption) }],
            note: cleanCommandCaption(mediaMsg.caption),
            panelMsgId: null,
            updatedAt: Date.now()
        };
        sessions.set(sKey, session);
        const view = buildStagingView(session);
        session.panelMsgId = await upsertPanelMessage(chatId, null, view.text, view.reply_markup, replyToMsgId || mediaMsg.message_id);
    };

    // ==========================================
    // 📥 COMMANDS: /store, /savefile, /filestore
    // ==========================================
    bot.onText(/^\/(store|savefile|filestore)(?:@[a-zA-Z0-9_]+)?(?:\s+([\s\S]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const userId = msg.from.id;
        const note = match[2] ? match[2].trim() : '';

        if (msg.reply_to_message && extractFilePayload(msg.reply_to_message)) {
            return handleDirectMediaCommand(chatId, msg.from, msg.reply_to_message, note, msg.message_id);
        }

        // If user typed `/store My Note`, jump directly into Auto-Detect Upload Mode with note preset
        if (note) {
            return startWizardSession(chatId, userId, 'auto', note, null, msg.message_id);
        }

        // Open modern Hub with Category + Auto-Detect Buttons
        const hub = buildHubView(userId);
        return bot.sendMessage(chatId, hub.text, {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id,
            reply_markup: hub.reply_markup
        });
    });

    // ==========================================
    // 📤 COMMANDS: /get [hash], /file [hash or Smart Hub]
    // ==========================================
    bot.onText(/^\/(get|file)(?:@[a-zA-Z0-9_]+)?(?:\s+([\s\S]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const userId = msg.from.id;
        const cmdUsed = match[1].toLowerCase();
        const arg = match[2] ? match[2].trim() : '';

        if (cmdUsed === 'file') {
            if (msg.reply_to_message && extractFilePayload(msg.reply_to_message)) {
                return handleDirectMediaCommand(chatId, msg.from, msg.reply_to_message, arg, msg.message_id);
            }
            if (!arg) {
                const hub = buildHubView(userId);
                return bot.sendMessage(chatId, hub.text, {
                    parse_mode: 'HTML',
                    reply_to_message_id: msg.message_id,
                    reply_markup: hub.reply_markup
                });
            }
            const hash = extractHashFromInput(arg);
            if (hash) return deliverStoredFile(chatId, hash, msg.message_id);
            // Non-hash text -> preset note & open Auto-Detect upload
            return startWizardSession(chatId, userId, 'auto', arg, null, msg.message_id);
        }

        // /get
        if (!arg) {
            return bot.sendMessage(
                chatId,
                `📥 <b>RETRIEVE STORED FILE</b>\n\n<blockquote><b>Usage:</b> <code>/get &lt;HASH&gt;</code>\n<b>Example:</b> <code>/get 4A9F2C81B0E3</code>\n\nOr tap a button below to browse your files or upload!</blockquote>`,
                {
                    parse_mode: 'HTML',
                    reply_to_message_id: msg.message_id,
                    reply_markup: {
                        inline_keyboard: [[
                            { text: '📂 My Files', callback_data: 'fs_my_all_0' },
                            { text: '📤 Upload File', callback_data: 'fs_hub' }
                        ]]
                    }
                }
            );
        }

        const hash = extractHashFromInput(arg) || arg.split(/\s+/)[0];
        return deliverStoredFile(chatId, hash, msg.message_id);
    });

    // /done -> commit queued files immediately; /cancel -> abort wizard
    bot.onText(/^\/(cancel|done)(?:@[a-zA-Z0-9_]+)?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const userId = msg.from.id;
        const cmd = match[1].toLowerCase();
        const session = getSession(chatId, userId);
        if (!session) return;

        if (cmd === 'done' && session.items.length > 0) {
            const items = [...session.items];
            const note = session.note || '';
            const panelId = session.panelMsgId;
            clearSession(chatId, userId);
            const saved = persistEntries(msg.from, items, note);
            return sendSavedResultCard(chatId, saved, panelId, msg.message_id);
        }

        clearSession(chatId, userId);
        return bot.sendMessage(chatId, `🛑 <b>File Store session closed.</b>`, { parse_mode: 'HTML' });
    });

    // ==========================================
    // 📨 MESSAGE HANDLER (Caption Upload + Queue Collection + Note / Hash Input)
    // ==========================================
    bot.on('message', async (msg) => {
        if (!msg.from || isStoreDisabled()) return;

        const chatId = msg.chat.id;
        const userId = msg.from.id;
        const payload = extractFilePayload(msg);

        // A) 1-step media with caption `/store` or `/file`
        if (payload && msg.caption) {
            const capMatch = msg.caption.trim().match(/^\/(store|savefile|filestore|file)(?:@[a-zA-Z0-9_]+)?(?:\s+([\s\S]+))?$/i);
            if (capMatch) {
                const capNote = capMatch[2] ? capMatch[2].trim() : '';
                return handleDirectMediaCommand(chatId, msg.from, msg, capNote, msg.message_id);
            }
        }

        // Ignore other slash commands
        if (msg.text && msg.text.startsWith('/')) return;

        const session = getSession(chatId, userId);
        if (!session) return;
        session.updatedAt = Date.now();

        // B) Waiting for user to type a Hash / Share Link (from "Find by Hash" button)
        if (session.state === 'awaiting_hash' && msg.text) {
            const hash = extractHashFromInput(msg.text.trim()) || msg.text.trim().split(/\s+/)[0];
            clearSession(chatId, userId);
            return deliverStoredFile(chatId, hash, msg.message_id);
        }

        // C) Waiting for user to type a Note for an ALREADY SAVED file
        if (session.state === 'editing_saved_note' && msg.text) {
            const targetHash = session.editHash;
            const newNote = msg.text.trim().slice(0, 300);
            clearSession(chatId, userId);

            const store = readStore();
            const entry = store.files[targetHash];
            if (!entry) {
                return bot.sendMessage(chatId, `❌ <b>File not found.</b>`, { parse_mode: 'HTML' });
            }
            entry.note = newNote;
            store.files[targetHash] = entry;
            writeStore(store);

            const card = await buildFileDetailCard(entry);
            return bot.sendMessage(chatId, `✅ <b>Note Updated!</b>\n\n${card.text}`, {
                parse_mode: 'HTML',
                disable_web_page_preview: true,
                reply_to_message_id: msg.message_id,
                reply_markup: card.reply_markup
            });
        }

        // D) Waiting for user to type a Note for the STAGING QUEUE
        if (session.state === 'awaiting_note' && msg.text) {
            session.note = msg.text.trim().slice(0, 300);
            session.state = 'collecting';
            const view = buildStagingView(session);
            // Send fresh staging card below user's note so buttons are right at their thumb!
            session.panelMsgId = await upsertPanelMessage(chatId, null, `✅ <b>Note Attached!</b>\n\n${view.text}`, view.reply_markup, msg.message_id);
            return;
        }

        // E) Collecting files in Upload Queue (supports Auto-Detect + specific type filter + albums!)
        if (session.state === 'collecting') {
            if (!payload) {
                if (msg.text && !session.reminded) {
                    session.reminded = true;
                    const kb = session.items.length > 0
                        ? [[
                            { text: `✅ Done & Save (${session.items.length})`, callback_data: 'fs_done' },
                            { text: '📝 Add Note', callback_data: 'fs_asknote' }
                        ]]
                        : [[{ text: '🔄 Switch Mode', callback_data: 'fs_hub' }, { text: '❌ Cancel', callback_data: 'fs_cancel' }]];
                    bot.sendMessage(
                        chatId,
                        `📤 <b>Waiting for media!</b> Send a file, or tap a button below.`,
                        { parse_mode: 'HTML', reply_markup: { inline_keyboard: kb } }
                    ).catch(() => {});
                }
                return;
            }

            // Check selected mode filter (if not Auto-Detect)
            const cfg = MODE_CONFIG[session.mode] || MODE_CONFIG.auto;
            if (cfg.types && !cfg.types.includes(payload.fileType)) {
                return bot.sendMessage(
                    chatId,
                    `⚠️ <b>Type Mismatch!</b>\nYou chose <b>${escapeHtml(cfg.label)}</b>, but sent a <code>${payload.fileType.toUpperCase()}</code>.\n\nSend a matching file or switch to <b>Auto-Detect</b>!`,
                    {
                        parse_mode: 'HTML',
                        reply_to_message_id: msg.message_id,
                        reply_markup: {
                            inline_keyboard: [[
                                { text: '⚡ Switch to Auto-Detect', callback_data: 'fs_mode_auto' },
                                { text: '❌ Cancel', callback_data: 'fs_cancel' }
                            ]]
                        }
                    }
                );
            }

            // Avoid duplicate unique file in same staging batch
            if (!session.items.some(it => it.payload.fileUniqueId === payload.fileUniqueId)) {
                session.items.push({ payload, caption: cleanCommandCaption(msg.caption) });
            }
            session.reminded = false;

            // Debounce panel update by 350ms so Telegram multi-photo albums update cleanly in ONE card!
            if (session.flushTimer) clearTimeout(session.flushTimer);
            const flushDelay = msg.media_group_id ? 400 : 80;
            session.flushTimer = setTimeout(async () => {
                session.flushTimer = null;
                if (!sessions.has(getSessionKey(chatId, userId))) return;
                const view = buildStagingView(session);
                // Always place the Done/Note buttons at the bottom of the chat for easy thumb access
                session.panelMsgId = await upsertPanelMessage(chatId, null, view.text, view.reply_markup, msg.message_id);
            }, flushDelay);
        }
    });

    // ==========================================
    // 🔗 DEEP LINK HANDLER: /start file_<hash>
    // (Keep exact regex prefix so botManager excludes `start` from filestore registry)
    // ==========================================
    bot.onText(/^\/start\s+file_([a-zA-Z0-9]+)$/i, async (msg, match) => {
        await deliverStoredFile(msg.chat.id, match[1], msg.message_id);
    });

    // ==========================================
    // ℹ️ COMMAND: /fileinfo [hash]
    // ==========================================
    bot.onText(/^\/fileinfo(?:@[a-zA-Z0-9_]+)?(?:\s+([\s\S]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const hash = extractHashFromInput(match[1] || '');
        if (!hash) {
            return bot.sendMessage(chatId, `⚠️ <b>Usage:</b> <code>/fileinfo &lt;HASH&gt;</code>`, { parse_mode: 'HTML', reply_to_message_id: msg.message_id });
        }
        const store = readStore();
        const entry = store.files[hash];
        if (!entry) {
            return bot.sendMessage(chatId, `❌ <b>Not Found:</b> Hash <code>${escapeHtml(hash)}</code> does not exist.`, { parse_mode: 'HTML' });
        }
        const card = await buildFileDetailCard(entry);
        return bot.sendMessage(chatId, card.text, {
            parse_mode: 'HTML',
            disable_web_page_preview: true,
            reply_to_message_id: msg.message_id,
            reply_markup: card.reply_markup
        });
    });

    // ==========================================
    // 📋 COMMAND: /myfiles
    // ==========================================
    bot.onText(/^\/myfiles(?:@[a-zA-Z0-9_]+)?$/i, (msg) => {
        const view = buildMyFilesView(msg.from.id, 'all', 0);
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
        bot.sendMessage(chatId, `🗑️ <b>Deleted!</b> <code>${escapeHtml(entry.fileName)}</code> (<code>${escapeHtml(hash)}</code>) removed.`, { parse_mode: 'HTML' });
    });

    // ==========================================
    // 🔘 INLINE BUTTON CALLBACK WIZARD ENGINE
    // ==========================================
    bot.on('callback_query', async (query) => {
        const data = query.data || '';
        if (!data.startsWith('fs_')) return;

        const chatId = query.message?.chat?.id;
        const messageId = query.message?.message_id;
        const userId = Number(query.from?.id || 0);
        if (!chatId) return bot.answerCallbackQuery(query.id).catch(() => {});

        // 1) Open Hub (Mode Picker)
        if (data === 'fs_hub' || data === 'fs_start_up') {
            await bot.answerCallbackQuery(query.id, { text: '🗄️ File Store Menu' }).catch(() => {});
            const hub = buildHubView(userId);
            return upsertPanelMessage(chatId, messageId, hub.text, hub.reply_markup);
        }

        // 2) Select Upload Mode (auto / document / video / photo / audio / media)
        if (data.startsWith('fs_mode_')) {
            const mode = data.replace('fs_mode_', '');
            const cfg = MODE_CONFIG[mode] || MODE_CONFIG.auto;
            await bot.answerCallbackQuery(query.id, { text: `${cfg.short} Active!` }).catch(() => {});
            return startWizardSession(chatId, userId, mode, '', messageId);
        }

        // 3) Ask for Note on Staging Queue
        if (data === 'fs_asknote') {
            const session = getSession(chatId, userId);
            if (!session) {
                await bot.answerCallbackQuery(query.id, { text: 'Session expired — starting fresh!' }).catch(() => {});
                return startWizardSession(chatId, userId, 'auto', '', messageId);
            }
            session.state = 'awaiting_note';
            session.updatedAt = Date.now();
            await bot.answerCallbackQuery(query.id, { text: '📝 Send your note text now!' }).catch(() => {});

            const text =
                `📝 <b>ADD / EDIT FILE NOTE</b>\n\n` +
                `<blockquote>Send any text message now to attach it as the note for your queued file(s).` +
                (session.note ? `\n\n<b>Current Note:</b> <i>${escapeHtml(session.note)}</i>` : '') +
                `</blockquote>`;
            const kb = [];
            if (session.items.length > 0) {
                kb.push([{ text: '⏭️ Skip Note & Save Now', callback_data: 'fs_done' }]);
            }
            kb.push([
                { text: '◀️ Back to Queue', callback_data: 'fs_backq' },
                { text: '❌ Cancel', callback_data: 'fs_cancel' }
            ]);
            session.panelMsgId = await upsertPanelMessage(chatId, messageId, text, { inline_keyboard: kb });
            return;
        }

        // 4) Back to Staging Queue
        if (data === 'fs_backq') {
            const session = getSession(chatId, userId);
            if (!session) {
                await bot.answerCallbackQuery(query.id).catch(() => {});
                const hub = buildHubView(userId);
                return upsertPanelMessage(chatId, messageId, hub.text, hub.reply_markup);
            }
            session.state = 'collecting';
            session.updatedAt = Date.now();
            await bot.answerCallbackQuery(query.id).catch(() => {});
            const view = buildStagingView(session);
            session.panelMsgId = await upsertPanelMessage(chatId, messageId, view.text, view.reply_markup);
            return;
        }

        // 5) Clear Staging Queue
        if (data === 'fs_clearq') {
            const session = getSession(chatId, userId);
            if (session) {
                session.items = [];
                session.note = '';
                session.state = 'collecting';
                session.updatedAt = Date.now();
                await bot.answerCallbackQuery(query.id, { text: '🗑️ Queue cleared!' }).catch(() => {});
                const view = buildStagingView(session);
                session.panelMsgId = await upsertPanelMessage(chatId, messageId, view.text, view.reply_markup);
            } else {
                await bot.answerCallbackQuery(query.id).catch(() => {});
            }
            return;
        }

        // 6) ✅ DONE & SAVE NOW!
        if (data === 'fs_done') {
            const session = getSession(chatId, userId);
            if (!session || session.items.length === 0) {
                return bot.answerCallbackQuery(query.id, { text: '⚠️ Send at least 1 file first!', show_alert: true }).catch(() => {});
            }
            const items = [...session.items];
            const note = session.note || '';
            clearSession(chatId, userId);

            await bot.answerCallbackQuery(query.id, { text: `✅ Saving ${items.length} file(s)...` }).catch(() => {});
            const saved = persistEntries(query.from, items, note);
            return sendSavedResultCard(chatId, saved, messageId);
        }

        // 7) Cancel Wizard
        if (data === 'fs_cancel') {
            clearSession(chatId, userId);
            await bot.answerCallbackQuery(query.id, { text: '🛑 Cancelled' }).catch(() => {});
            return upsertPanelMessage(
                chatId,
                messageId,
                `🛑 <b>File Store Session Closed.</b>\n<i>Tap below anytime to open File Store again.</i>`,
                { inline_keyboard: [[{ text: '🗄️ Open File Store', callback_data: 'fs_hub' }]] }
            );
        }

        // 8) Find by Hash Button
        if (data === 'fs_find') {
            const sKey = getSessionKey(chatId, userId);
            sessions.set(sKey, { state: 'awaiting_hash', mode: 'auto', items: [], note: '', panelMsgId: messageId, updatedAt: Date.now() });
            await bot.answerCallbackQuery(query.id, { text: '🔍 Send Hash ID or Link!' }).catch(() => {});
            return upsertPanelMessage(
                chatId,
                messageId,
                `🔍 <b>FIND FILE BY HASH</b>\n\n<blockquote>Paste a <b>12-char Hash ID</b> (e.g. <code>4A9F2C81B0E3</code>) or a <b>Share Link</b> now — I will send the file immediately!</blockquote>`,
                { inline_keyboard: [[{ text: '◀️ Back to Menu', callback_data: 'fs_hub' }]] }
            );
        }

        // 9) My Files (supports both new `fs_my_<filter>_<page>` and legacy `fs_my_<page>`)
        if (data.startsWith('fs_my_')) {
            const rest = data.replace('fs_my_', '');
            const parts = rest.split('_');
            const filterKey = parts.length >= 2 ? parts[0] : 'all';
            const page = parseInt(parts[parts.length - 1], 10) || 0;
            await bot.answerCallbackQuery(query.id).catch(() => {});
            const view = buildMyFilesView(userId, filterKey, page);
            return upsertPanelMessage(chatId, messageId, view.text, view.reply_markup);
        }

        // 10) View Detailed Card for a Saved File
        if (data.startsWith('fs_card_') || data.startsWith('fs_info_')) {
            const hash = data.replace(/^fs_(card|info)_/, '').toUpperCase();
            const store = readStore();
            const entry = store.files[hash];
            if (!entry) {
                return bot.answerCallbackQuery(query.id, { text: '❌ File no longer exists.', show_alert: true }).catch(() => {});
            }
            await bot.answerCallbackQuery(query.id).catch(() => {});
            const card = await buildFileDetailCard(entry);
            return upsertPanelMessage(chatId, messageId, card.text, card.reply_markup);
        }

        // 11) Download File Now
        if (data.startsWith('fs_get_')) {
            const hash = data.replace('fs_get_', '').toUpperCase();
            await bot.answerCallbackQuery(query.id, { text: '📥 Delivering file...' }).catch(() => {});
            return deliverStoredFile(chatId, hash);
        }

        // 12) Edit Note on an Already-Saved File
        if (data.startsWith('fs_note_')) {
            const hash = data.replace('fs_note_', '').toUpperCase();
            const store = readStore();
            const entry = store.files[hash];
            if (!entry) {
                return bot.answerCallbackQuery(query.id, { text: '❌ File not found.', show_alert: true }).catch(() => {});
            }
            const isAdmin = typeof bot.isAdmin === 'function' ? bot.isAdmin(userId) : false;
            if (Number(entry.uploaderId) !== userId && !isAdmin) {
                return bot.answerCallbackQuery(query.id, { text: '⛔ Only uploader or Admin can edit note!', show_alert: true }).catch(() => {});
            }
            const sKey = getSessionKey(chatId, userId);
            sessions.set(sKey, {
                state: 'editing_saved_note',
                editHash: hash,
                mode: 'auto',
                items: [],
                note: entry.note || '',
                panelMsgId: messageId,
                updatedAt: Date.now()
            });
            await bot.answerCallbackQuery(query.id, { text: '📝 Send new note text!' }).catch(() => {});
            return upsertPanelMessage(
                chatId,
                messageId,
                `📝 <b>EDIT NOTE</b>  ·  <code>${hash}</code>\n\n<blockquote>📄 <b>File:</b> <code>${escapeHtml(entry.fileName)}</code>` +
                (entry.note ? `\n💬 <b>Current Note:</b> <i>${escapeHtml(entry.note)}</i>` : '') +
                `\n\nSend the new note text now!</blockquote>`,
                { inline_keyboard: [[{ text: '◀️ Cancel', callback_data: `fs_card_${hash}` }]] }
            );
        }

        // 13) Delete Confirmation Prompt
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
            await bot.answerCallbackQuery(query.id).catch(() => {});
            return upsertPanelMessage(
                chatId,
                messageId,
                `🗑️ <b>CONFIRM DELETE</b>\n\n<blockquote>Are you sure you want to permanently remove <b>${escapeHtml(entry.fileName)}</b> (<code>${hash}</code>)?</blockquote>`,
                {
                    inline_keyboard: [[
                        { text: '✅ Yes, Delete', callback_data: `fs_delok_${hash}` },
                        { text: '◀️ Keep File', callback_data: `fs_card_${hash}` }
                    ]]
                }
            );
        }

        // 14) Execute Confirmed Delete
        if (data.startsWith('fs_delok_')) {
            const hash = data.replace('fs_delok_', '').toUpperCase();
            const store = readStore();
            const entry = store.files[hash];
            if (!entry) {
                return bot.answerCallbackQuery(query.id, { text: 'Already deleted.' }).catch(() => {});
            }
            const isAdmin = typeof bot.isAdmin === 'function' ? bot.isAdmin(userId) : false;
            if (Number(entry.uploaderId) !== userId && !isAdmin) {
                return bot.answerCallbackQuery(query.id, { text: '⛔ Permission denied.', show_alert: true }).catch(() => {});
            }
            const name = entry.fileName;
            delete store.files[hash];
            writeStore(store);
            await bot.answerCallbackQuery(query.id, { text: '🗑️ File deleted!' }).catch(() => {});
            return upsertPanelMessage(
                chatId,
                messageId,
                `🗑️ <b>Deleted!</b>\n<code>${escapeHtml(name)}</code> (<code>${hash}</code>) has been removed from File Store.`,
                {
                    inline_keyboard: [[
                        { text: '📂 My Files', callback_data: 'fs_my_all_0' },
                        { text: '📤 Upload New', callback_data: 'fs_hub' }
                    ]]
                }
            );
        }
    });
};
