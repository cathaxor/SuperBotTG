const { http, escapeHtml, getFooter, safeEdit, safeDelete, sendPhotoSmart } = require('../core/cmdHelper');

module.exports = (bot) => {
    bot.onText(/^\/(sora|imagine|draw)(?:\s+([\s\S]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const prompt = match[2] ? match[2].trim() : '';

        if (!prompt) {
            return bot.sendMessage(chatId, '🎨 <b>SORA AI GENERATOR</b>\n› <b>Usage:</b> <code>/sora &lt;prompt&gt;</code>', {
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            });
        }

        const waitMsg = await bot.sendMessage(chatId, '⏳ <b>Sora AI is painting your prompt...</b>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            const res = await http.get(`https://api.giftedtech.co.ke/api/ai/txt2img?apikey=gifted&prompt=${encodeURIComponent(prompt)}`, { timeout: 120000 });
            const imageUrl = res.data?.result?.url || res.data?.result;
            if (!res.data?.success || !imageUrl) throw new Error('API busy');

            await sendPhotoSmart(bot, chatId, imageUrl, {
                caption: `🎨 <b>SORA AI GENERATOR</b>\n📝 <b>Prompt:</b> <code>${escapeHtml(prompt.slice(0, 300))}</code>\n\n<i>${getFooter(bot)}</i>`,
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            });
            safeDelete(bot, chatId, waitMsg.message_id);
        } catch {
            safeEdit(bot, chatId, waitMsg.message_id, '❌ <b>Generation Failed!</b>\n<i>Sora AI server is currently busy. Try again shortly.</i>');
        }
    });
};
