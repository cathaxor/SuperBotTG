const { http, escapeHtml, getFooter, truncate, safeEdit } = require('../core/cmdHelper');

async function askAiProviders(prompt) {
    // 1. Optional custom self-hosted Gemini node via .env (GEMINI_API_URL)
    if (process.env.GEMINI_API_URL) {
        try {
            const res = await http.get(`${process.env.GEMINI_API_URL}?prompt=${encodeURIComponent(prompt)}`, { timeout: 30000 });
            const d = res.data;
            const ans = d?.response || d?.answer || d?.reply || d?.text || d?.result || (typeof d === 'string' ? d : '');
            if (ans && String(ans).trim().length > 1) return { answer: String(ans).trim(), engine: 'Gemini Node' };
        } catch {}
    }

    // 2. Live-verified Pollinations Text AI
    try {
        const res = await http.get(`https://text.pollinations.ai/${encodeURIComponent(prompt)}`, { timeout: 60000 });
        const ans = typeof res.data === 'string' ? res.data.trim() : '';
        if (ans && ans.length > 1) return { answer: ans, engine: 'Gemini / Smart AI' };
    } catch {}

    // 3. Live-verified Backup AI API
    const res2 = await http.get(`https://chatgptxry.vercel.app/api/ask?prompt=${encodeURIComponent(prompt)}`, { timeout: 60000 });
    const ans2 = res2.data?.answer || res2.data?.response || res2.data?.result;
    if (ans2 && String(ans2).trim()) return { answer: String(ans2).trim(), engine: 'Smart AI Backup' };

    throw new Error('All AI providers unreachable');
}

module.exports = (bot) => {
    bot.onText(/^\/gem(?:@[a-zA-Z0-9_]+)?(?:\s+([\s\S]+))?$/i, async (msg, match) => {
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
            const { answer, engine } = await askAiProviders(prompt);
            const safe = escapeHtml(truncate(answer, 3600));
            const out =
                `✨ <b>${escapeHtml(engine)}</b>\n\n` +
                `<blockquote>${safe}</blockquote>\n\n` +
                `<i>${getFooter(bot)}</i>`;
            await safeEdit(bot, chatId, loading.message_id, out);
        } catch {
            safeEdit(bot, chatId, loading.message_id, '❌ <b>AI Temporarily Unavailable!</b>\n<i>Please try again in a moment.</i>');
        }
    });
};
