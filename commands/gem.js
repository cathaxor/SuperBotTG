const axios = require("axios");

module.exports = (bot) => {

    bot.onText(/\/gem (.+)/, async (msg, match) => {

        const chatId = msg.chat.id;
        // ইউজারের প্রশ্নটি নেওয়া হলো
        const prompt = match[1];

        const loading = await bot.sendMessage(chatId, "✨ <b>Thinking...</b>\nPlease wait...", { parse_mode: "HTML" });

        try {

            // 🔗 আপনার নিজস্ব Flask Gemini API Link
            const api = `http://192.168.0.102:19113/api/ask?prompt=${encodeURIComponent(prompt)}`;

            const res = await axios.get(api);
            const data = res.data;

            // 🛠️ API থেকে রেসপন্স এক্সট্র্যাক্ট করা (আপনার API এর স্ট্রাকচার অনুযায়ী)
            let reply =
                data.response ||
                data.answer ||
                data.reply ||
                data.text ||
                data.result ||
                data.message;

            if (!reply && typeof data === "string") {
                reply = data;
            }

            if (!reply) reply = "⚠️ AI কোনো উত্তর দেয়নি।";

            // টেলিগ্রামের HTML এরর এড়াতে < এবং > রিপ্লেস করে দেওয়া হলো (সেফটির জন্য)
            reply = reply.replace(/</g, "&lt;").replace(/>/g, "&gt;");

            await bot.editMessageText(
                reply + "\n\n⚡ <i>Powered by Abdulla Tech 49</i>",
                {
                    chat_id: chatId,
                    message_id: loading.message_id,
                    parse_mode: "HTML"
                }
            );

        } catch (e) {

            console.log("Gem API Error:", e.message);

            bot.editMessageText(
                "❌ <b>Server Error!</b>\n<i>AI is currently offline or unreachable. Try again later.</i>",
                {
                    chat_id: chatId,
                    message_id: loading.message_id,
                    parse_mode: "HTML"
                }
            );

        }
    });

};
