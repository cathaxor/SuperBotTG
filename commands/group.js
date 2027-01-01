// ==========================================
// 👥 COMPLETE TELEGRAM GROUP AUTO-MANAGEMENT SUITE
// Includes: /welcome, /goodbye, /antilink, /autokick, /antiflood,
// /addword, /delword, /wordlist, /kick, /ban, /unban, /mute, /unmute,
// /warn, /unwarn, /warns, /pin, /unpin, /del, /purge, /promote, /demote,
// /lock, /unlock, /rules, /groupinfo, /userinfo, /admins, /kickme
// ==========================================
const escapeHtml = (str = '') =>
    String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

module.exports = (bot) => {
    // In-memory flood tracker per group+user: key -> array of timestamps
    const floodTracker = new Map();

    const readGroupDB = () => {
        const d = typeof bot.readBotJson === 'function' ? bot.readBotJson('group_settings.json', {}) : {};
        return d && typeof d === 'object' ? d : {};
    };
    const writeGroupDB = (data) => {
        if (typeof bot.writeBotJson === 'function') bot.writeBotJson('group_settings.json', data);
    };

    const getGroupCfg = (chatId) => {
        const db = readGroupDB();
        const globalSettings = typeof bot.getSettings === 'function' ? bot.getSettings() : {};
        const key = String(chatId);
        const saved = db[key] || {};
        return {
            welcomeEnabled: saved.welcomeEnabled !== false,
            welcomeMessage: saved.welcomeMessage || globalSettings.welcomeMessage || '👋 <b>Hello {name}!</b>\nWelcome to <b>{group}</b>. Please follow the rules and enjoy your stay! 🌟',
            goodbyeEnabled: saved.goodbyeEnabled === true,
            goodbyeMessage: saved.goodbyeMessage || '👋 <b>Goodbye {name}!</b> We hope to see you again.',
            antiLink: saved.antiLink !== undefined ? saved.antiLink : (globalSettings.antiLink !== false),
            autoKick: saved.autoKick !== undefined ? saved.autoKick : true,
            warnLimit: Number(saved.warnLimit) >= 2 ? Number(saved.warnLimit) : 3,
            antiFlood: saved.antiFlood !== undefined ? saved.antiFlood : true,
            floodLimit: Number(saved.floodLimit) >= 3 ? Number(saved.floodLimit) : 6,
            badWords: Array.isArray(saved.badWords) ? saved.badWords : [],
            locks: saved.locks || { media: false, stickers: false, all: false },
            rules: saved.rules || 'No rules set yet. Admins can set them with /rules set <rules text>.',
            warns: saved.warns || {}
        };
    };

    const saveGroupCfg = (chatId, patch) => {
        const db = readGroupDB();
        const key = String(chatId);
        db[key] = { ...(db[key] || {}), ...patch };
        writeGroupDB(db);
        return getGroupCfg(chatId);
    };

    const isGroup = (msg) => msg.chat && (msg.chat.type === 'group' || msg.chat.type === 'supergroup');

    const isGroupAdmin = async (chatId, userId) => {
        if (typeof bot.isOwner === 'function' && bot.isOwner(userId)) return true;
        try {
            const m = await bot.getChatMember(chatId, userId);
            return m.status === 'administrator' || m.status === 'creator';
        } catch {
            return false;
        }
    };

    const requireGroupAdmin = async (msg) => {
        if (!isGroup(msg)) {
            await bot.sendMessage(msg.chat.id, '⚠️ <b>Groups Only:</b> This command works inside Telegram groups.', { parse_mode: 'HTML' });
            return false;
        }
        const ok = await isGroupAdmin(msg.chat.id, msg.from.id);
        if (!ok) {
            await bot.sendMessage(msg.chat.id, '⛔ <b>Admin Required:</b> Only group admins can use this command.', { parse_mode: 'HTML' });
            return false;
        }
        return true;
    };

    const resolveTarget = (msg, argText) => {
        if (msg.reply_to_message && msg.reply_to_message.from) {
            return {
                id: msg.reply_to_message.from.id,
                name: msg.reply_to_message.from.first_name || 'User'
            };
        }
        const raw = String(argText || '').trim().split(/\s+/)[0];
        if (/^\d{5,15}$/.test(raw)) {
            return { id: Number(raw), name: `User ${raw}` };
        }
        return null;
    };

    // Unified strike + auto-kick / auto-mute handler
    const applyStrike = async (chatId, user, reason, autoDeleteNotice = false) => {
        const cfg = getGroupCfg(chatId);
        const warns = { ...(cfg.warns || {}) };
        const count = (warns[user.id] || 0) + 1;
        warns[user.id] = count;
        saveGroupCfg(chatId, { warns });

        const uLabel = user.username ? `@${user.username}` : escapeHtml(user.first_name || 'User');

        if (count >= cfg.warnLimit) {
            warns[user.id] = 0;
            saveGroupCfg(chatId, { warns });

            if (cfg.autoKick) {
                try {
                    await bot.banChatMember(chatId, user.id);
                    await bot.unbanChatMember(chatId, user.id, { only_if_banned: true });
                    return bot.sendMessage(
                        chatId,
                        `🚨 <b>AUTO-KICKED (${count}/${cfg.warnLimit} Strikes)</b>\n👤 ${uLabel} was removed automatically.\n📝 Reason: <i>${escapeHtml(reason)}</i>`,
                        { parse_mode: 'HTML' }
                    );
                } catch {}
            }

            await bot.restrictChatMember(chatId, user.id, {
                permissions: { can_send_messages: false },
                until_date: Math.floor(Date.now() / 1000) + 3600
            }).catch(() => {});

            return bot.sendMessage(
                chatId,
                `🚨 <b>AUTO-MUTED 1 HOUR (${count}/${cfg.warnLimit} Strikes)</b>\n👤 ${uLabel}\n📝 Reason: <i>${escapeHtml(reason)}</i>`,
                { parse_mode: 'HTML' }
            );
        }

        const sent = await bot.sendMessage(
            chatId,
            `⚠️ <b>Warning (${count}/${cfg.warnLimit})</b> — ${uLabel}\n📝 <b>Reason:</b> <i>${escapeHtml(reason)}</i>\n${cfg.autoKick ? '<i>Reaching limit triggers Auto-Kick.</i>' : ''}`,
            { parse_mode: 'HTML' }
        ).catch(() => null);

        if (autoDeleteNotice && sent) {
            setTimeout(() => bot.deleteMessage(chatId, sent.message_id).catch(() => {}), 9000);
        }
    };

    // ==========================================
    // 1. AUTO WELCOME & GOODBYE MEMBERS
    // ==========================================
    bot.on('new_chat_members', (msg) => {
        if (!isGroup(msg)) return;
        const cfg = getGroupCfg(msg.chat.id);
        if (!cfg.welcomeEnabled) return;

        const settings = typeof bot.getSettings === 'function' ? bot.getSettings() : {};
        (msg.new_chat_members || []).forEach((member) => {
            if (member.is_bot) return;
            const name = escapeHtml(member.first_name || 'Member');
            const username = member.username ? `@${member.username}` : name;
            const text = cfg.welcomeMessage
                .replace(/\{name\}/gi, name)
                .replace(/\{username\}/gi, username)
                .replace(/\{uid\}/gi, String(member.id))
                .replace(/\{group\}/gi, escapeHtml(msg.chat.title || 'this group'))
                .replace(/\{botName\}/gi, escapeHtml(settings.botName || 'Bot'));

            bot.sendMessage(msg.chat.id, text, { parse_mode: 'HTML' }).catch(() => {
                bot.sendMessage(msg.chat.id, text.replace(/<[^>]+>/g, '')).catch(() => {});
            });
        });
    });

    bot.on('left_chat_member', (msg) => {
        if (!isGroup(msg) || !msg.left_chat_member || msg.left_chat_member.is_bot) return;
        const cfg = getGroupCfg(msg.chat.id);
        if (!cfg.goodbyeEnabled) return;

        const member = msg.left_chat_member;
        const text = cfg.goodbyeMessage
            .replace(/\{name\}/gi, escapeHtml(member.first_name || 'Member'))
            .replace(/\{username\}/gi, member.username ? `@${member.username}` : escapeHtml(member.first_name || 'Member'))
            .replace(/\{group\}/gi, escapeHtml(msg.chat.title || 'this group'));

        bot.sendMessage(msg.chat.id, text, { parse_mode: 'HTML' }).catch(() => {});
    });

    // ==========================================
    // 2. AUTO-MODERATION: ANTI-LINK, ANTI-FLOOD, BADWORDS & LOCKS
    // ==========================================
    bot.on('message', async (msg) => {
        if (!isGroup(msg) || !msg.from || msg.from.is_bot) return;
        const chatId = msg.chat.id;
        const cfg = getGroupCfg(chatId);
        const text = msg.text || msg.caption || '';
        const lowerText = text.toLowerCase();

        // Check Anti-Flood
        let isFlooding = false;
        if (cfg.antiFlood) {
            const fKey = `${chatId}_${msg.from.id}`;
            const now = Date.now();
            if (floodTracker.size > 300) {
                for (const [k, arr] of floodTracker.entries()) {
                    if (!arr.length || now - arr[arr.length - 1] > 10000) floodTracker.delete(k);
                }
            }
            const recent = (floodTracker.get(fKey) || []).filter(t => now - t < 5000);
            recent.push(now);
            floodTracker.set(fKey, recent);
            if (recent.length >= cfg.floodLimit) {
                isFlooding = true;
                floodTracker.delete(fKey);
            }
        }

        const hasLink = cfg.antiLink && /(https?:\/\/|t\.me\/|www\.)/i.test(text);
        const badWordHit = cfg.badWords.find(w => w && lowerText.includes(w.toLowerCase()));
        const lockedAll = cfg.locks?.all;
        const lockedMedia = cfg.locks?.media && (msg.photo || msg.video || msg.document || msg.animation || msg.audio || msg.voice);
        const lockedSticker = cfg.locks?.stickers && msg.sticker;

        if (!isFlooding && !hasLink && !badWordHit && !lockedAll && !lockedMedia && !lockedSticker) return;

        const admin = await isGroupAdmin(chatId, msg.from.id);
        if (admin) return;

        try {
            await bot.deleteMessage(chatId, msg.message_id);
        } catch {}

        if (isFlooding) {
            await applyStrike(chatId, msg.from, 'Message flooding / spam detected', true);
        } else if (hasLink) {
            await applyStrike(chatId, msg.from, 'Unauthorized link detected', true);
        } else if (badWordHit) {
            await applyStrike(chatId, msg.from, 'Forbidden word detected', true);
        }
    });

    // ==========================================
    // 3. /welcome & /goodbye
    // ==========================================
    bot.onText(/^\/welcome(?:\s+([\s\S]+))?$/i, async (msg, match) => {
        if (!(await requireGroupAdmin(msg))) return;
        const arg = match[1] ? match[1].trim() : null;
        const cfg = getGroupCfg(msg.chat.id);

        if (!arg) {
            return bot.sendMessage(
                msg.chat.id,
                `👋 <b>WELCOME SETTINGS</b>\n━━━━━━━━━━━━━━━━━━━━━━\n` +
                `› <b>Status:</b> ${cfg.welcomeEnabled ? '🟢 ON' : '🔴 OFF'}\n` +
                `› <b>Message:</b>\n${cfg.welcomeMessage}\n\n` +
                `💡 <b>Usage:</b>\n<code>/welcome on</code> | <code>/welcome off</code>\n<code>/welcome Hello {name}, welcome to {group}!</code>`,
                { parse_mode: 'HTML' }
            );
        }

        if (arg.toLowerCase() === 'on') {
            saveGroupCfg(msg.chat.id, { welcomeEnabled: true });
            return bot.sendMessage(msg.chat.id, '✅ <b>Group Welcome Message enabled!</b>', { parse_mode: 'HTML' });
        }
        if (arg.toLowerCase() === 'off') {
            saveGroupCfg(msg.chat.id, { welcomeEnabled: false });
            return bot.sendMessage(msg.chat.id, '🛑 <b>Group Welcome Message disabled.</b>', { parse_mode: 'HTML' });
        }

        saveGroupCfg(msg.chat.id, { welcomeEnabled: true, welcomeMessage: arg });
        return bot.sendMessage(msg.chat.id, '✅ <b>Custom Welcome Message saved!</b>\n<i>Variables: {name}, {username}, {uid}, {group}, {botName}</i>', { parse_mode: 'HTML' });
    });

    bot.onText(/^\/goodbye(?:\s+([\s\S]+))?$/i, async (msg, match) => {
        if (!(await requireGroupAdmin(msg))) return;
        const arg = match[1] ? match[1].trim() : null;
        const cfg = getGroupCfg(msg.chat.id);

        if (!arg) {
            return bot.sendMessage(
                msg.chat.id,
                `👋 <b>GOODBYE SETTINGS</b>\n› <b>Status:</b> ${cfg.goodbyeEnabled ? '🟢 ON' : '🔴 OFF'}\n› <b>Usage:</b> <code>/goodbye on</code>, <code>/goodbye off</code>, or <code>/goodbye Bye {name}!</code>`,
                { parse_mode: 'HTML' }
            );
        }
        if (arg.toLowerCase() === 'on') {
            saveGroupCfg(msg.chat.id, { goodbyeEnabled: true });
            return bot.sendMessage(msg.chat.id, '✅ <b>Goodbye Message enabled!</b>', { parse_mode: 'HTML' });
        }
        if (arg.toLowerCase() === 'off') {
            saveGroupCfg(msg.chat.id, { goodbyeEnabled: false });
            return bot.sendMessage(msg.chat.id, '🛑 <b>Goodbye Message disabled.</b>', { parse_mode: 'HTML' });
        }
        saveGroupCfg(msg.chat.id, { goodbyeEnabled: true, goodbyeMessage: arg });
        return bot.sendMessage(msg.chat.id, '✅ <b>Custom Goodbye Message saved!</b>', { parse_mode: 'HTML' });
    });

    // ==========================================
    // 4. /antilink, /autokick, /antiflood
    // ==========================================
    bot.onText(/^\/antilink(?:\s+(on|off))?$/i, async (msg, match) => {
        if (!(await requireGroupAdmin(msg))) return;
        const action = match[1] ? match[1].toLowerCase() : null;
        const cfg = getGroupCfg(msg.chat.id);
        if (!action) {
            return bot.sendMessage(msg.chat.id, `🛡️ <b>ANTI-LINK:</b> ${cfg.antiLink ? '🟢 ON' : '🔴 OFF'}\nUsage: <code>/antilink on|off</code>`, { parse_mode: 'HTML' });
        }
        saveGroupCfg(msg.chat.id, { antiLink: action === 'on' });
        return bot.sendMessage(msg.chat.id, `🛡️ <b>Anti-Link turned ${action.toUpperCase()}!</b>`, { parse_mode: 'HTML' });
    });

    bot.onText(/^\/autokick(?:\s+(on|off|\d+))?$/i, async (msg, match) => {
        if (!(await requireGroupAdmin(msg))) return;
        const arg = match[1] ? match[1].toLowerCase() : null;
        const cfg = getGroupCfg(msg.chat.id);
        if (!arg) {
            return bot.sendMessage(
                msg.chat.id,
                `🚨 <b>AUTO-KICK SYSTEM</b>\n› <b>Status:</b> ${cfg.autoKick ? '🟢 ON' : '🔴 OFF (Auto-Mute)'}\n› <b>Strike Limit:</b> <code>${cfg.warnLimit}</code> warnings\n› <b>Usage:</b> <code>/autokick on|off</code> or <code>/autokick 3</code>`,
                { parse_mode: 'HTML' }
            );
        }
        if (arg === 'on' || arg === 'off') {
            saveGroupCfg(msg.chat.id, { autoKick: arg === 'on' });
            return bot.sendMessage(msg.chat.id, `🚨 <b>Auto-Kick turned ${arg.toUpperCase()}!</b>`, { parse_mode: 'HTML' });
        }
        const limit = Math.max(2, Math.min(10, parseInt(arg, 10)));
        saveGroupCfg(msg.chat.id, { autoKick: true, warnLimit: limit });
        return bot.sendMessage(msg.chat.id, `🚨 <b>Auto-Kick enabled!</b> Members will be kicked after <b>${limit} warnings</b>.`, { parse_mode: 'HTML' });
    });

    bot.onText(/^\/antiflood(?:\s+(on|off|\d+))?$/i, async (msg, match) => {
        if (!(await requireGroupAdmin(msg))) return;
        const arg = match[1] ? match[1].toLowerCase() : null;
        const cfg = getGroupCfg(msg.chat.id);
        if (!arg) {
            return bot.sendMessage(
                msg.chat.id,
                `🌊 <b>ANTI-FLOOD PROTECTION</b>\n› <b>Status:</b> ${cfg.antiFlood ? '🟢 ON' : '🔴 OFF'}\n› <b>Threshold:</b> <code>${cfg.floodLimit} msgs / 5s</code>\n› <b>Usage:</b> <code>/antiflood on|off</code> or <code>/antiflood 6</code>`,
                { parse_mode: 'HTML' }
            );
        }
        if (arg === 'on' || arg === 'off') {
            saveGroupCfg(msg.chat.id, { antiFlood: arg === 'on' });
            return bot.sendMessage(msg.chat.id, `🌊 <b>Anti-Flood turned ${arg.toUpperCase()}!</b>`, { parse_mode: 'HTML' });
        }
        const lim = Math.max(3, Math.min(20, parseInt(arg, 10)));
        saveGroupCfg(msg.chat.id, { antiFlood: true, floodLimit: lim });
        return bot.sendMessage(msg.chat.id, `🌊 <b>Anti-Flood threshold set to ${lim} messages / 5s.</b>`, { parse_mode: 'HTML' });
    });

    // ==========================================
    // 5. BADWORD FILTER (/addword, /delword, /wordlist)
    // ==========================================
    bot.onText(/^\/addword(?:\s+(.+))?$/i, async (msg, match) => {
        if (!(await requireGroupAdmin(msg))) return;
        const word = match[1] ? match[1].trim().toLowerCase() : '';
        if (!word) return bot.sendMessage(msg.chat.id, '⚠️ Usage: <code>/addword &lt;word&gt;</code>', { parse_mode: 'HTML' });
        const cfg = getGroupCfg(msg.chat.id);
        const set = new Set(cfg.badWords.map(w => w.toLowerCase()));
        set.add(word);
        saveGroupCfg(msg.chat.id, { badWords: [...set] });
        bot.sendMessage(msg.chat.id, `🚫 Added <code>${escapeHtml(word)}</code> to group badword filter.`, { parse_mode: 'HTML' });
    });

    bot.onText(/^\/delword(?:\s+(.+))?$/i, async (msg, match) => {
        if (!(await requireGroupAdmin(msg))) return;
        const word = match[1] ? match[1].trim().toLowerCase() : '';
        if (!word) return bot.sendMessage(msg.chat.id, '⚠️ Usage: <code>/delword &lt;word&gt;</code>', { parse_mode: 'HTML' });
        const cfg = getGroupCfg(msg.chat.id);
        const next = cfg.badWords.filter(w => w.toLowerCase() !== word);
        saveGroupCfg(msg.chat.id, { badWords: next });
        bot.sendMessage(msg.chat.id, `✅ Removed <code>${escapeHtml(word)}</code> from badword filter.`, { parse_mode: 'HTML' });
    });

    bot.onText(/^\/wordlist$/i, async (msg) => {
        if (!(await requireGroupAdmin(msg))) return;
        const cfg = getGroupCfg(msg.chat.id);
        if (!cfg.badWords.length) return bot.sendMessage(msg.chat.id, '📂 No blocked words configured in this group.');
        bot.sendMessage(msg.chat.id, `🚫 <b>BLOCKED WORDS (${cfg.badWords.length}):</b>\n${cfg.badWords.map(w => `• <code>${escapeHtml(w)}</code>`).join('\n')}`, { parse_mode: 'HTML' });
    });

    // ==========================================
    // 6. /kick, /ban, /unban, /kickme
    // ==========================================
    bot.onText(/^\/kick(?:\s+(\d+))?$/i, async (msg, match) => {
        if (!(await requireGroupAdmin(msg))) return;
        const target = resolveTarget(msg, match[1]);
        if (!target) return bot.sendMessage(msg.chat.id, '⚠️ Reply to a user or provide UID: <code>/kick &lt;uid&gt;</code>', { parse_mode: 'HTML' });
        if (await isGroupAdmin(msg.chat.id, target.id)) return bot.sendMessage(msg.chat.id, '❌ Cannot kick a group admin.');
        try {
            await bot.banChatMember(msg.chat.id, target.id);
            await bot.unbanChatMember(msg.chat.id, target.id, { only_if_banned: true });
            bot.sendMessage(msg.chat.id, `👢 <b>Kicked:</b> ${escapeHtml(target.name)} (<code>${target.id}</code>)`, { parse_mode: 'HTML' });
        } catch (err) {
            bot.sendMessage(msg.chat.id, `❌ <b>Kick Failed:</b> Make sure I am an Admin with Ban rights.`, { parse_mode: 'HTML' });
        }
    });

    bot.onText(/^\/kickme$/i, async (msg) => {
        if (!isGroup(msg)) return;
        if (await isGroupAdmin(msg.chat.id, msg.from.id)) return bot.sendMessage(msg.chat.id, '👑 Admins cannot kick themselves!');
        try {
            await bot.banChatMember(msg.chat.id, msg.from.id);
            await bot.unbanChatMember(msg.chat.id, msg.from.id, { only_if_banned: true });
            bot.sendMessage(msg.chat.id, `👋 ${escapeHtml(msg.from.first_name)} chose to leave via /kickme!`);
        } catch {}
    });

    bot.onText(/^\/ban(?:\s+(\d+))?$/i, async (msg, match) => {
        if (!(await requireGroupAdmin(msg))) return;
        const target = resolveTarget(msg, match[1]);
        if (!target) return bot.sendMessage(msg.chat.id, '⚠️ Reply to a user or provide UID: <code>/ban &lt;uid&gt;</code>', { parse_mode: 'HTML' });
        if (await isGroupAdmin(msg.chat.id, target.id)) return bot.sendMessage(msg.chat.id, '❌ Cannot ban a group admin.');
        try {
            await bot.banChatMember(msg.chat.id, target.id);
            bot.sendMessage(msg.chat.id, `🔨 <b>Banned:</b> ${escapeHtml(target.name)} (<code>${target.id}</code>)`, { parse_mode: 'HTML' });
        } catch (err) {
            bot.sendMessage(msg.chat.id, `❌ <b>Ban Failed:</b> <code>${escapeHtml(err.message)}</code>`, { parse_mode: 'HTML' });
        }
    });

    bot.onText(/^\/unban(?:\s+(\d+))?$/i, async (msg, match) => {
        if (!(await requireGroupAdmin(msg))) return;
        const target = resolveTarget(msg, match[1]);
        if (!target) return bot.sendMessage(msg.chat.id, '⚠️ Usage: <code>/unban &lt;uid&gt;</code>', { parse_mode: 'HTML' });
        try {
            await bot.unbanChatMember(msg.chat.id, target.id, { only_if_banned: true });
            bot.sendMessage(msg.chat.id, `✅ <b>Unbanned:</b> <code>${target.id}</code>`, { parse_mode: 'HTML' });
        } catch (err) {
            bot.sendMessage(msg.chat.id, `❌ <b>Unban Failed:</b> <code>${escapeHtml(err.message)}</code>`, { parse_mode: 'HTML' });
        }
    });

    // ==========================================
    // 7. /mute [minutes], /unmute
    // ==========================================
    bot.onText(/^\/mute(?:\s+(\d+))?$/i, async (msg, match) => {
        if (!(await requireGroupAdmin(msg))) return;
        const target = msg.reply_to_message?.from ? { id: msg.reply_to_message.from.id, name: msg.reply_to_message.from.first_name || 'User' } : null;
        if (!target) return bot.sendMessage(msg.chat.id, '⚠️ Reply to a user with <code>/mute</code> or <code>/mute 10</code> (minutes).', { parse_mode: 'HTML' });
        if (await isGroupAdmin(msg.chat.id, target.id)) return bot.sendMessage(msg.chat.id, '❌ Cannot mute a group admin.');

        const mins = match[1] ? parseInt(match[1], 10) : 0;
        const untilDate = mins > 0 ? Math.floor(Date.now() / 1000) + mins * 60 : 0;
        try {
            await bot.restrictChatMember(msg.chat.id, target.id, { permissions: { can_send_messages: false }, until_date: untilDate });
            const dur = mins > 0 ? `for <b>${mins} min</b>` : '<b>permanently</b>';
            bot.sendMessage(msg.chat.id, `🔇 <b>Muted:</b> ${escapeHtml(target.name)} ${dur}.`, { parse_mode: 'HTML' });
        } catch (err) {
            bot.sendMessage(msg.chat.id, `❌ <b>Mute Failed:</b> <code>${escapeHtml(err.message)}</code>`, { parse_mode: 'HTML' });
        }
    });

    bot.onText(/^\/unmute(?:\s+(\d+))?$/i, async (msg, match) => {
        if (!(await requireGroupAdmin(msg))) return;
        const target = resolveTarget(msg, match[1]);
        if (!target) return bot.sendMessage(msg.chat.id, '⚠️ Reply to a user or provide UID: <code>/unmute &lt;uid&gt;</code>', { parse_mode: 'HTML' });
        try {
            await bot.restrictChatMember(msg.chat.id, target.id, {
                permissions: {
                    can_send_messages: true, can_send_audios: true, can_send_documents: true,
                    can_send_photos: true, can_send_videos: true, can_send_voice_notes: true,
                    can_send_other_messages: true, can_add_web_page_previews: true
                }
            });
            bot.sendMessage(msg.chat.id, `🔊 <b>Unmuted:</b> ${escapeHtml(target.name)}`, { parse_mode: 'HTML' });
        } catch (err) {
            bot.sendMessage(msg.chat.id, `❌ <b>Unmute Failed:</b> <code>${escapeHtml(err.message)}</code>`, { parse_mode: 'HTML' });
        }
    });

    // ==========================================
    // 8. /warn, /unwarn, /warns
    // ==========================================
    bot.onText(/^\/warn(?:\s+(.+))?$/i, async (msg, match) => {
        if (!(await requireGroupAdmin(msg))) return;
        const target = msg.reply_to_message?.from;
        if (!target) return bot.sendMessage(msg.chat.id, '⚠️ Reply to a user with <code>/warn [reason]</code>.', { parse_mode: 'HTML' });
        if (await isGroupAdmin(msg.chat.id, target.id)) return bot.sendMessage(msg.chat.id, '❌ Cannot warn a group admin.');
        const reason = match[1] ? match[1].trim() : 'Rule violation';
        await applyStrike(msg.chat.id, target, reason, false);
    });

    bot.onText(/^\/unwarn$/i, async (msg) => {
        if (!(await requireGroupAdmin(msg))) return;
        const target = msg.reply_to_message?.from;
        if (!target) return bot.sendMessage(msg.chat.id, '⚠️ Reply to a user with <code>/unwarn</code>.', { parse_mode: 'HTML' });
        const cfg = getGroupCfg(msg.chat.id);
        const warns = { ...(cfg.warns || {}) };
        warns[target.id] = Math.max(0, (warns[target.id] || 0) - 1);
        saveGroupCfg(msg.chat.id, { warns });
        bot.sendMessage(msg.chat.id, `✅ Warnings for ${escapeHtml(target.first_name)} reduced to <b>${warns[target.id]}/${cfg.warnLimit}</b>.`, { parse_mode: 'HTML' });
    });

    bot.onText(/^\/warns$/i, (msg) => {
        if (!isGroup(msg)) return;
        const target = msg.reply_to_message?.from || msg.from;
        const cfg = getGroupCfg(msg.chat.id);
        const count = (cfg.warns && cfg.warns[target.id]) || 0;
        bot.sendMessage(msg.chat.id, `⚠️ <b>${escapeHtml(target.first_name)}</b> currently has <b>${count}/${cfg.warnLimit}</b> warnings.`, { parse_mode: 'HTML' });
    });

    // ==========================================
    // 9. /pin, /unpin, /del, /purge, /promote, /demote
    // ==========================================
    bot.onText(/^\/pin$/i, async (msg) => {
        if (!(await requireGroupAdmin(msg))) return;
        if (!msg.reply_to_message) return bot.sendMessage(msg.chat.id, '⚠️ Reply to a message with <code>/pin</code>.', { parse_mode: 'HTML' });
        try {
            await bot.pinChatMessage(msg.chat.id, msg.reply_to_message.message_id);
            bot.sendMessage(msg.chat.id, '📌 <b>Message pinned!</b>', { parse_mode: 'HTML' });
        } catch (err) { bot.sendMessage(msg.chat.id, `❌ <b>Pin Failed:</b> <code>${escapeHtml(err.message)}</code>`, { parse_mode: 'HTML' }); }
    });

    bot.onText(/^\/unpin$/i, async (msg) => {
        if (!(await requireGroupAdmin(msg))) return;
        try {
            if (msg.reply_to_message) await bot.unpinChatMessage(msg.chat.id, { message_id: msg.reply_to_message.message_id });
            else await bot.unpinChatMessage(msg.chat.id);
            bot.sendMessage(msg.chat.id, '📌 <b>Message unpinned!</b>', { parse_mode: 'HTML' });
        } catch (err) { bot.sendMessage(msg.chat.id, `❌ <b>Unpin Failed:</b> <code>${escapeHtml(err.message)}</code>`, { parse_mode: 'HTML' }); }
    });

    bot.onText(/^\/del$/i, async (msg) => {
        if (!(await requireGroupAdmin(msg))) return;
        if (!msg.reply_to_message) return;
        await bot.deleteMessage(msg.chat.id, msg.reply_to_message.message_id).catch(() => {});
        await bot.deleteMessage(msg.chat.id, msg.message_id).catch(() => {});
    });

    bot.onText(/^\/purge(?:\s+(\d+))?$/i, async (msg, match) => {
        if (!(await requireGroupAdmin(msg))) return;
        const chatId = msg.chat.id;
        const fromId = msg.reply_to_message ? msg.reply_to_message.message_id : null;
        const count = match[1] ? Math.min(100, parseInt(match[1], 10)) : 0;
        if (!fromId && !count) return bot.sendMessage(chatId, '⚠️ Reply to a starting message with <code>/purge</code> or type <code>/purge 10</code>.', { parse_mode: 'HTML' });

        const startId = fromId || Math.max(1, msg.message_id - count);
        let deleted = 0;
        for (let mid = msg.message_id; mid >= startId && deleted < 100; mid--) {
            try { await bot.deleteMessage(chatId, mid); deleted++; } catch {}
        }
        const note = await bot.sendMessage(chatId, `🧹 <b>Purged ${deleted} messages.</b>`, { parse_mode: 'HTML' });
        setTimeout(() => bot.deleteMessage(chatId, note.message_id).catch(() => {}), 4000);
    });

    bot.onText(/^\/promote$/i, async (msg) => {
        if (!(await requireGroupAdmin(msg))) return;
        const target = msg.reply_to_message?.from;
        if (!target) return bot.sendMessage(msg.chat.id, '⚠️ Reply to a user with <code>/promote</code>.', { parse_mode: 'HTML' });
        try {
            await bot.promoteChatMember(msg.chat.id, target.id, {
                can_delete_messages: true, can_restrict_members: true, can_pin_messages: true,
                can_invite_users: true, can_manage_video_chats: true
            });
            bot.sendMessage(msg.chat.id, `👑 <b>Promoted:</b> ${escapeHtml(target.first_name)} is now a Group Admin!`, { parse_mode: 'HTML' });
        } catch (err) { bot.sendMessage(msg.chat.id, `❌ <b>Promote Failed:</b> <code>${escapeHtml(err.message)}</code>`, { parse_mode: 'HTML' }); }
    });

    bot.onText(/^\/demote$/i, async (msg) => {
        if (!(await requireGroupAdmin(msg))) return;
        const target = msg.reply_to_message?.from;
        if (!target) return bot.sendMessage(msg.chat.id, '⚠️ Reply to a user with <code>/demote</code>.', { parse_mode: 'HTML' });
        try {
            await bot.promoteChatMember(msg.chat.id, target.id, {
                can_delete_messages: false, can_restrict_members: false, can_pin_messages: false,
                can_invite_users: false, can_manage_video_chats: false
            });
            bot.sendMessage(msg.chat.id, `⬇️ <b>Demoted:</b> ${escapeHtml(target.first_name)}`, { parse_mode: 'HTML' });
        } catch (err) { bot.sendMessage(msg.chat.id, `❌ <b>Demote Failed:</b> <code>${escapeHtml(err.message)}</code>`, { parse_mode: 'HTML' }); }
    });

    // ==========================================
    // 10. /lock, /unlock, /rules, /groupinfo, /userinfo, /admins
    // ==========================================
    bot.onText(/^\/(lock|unlock)(?:\s+(links|media|stickers|all))?$/i, async (msg, match) => {
        if (!(await requireGroupAdmin(msg))) return;
        const isLock = match[1].toLowerCase() === 'lock';
        const target = match[2] ? match[2].toLowerCase() : null;
        if (!target) return bot.sendMessage(msg.chat.id, '⚠️ Usage: <code>/lock links|media|stickers|all</code> or <code>/unlock ...</code>', { parse_mode: 'HTML' });

        const cfg = getGroupCfg(msg.chat.id);
        if (target === 'links') saveGroupCfg(msg.chat.id, { antiLink: isLock });
        else saveGroupCfg(msg.chat.id, { locks: { ...cfg.locks, [target]: isLock } });
        bot.sendMessage(msg.chat.id, `${isLock ? '🔒' : '🔓'} <b>${target.toUpperCase()}</b> ${isLock ? 'locked' : 'unlocked'} in this group.`, { parse_mode: 'HTML' });
    });

    bot.onText(/^\/rules(?:\s+set\s+([\s\S]+))?$/i, async (msg, match) => {
        if (!isGroup(msg)) return bot.sendMessage(msg.chat.id, '⚠️ Use /rules inside a group.');
        if (match[1]) {
            if (!(await requireGroupAdmin(msg))) return;
            saveGroupCfg(msg.chat.id, { rules: match[1].trim() });
            return bot.sendMessage(msg.chat.id, '✅ <b>Group rules updated!</b>', { parse_mode: 'HTML' });
        }
        const cfg = getGroupCfg(msg.chat.id);
        bot.sendMessage(msg.chat.id, `📜 <b>GROUP RULES</b>\n━━━━━━━━━━━━━━━━━━━━━━\n${escapeHtml(cfg.rules)}`, { parse_mode: 'HTML' });
    });

    bot.onText(/^\/groupinfo$/i, async (msg) => {
        if (!isGroup(msg)) return bot.sendMessage(msg.chat.id, '⚠️ Use /groupinfo inside a group.');
        const cfg = getGroupCfg(msg.chat.id);
        let members = 'N/A';
        try { members = await bot.getChatMemberCount(msg.chat.id); } catch {}

        const info =
            `👥 <b>GROUP AUTO-MANAGEMENT STATUS</b>\n━━━━━━━━━━━━━━━━━━━━━━\n` +
            `› <b>Title:</b> ${escapeHtml(msg.chat.title)}\n` +
            `› <b>Chat ID:</b> <code>${msg.chat.id}</code> | <b>Members:</b> <code>${members}</code>\n` +
            `› <b>Welcome:</b> ${cfg.welcomeEnabled ? '🟢 ON' : '🔴 OFF'} | <b>Goodbye:</b> ${cfg.goodbyeEnabled ? '🟢 ON' : '🔴 OFF'}\n` +
            `› <b>Anti-Link:</b> ${cfg.antiLink ? '🟢 ON' : '🔴 OFF'} | <b>Anti-Flood:</b> ${cfg.antiFlood ? `🟢 ON (${cfg.floodLimit}/5s)` : '🔴 OFF'}\n` +
            `› <b>Auto-Kick:</b> ${cfg.autoKick ? `🟢 ON (${cfg.warnLimit} strikes)` : '🔴 OFF'} | <b>Badwords:</b> <code>${cfg.badWords.length}</code>\n` +
            `› <b>Locks:</b> Media ${cfg.locks.media ? '🔒' : '🔓'} | Stickers ${cfg.locks.stickers ? '🔒' : '🔓'} | All ${cfg.locks.all ? '🔒' : '🔓'}`;

        bot.sendMessage(msg.chat.id, info, { parse_mode: 'HTML' });
    });

    bot.onText(/^\/userinfo$/i, async (msg) => {
        const target = msg.reply_to_message?.from || msg.from;
        let groupStatus = 'Private Chat';
        let warnStr = '0';
        if (isGroup(msg)) {
            const cfg = getGroupCfg(msg.chat.id);
            warnStr = `${(cfg.warns && cfg.warns[target.id]) || 0}/${cfg.warnLimit}`;
            try {
                const m = await bot.getChatMember(msg.chat.id, target.id);
                groupStatus = m.status.toUpperCase();
            } catch { groupStatus = 'UNKNOWN'; }
        }
        const out =
            `👤 <b>USER INFO</b>\n━━━━━━━━━━━━━━━━━━━━━━\n` +
            `› <b>Name:</b> ${escapeHtml(target.first_name || 'Unknown')}\n` +
            `› <b>Username:</b> ${target.username ? '@' + target.username : 'None'}\n` +
            `› <b>UID:</b> <code>${target.id}</code>\n` +
            `› <b>Group Role:</b> <code>${groupStatus}</code>\n` +
            `› <b>Warnings:</b> <code>${warnStr}</code>`;
        bot.sendMessage(msg.chat.id, out, { parse_mode: 'HTML' });
    });

    bot.onText(/^\/admins$/i, async (msg) => {
        if (!isGroup(msg)) return bot.sendMessage(msg.chat.id, '⚠️ Use /admins inside a group.');
        try {
            const admins = await bot.getChatAdministrators(msg.chat.id);
            const lines = admins
                .filter(a => !a.user.is_bot)
                .map((a, i) => `${i + 1}. ${a.status === 'creator' ? '👑' : '🛡️'} <b>${escapeHtml(a.user.first_name)}</b> ${a.user.username ? `(@${a.user.username})` : ''}`);
            bot.sendMessage(msg.chat.id, `🛡️ <b>GROUP ADMINISTRATORS (${lines.length})</b>\n━━━━━━━━━━━━━━━━━━━━━━\n${lines.join('\n')}`, { parse_mode: 'HTML' });
        } catch (err) {
            bot.sendMessage(msg.chat.id, `❌ Could not fetch admins: <code>${escapeHtml(err.message)}</code>`, { parse_mode: 'HTML' });
        }
    });
};
