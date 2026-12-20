module.exports = (bot) => {
    bot.onText(/^\/(userlist|users)/, async (msg) => {
        const chatId = msg.chat.id;
        if (!bot.isAdmin(msg.from.id)) {
            return bot.sendMessage(chatId, '⛔ <b>Access Denied!</b>\n<i>Only the bot admin can view the database.</i>', { parse_mode: 'HTML' });
        }

        const waitMsg = await bot.sendMessage(chatId, '⏳ <b>Extracting User Database...</b>', { parse_mode: 'HTML' });

        try {
            const users = typeof bot.readBotJson === 'function' ? bot.readBotJson('users.json', []) : [];
            const totalUsers = Array.isArray(users) ? users.length : 0;

            if (totalUsers === 0) {
                return bot.editMessageText('⚠️ <b>Database is empty!</b> No users found yet.', { chat_id: chatId, message_id: waitMsg.message_id, parse_mode: 'HTML' });
            }

            const settings = bot.getSettings ? bot.getSettings() : { botName: 'CatHaxor Bot' };
            let fileContent = `=======================================\n`;
            fileContent += `  ${settings.botName.toUpperCase()} - USER DATABASE\n`;
            fileContent += `  Total Active Users: ${totalUsers}\n`;
            fileContent += `=======================================\n\n`;

            users.forEach((u, index) => {
                const uid = typeof u === 'object' ? u.uid : u;
                const name = typeof u === 'object' ? u.name : 'Unknown';
                const username = typeof u === 'object' ? u.username : 'No Username';
                const date = typeof u === 'object' ? u.date : 'Unknown';

                fileContent += `[${index + 1}] NAME: ${name}\n`;
                fileContent += `    UID : ${uid}\n`;
                fileContent += `    USER: ${username}\n`;
                fileContent += `    DATE: ${date}\n`;
                fileContent += `---------------------------------------\n`;
            });

            const buffer = Buffer.from(fileContent, 'utf8');
            const captionText =
                `👥 <b>USER DATABASE</b>\n` +
                `━━━━━━━━━━━━━━━━━━━━━━\n` +
                `📊 <b>Total Users:</b> <code>${totalUsers}</code>\n` +
                `📂 <b>Format:</b> TXT Document`;

            await bot.sendDocument(
                chatId,
                buffer,
                { caption: captionText, parse_mode: 'HTML' },
                { filename: `${bot.botId || 'bot'}_users.txt`, contentType: 'text/plain' }
            );

            await bot.deleteMessage(chatId, waitMsg.message_id).catch(() => {});
        } catch (error) {
            bot.editMessageText('❌ <b>Error generating user list!</b>', { chat_id: chatId, message_id: waitMsg.message_id, parse_mode: 'HTML' }).catch(() => {});
        }
    });
};
