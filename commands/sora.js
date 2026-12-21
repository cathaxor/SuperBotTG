const { http, escapeHtml, getFooter, safeEdit, safeDelete } = require('../core/cmdHelper');

async function generateSoraImage(prompt) {
    const seed = Math.floor(Math.random() * 9999999);
    const enhanced = encodeURIComponent(`${prompt}, cinematic lighting, photorealistic`);
    const urls = [
        `https://image.pollinations.ai/prompt/${enhanced}?model=flux&width=1024&height=576&seed=${seed}&nologo=true`,
        `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=768&height=768&seed=${seed + 1}&nologo=true`
    ];
    for (const url of urls) {
        try {
            const res = await http.get(url, { responseType: 'arraybuffer', timeout: 90000, validateStatus: () => true });
            if (res.status === 402 || res.status === 429) {
                const err = new Error('COOLDOWN');
                err.code = 'COOLDOWN';
                throw err;
            }
            const buf = Buffer.from(res.data);
            if (res.status === 200 && buf.length >= 5000) return { buf, seed };
        } catch (e) {
            if (e.code === 'COOLDOWN') throw e;
        }
    }
    throw new Error('Image generation failed');
}

module.exports = (bot) => {
    bot.onText(/^\/(sora|imagine|draw)(?:@[a-zA-Z0-9_]+)?(?:\s+([\s\S]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const prompt = match[2] ? match[2].trim() : '';

        if (!prompt) {
            return bot.sendMessage(chatId, '🎨 <b>SORA AI GENERATOR</b>\n› <b>Usage:</b> <code>/sora &lt;prompt&gt;</code>', {
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            });
        }

        const waitMsg = await bot.sendMessage(chatId, '🎨 <b>Sora AI is painting your prompt...</b>\n<i>Please wait...</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            const { buf, seed } = await generateSoraImage(prompt);
            await bot.sendPhoto(chatId, buf, {
                caption: `🎨 <b>SORA AI VISUALS</b>\n<blockquote>📝 <b>Prompt:</b> <code>${escapeHtml(prompt.slice(0, 300))}</code></blockquote>\n<i>${getFooter(bot)}</i>`,
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            }, { filename: `sora_${seed}.jpg`, contentType: 'image/jpeg' });
            safeDelete(bot, chatId, waitMsg.message_id);
        } catch (err) {
            const msgErr = err?.code === 'COOLDOWN'
                ? '⏳ <b>AI Image Cooldown Active!</b>\n<i>Free image API allows 1 image every ~45 seconds. Please retry shortly.</i>'
                : '❌ <b>Generation Failed!</b>\n<i>Sora AI server is currently busy. Try again shortly.</i>';
            safeEdit(bot, chatId, waitMsg.message_id, msgErr);
        }
    });
};
