module.exports = (bot) => {
    bot.onText(/^\/secret$/i, (msg) => {
        const chatId = msg.chat.id;
        const hasAccess = typeof bot.isVipOrAdmin === 'function' ? bot.isVipOrAdmin(msg.from.id) : false;

        if (hasAccess) {
            const footer = bot.getSettings ? bot.getSettings().brandFooter : '⚡ CatHaxor';
            bot.sendMessage(
                chatId,
                `<b>🎉 VIP ACCESS GRANTED!</b>\n\nHere is your premium content:\n• 📁 <i>Secret Files Access</i>\n• ⚡ <i>Premium Tools</i>\n• 🌟 <i>Priority VIP Tier</i>\n\n<i>${footer}</i>`,
                { parse_mode: 'HTML' }
            );
        } else {
            bot.sendMessage(
                chatId,
                `<b>🔒 LOCKED</b>\n\nSorry, this command is for <b>VIPs only</b>.\nPlease contact the bot admin for VIP access.`,
                { parse_mode: 'HTML' }
            );
        }
    });
};
