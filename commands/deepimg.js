const { http, escapeHtml, getFooter, safeEdit, safeDelete } = require('../core/cmdHelper');

module.exports = (bot) => {
    bot.onText(/^\/(deepimg|deep)(?:@[a-zA-Z0-9_]+)?(?:\s+([\s\S]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const prompt = match[2] ? match[2].trim() : '';

        if (!prompt) {
            return bot.sendMessage(chatId, '🌌 <b>DEEP AI IMAGE GENERATOR</b>\n› <b>Usage:</b> <code>/deepimg &lt;prompt&gt;</code>', {
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            });
        }

        const waitMsg = await bot.sendMessage(chatId, '🧠 <b>Deep AI is generating your HD artwork...</b>\n<i>Please wait...</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            const seed = Math.floor(Math.random() * 9999999);
            const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt + ', ultra detailed digital art, 8k')}?model=flux&width=1024&height=1024&seed=${seed}&nologo=true`;
            const res = await http.get(url, { responseType: 'arraybuffer', timeout: 120000, validateStatus: () => true });
            if (res.status === 402 || res.status === 429) {
                return safeEdit(bot, chatId, waitMsg.message_id, '⏳ <b>AI Image Cooldown Active!</b>\n<i>Free image API allows 1 image every ~45 seconds. Please retry shortly.</i>');
            }
            const buf = Buffer.from(res.data);
            if (res.status !== 200 || buf.length < 5000) throw new Error('Empty image');

            await bot.sendPhoto(chatId, buf, {
                caption: `🌌 <b>DEEP AI VISION</b>\n<blockquote>📝 <b>Prompt:</b> <code>${escapeHtml(prompt.slice(0, 300))}</code></blockquote>\n<i>${getFooter(bot)}</i>`,
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            }, { filename: `deepimg_${seed}.jpg`, contentType: 'image/jpeg' });
            safeDelete(bot, chatId, waitMsg.message_id);
        } catch {
            safeEdit(bot, chatId, waitMsg.message_id, '❌ <b>Generation Failed!</b>\n<i>Deep AI server is currently busy. Try again shortly.</i>');
        }
    });
};
