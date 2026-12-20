const axios = require('axios');

module.exports = (bot) => {
    
    // কমান্ড: /deepimg <prompt> অথবা /deep <prompt>
    bot.onText(/^\/(deepimg|deep)(?:\s+(.+))?/, async (msg, match) => {
        const chatId = msg.chat.id;
        const messageId = msg.message_id;
        const prompt = match[2];

        // যদি ইউজার কোনো প্রম্পট না দেয়
        if (!prompt) {
            let text = `⚠️ <b>Missing Prompt!</b>\n`;
            text += `👉 <b>Usage:</b> <code>/deepimg &lt;your imagination&gt;</code>\n`;
            text += `<i>Example: <code>/deepimg A handsome gentle man in a black suit</code></i>`;
            
            return bot.sendMessage(chatId, text, {
                parse_mode: 'HTML',
                reply_to_message_id: messageId
            });
        }

        const waitMsg = await bot.sendMessage(chatId, "🧠 <b>Deep AI is thinking...</b>\n<i>Generating your image, please wait...</i>", {
            parse_mode: 'HTML',
            reply_to_message_id: messageId
        });

        try {
            // প্রম্পট এনকোড করা (যাতে স্পেস বা অন্যান্য চিহ্ন লিঙ্ক ব্রেক না করে)
            const encodedPrompt = encodeURIComponent(prompt);
            const apiUrl = `https://api.giftedtech.co.ke/api/ai/deepimg?apikey=gifted&prompt=${encodedPrompt}`;

            // API থেকে ডাটা ফেচ করা
            const response = await axios.get(apiUrl);

            // রেসপন্স ভ্যালিডেশন (এখানে result টাই হলো সরাসরি URL)
            if (!response.data || !response.data.success || !response.data.result) {
                throw new Error("Invalid API Response or AI busy.");
            }

            const imageUrl = response.data.result;
            const safePrompt = prompt.replace(/</g, '&lt;').replace(/>/g, '&gt;');

            // সুন্দর ক্যাপশন তৈরি করা
            let captionText = `🌌 <b>DEEP AI VISION</b>\n`;
            captionText += `━━━━━━━━━━━━━━━━━━━━━━\n`;
            captionText += `📝 <b>Prompt:</b> <code>${safePrompt}</code>\n`;
            captionText += `━━━━━━━━━━━━━━━━━━━━━━\n`;
            captionText += `⚡ <i>Powered by CatHaxor Core</i>`;

            await bot.editMessageText("📤 <b>Sending high-quality render...</b>", {
                chat_id: chatId,
                message_id: waitMsg.message_id,
                parse_mode: "HTML"
            });

            // টেলিগ্রামে ছবি সেন্ড করা
            await bot.sendPhoto(chatId, imageUrl, {
                caption: captionText,
                parse_mode: 'HTML',
                reply_to_message_id: messageId,
                reply_markup: {
                    inline_keyboard: [[{ text: '👨‍💻 CATHAXOR DEV', url: 'https://t.me/cathaxor' }]]
                }
            });

            // সাকসেস হলে ওয়েটিং মেসেজটি ডিলিট করে দেওয়া
            await bot.deleteMessage(chatId, waitMsg.message_id).catch(() => {});

        } catch (error) {
            console.error("Deep AI Error:", error.message);
            // এরর হলে ইউজারকে জানানো
            await bot.editMessageText("❌ <b>Generation Failed!</b>\n<i>The Deep AI server is currently busy or unreachable. Try again shortly.</i>", {
                chat_id: chatId,
                message_id: waitMsg.message_id,
                parse_mode: 'HTML'
            }).catch(() => {});
        }
    });
};
