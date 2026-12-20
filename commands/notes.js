// ==========================================
// 📝 NOTES & AUTO-REPLY KEYWORD FILTERS
// Commands: /save, /note, /notes, /delnote, /filter, /filters, /delfilter
// ==========================================
const escapeHtml = (str = '') =>
    String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

module.exports = (bot) => {
    const readDB = () => {
        const d = typeof bot.readBotJson === 'function' ? bot.readBotJson('notes_filters.json', {}) : {};
        return d && typeof d === 'object' ? d : {};
    };
    const writeDB = (data) => {
        if (typeof bot.writeBotJson === 'function') bot.writeBotJson('notes_filters.json', data);
    };

    const getChatBucket = (chatId) => {
        const db = readDB();
        const k = String(chatId);
        return db[k] || { notes: {}, filters: {} };
    };

    const saveChatBucket = (chatId, bucket) => {
        const db = readDB();
        db[String(chatId)] = bucket;
        writeDB(db);
    };

    const canManage = async (msg) => {
        if (msg.chat.type === 'private') return true;
        if (typeof bot.isOwner === 'function' && bot.isOwner(msg.from.id)) return true;
        try {
            const m = await bot.getChatMember(msg.chat.id, msg.from.id);
            return m.status === 'administrator' || m.status === 'creator';
        } catch { return false; }
    };

    // 1. /save <name> <text> (or reply)
    bot.onText(/^\/save(?:\s+(\w+))?(?:\s+([\s\S]+))?$/i, async (msg, match) => {
        if (!(await canManage(msg))) return bot.sendMessage(msg.chat.id, '⛔ Admins only in groups.');
        const name = match[1] ? match[1].toLowerCase() : null;
        const content = match[2] ? match[2].trim() : (msg.reply_to_message?.text || msg.reply_to_message?.caption || '');

        if (!name || !content) {
            return bot.sendMessage(msg.chat.id, '⚠️ <b>Usage:</b> <code>/save rules Be respectful!</code>\nOr reply to any text with <code>/save rules</code>', { parse_mode: 'HTML' });
        }

        const bucket = getChatBucket(msg.chat.id);
        bucket.notes[name] = content.slice(0, 3500);
        saveChatBucket(msg.chat.id, bucket);
        bot.sendMessage(msg.chat.id, `✅ Saved note <code>#${name}</code>! Retrieve anytime with <code>/note ${name}</code> or <code>#${name}</code>.`, { parse_mode: 'HTML' });
    });

    // 2. /note <name>
    bot.onText(/^\/note(?:\s+(\w+))?$/i, (msg, match) => {
        const name = match[1] ? match[1].toLowerCase() : null;
        if (!name) return bot.sendMessage(msg.chat.id, '⚠️ Usage: <code>/note &lt;name&gt;</code>', { parse_mode: 'HTML' });
        const bucket = getChatBucket(msg.chat.id);
        const text = bucket.notes[name];
        if (!text) return bot.sendMessage(msg.chat.id, `❌ Note <code>#${escapeHtml(name)}</code> not found.`, { parse_mode: 'HTML' });
        bot.sendMessage(msg.chat.id, text, { parse_mode: 'HTML', reply_to_message_id: msg.message_id }).catch(() => {
            bot.sendMessage(msg.chat.id, text, { reply_to_message_id: msg.message_id });
        });
    });

    // 3. /notes
    bot.onText(/^\/notes$/i, (msg) => {
        const bucket = getChatBucket(msg.chat.id);
        const keys = Object.keys(bucket.notes || {});
        if (!keys.length) return bot.sendMessage(msg.chat.id, '📂 No notes saved in this chat yet. Use <code>/save name text</code>.', { parse_mode: 'HTML' });
        bot.sendMessage(msg.chat.id, `📝 <b>SAVED NOTES (${keys.length}):</b>\n${keys.map(k => `• <code>#${escapeHtml(k)}</code>`).join('\n')}\n\n<i>Type #name or /note name to view.</i>`, { parse_mode: 'HTML' });
    });

    // 4. /delnote <name>
    bot.onText(/^\/delnote(?:\s+(\w+))?$/i, async (msg, match) => {
        if (!(await canManage(msg))) return bot.sendMessage(msg.chat.id, '⛔ Admins only in groups.');
        const name = match[1] ? match[1].toLowerCase() : null;
        if (!name) return bot.sendMessage(msg.chat.id, '⚠️ Usage: <code>/delnote &lt;name&gt;</code>', { parse_mode: 'HTML' });
        const bucket = getChatBucket(msg.chat.id);
        if (!bucket.notes[name]) return bot.sendMessage(msg.chat.id, `❌ Note <code>#${escapeHtml(name)}</code> not found.`, { parse_mode: 'HTML' });
        delete bucket.notes[name];
        saveChatBucket(msg.chat.id, bucket);
        bot.sendMessage(msg.chat.id, `🗑️ Deleted note <code>#${escapeHtml(name)}</code>.`, { parse_mode: 'HTML' });
    });

    // 5. /filter <keyword> | <reply>
    bot.onText(/^\/filter(?:\s+([\s\S]+))?$/i, async (msg, match) => {
        if (!(await canManage(msg))) return bot.sendMessage(msg.chat.id, '⛔ Admins only in groups.');
        const raw = match[1] ? match[1].trim() : '';
        if (!raw.includes('|')) {
            return bot.sendMessage(msg.chat.id, '⚠️ <b>Usage:</b> <code>/filter price | Our service is 100% Free!</code>', { parse_mode: 'HTML' });
        }
        const idx = raw.indexOf('|');
        const keyword = raw.slice(0, idx).trim().toLowerCase();
        const reply = raw.slice(idx + 1).trim();
        if (!keyword || !reply) return bot.sendMessage(msg.chat.id, '⚠️ Both keyword and reply are required.');

        const bucket = getChatBucket(msg.chat.id);
        bucket.filters[keyword] = reply.slice(0, 2000);
        saveChatBucket(msg.chat.id, bucket);
        bot.sendMessage(msg.chat.id, `✅ Auto-reply filter added for <code>${escapeHtml(keyword)}</code>!`, { parse_mode: 'HTML' });
    });

    // 6. /filters
    bot.onText(/^\/filters$/i, (msg) => {
        const bucket = getChatBucket(msg.chat.id);
        const keys = Object.keys(bucket.filters || {});
        if (!keys.length) return bot.sendMessage(msg.chat.id, '📂 No auto-reply filters active in this chat.');
        bot.sendMessage(msg.chat.id, `⚡ <b>ACTIVE FILTERS (${keys.length}):</b>\n${keys.map(k => `• <code>${escapeHtml(k)}</code>`).join('\n')}`, { parse_mode: 'HTML' });
    });

    // 7. /delfilter <keyword>
    bot.onText(/^\/delfilter(?:\s+(.+))?$/i, async (msg, match) => {
        if (!(await canManage(msg))) return bot.sendMessage(msg.chat.id, '⛔ Admins only in groups.');
        const kw = match[1] ? match[1].trim().toLowerCase() : '';
        if (!kw) return bot.sendMessage(msg.chat.id, '⚠️ Usage: <code>/delfilter &lt;keyword&gt;</code>', { parse_mode: 'HTML' });
        const bucket = getChatBucket(msg.chat.id);
        if (!bucket.filters[kw]) return bot.sendMessage(msg.chat.id, `❌ Filter <code>${escapeHtml(kw)}</code> not found.`, { parse_mode: 'HTML' });
        delete bucket.filters[kw];
        saveChatBucket(msg.chat.id, bucket);
        bot.sendMessage(msg.chat.id, `🗑️ Removed filter <code>${escapeHtml(kw)}</code>.`, { parse_mode: 'HTML' });
    });

    // Runtime listener for #note shortcuts & keyword auto-filters
    bot.on('message', (msg) => {
        if (!msg.text || !msg.from || msg.from.is_bot || msg.text.startsWith('/')) return;
        const bucket = getChatBucket(msg.chat.id);

        // #notename shortcut
        const hashMatch = msg.text.match(/^#(\w+)$/);
        if (hashMatch) {
            const key = hashMatch[1].toLowerCase();
            if (bucket.notes && bucket.notes[key]) {
                return bot.sendMessage(msg.chat.id, bucket.notes[key], { parse_mode: 'HTML', reply_to_message_id: msg.message_id }).catch(() => {
                    bot.sendMessage(msg.chat.id, bucket.notes[key], { reply_to_message_id: msg.message_id }).catch(() => {});
                });
            }
        }

        // Auto-reply keyword filter match
        const lower = msg.text.toLowerCase();
        for (const [kw, reply] of Object.entries(bucket.filters || {})) {
            if (lower === kw || lower.includes(` ${kw} `) || lower.startsWith(`${kw} `) || lower.endsWith(` ${kw}`)) {
                bot.sendMessage(msg.chat.id, reply, { parse_mode: 'HTML', reply_to_message_id: msg.message_id }).catch(() => {
                    bot.sendMessage(msg.chat.id, reply, { reply_to_message_id: msg.message_id }).catch(() => {});
                });
                break;
            }
        }
    });
};
