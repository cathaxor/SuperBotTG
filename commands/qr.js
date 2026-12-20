const { escapeHtml, getFooter, safeEdit, safeDelete } = require('../core/cmdHelper');

module.exports = (bot) => {
    bot.onText(/^\/qr(?:\s+([\s\S]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const textData = match[1] ? match[1].trim() : '';

        if (!textData) {
            return bot.sendMessage(chatId, '📱 <b>QR CODE GENERATOR</b>\n› <b>Usage:</b> <code>/qr &lt;text_or_link&gt;</code>', {
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            });
        }

        const waitMsg = await bot.sendMessage(chatId, '⏳ <i>Generating QR Code...</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=512x512&data=${encodeURIComponent(textData)}`;
            await bot.sendPhoto(chatId, qrUrl, {
                caption: `✅ <b>QR Code Generated!</b>\n━━━━━━━━━━━━━━━━━━\n📝 <b>Data:</b> <code>${escapeHtml(textData.slice(0, 300))}</code>\n<i>${getFooter(bot)}</i>`,
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            });
            safeDelete(bot, chatId, waitMsg.message_id);
        } catch {
            safeEdit(bot, chatId, waitMsg.message_id, '❌ <b>Failed to generate QR Code.</b>');
        }
    });
};
