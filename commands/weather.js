const axios = require('axios');

module.exports = (bot) => {
    bot.onText(/\/weather (.+)/, async (msg, match) => {
        const chatId = msg.chat.id;
        const city = match[1];
        const messageId = msg.message_id;

        const waitMsg = await bot.sendMessage(chatId, "🌤️ <i>Fetching weather data...</i>", { parse_mode: 'HTML', reply_to_message_id: messageId });

        try {
            // Format: Condition + Temp \n Feels like \n Wind \n Humidity
            const apiUrl = `https://wttr.in/${encodeURIComponent(city)}?format=%C+%t%5Cn🌡️+Feels+like:+%M%5Cn💨+Wind:+%w%5Cn💧+Humidity:+%h`;
            
            const response = await axios.get(apiUrl);
            
            const weatherText = `
🌍 <b>Live Weather Info: ${city.toUpperCase()}</b>
━━━━━━━━━━━━━━━━━━
${response.data}
━━━━━━━━━━━━━━━━━━
⚡ <i>Powered by CatHaxor Terminal</i>
            `;

            bot.editMessageText(weatherText, {
                chat_id: chatId,
                message_id: waitMsg.message_id,
                parse_mode: 'HTML'
            });
        } catch (error) {
            bot.editMessageText("❌ <b>Error:</b> Could not fetch weather data. Please check the city name.", {
                chat_id: chatId,
                message_id: waitMsg.message_id,
                parse_mode: 'HTML'
            });
        }
    });
};