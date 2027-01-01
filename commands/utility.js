const { http, escapeHtml, getFooter } = require('../core/cmdHelper');

module.exports = (bot) => {

    // 1. IP LOOKUP (/ip <address>)
    bot.onText(/^\/ip(?:\s+(\S+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const ip = match[1];
        if (!ip) {
            return bot.sendMessage(chatId, '🌍 <b>IP LOOKUP</b>\n› <b>Usage:</b> <code>/ip 8.8.8.8</code>', { parse_mode: 'HTML', reply_to_message_id: msg.message_id });
        }
        try {
            const res = await http.get(`http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,message,country,city,regionName,isp,org,timezone,query`, { timeout: 60000 });
            const d = res.data;
            if (!d || d.status === 'fail') return bot.sendMessage(chatId, '❌ <b>Invalid IP or Domain.</b>', { parse_mode: 'HTML' });

            const out =
                `🌍 <b>IP INFORMATION</b>\n━━━━━━━━━━━━━━━━━━\n` +
                `🔍 <b>IP:</b> <code>${escapeHtml(d.query)}</code>\n` +
                `📍 <b>Location:</b> ${escapeHtml(d.city)}, ${escapeHtml(d.regionName)}, ${escapeHtml(d.country)}\n` +
                `🏢 <b>ISP:</b> ${escapeHtml(d.isp)}\n` +
                `🕒 <b>Timezone:</b> <code>${escapeHtml(d.timezone)}</code>\n` +
                `<i>${getFooter(bot)}</i>`;
            bot.sendMessage(chatId, out, { parse_mode: 'HTML', reply_to_message_id: msg.message_id });
        } catch {
            bot.sendMessage(chatId, '❌ Error fetching IP info.');
        }
    });

    // 2. DICTIONARY (/dict <word>) — (/tr is handled by commands/translate.js)
    bot.onText(/^\/dict(?:\s+(\S+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const word = match[1];
        if (!word) {
            return bot.sendMessage(chatId, '📖 <b>DICTIONARY</b>\n› <b>Usage:</b> <code>/dict resilient</code>', { parse_mode: 'HTML' });
        }
        try {
            const res = await http.get(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`, { timeout: 60000 });
            const d = res.data?.[0];
            const def = d?.meanings?.[0]?.definitions?.[0]?.definition;
            const example = d?.meanings?.[0]?.definitions?.[0]?.example || 'No example available.';
            if (!def) throw new Error('Not found');

            const out =
                `📖 <b>Dictionary:</b> <code>${escapeHtml(d.word)}</code>\n` +
                `🔊 <b>Phonetic:</b> ${escapeHtml(d.phonetic || 'N/A')}\n\n` +
                `📝 <b>Definition:</b> ${escapeHtml(def)}\n` +
                `💡 <b>Example:</b> <i>${escapeHtml(example)}</i>`;
            bot.sendMessage(chatId, out, { parse_mode: 'HTML', reply_to_message_id: msg.message_id });
        } catch {
            bot.sendMessage(chatId, `❌ Word <code>${escapeHtml(word)}</code> not found.`, { parse_mode: 'HTML' });
        }
    });
};
