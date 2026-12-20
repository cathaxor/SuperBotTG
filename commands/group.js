module.exports = (bot) => {

    // ==========================================
    // 1. WELCOME MESSAGE (Customizable from Web Dashboard)
    // ==========================================
    bot.on('new_chat_members', (msg) => {
        const chatId = msg.chat.id;
        const newMembers = msg.new_chat_members || [];
        const settings = typeof bot.getSettings === 'function' ? bot.getSettings() : {};
        const template = settings.welcomeMessage || '👋 <b>Hello {name}!</b>\nWelcome to our group! 🌟';

        newMembers.forEach((member) => {
            if (member.is_bot) return;
            const name = (member.first_name || 'Member').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            const username = member.username ? `@${member.username}` : name;
            const welcomeText = template
                .replace(/\{name\}/gi, name)
                .replace(/\{username\}/gi, username)
                .replace(/\{uid\}/gi, String(member.id))
                .replace(/\{botName\}/gi, settings.botName || 'Bot');

            bot.sendMessage(chatId, welcomeText, { parse_mode: 'HTML' }).catch(() => {
                bot.sendMessage(chatId, welcomeText.replace(/<[^>]+>/g, '')).catch(() => {});
            });
        });
    });

    // ==========================================
    // 2. ANTI-LINK SYSTEM (Toggleable from Web Dashboard)
    // ==========================================
    bot.on('message', async (msg) => {
        const settings = typeof bot.getSettings === 'function' ? bot.getSettings() : { antiLink: true };
        if (settings.antiLink === false) return;

        const chatId = msg.chat.id;
        const text = msg.text || msg.caption;

        if (msg.chat.type === 'private' || !text || !msg.from) return;

        const linkRegex = /(https?:\/\/|t\.me\/|www\.)/i;
        if (linkRegex.test(text)) {
            try {
                const member = await bot.getChatMember(chatId, msg.from.id);
                if (member.status === 'administrator' || member.status === 'creator') return;

                await bot.deleteMessage(chatId, msg.message_id);
                const warning = await bot.sendMessage(
                    chatId,
                    `🚫 <b>Link Detected!</b>\n@${msg.from.username || msg.from.first_name}, links are not allowed here.`,
                    { parse_mode: 'HTML' }
                );
                setTimeout(() => {
                    bot.deleteMessage(chatId, warning.message_id).catch(() => {});
                }, 10000);
            } catch {}
        }
    });
};
