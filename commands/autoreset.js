const config = require('../config');

let resetTimer = null;
const TIME_LIMIT = 2 * 60 * 60 * 1000; // 2 hours

module.exports = (bot) => {
    const getState = () => {
        if (typeof bot.readBotJson === 'function') {
            return bot.readBotJson('autoreset.json', { enabled: false });
        }
        return { enabled: false };
    };
    const setState = (enabled) => {
        if (typeof bot.writeBotJson === 'function') {
            bot.writeBotJson('autoreset.json', { enabled: Boolean(enabled) });
        }
    };

    if (resetTimer) {
        clearTimeout(resetTimer);
        resetTimer = null;
    }

    if (getState().enabled) {
        console.log('🔄 Auto-Reset is ON: Next restart in 2 hours.');
        resetTimer = setTimeout(() => {
            console.log('🔄 Auto-Reset Triggered! Exiting process...');
            process.exit(1);
        }, TIME_LIMIT);
    }

    bot.onText(/^\/autoreset(?:@[a-zA-Z0-9_]+)?(?:\s+(on|off))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const userId = msg.from.id;
        const action = match[1] ? match[1].toLowerCase() : null;

        const isOwner = typeof bot.isOwner === 'function' ? bot.isOwner(userId) : Number(userId) === Number(config.ownerId);
        if (!isOwner) {
            return bot.sendMessage(chatId, '❌ <b>Access Denied!</b> Only the Bot Owner can use this command.', { parse_mode: 'HTML' });
        }

        if (!action) {
            const currentState = getState().enabled ? '🟢 <b>ON</b>' : '🔴 <b>OFF</b>';
            return bot.sendMessage(
                chatId,
                `🔄 <b>Auto-Reset System</b>\n━━━━━━━━━━━━━━━━━━━━\n<b>Status:</b> ${currentState}\n<b>Interval:</b> Every 2 Hours ⏱️\n\n<b>Usage:</b>\n👉 <code>/autoreset on</code>\n👉 <code>/autoreset off</code>`,
                { parse_mode: 'HTML' }
            );
        }

        if (action === 'on') {
            setState(true);
            if (!resetTimer) {
                resetTimer = setTimeout(() => process.exit(1), TIME_LIMIT);
            }
            bot.sendMessage(chatId, '✅ <b>Auto-Reset turned ON.</b>\n<i>The bot will now automatically restart every 2 hours!</i>', { parse_mode: 'HTML' });
        } else if (action === 'off') {
            setState(false);
            if (resetTimer) {
                clearTimeout(resetTimer);
                resetTimer = null;
            }
            bot.sendMessage(chatId, '❌ <b>Auto-Reset turned OFF.</b>\n<i>The bot will no longer restart automatically.</i>', { parse_mode: 'HTML' });
        }
    });
};
