const { http, escapeHtml, getFooter, truncate, safeEdit } = require('../core/cmdHelper');

module.exports = (bot) => {
    bot.onText(/^\/gem(?:\s+([\s\S]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const prompt = match[1] ? match[1].trim() : (msg.reply_to_message?.text || '');

        if (!prompt) {
            return bot.sendMessage(chatId, '✨ <b>GEMINI AI</b>\n› <b>Usage:</b> <code>/gem &lt;your question&gt;</code>', {
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            });
        }

        const loading = await bot.sendMessage(chatId, '✨ <b>Thinking...</b>\n<i>Please wait...</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            const res = await http.get(`http://192.168.0.102:19113/api/ask?prompt=${encodeURIComponent(prompt)}`, { timeout: 120000 });
            const data = res.data;
            let reply = data?.response || data?.answer || data?.reply || data?.text || data?.result || data?.message;
            if (!reply && typeof data === 'string') reply = data;
            if (!reply) reply = '⚠️ AI returned an empty response.';

            const safe = escapeHtml(truncate(reply, 3700));
            await safeEdit(bot, chatId, loading.message_id, `${safe}\n\n<i>${getFooter(bot)}</i>`);
        } catch {
            safeEdit(bot, chatId, loading.message_id, '❌ <b>Server Error!</b>\n<i>Gemini AI node is currently offline or unreachable.</i>');
        }
    });
};
