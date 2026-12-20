const axios = require('axios');

module.exports = (bot) => {

    // Note: /qr is handled by commands/qr.js and /short is handled by commands/short.js

    // ==========================================
    // 1. IP LOOKUP
    // ==========================================
    bot.onText(/\/ip (.+)/, async (msg, match) => {
        const chatId = msg.chat.id;
        const ip = match[1];
        try {
            const res = await axios.get(`http://ip-api.com/json/${ip}?fields=status,message,country,city,isp,query`);
            const data = res.data;
            if (data.status === 'fail') return bot.sendMessage(chatId, "❌ Invalid IP");
            
            bot.sendMessage(chatId, `🌍 **IP INFO**\n\n🔍 IP: \`${data.query}\`\n📍 Loc: ${data.city}, ${data.country}\n🏢 ISP: ${data.isp}`, { parse_mode: "Markdown" });
        } catch (e) { bot.sendMessage(chatId, "❌ Error fetching IP info."); }
    });

    // ==========================================
    // 2. TRANSLATOR (New)
    // Cmd: /tr [lang] [text] (Ex: /tr bn Hello)
    // ==========================================
    bot.onText(/\/tr (\w{2}) (.+)/, async (msg, match) => {
        const chatId = msg.chat.id;
        const lang = match[1]; // target language (bn, en, hi, ar)
        const text = match[2];

        try {
            const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${lang}&dt=t&q=${encodeURIComponent(text)}`;
            const res = await axios.get(url);
            const translatedText = res.data[0][0][0];

            bot.sendMessage(chatId, `🔠 **Translation (${lang}):**\n\n${translatedText}`, { parse_mode: "Markdown", reply_to_message_id: msg.message_id });
        } catch (e) {
            bot.sendMessage(chatId, "❌ Translation Failed. Try ISO code (ex: bn, en, es).");
        }
    });

    // ==========================================
    // 5. DICTIONARY (New)
    // Cmd: /dict [word]
    // ==========================================
    bot.onText(/\/dict (.+)/, async (msg, match) => {
        const chatId = msg.chat.id;
        const word = match[1];

        try {
            const res = await axios.get(`https://api.dictionaryapi.dev/api/v2/entries/en/${word}`);
            const data = res.data[0];
            const definition = data.meanings[0].definitions[0].definition;
            const example = data.meanings[0].definitions[0].example || "No example available.";

            const message = `
📖 **Dictionary:** ${data.word}
🔊 **Phonetic:** ${data.phonetic || 'N/A'}

📝 **Definition:** ${definition}
💡 **Example:** _${example}_
            `;
            bot.sendMessage(chatId, message, { parse_mode: "Markdown", reply_to_message_id: msg.message_id });
        } catch (e) {
            bot.sendMessage(chatId, "❌ Word not found.");
        }
    });
};
