const axios = require('axios');

module.exports = (bot) => {
    // কমান্ড: /bin <6-8 digit> অথবা /bininfo <6-8 digit>
    bot.onText(/^\/(bin|bininfo)(?:@[a-zA-Z0-9_]+)?\s+([0-9]{6,8})$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const binInput = match[2].trim();

        // ওয়েটিং মেসেজ (Terminal Style)
        const waitMsg = await bot.sendMessage(chatId, `⏳ <b>Scanning BIN:</b> <code>${binInput}</code>...`, { parse_mode: 'HTML' });

        try {
            // পাবলিক BIN Lookup API
            const apiUrl = `https://lookup.binlist.net/${binInput}`;
            const res = await axios.get(apiUrl, { timeout: 60000 });
            
            if (res.data) {
                const data = res.data;
                
                // ডাটা এক্সট্রাক্ট এবং ফরম্যাট করা
                const scheme = data.scheme ? data.scheme.toUpperCase() : "UNKNOWN";
                const type = data.type ? data.type.toUpperCase() : "UNKNOWN";
                const brand = data.brand ? data.brand.toUpperCase() : "UNKNOWN";
                const bank = data.bank && data.bank.name ? data.bank.name.toUpperCase() : "UNKNOWN";
                const bankPhone = data.bank && data.bank.phone ? data.bank.phone : "N/A";
                const bankUrl = data.bank && data.bank.url ? data.bank.url : "N/A";
                const country = data.country && data.country.name ? data.country.name.toUpperCase() : "UNKNOWN";
                const emoji = data.country && data.country.emoji ? data.country.emoji : "🏳️";
                const prepaid = data.prepaid ? "YES 🟢" : "NO 🔴";

                // ফাইনাল মেসেজ ডিজাইন (Hacker Recon Style)
                let text = `🏦 <b>[ CATHAXOR BIN RECON ]</b> 🏦\n`;
                text += `━━━━━━━━━━━━━━━━━━━━━━\n`;
                text += `💳 <b>BIN:</b> <code>${binInput}</code>\n`;
                text += `🏢 <b>Bank:</b> ${bank}\n`;
                text += `🌍 <b>Country:</b> ${country} ${emoji}\n\n`;
                
                text += `⚙️ <b>Scheme:</b> ${scheme}\n`;
                text += `🏷️ <b>Type:</b> ${type}\n`;
                text += `💎 <b>Brand/Level:</b> ${brand}\n`;
                text += `🔄 <b>Prepaid:</b> ${prepaid}\n\n`;
                
                text += `📞 <b>Bank Phone:</b> <code>${bankPhone}</code>\n`;
                text += `🌐 <b>Bank URL:</b> ${bankUrl}\n`;
                text += `━━━━━━━━━━━━━━━━━━━━━━\n`;
                text += `⚡ <i>Powered by Abdulla Tech 49</i>`;

                // রেজাল্ট দেখানো
                bot.editMessageText(text, { 
                    chat_id: chatId, 
                    message_id: waitMsg.message_id, 
                    parse_mode: 'HTML' 
                });
            }

        } catch (error) {
            console.error("BIN API Error:", error.message);
            
            // এরর হ্যান্ডেলিং (Rate limit বা Invalid BIN)
            let errorMsg = "❌ <b>BIN Not Found or Invalid!</b>";
            if (error.response && error.response.status === 429) {
                errorMsg = "⚠️ <b>API Rate Limit Reached!</b>\n<i>Please try again after a few seconds.</i>";
            }
            
            bot.editMessageText(errorMsg, { 
                chat_id: chatId, 
                message_id: waitMsg.message_id, 
                parse_mode: 'HTML' 
            });
        }
    });

    // ভুল ফরম্যাটের জন্য ওয়ার্নিং
    bot.onText(/^\/(bin|bininfo)(?:@[a-zA-Z0-9_]+)?$/i, (msg) => {
        bot.sendMessage(msg.chat.id, "❌ <b>Invalid format!</b>\n<i>Please provide a 6 or 8 digit BIN.</i>\n👉 <b>Example:</b> <code>/bin 453590</code>", { parse_mode: 'HTML' });
    });
};
