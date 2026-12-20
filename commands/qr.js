module.exports = (bot) => {
    bot.onText(/\/qr (.+)/, async (msg, match) => {
        const chatId = msg.chat.id;
        const textData = match[1];
        const messageId = msg.message_id;

        const waitMsg = await bot.sendMessage(chatId, "⏳ <i>Generating QR Code...</i>", { parse_mode: 'HTML', reply_to_message_id: messageId });

        try {
            // Using a free open API for QR generation (No API Key needed)
            const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=512x512&data=${encodeURIComponent(textData)}`;

            await bot.sendPhoto(chatId, qrUrl, {
                caption: `✅ <b>QR Code Generated!</b>\n━━━━━━━━━━━━━━━━━━\n📝 <b>Data:</b> <code>${textData}</code>\n⚡ <i>Created by CatHaxor</i>`,
                parse_mode: 'HTML',
                reply_to_message_id: messageId
            });

            // Delete the "Generating..." message
            bot.deleteMessage(chatId, waitMsg.message_id).catch(() => {});
        } catch (error) {
            bot.editMessageText("❌ <b>Failed to generate QR Code.</b>", {
                chat_id: chatId,
                message_id: waitMsg.message_id,
                parse_mode: 'HTML'
            });
        }
    });
};