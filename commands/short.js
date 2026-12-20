const axios = require('axios');

module.exports = (bot) => {
    bot.onText(/\/short (.+)/, async (msg, match) => {
        const chatId = msg.chat.id;
        const longUrl = match[1];
        const messageId = msg.message_id;

        // Basic URL validation
        if (!longUrl.startsWith('http')) {
            return bot.sendMessage(chatId, "⚠️ <b>Error:</b> Please provide a valid URL starting with <code>http://</code> or <code>https://</code>", { parse_mode: 'HTML' });
        }

        try {
            // Using TinyURL free API
            const response = await axios.get(`https://tinyurl.com/api-create.php?url=${encodeURIComponent(longUrl)}`);
            const shortUrl = response.data;

            const replyText = `
🔗 <b>URL Shortened Successfully!</b>
━━━━━━━━━━━━━━━━━━
🌐 <b>Original:</b> ${longUrl}
⚡ <b>Shortened:</b> <code>${shortUrl}</code>
            `;

            bot.sendMessage(chatId, replyText, { parse_mode: 'HTML', reply_to_message_id: messageId });
        } catch (error) {
            bot.sendMessage(chatId, "❌ <b>Error:</b> Could not shorten the URL. The link might be invalid.", { parse_mode: 'HTML' });
        }
    });
};