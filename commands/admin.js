module.exports = (bot) => {
    const readList = (name) => {
        const list = typeof bot.readBotJson === 'function' ? bot.readBotJson(name, []) : [];
        return Array.isArray(list) ? list.map(Number) : [];
    };
    const writeList = (name, data) => {
        if (typeof bot.writeBotJson === 'function') bot.writeBotJson(name, data);
    };

    // 💎 VIP MANAGEMENT (/addvip, /delvip, /viplist)
    bot.onText(/^\/addvip(?:\s+(\d+))?$/i, (msg, match) => {
        const chatId = msg.chat.id;
        const targetId = parseInt(match[1], 10);
        if (!bot.isAdmin(msg.from.id)) {
            return bot.sendMessage(chatId, '🚫 <b>Access Denied:</b> You are not an Admin.', { parse_mode: 'HTML' });
        }
        if (isNaN(targetId)) {
            return bot.sendMessage(chatId, '⚠️ <b>Invalid Format!</b>\nUsage: <code>/addvip 12345678</code>', { parse_mode: 'HTML' });
        }

        const vips = readList('vips.json');
        if (!vips.includes(targetId)) {
            vips.push(targetId);
            writeList('vips.json', vips);
            bot.sendMessage(chatId, `💎 <b>Success!</b>\nUser <code>${targetId}</code> is now a <b>VIP</b> member.`, { parse_mode: 'HTML' });
        } else {
            bot.sendMessage(chatId, `⚠️ User <code>${targetId}</code> is already a VIP.`, { parse_mode: 'HTML' });
        }
    });

    bot.onText(/^\/delvip(?:\s+(\d+))?$/i, (msg, match) => {
        const chatId = msg.chat.id;
        const targetId = parseInt(match[1], 10);
        if (!bot.isAdmin(msg.from.id)) return;

        let vips = readList('vips.json');
        if (vips.includes(targetId)) {
            vips = vips.filter(id => id !== targetId);
            writeList('vips.json', vips);
            bot.sendMessage(chatId, `🗑️ <b>Removed!</b>\nUser <code>${targetId}</code> removed from VIP list.`, { parse_mode: 'HTML' });
        } else {
            bot.sendMessage(chatId, `⚠️ User <code>${targetId}</code> is not in the VIP list.`, { parse_mode: 'HTML' });
        }
    });

    bot.onText(/^\/viplist$/i, (msg) => {
        const chatId = msg.chat.id;
        if (!bot.isAdmin(msg.from.id)) return;

        const vips = readList('vips.json');
        if (vips.length === 0) {
            return bot.sendMessage(chatId, '📂 <b>VIP List:</b>\nNo VIP users found.', { parse_mode: 'HTML' });
        }
        let message = '💎 <b>VIP USER LIST:</b>\n\n';
        vips.forEach((id, index) => { message += `${index + 1}. <code>${id}</code>\n`; });
        bot.sendMessage(chatId, message, { parse_mode: 'HTML' });
    });

    // 👑 ADMIN MANAGEMENT (/addadmin, /deladmin, /adminlist)
    bot.onText(/^\/addadmin(?:\s+(\d+))?$/i, (msg, match) => {
        const chatId = msg.chat.id;
        const targetId = parseInt(match[1], 10);
        if (!bot.isOwner(msg.from.id)) {
            return bot.sendMessage(chatId, '🔒 <b>Security Alert:</b> Only the <b>Bot Owner</b> can add new Admins.', { parse_mode: 'HTML' });
        }
        if (isNaN(targetId)) return bot.sendMessage(chatId, '⚠️ Invalid ID.');

        const admins = readList('admins.json');
        if (!admins.includes(targetId)) {
            admins.push(targetId);
            writeList('admins.json', admins);
            bot.sendMessage(chatId, `👑 <b>Promoted!</b>\nUser <code>${targetId}</code> is now an <b>Admin</b>.`, { parse_mode: 'HTML' });
        } else {
            bot.sendMessage(chatId, '⚠️ User is already an Admin.');
        }
    });

    bot.onText(/^\/deladmin(?:\s+(\d+))?$/i, (msg, match) => {
        const chatId = msg.chat.id;
        const targetId = parseInt(match[1], 10);
        if (!bot.isOwner(msg.from.id)) return;

        let admins = readList('admins.json');
        if (admins.includes(targetId)) {
            admins = admins.filter(id => id !== targetId);
            writeList('admins.json', admins);
            bot.sendMessage(chatId, `⬇️ <b>Demoted!</b>\nUser <code>${targetId}</code> removed from Admin access.`, { parse_mode: 'HTML' });
        } else {
            bot.sendMessage(chatId, '⚠️ User is not an Admin.');
        }
    });

    bot.onText(/^\/adminlist$/i, (msg) => {
        const chatId = msg.chat.id;
        if (!bot.isOwner(msg.from.id)) return;

        const admins = readList('admins.json');
        if (admins.length === 0) {
            return bot.sendMessage(chatId, '📂 <b>Admin List:</b>\nNo Admins found.', { parse_mode: 'HTML' });
        }
        let message = '👑 <b>ADMIN LIST:</b>\n\n';
        admins.forEach((id, index) => { message += `${index + 1}. <code>${id}</code>\n`; });
        bot.sendMessage(chatId, message, { parse_mode: 'HTML' });
    });
};
