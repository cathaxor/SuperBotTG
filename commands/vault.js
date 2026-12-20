const crypto = require('crypto');

module.exports = (bot) => {
    const readVault = () => {
        const d = typeof bot.readBotJson === 'function' ? bot.readBotJson('vault.json', {}) : {};
        return d && typeof d === 'object' ? d : {};
    };
    const writeVault = (data) => {
        if (typeof bot.writeBotJson === 'function') bot.writeBotJson('vault.json', data);
    };

    bot.onText(/^\/drop$/, async (msg) => {
        const chatId = msg.chat.id;
        const reply = msg.reply_to_message;

        if (!reply || (!reply.document && !reply.photo && !reply.video && !reply.audio)) {
            return bot.sendMessage(chatId, '⚠️ <b>Usage:</b>\nReply to any File, Video, or Photo with:\n<code>/drop</code>', { parse_mode: 'HTML' });
        }

        let fileId = '';
        let fileType = '';
        if (reply.document) { fileId = reply.document.file_id; fileType = 'document'; }
        else if (reply.video) { fileId = reply.video.file_id; fileType = 'video'; }
        else if (reply.audio) { fileId = reply.audio.file_id; fileType = 'audio'; }
        else if (reply.photo) { fileId = reply.photo[reply.photo.length - 1].file_id; fileType = 'photo'; }

        const dropCode = crypto.randomBytes(3).toString('hex').toUpperCase();
        const vaultData = readVault();
        vaultData[dropCode] = {
            fileId,
            fileType,
            uploader: msg.from.id,
            timestamp: new Date().toLocaleString()
        };
        writeVault(vaultData);

        let successMsg = `☁️ <b>FILE UPLOADED TO CLOUD</b> ☁️\n`;
        successMsg += `━━━━━━━━━━━━━━━━━━━━━━\n`;
        successMsg += `📦 <b>Drop Code:</b> <code>${dropCode}</code>\n`;
        successMsg += `━━━━━━━━━━━━━━━━━━━━━━\n`;
        successMsg += `📥 <i>To retrieve, anyone can type:</i>\n<code>/pickup ${dropCode}</code>`;

        bot.sendMessage(chatId, successMsg, { parse_mode: 'HTML' });
    });

    bot.onText(/^\/pickup(?:\s+(\w+))?/, (msg, match) => {
        const chatId = msg.chat.id;
        const code = match[1] ? match[1].toUpperCase() : null;
        if (!code) {
            return bot.sendMessage(chatId, '⚠️ <b>Usage:</b> <code>/pickup &lt;DropCode&gt;</code>\nExample: <code>/pickup A7F2B9</code>', { parse_mode: 'HTML' });
        }

        const vaultData = readVault();
        const fileData = vaultData[code];
        if (!fileData) {
            return bot.sendMessage(chatId, '❌ <b>404 Not Found:</b> The Drop Code is invalid or expired.', { parse_mode: 'HTML' });
        }

        bot.sendMessage(chatId, '✅ <b>Extracting file from Cloud...</b>', { parse_mode: 'HTML' }).then(() => {
            if (fileData.fileType === 'document') bot.sendDocument(chatId, fileData.fileId, { caption: `📦 <b>Cloud File:</b> #${code}`, parse_mode: 'HTML' });
            else if (fileData.fileType === 'video') bot.sendVideo(chatId, fileData.fileId, { caption: `🎬 <b>Cloud Video:</b> #${code}`, parse_mode: 'HTML' });
            else if (fileData.fileType === 'audio') bot.sendAudio(chatId, fileData.fileId, { caption: `🎵 <b>Cloud Audio:</b> #${code}`, parse_mode: 'HTML' });
            else if (fileData.fileType === 'photo') bot.sendPhoto(chatId, fileData.fileId, { caption: `📸 <b>Cloud Photo:</b> #${code}`, parse_mode: 'HTML' });
        });
    });
};
