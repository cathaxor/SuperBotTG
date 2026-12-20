const axios = require('axios');

module.exports = (bot) => {

    // ==========================================
    // CHATGPT 4 API COMMAND
    // Command: /gpt [question]
    // API: chatgptxry.vercel.app
    // ==========================================
    bot.onText(/\/gpt (.+)/, async (msg, match) => {
        const chatId = msg.chat.id;
        const prompt = match[1];
// ফাইলের bot.onText এর ঠিক নিচেই এটি বসাবেন:
const userId = msg.from.id;
if (!bot.isVipOrAdmin(userId)) {
    return bot.sendMessage(chatId, "⚠️ <b>Access Denied!</b>\nOnly VIP users can use this command.", { parse_mode: "HTML" });
}
        
        // লোডিং মেসেজ
        const loadingMsg = await bot.sendMessage(chatId, `🤖 **Thinking...**\nWait a sec...`, { 
            parse_mode: "Markdown", 
            reply_to_message_id: msg.message_id 
        });

        try {
            // API কল করা (GET Request)
            const apiUrl = `https://chatgptxry.vercel.app/api/ask?prompt=${encodeURIComponent(prompt)}`;
            
            const res = await axios.get(apiUrl);
            const data = res.data;

            // কনসোলে রেসপন্স চেক (ডিবাগিং)
            // console.log(data);

            if (data.answer) {
                // উত্তর এডিট করে বসিয়ে দেওয়া
                // Markdown সাপোর্ট রাখা হয়েছে যাতে কোড ব্লক সুন্দর দেখায়
                await bot.editMessageText(data.answer + `\n\n⚡ <i>Powered by Abdulla Tech 49</i>`, {
                    chat_id: chatId,
                    message_id: loadingMsg.message_id,
                    parse_mode: "HTML" 
                });
            } else {
                throw new Error("API থেকে উত্তর আসেনি।");
            }

        } catch (error) {
            console.error("GPT Error:", error.message);
            
            bot.editMessageText(`❌ **Error:** সার্ভার রেসপন্স করছে না।\nLater try koro.`, { 
                chat_id: chatId, 
                message_id: loadingMsg.message_id,
                parse_mode: "Markdown"
            });
        }
    });
};
