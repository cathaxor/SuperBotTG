// Memory Database
const usersState = {}; 
let waitingQueue = [];

// Custom Keyboards
const getKeyboard = (state) => {
    if (state === 'searching') {
        return { reply_markup: { keyboard: [[{ text: '🛑 Cancel' }]], resize_keyboard: true } };
    } else if (state === 'chatting') {
        return { reply_markup: { keyboard: [[{ text: '⏭️ Skip' }, { text: '🛑 Stop' }]], resize_keyboard: true } };
    } else {
        return { reply_markup: { remove_keyboard: true } };
    }
};

module.exports = (bot) => {

    const initUser = (id) => {
        if (!usersState[id]) {
            usersState[id] = { state: 'idle', partnerId: null };
        }
    };

    // ==========================================
    // 🔍 COMMAND: /chat (Start Search)
    // ==========================================
    bot.onText(/^\/chat$|^\/search$/, (msg) => {
        const chatId = msg.chat.id;
        initUser(chatId);
        const user = usersState[chatId];

        if (user.state === 'searching') {
            return bot.sendMessage(chatId, "⏳ <i>You are already searching for a partner...</i>", { parse_mode: 'HTML', ...getKeyboard('searching') });
        }
        if (user.state === 'chatting') {
            return bot.sendMessage(chatId, "⚠️ <i>You are already in a chat! Press Skip to find someone else.</i>", { parse_mode: 'HTML', ...getKeyboard('chatting') });
        }

        startSearch(chatId);
    });

    const startSearch = (chatId) => {
        const user = usersState[chatId];
        
        // Remove from queue if already there (failsafe)
        waitingQueue = waitingQueue.filter(id => id !== chatId);

        if (waitingQueue.length > 0) {
            // Find a partner
            const partnerId = waitingQueue.shift();

            user.state = 'chatting';
            user.partnerId = partnerId;
            usersState[partnerId].state = 'chatting';
            usersState[partnerId].partnerId = chatId;

            let successMsg = `🎉 <b>Partner Found!</b>\n━━━━━━━━━━━━━━━━━━━━━━\n💬 <i>You are now connected anonymously. Say Hi!</i>`;
            
            bot.sendMessage(chatId, successMsg, { parse_mode: 'HTML', ...getKeyboard('chatting') });
            bot.sendMessage(partnerId, successMsg, { parse_mode: 'HTML', ...getKeyboard('chatting') });
        } else {
            // Wait in queue
            user.state = 'searching';
            waitingQueue.push(chatId);
            bot.sendMessage(chatId, "🔍 <i>Looking for a random partner... Please wait.</i>", { parse_mode: 'HTML', ...getKeyboard('searching') });
        }
    };

    // ==========================================
    // ⏭️ COMMAND: Skip Partner
    // ==========================================
    bot.onText(/^\/skip$|^⏭️ Skip$/, (msg) => {
        const chatId = msg.chat.id;
        initUser(chatId);
        const user = usersState[chatId];

        if (user.state === 'chatting') {
            const partnerId = user.partnerId;

            // Disconnect current partner
            user.state = 'idle';
            user.partnerId = null;

            if (usersState[partnerId]) {
                usersState[partnerId].state = 'idle';
                usersState[partnerId].partnerId = null;
                bot.sendMessage(partnerId, "⚠️ <b>Your partner skipped the chat.</b>\nType /chat to find a new one.", { parse_mode: 'HTML', ...getKeyboard('idle') });
            }

            bot.sendMessage(chatId, "⏭️ <b>Skipped! Looking for a new partner...</b>", { parse_mode: 'HTML' });
            
            // Instantly start searching again
            startSearch(chatId);
        } else if (user.state === 'searching') {
            bot.sendMessage(chatId, "⏳ <i>Still searching... Please wait!</i>", { parse_mode: 'HTML' });
        } else {
            bot.sendMessage(chatId, "⚠️ <i>You are not in a chat. Type /chat to start.</i>", { parse_mode: 'HTML', ...getKeyboard('idle') });
        }
    });

    // ==========================================
    // 🛑 COMMAND: Stop / Cancel
    // ==========================================
    bot.onText(/^\/stop$|^\/cancel$|^🛑 Cancel$|^🛑 Stop$/, (msg) => {
        const chatId = msg.chat.id;
        initUser(chatId);
        const user = usersState[chatId];

        if (user.state === 'searching') {
            waitingQueue = waitingQueue.filter(id => id !== chatId);
            user.state = 'idle';
            return bot.sendMessage(chatId, "🛑 <b>Search Cancelled.</b>", { parse_mode: 'HTML', ...getKeyboard('idle') });
        }

        if (user.state === 'chatting') {
            const partnerId = user.partnerId;

            user.state = 'idle';
            user.partnerId = null;

            if (usersState[partnerId]) {
                usersState[partnerId].state = 'idle';
                usersState[partnerId].partnerId = null;
                bot.sendMessage(partnerId, "⚠️ <b>Your partner disconnected.</b>\nType /chat to find a new one.", { parse_mode: 'HTML', ...getKeyboard('idle') });
            }

            bot.sendMessage(chatId, "🛑 <b>You left the chat.</b>", { parse_mode: 'HTML', ...getKeyboard('idle') });
        } else {
            bot.sendMessage(chatId, "⚠️ <i>You are not in any active session.</i>", { parse_mode: 'HTML', ...getKeyboard('idle') });
        }
    });

    // ==========================================
    // 🔄 MESSAGE RELAY SYSTEM (Text, Media, Voice)
    // ==========================================
    bot.on('message', (msg) => {
        const chatId = msg.chat.id;
        
        // Ignore bot commands and our custom keyboard buttons
        if (msg.text && (msg.text.startsWith('/') || msg.text === '🛑 Cancel' || msg.text === '⏭️ Skip' || msg.text === '🛑 Stop')) return;

        initUser(chatId);
        const user = usersState[chatId];

        if (user.state === 'chatting' && user.partnerId) {
            const partnerId = user.partnerId;

            // copyMessage er madhome picture, video, sticker, voice sob seamlessly pass hobe
            bot.copyMessage(partnerId, chatId, msg.message_id).catch(() => {
                bot.sendMessage(chatId, "❌ <i>Failed to send. Partner might have left or blocked the bot.</i>", { parse_mode: 'HTML' });
                
                user.state = 'idle';
                user.partnerId = null;
                if(usersState[partnerId]) {
                    usersState[partnerId].state = 'idle';
                    usersState[partnerId].partnerId = null;
                }
            });
        }
    });
};
