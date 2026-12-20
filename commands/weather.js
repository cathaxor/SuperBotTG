const { http, escapeHtml, getFooter, safeEdit } = require('../core/cmdHelper');

module.exports = (bot) => {
    bot.onText(/^\/weather(?:\s+(.+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const city = match[1] ? match[1].trim() : '';

        if (!city) {
            return bot.sendMessage(chatId, '🌤️ <b>LIVE WEATHER CHECKER</b>\n› <b>Usage:</b> <code>/weather &lt;city&gt;</code>\n› <b>Example:</b> <code>/weather Dhaka</code>', {
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            });
        }

        const waitMsg = await bot.sendMessage(chatId, '🌤️ <i>Fetching live weather...</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            const res = await http.get(`https://wttr.in/${encodeURIComponent(city)}?format=j1`, { timeout: 12000 });
            const cur = res.data?.current_condition?.[0];
            const area = res.data?.nearest_area?.[0];
            if (!cur) throw new Error('No weather data');

            const locName = area?.areaName?.[0]?.value || city;
            const country = area?.country?.[0]?.value || '';
            const desc = cur.weatherDesc?.[0]?.value || 'Clear';

            const text =
                `🌍 <b>LIVE WEATHER: ${escapeHtml(locName)}${country ? `, ${escapeHtml(country)}` : ''}</b>\n` +
                `━━━━━━━━━━━━━━━━━━\n` +
                `☁️ <b>Condition:</b> ${escapeHtml(desc)}\n` +
                `🌡️ <b>Temp:</b> <code>${cur.temp_C}°C</code> (Feels like <code>${cur.FeelsLikeC}°C</code>)\n` +
                `💧 <b>Humidity:</b> <code>${cur.humidity}%</code>\n` +
                `💨 <b>Wind:</b> <code>${cur.windspeedKmph} km/h</code>\n` +
                `━━━━━━━━━━━━━━━━━━\n` +
                `<i>${getFooter(bot)}</i>`;

            safeEdit(bot, chatId, waitMsg.message_id, text);
        } catch {
            safeEdit(bot, chatId, waitMsg.message_id, '❌ <b>Error:</b> Could not fetch weather data. Please check the city name.');
        }
    });
};
