const { http, escapeHtml, getFooter, safeEdit, safeDelete, sendPhotoSmart } = require('../core/cmdHelper');

module.exports = (bot) => {
    bot.onText(/^\/(deepimg|deep)(?:\s+([\s\S]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const prompt = match[2] ? match[2].trim() : '';

        if (!prompt) {
            return bot.sendMessage(chatId, '🌌 <b>DEEP AI IMAGE GENERATOR</b>\n› <b>Usage:</b> <code>/deepimg &lt;prompt&gt;</code>', {
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            });
        }

        const waitMsg = await bot.sendMessage(chatId, '🧠 <b>Deep AI is generating your image...</b>\n<i>Please wait...</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            const res = await http.get(`https://api.giftedtech.co.ke/api/ai/deepimg?apikey=gifted&prompt=${encodeURIComponent(prompt)}`, { timeout: 120000 });
            if (!res.data?.success || !res.data?.result) throw new Error('API busy');

            await sendPhotoSmart(bot, chatId, res.data.result, {
                caption: `🌌 <b>DEEP AI VISION</b>\n📝 <b>Prompt:</b> <code>${escapeHtml(prompt.slice(0, 300))}</code>\n\n<i>${getFooter(bot)}</i>`,
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            });
            safeDelete(bot, chatId, waitMsg.message_id);
        } catch {
            safeEdit(bot, chatId, waitMsg.message_id, '❌ <b>Generation Failed!</b>\n<i>Deep AI server is currently busy. Try again shortly.</i>');
        }
    });
};
