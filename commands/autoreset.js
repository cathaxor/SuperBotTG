const fs = require('fs');
const path = require('path');
const config = require('../config');

// স্ট্যাটাস সেভ করে রাখার জন্য ডাটাবেস
const stateFile = path.join(__dirname, '../autoreset.json');

// --- Helper Functions ---
const getState = () => {
    if (!fs.existsSync(stateFile)) fs.writeFileSync(stateFile, JSON.stringify({ enabled: false }));
    return JSON.parse(fs.readFileSync(stateFile));
};

const setState = (enabled) => {
    fs.writeFileSync(stateFile, JSON.stringify({ enabled }));
};

let resetTimer = null;

// ২ ঘণ্টা = 2 * 60 * 60 * 1000 মিলি-সেকেন্ড
const TIME_LIMIT = 2 * 60 * 60 * 1000; 

module.exports = (bot) => {
    
    // ==========================================
    // 🚀 ON LOAD LOGIC
    // ==========================================
    const state = getState();
    if (state.enabled) {
        console.log("🔄 Auto-Reset is ON: Next restart in 2 hours.");
        resetTimer = setTimeout(() => {
            console.log("🔄 Auto-Reset Triggered! Exiting process...");
            process.exit(1); 
        }, TIME_LIMIT);
    }

    // ==========================================
    // ⚙️ COMMAND HANDLER
    // ==========================================
    bot.onText(/\/autoreset(?:\s+(on|off))?/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const userId = msg.from.id;
        const action = match[1] ? match[1].toLowerCase() : null;

        // 🚨 Security: শুধু ওনার এক্সেস পাবে
        if (userId !== config.ownerId) {
            return bot.sendMessage(chatId, "❌ <b>Access Denied!</b> Only the Bot Owner can use this command.", { parse_mode: 'HTML' });
        }

        // শুধু স্ট্যাটাস চেক
        if (!action) {
            const currentState = getState().enabled ? "🟢 <b>ON</b>" : "🔴 <b>OFF</b>";
            return bot.sendMessage(chatId, `🔄 <b>Auto-Reset System</b>\n━━━━━━━━━━━━━━━━━━━━\n<b>Status:</b> ${currentState}\n<b>Interval:</b> Every 2 Hours ⏱️\n\n<b>Usage:</b>\n👉 <code>/autoreset on</code>\n👉 <code>/autoreset off</code>`, { parse_mode: 'HTML' });
        }

        // চালু করার কমান্ড
        if (action === 'on') {
            setState(true);
            
            if (!resetTimer) {
                resetTimer = setTimeout(() => {
                    process.exit(1);
                }, TIME_LIMIT);
            }
            bot.sendMessage(chatId, "✅ <b>Auto-Reset turned ON.</b>\n<i>The bot will now automatically restart every 2 hours to clear cache and optimize memory! 🚀</i>", { parse_mode: 'HTML' });
        } 
        // বন্ধ করার কমান্ড
        else if (action === 'off') {
            setState(false);
            
            if (resetTimer) {
                clearTimeout(resetTimer);
                resetTimer = null;
            }
            bot.sendMessage(chatId, "❌ <b>Auto-Reset turned OFF.</b>\n<i>The bot will no longer restart automatically.</i>", { parse_mode: 'HTML' });
        }
    });
};
