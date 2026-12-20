module.exports = (bot) => {
    const broadcastState = {};
    const getSessionKey = (chatId, userId) => `${chatId}_${userId}`;

    const readUsers = () => {
        const d = typeof bot.readBotJson === 'function' ? bot.readBotJson('users.json', []) : [];
        return Array.isArray(d) ? d : [];
    };
    const readGroups = () => {
        const d = typeof bot.readBotJson === 'function' ? bot.readBotJson('groups.json', []) : [];
        return Array.isArray(d) ? d : [];
    };

    // Per-bot in-memory Sets (avoids disk read on every incoming message)
    const knownUserIds = new Set(readUsers().map(u => (typeof u === 'object' ? u.uid : u)));
    const knownGroupIds = new Set(readGroups().map(g => (typeof g === 'object' ? g.uid : g)));

    // 🕵️‍♂️ SMART AUTO TRACKER (Isolated per bot)
    bot.on('message', (msg) => {
        const chatId = msg.chat.id;
        const type = msg.chat.type;
        const from = msg.from;
        if (!chatId || !type) return;

        if (type === 'private' && from) {
            if (!knownUserIds.has(from.id)) {
                knownUserIds.add(from.id);
                const users = readUsers();
                if (!users.find(u => (typeof u === 'object' ? u.uid : u) === from.id)) {
                    const fullName = ((from.first_name || '') + ' ' + (from.last_name || '')).trim() || 'Unknown';
                    const joinDate = new Date().toLocaleDateString('en-US', { timeZone: 'Asia/Dhaka' });
                    users.push({
                        name: fullName,
                        uid: from.id,
                        username: from.username ? `@${from.username}` : 'No Username',
                        date: joinDate
                    });
                    bot.writeBotJson('users.json', users);
                }
            }
        } else if (type === 'group' || type === 'supergroup') {
            if (!knownGroupIds.has(chatId)) {
                knownGroupIds.add(chatId);
                const groups = readGroups();
                if (!groups.includes(chatId)) {
                    groups.push(chatId);
                    bot.writeBotJson('groups.json', groups);
                }
            }
        }
    });

    // 📢 COMMAND: /broadcast or /bc
    bot.onText(/^\/broadcast$|^\/bc$/, (msg) => {
        const chatId = msg.chat.id;
        const userId = msg.from.id;

        if (!bot.isAdmin(userId)) {
            return bot.sendMessage(chatId, '⛔ <b>Access Denied:</b> Admins only!', { parse_mode: 'HTML' });
        }

        const users = readUsers();
        const groups = readGroups();
        const totalTargets = users.length + groups.length;
        if (totalTargets === 0) return bot.sendMessage(chatId, '⚠️ <b>Database Empty!</b>', { parse_mode: 'HTML' });

        const sKey = getSessionKey(chatId, userId);
        broadcastState[sKey] = { step: 'awaiting_broadcast_msg' };

        let statusMsg = `📢 <b>BROADCAST SYSTEM</b>\n━━━━━━━━━━━━━━━━━━━━━━\n`;
        statusMsg += `👤 <b>Total Users:</b> <code>${users.length}</code>\n`;
        statusMsg += `💬 <b>Total Groups:</b> <code>${groups.length}</code>\n`;
        statusMsg += `🎯 <b>Total Targets:</b> <code>${totalTargets}</code>\n━━━━━━━━━━━━━━━━━━━━━━\n`;
        statusMsg += `👇 <i>Send the message (Text, Photo, Video, or File) you want to broadcast.</i>\n🛑 Type /cancel to abort.`;

        bot.sendMessage(chatId, statusMsg, { parse_mode: 'HTML', reply_markup: { force_reply: true } });
    });

    bot.onText(/^\/cancel$/, (msg) => {
        const sKey = getSessionKey(msg.chat.id, msg.from.id);
        if (broadcastState[sKey]) {
            delete broadcastState[sKey];
            bot.sendMessage(msg.chat.id, '🛑 <b>Broadcast Cancelled.</b>', { parse_mode: 'HTML' });
        }
    });

    bot.on('message', async (msg) => {
        if (!msg.from) return;
        const chatId = msg.chat.id;
        const sKey = getSessionKey(chatId, msg.from.id);

        if (broadcastState[sKey] && broadcastState[sKey].step === 'awaiting_broadcast_msg') {
            if (msg.text && msg.text.startsWith('/')) return;
            delete broadcastState[sKey];

            const userIds = readUsers().map(u => (typeof u === 'object' ? u.uid : u));
            const groupIds = readGroups().map(g => (typeof g === 'object' ? g.uid : g));
            const targets = [...new Set([...userIds, ...groupIds])];

            const waitMsg = await bot.sendMessage(chatId, `⏳ <i>Broadcasting to <b>${targets.length}</b> targets...</i>`, { parse_mode: 'HTML' });

            let success = 0;
            let failed = 0;
            for (const targetId of targets) {
                try {
                    await bot.copyMessage(targetId, chatId, msg.message_id);
                    success++;
                } catch {
                    failed++;
                }
                await new Promise(resolve => setTimeout(resolve, 50));
            }

            const footer = bot.getSettings ? bot.getSettings().brandFooter : '⚡ CatHaxor';
            let finalReport = `✅ <b>BROADCAST COMPLETE!</b>\n━━━━━━━━━━━━━━━━━━━━━━\n`;
            finalReport += `🎯 <b>Total Processed:</b> ${targets.length}\n`;
            finalReport += `🟢 <b>Success:</b> ${success}\n`;
            finalReport += `🔴 <b>Failed:</b> ${failed}\n`;
            finalReport += `━━━━━━━━━━━━━━━━━━━━━━\n<i>${footer}</i>`;

            await bot.editMessageText(finalReport, { chat_id: chatId, message_id: waitMsg.message_id, parse_mode: 'HTML' });
        }
    });
};
