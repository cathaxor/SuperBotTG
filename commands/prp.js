const axios = require('axios');

module.exports = (bot) => {
    // কমান্ড: /ask <question> অথবা /prp <question>
    bot.onText(/^\/(ask|prp)(?:\s+([\s\S]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const prompt = match[2] ? match[2].trim() : '';
        if (!prompt) {
            return bot.sendMessage(chatId, '🤖 <b>PERPLEXITY AI</b>\n› <b>Usage:</b> <code>/prp &lt;your question&gt;</code>', { parse_mode: 'HTML', reply_to_message_id: msg.message_id });
        }

        // ওয়েটিং মেসেজ (Cyberpunk Style)
        const waitMsg = await bot.sendMessage(chatId, "⏳ <b>CatHaxor AI is processing...</b>", { parse_mode: 'HTML' });

        try {
            // আপনার নিজস্ব API URL
            const apiUrl = `https://prplexitycat.vercel.app/api/ask?prompt=${encodeURIComponent(prompt)}`;
            
            // API থেকে রেসপন্স আনার জন্য রিকোয়েস্ট (AI API একটু সময় নিতে পারে তাই 50s টাইমআউট)
            const res = await axios.get(apiUrl, { timeout: 120000 });
            
            if (res.data && res.data.status === 'success') {
                let answer = res.data.answer;
                const model = res.data.model || "Turbo";
                
                // টেলিগ্রামের মেসেজ লিমিটেশন (৪০০০ ক্যারেক্টার) হ্যান্ডেল করা
                if (answer.length > 3900) {
                    answer = answer.substring(0, 3900) + '\n...[Message truncated due to length limit]';
                }

                // রেসপন্সে থাকা HTML ট্যাগ (যেমন < বা >) টেলিগ্রামে সমস্যা করতে পারে, তাই রিপ্লেস করে দেওয়া
                answer = answer.replace(/</g, '&lt;').replace(/>/g, '&gt;');

                // ফাইনাল মেসেজ ডিজাইন
                let text = `🤖 <b>CATHAXOR AI (Perplexity)</b>\n`;
                text += `━━━━━━━━━━━━━━━━━━━━\n`;
                text += `🗣️ <b>Query:</b> <i>${prompt}</i>\n`;
                text += `⚙️ <b>Model:</b> <code>${model.toUpperCase()}</code>\n\n`;
                text += `${answer}\n`;
                text += `━━━━━━━━━━━━━━━━━━━━\n`;
                text += `⚡ <i>Powered by ${res.data.apidev || '@cathaxor'}</i>`;

                // রেজাল্ট দেখানো
                bot.editMessageText(text, { 
                    chat_id: chatId, 
                    message_id: waitMsg.message_id, 
                    parse_mode: 'HTML' 
                }).catch(() => {});
            } else {
                bot.editMessageText("❌ <b>Error:</b> API returned false or unexpected response.", { 
                    chat_id: chatId, 
                    message_id: waitMsg.message_id, 
                    parse_mode: 'HTML' 
                }).catch(() => {});
            }

        } catch (error) {
            console.error("CatHaxor API Error:", error.message);
            bot.editMessageText("❌ <b>API Connection Failed!</b>\n<i>Server might be down or taking too long to respond.</i>", { 
                chat_id: chatId, 
                message_id: waitMsg.message_id, 
                parse_mode: 'HTML' 
            }).catch(() => {});
        }
    });
};
