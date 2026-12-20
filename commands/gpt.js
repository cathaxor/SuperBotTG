const { http, escapeHtml, getFooter, truncate, safeEdit } = require('../core/cmdHelper');

module.exports = (bot) => {
    bot.onText(/^\/gpt(?:\s+([\s\S]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const userId = msg.from.id;

        if (typeof bot.isVipOrAdmin === 'function' && !bot.isVipOrAdmin(userId)) {
            return bot.sendMessage(chatId, '⚠️ <b>Access Denied!</b>\nOnly VIP or Admin users can use <code>/gpt</code>.', { parse_mode: 'HTML' });
        }

        const prompt = match[1] ? match[1].trim() : (msg.reply_to_message?.text || '');
        if (!prompt) {
            return bot.sendMessage(chatId, '🤖 <b>CHATGPT</b>\n› <b>Usage:</b> <code>/gpt &lt;your question&gt;</code>', {
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            });
        }

        const loading = await bot.sendMessage(chatId, '🤖 <b>Thinking...</b>\n<i>Please wait...</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            const res = await http.get(`https://chatgptxry.vercel.app/api/ask?prompt=${encodeURIComponent(prompt)}`, { timeout: 120000 });
            const answer = res.data?.answer;
            if (!answer) throw new Error('Empty AI response');

            const safe = escapeHtml(truncate(answer, 3700));
            await safeEdit(bot, chatId, loading.message_id, `${safe}\n\n<i>${getFooter(bot)}</i>`);
        } catch {
            safeEdit(bot, chatId, loading.message_id, '❌ <b>GPT Error:</b> <i>AI server is currently busy. Please try again later.</i>');
        }
    });
};
