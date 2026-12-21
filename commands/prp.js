const { http, escapeHtml, getFooter, truncate, safeEdit } = require('../core/cmdHelper');

async function askPerplexityOrFallback(prompt) {
    // 1. Primary Perplexity endpoint (skip if upstream returns "Sign up and repeat your request")
    try {
        const res = await http.get(`https://prplexitycat.vercel.app/api/ask?prompt=${encodeURIComponent(prompt)}`, { timeout: 45000 });
        const ans = String(res.data?.answer || '').trim();
        if (res.data?.status === 'success' && ans && !/sign up and repeat/i.test(ans)) {
            return { answer: ans, model: (res.data.model || 'Perplexity').toUpperCase() };
        }
    } catch {}

    // 2. Live-verified Pollinations AI
    try {
        const res = await http.get(`https://text.pollinations.ai/${encodeURIComponent(prompt)}`, { timeout: 60000 });
        const ans = typeof res.data === 'string' ? res.data.trim() : '';
        if (ans && ans.length > 1) return { answer: ans, model: 'AI TURBO' };
    } catch {}

    // 3. Live-verified ChatGPTxry AI
    const res3 = await http.get(`https://chatgptxry.vercel.app/api/ask?prompt=${encodeURIComponent(prompt)}`, { timeout: 60000 });
    const ans3 = String(res3.data?.answer || '').trim();
    if (ans3) return { answer: ans3, model: 'SMART AI' };

    throw new Error('All AI endpoints failed');
}

module.exports = (bot) => {
    bot.onText(/^\/(ask|prp)(?:@[a-zA-Z0-9_]+)?(?:\s+([\s\S]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const prompt = match[2] ? match[2].trim() : (msg.reply_to_message?.text || '');
        if (!prompt) {
            return bot.sendMessage(chatId, '🤖 <b>PERPLEXITY AI</b>\n› <b>Usage:</b> <code>/prp &lt;your question&gt;</code>', {
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            });
        }

        const waitMsg = await bot.sendMessage(chatId, '⏳ <b>AI is researching your question...</b>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            const { answer, model } = await askPerplexityOrFallback(prompt);
            const safePrompt = escapeHtml(truncate(prompt, 180));
            const safeAnswer = escapeHtml(truncate(answer, 3500));

            const text =
                `🤖 <b>SUPERBOT AI</b>  ·  <code>${escapeHtml(model)}</code>\n` +
                `🗣️ <i>${safePrompt}</i>\n\n` +
                `<blockquote>${safeAnswer}</blockquote>\n\n` +
                `<i>${getFooter(bot)}</i>`;

            await safeEdit(bot, chatId, waitMsg.message_id, text);
        } catch {
            safeEdit(bot, chatId, waitMsg.message_id, '❌ <b>AI Connection Failed!</b>\n<i>Upstream server is busy. Please try again shortly.</i>');
        }
    });
};
