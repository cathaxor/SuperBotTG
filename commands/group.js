// ==========================================
// 👥 COMPLETE TELEGRAM GROUP MANAGEMENT SUITE
// Includes: /welcome, /antilink, /kick, /ban, /unban, /mute, /unmute,
// /warn, /unwarn, /warns, /pin, /unpin, /del, /purge, /promote, /demote,
// /lock, /unlock, /rules, /groupinfo
// ==========================================
const escapeHtml = (str = '') =>
    String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

module.exports = (bot) => {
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
            welcomeMessage: saved.welcomeMessage || globalSettings.welcomeMessage || '👋 <b>Hello {name}!</b>\nWelcome to our group. Please follow the rules and enjoy your stay! 🌟',
            antiLink: saved.antiLink !== undefined ? saved.antiLink : (globalSettings.antiLink !== false),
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

    // ==========================================
    // 1. AUTO WELCOME NEW MEMBERS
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
                .replace(/\{botName\}/gi, escapeHtml(settings.botName || 'Bot'));

            bot.sendMessage(msg.chat.id, text, { parse_mode: 'HTML' }).catch(() => {
                bot.sendMessage(msg.chat.id, text.replace(/<[^>]+>/g, '')).catch(() => {});
            });
        });
    });

    // ==========================================
    // 2. AUTO ANTI-LINK & CHAT LOCK PROTECTION
    // ==========================================
    bot.on('message', async (msg) => {
        if (!isGroup(msg) || !msg.from || msg.from.is_bot) return;
        const chatId = msg.chat.id;
        const cfg = getGroupCfg(chatId);
        const text = msg.text || msg.caption || '';

        const hasLink = cfg.antiLink && /(https?:\/\/|t\.me\/|www\.)/i.test(text);
        const lockedAll = cfg.locks?.all;
        const lockedMedia = cfg.locks?.media && (msg.photo || msg.video || msg.document || msg.animation || msg.audio || msg.voice);
        const lockedSticker = cfg.locks?.stickers && msg.sticker;

        if (!hasLink && !lockedAll && !lockedMedia && !lockedSticker) return;

        const admin = await isGroupAdmin(chatId, msg.from.id);
        if (admin) return;

        try {
            await bot.deleteMessage(chatId, msg.message_id);
            if (hasLink) {
                const warn = await bot.sendMessage(
                    chatId,
                    `🚫 <b>Link Blocked!</b> @${msg.from.username || escapeHtml(msg.from.first_name)}, links are not allowed in this group.`,
                    { parse_mode: 'HTML' }
                );
                setTimeout(() => bot.deleteMessage(chatId, warn.message_id).catch(() => {}), 8000);
            }
        } catch {}
    });

    // ==========================================
    // 3. /welcome [on|off|custom text]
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
                `💡 <b>Usage:</b>\n<code>/welcome on</code> | <code>/welcome off</code>\n<code>/welcome Hello {name}, welcome!</code>`,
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
        return bot.sendMessage(msg.chat.id, '✅ <b>Custom Welcome Message saved!</b>\n<i>Variables: {name}, {username}, {uid}, {botName}</i>', { parse_mode: 'HTML' });
    });

    // ==========================================
    // 4. /antilink [on|off]
    // ==========================================
    bot.onText(/^\/antilink(?:\s+(on|off))?$/i, async (msg, match) => {
        if (!(await requireGroupAdmin(msg))) return;
        const action = match[1] ? match[1].toLowerCase() : null;
        const cfg = getGroupCfg(msg.chat.id);

        if (!action) {
            return bot.sendMessage(
                msg.chat.id,
                `🛡️ <b>ANTI-LINK PROTECTION</b>\n› <b>Status:</b> ${cfg.antiLink ? '🟢 ON' : '🔴 OFF'}\n› <b>Usage:</b> <code>/antilink on</code> or <code>/antilink off</code>`,
                { parse_mode: 'HTML' }
            );
        }
        saveGroupCfg(msg.chat.id, { antiLink: action === 'on' });
        return bot.sendMessage(msg.chat.id, `🛡️ <b>Anti-Link Protection turned ${action.toUpperCase()}!</b>`, { parse_mode: 'HTML' });
    });

    // ==========================================
    // 5. /kick, /ban, /unban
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
            bot.sendMessage(msg.chat.id, `❌ <b>Kick Failed:</b> Make sure I am an Admin with Ban rights.\n<code>${escapeHtml(err.message)}</code>`, { parse_mode: 'HTML' });
        }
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
    // 6. /mute [minutes], /unmute
    // ==========================================
    bot.onText(/^\/mute(?:\s+(\d+))?$/i, async (msg, match) => {
        if (!(await requireGroupAdmin(msg))) return;
        const target = msg.reply_to_message?.from ? { id: msg.reply_to_message.from.id, name: msg.reply_to_message.from.first_name || 'User' } : null;
        if (!target) return bot.sendMessage(msg.chat.id, '⚠️ Reply to a user with <code>/mute</code> or <code>/mute 10</code> (minutes).', { parse_mode: 'HTML' });
        if (await isGroupAdmin(msg.chat.id, target.id)) return bot.sendMessage(msg.chat.id, '❌ Cannot mute a group admin.');

        const mins = match[1] ? parseInt(match[1], 10) : 0;
        const untilDate = mins > 0 ? Math.floor(Date.now() / 1000) + mins * 60 : 0;

        try {
            await bot.restrictChatMember(msg.chat.id, target.id, {
                permissions: { can_send_messages: false },
                until_date: untilDate
            });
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
                    can_send_messages: true,
                    can_send_audios: true,
                    can_send_documents: true,
                    can_send_photos: true,
                    can_send_videos: true,
                    can_send_voice_notes: true,
                    can_send_other_messages: true,
                    can_add_web_page_previews: true
                }
            });
            bot.sendMessage(msg.chat.id, `🔊 <b>Unmuted:</b> ${escapeHtml(target.name)}`, { parse_mode: 'HTML' });
        } catch (err) {
            bot.sendMessage(msg.chat.id, `❌ <b>Unmute Failed:</b> <code>${escapeHtml(err.message)}</code>`, { parse_mode: 'HTML' });
        }
    });

    // ==========================================
    // 7. /warn, /unwarn, /warns (3-Strike Auto Mute)
    // ==========================================
    bot.onText(/^\/warn(?:\s+(.+))?$/i, async (msg, match) => {
        if (!(await requireGroupAdmin(msg))) return;
        const target = msg.reply_to_message?.from;
        if (!target) return bot.sendMessage(msg.chat.id, '⚠️ Reply to a user with <code>/warn [reason]</code>.', { parse_mode: 'HTML' });
        if (await isGroupAdmin(msg.chat.id, target.id)) return bot.sendMessage(msg.chat.id, '❌ Cannot warn a group admin.');

        const reason = match[1] ? match[1].trim() : 'Rule violation';
        const cfg = getGroupCfg(msg.chat.id);
        const warns = { ...(cfg.warns || {}) };
        const count = (warns[target.id] || 0) + 1;
        warns[target.id] = count;
        saveGroupCfg(msg.chat.id, { warns });

        if (count >= 3) {
            warns[target.id] = 0;
            saveGroupCfg(msg.chat.id, { warns });
            await bot.restrictChatMember(msg.chat.id, target.id, {
                permissions: { can_send_messages: false },
                until_date: Math.floor(Date.now() / 1000) + 3600
            }).catch(() => {});
            return bot.sendMessage(
                msg.chat.id,
                `🚨 <b>3/3 WARNINGS REACHED!</b>\n👤 ${escapeHtml(target.first_name)} has been <b>auto-muted for 1 hour</b>.\n📝 Reason: <i>${escapeHtml(reason)}</i>`,
                { parse_mode: 'HTML' }
            );
        }

        bot.sendMessage(
            msg.chat.id,
            `⚠️ <b>Warning Issued (${count}/3)</b>\n👤 <b>User:</b> ${escapeHtml(target.first_name)}\n📝 <b>Reason:</b> <i>${escapeHtml(reason)}</i>`,
            { parse_mode: 'HTML' }
        );
    });

    bot.onText(/^\/unwarn$/i, async (msg) => {
        if (!(await requireGroupAdmin(msg))) return;
        const target = msg.reply_to_message?.from;
        if (!target) return bot.sendMessage(msg.chat.id, '⚠️ Reply to a user with <code>/unwarn</code>.', { parse_mode: 'HTML' });
        const cfg = getGroupCfg(msg.chat.id);
        const warns = { ...(cfg.warns || {}) };
        warns[target.id] = Math.max(0, (warns[target.id] || 0) - 1);
        saveGroupCfg(msg.chat.id, { warns });
        bot.sendMessage(msg.chat.id, `✅ Warnings for ${escapeHtml(target.first_name)} reduced to <b>${warns[target.id]}/3</b>.`, { parse_mode: 'HTML' });
    });

    bot.onText(/^\/warns$/i, (msg) => {
        if (!isGroup(msg)) return;
        const target = msg.reply_to_message?.from || msg.from;
        const cfg = getGroupCfg(msg.chat.id);
        const count = (cfg.warns && cfg.warns[target.id]) || 0;
        bot.sendMessage(msg.chat.id, `⚠️ <b>${escapeHtml(target.first_name)}</b> currently has <b>${count}/3</b> warnings.`, { parse_mode: 'HTML' });
    });

    // ==========================================
    // 8. /pin, /unpin, /del, /purge
    // ==========================================
    bot.onText(/^\/pin$/i, async (msg) => {
        if (!(await requireGroupAdmin(msg))) return;
        if (!msg.reply_to_message) return bot.sendMessage(msg.chat.id, '⚠️ Reply to a message with <code>/pin</code>.', { parse_mode: 'HTML' });
        try {
            await bot.pinChatMessage(msg.chat.id, msg.reply_to_message.message_id);
            bot.sendMessage(msg.chat.id, '📌 <b>Message pinned!</b>', { parse_mode: 'HTML' });
        } catch (err) {
            bot.sendMessage(msg.chat.id, `❌ <b>Pin Failed:</b> <code>${escapeHtml(err.message)}</code>`, { parse_mode: 'HTML' });
        }
    });

    bot.onText(/^\/unpin$/i, async (msg) => {
        if (!(await requireGroupAdmin(msg))) return;
        try {
            if (msg.reply_to_message) {
                await bot.unpinChatMessage(msg.chat.id, { message_id: msg.reply_to_message.message_id });
            } else {
                await bot.unpinChatMessage(msg.chat.id);
            }
            bot.sendMessage(msg.chat.id, '📌 <b>Message unpinned!</b>', { parse_mode: 'HTML' });
        } catch (err) {
            bot.sendMessage(msg.chat.id, `❌ <b>Unpin Failed:</b> <code>${escapeHtml(err.message)}</code>`, { parse_mode: 'HTML' });
        }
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
        let fromId = msg.reply_to_message ? msg.reply_to_message.message_id : null;
        let count = match[1] ? Math.min(100, parseInt(match[1], 10)) : 0;

        if (!fromId && !count) {
            return bot.sendMessage(chatId, '⚠️ Reply to a starting message with <code>/purge</code> or type <code>/purge 10</code>.', { parse_mode: 'HTML' });
        }

        const startId = fromId || Math.max(1, msg.message_id - count);
        let deleted = 0;
        for (let mid = msg.message_id; mid >= startId && deleted < 100; mid--) {
            try {
                await bot.deleteMessage(chatId, mid);
                deleted++;
            } catch {}
        }
        const note = await bot.sendMessage(chatId, `🧹 <b>Purged ${deleted} messages.</b>`, { parse_mode: 'HTML' });
        setTimeout(() => bot.deleteMessage(chatId, note.message_id).catch(() => {}), 4000);
    });

    // ==========================================
    // 9. /promote, /demote
    // ==========================================
    bot.onText(/^\/promote$/i, async (msg) => {
        if (!(await requireGroupAdmin(msg))) return;
        const target = msg.reply_to_message?.from;
        if (!target) return bot.sendMessage(msg.chat.id, '⚠️ Reply to a user with <code>/promote</code>.', { parse_mode: 'HTML' });
        try {
            await bot.promoteChatMember(msg.chat.id, target.id, {
                can_delete_messages: true,
                can_restrict_members: true,
                can_pin_messages: true,
                can_invite_users: true,
                can_manage_video_chats: true
            });
            bot.sendMessage(msg.chat.id, `👑 <b>Promoted:</b> ${escapeHtml(target.first_name)} is now a Group Admin!`, { parse_mode: 'HTML' });
        } catch (err) {
            bot.sendMessage(msg.chat.id, `❌ <b>Promote Failed:</b> <code>${escapeHtml(err.message)}</code>`, { parse_mode: 'HTML' });
        }
    });

    bot.onText(/^\/demote$/i, async (msg) => {
        if (!(await requireGroupAdmin(msg))) return;
        const target = msg.reply_to_message?.from;
        if (!target) return bot.sendMessage(msg.chat.id, '⚠️ Reply to a user with <code>/demote</code>.', { parse_mode: 'HTML' });
        try {
            await bot.promoteChatMember(msg.chat.id, target.id, {
                can_delete_messages: false,
                can_restrict_members: false,
                can_pin_messages: false,
                can_invite_users: false,
                can_manage_video_chats: false
            });
            bot.sendMessage(msg.chat.id, `⬇️ <b>Demoted:</b> ${escapeHtml(target.first_name)}`, { parse_mode: 'HTML' });
        } catch (err) {
            bot.sendMessage(msg.chat.id, `❌ <b>Demote Failed:</b> <code>${escapeHtml(err.message)}</code>`, { parse_mode: 'HTML' });
        }
    });

    // ==========================================
    // 10. /lock, /unlock, /rules, /groupinfo
    // ==========================================
    bot.onText(/^\/(lock|unlock)(?:\s+(links|media|stickers|all))?$/i, async (msg, match) => {
        if (!(await requireGroupAdmin(msg))) return;
        const isLock = match[1].toLowerCase() === 'lock';
        const target = match[2] ? match[2].toLowerCase() : null;

        if (!target) {
            return bot.sendMessage(msg.chat.id, '⚠️ Usage: <code>/lock links|media|stickers|all</code> or <code>/unlock ...</code>', { parse_mode: 'HTML' });
        }

        const cfg = getGroupCfg(msg.chat.id);
        if (target === 'links') {
            saveGroupCfg(msg.chat.id, { antiLink: isLock });
        } else {
            const locks = { ...cfg.locks, [target]: isLock };
            saveGroupCfg(msg.chat.id, { locks });
        }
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
            `👥 <b>GROUP INFO</b>\n━━━━━━━━━━━━━━━━━━━━━━\n` +
            `› <b>Title:</b> ${escapeHtml(msg.chat.title)}\n` +
            `› <b>Chat ID:</b> <code>${msg.chat.id}</code>\n` +
            `› <b>Members:</b> <code>${members}</code>\n` +
            `› <b>Welcome:</b> ${cfg.welcomeEnabled ? '🟢 ON' : '🔴 OFF'}\n` +
            `› <b>Anti-Link:</b> ${cfg.antiLink ? '🟢 ON' : '🔴 OFF'}\n` +
            `› <b>Locks:</b> Media ${cfg.locks.media ? '🔒' : '🔓'} | Stickers ${cfg.locks.stickers ? '🔒' : '🔓'} | All ${cfg.locks.all ? '🔒' : '🔓'}`;

        bot.sendMessage(msg.chat.id, info, { parse_mode: 'HTML' });
    });
};
