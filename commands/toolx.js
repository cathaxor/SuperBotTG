module.exports = (bot) => {

    // ==========================================
    // TOOL-X STYLE COMMAND
    // Command: /toolx
    // ==========================================
    bot.onText(/^\/toolx(?:@[a-zA-Z0-9_]+)?$/i, (msg) => {
        const chatId = msg.chat.id;
        sendMainMenu(bot, chatId, msg.message_id);
    });
    
    // ==========================================
    // BUTTON HANDLER (CALLBACK)
    // ==========================================
    bot.on('callback_query', async (query) => {
        const data = query.data || '';
        if (!data.startsWith('tx_') || !query.message) return;

        const chatId = query.message.chat.id;
        const msgId = query.message.message_id;
        bot.answerCallbackQuery(query.id).catch(() => {});

        // 1. Main Menu Categories
        if (data === 'tx_main') {
            await sendMainMenu(bot, chatId, msgId, true);
        }
        
        // 2. Information Gathering Tools
        else if (data === 'tx_infog') {
            const text = "🕵️‍♂️ <b>Information Gathering Tools</b>\nSelect a tool to get details:";
            const options = {
                inline_keyboard: [
                    [{ text: "Nmap", callback_data: "tx_nmap" }, { text: "Red Hawk", callback_data: "tx_redhawk" }],
                    [{ text: "Th3Inspector", callback_data: "tx_inspector" }, { text: "Sherlock", callback_data: "tx_sherlock" }],
                    [{ text: "🔙 Back", callback_data: "tx_main" }]
                ]
            };
            bot.editMessageText(text, { chat_id: chatId, message_id: msgId, parse_mode: "HTML", reply_markup: options });
        }

        // 3. Vulnerability Scanners
        else if (data === 'tx_vuln') {
            const text = "☢️ <b>Vulnerability Scanners</b>\nSelect a tool to get details:";
            const options = {
                inline_keyboard: [
                    [{ text: "Sqlmap", callback_data: "tx_sqlmap" }, { text: "Nikto", callback_data: "tx_nikto" }],
                    [{ text: "XSS Strike", callback_data: "tx_xss" }, { text: "WPSeku", callback_data: "tx_wpseku" }],
                    [{ text: "🔙 Back", callback_data: "tx_main" }]
                ]
            };
            bot.editMessageText(text, { chat_id: chatId, message_id: msgId, parse_mode: "HTML", reply_markup: options });
        }

        // 4. Exploitation Tools
        else if (data === 'tx_exploit') {
            const text = "⚔️ <b>Exploitation Tools</b>\nSelect a tool to get details:";
            const options = {
                inline_keyboard: [
                    [{ text: "Metasploit", callback_data: "tx_msf" }, { text: "Hydra", callback_data: "tx_hydra" }],
                    [{ text: "Routersploit", callback_data: "tx_rsf" }, { text: "SQLi Scanner", callback_data: "tx_sqlis" }],
                    [{ text: "🔙 Back", callback_data: "tx_main" }]
                ]
            };
            bot.editMessageText(text, { chat_id: chatId, message_id: msgId, parse_mode: "HTML", reply_markup: options });
        }

        // ==========================================
        // INDIVIDUAL TOOL DETAILS
        // ==========================================
        
        // NMAP
        else if (data === 'tx_nmap') {
            showToolDetails(bot, chatId, msgId, "Nmap", "Network Mapper", "Used for network discovery and security auditing.", "https://github.com/nmap/nmap", "tx_infog");
        }
        // RED HAWK
        else if (data === 'tx_redhawk') {
            showToolDetails(bot, chatId, msgId, "Red Hawk", "All in one Scanning", "Information Gathering, SQL Vulnerability Scanning, and Crawling.", "https://github.com/Tuhinshubhra/RED_HAWK", "tx_infog");
        }
        // SQLMAP
        else if (data === 'tx_sqlmap') {
            showToolDetails(bot, chatId, msgId, "Sqlmap", "SQL Injection Tool", "Automates the process of detecting and exploiting SQL injection flaws.", "https://github.com/sqlmapproject/sqlmap", "tx_vuln");
        }
        // METASPLOIT
        else if (data === 'tx_msf') {
            showToolDetails(bot, chatId, msgId, "Metasploit", "Exploitation Framework", "Essential for penetration testing and exploit development.", "https://github.com/rapid7/metasploit-framework", "tx_exploit");
        }
        // ADD MORE TOOLS HERE AS NEEDED...
        
        // Default catch for other tools (Generic)
        else {
             bot.answerCallbackQuery(query.id, { text: "Tool info coming soon!" });
        }
    });
};

// ==========================================
// HELPER FUNCTIONS
// ==========================================

async function sendMainMenu(bot, chatId, msgId, isEdit = false) {
    const text = `
🛠 <b>Tool-X : Pentest Library</b>
<i>Select a category to explore tools:</i>

🔥 <b>Featured Categories:</b>
    `;
    
    const options = {
        inline_keyboard: [
            [{ text: "🕵️‍♂️ Info Gathering", callback_data: "tx_infog" }, { text: "☢️ Vuln Scanners", callback_data: "tx_vuln" }],
            [{ text: "⚔️ Exploitation", callback_data: "tx_exploit" }, { text: "📶 WiFi Hacking", callback_data: "tx_wifi" }],
            [{ text: "📱 Phishing", callback_data: "tx_fish" }, { text: "🔐 Password Attack", callback_data: "tx_pass" }]
        ]
    };

    if (isEdit) {
        bot.editMessageText(text, { chat_id: chatId, message_id: msgId, parse_mode: "HTML", reply_markup: options });
    } else {
        bot.sendMessage(chatId, text, { parse_mode: "HTML", reply_markup: options });
    }
}

function showToolDetails(bot, chatId, msgId, name, type, desc, link, backCategory) {
    const text = `
🛠 <b>Tool Name:</b> ${name}
🏷 <b>Type:</b> ${type}

📝 <b>Description:</b>
${desc}

🔗 <b>GitHub:</b> <a href="${link}">${link}</a>
    `;
    
    const options = {
        inline_keyboard: [
            [{ text: "🔙 Back to List", callback_data: backCategory }, { text: "🏠 Home", callback_data: "tx_main" }]
        ]
    };

    bot.editMessageText(text, { chat_id: chatId, message_id: msgId, parse_mode: "HTML", reply_markup: options, disable_web_page_preview: true });
}
