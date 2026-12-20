const fs = require('fs');
const path = require('path');
const config = require('../config');
const { escapeHtml } = require('../core/cmdHelper');

const addCmdSessions = new Map();

module.exports = (bot) => {
    // 1. Trigger /addcmd (Owner Only)
    bot.onText(/^\/addcmd$/i, (msg) => {
        const chatId = msg.chat.id;
        const userId = msg.from.id;

        if (userId !== config.ownerId) {
            return bot.sendMessage(chatId, '❌ <b>Access Denied!</b> Only the Bot Owner can install new commands.', { parse_mode: 'HTML' });
        }

        addCmdSessions.set(userId, { step: 1 });
        bot.sendMessage(
            chatId,
            '📁 <b>Zero-Config Command Installer Ready!</b>\n\nSend me any <code>.js</code> command file — it will automatically validate and hot-load live across running bots without editing <code>index.js</code>.',
            { parse_mode: 'HTML' }
        );
    });

    // 2. Receive .js document and hot-load automatically
    bot.on('document', async (msg) => {
        const chatId = msg.chat.id;
        const userId = msg.from.id;

        if (!addCmdSessions.has(userId)) return;
        const session = addCmdSessions.get(userId);
        if (session.step !== 1) return;

        addCmdSessions.delete(userId);
        const doc = msg.document;

        if (!doc.file_name || !doc.file_name.endsWith('.js')) {
            return bot.sendMessage(chatId, '❌ <b>Error:</b> Please send a valid Node.js (<code>.js</code>) file! Action cancelled.', { parse_mode: 'HTML' });
        }

        const fileName = path.basename(doc.file_name);
        const cmdName = fileName.replace(/\.js$/, '');

        if (!/^[a-zA-Z0-9_-]+$/.test(cmdName)) {
            return bot.sendMessage(chatId, '❌ <b>Error:</b> Invalid filename. Only letters, numbers, <code>_</code> and <code>-</code> are allowed.', { parse_mode: 'HTML' });
        }

        const waitMsg = await bot.sendMessage(chatId, '⏳ <b>Downloading &amp; validating command module...</b>', { parse_mode: 'HTML' });

        try {
            const downloadedPath = await bot.downloadFile(doc.file_id, __dirname);
            const finalPath = path.join(__dirname, fileName);
            fs.renameSync(downloadedPath, finalPath);

            // Lazy require to avoid circular dependency during initial boot
            const botManager = require('../core/botManager');
            const res = botManager.hotReloadModule(cmdName, 'ADDCMD');

            if (res.ok) {
                const cmdList = (res.commands || []).length > 0
                    ? res.commands.map(c => `<code>/${escapeHtml(c)}</code>`).join(', ')
                    : '<i>Listener / auto-detect module</i>';
                await bot.editMessageText(
                    `🎉 <b>Command Hot-Loaded Successfully!</b>\n` +
                    `━━━━━━━━━━━━━━━━━━━━━━\n` +
                    `📁 <b>File:</b> <code>commands/${escapeHtml(fileName)}</code>\n` +
                    `⚡ <b>Commands:</b> ${cmdList}\n` +
                    `🤖 <b>Live Bots Updated:</b> <code>${res.affectedBots}</code>\n` +
                    `<i>No restart or index.js edit needed!</i>`,
                    { chat_id: chatId, message_id: waitMsg.message_id, parse_mode: 'HTML' }
                );
            } else {
                const err = res.error || {};
                const lineInfo = err.line ? ` (line <code>${err.line}</code>)` : '';
                const hintInfo = err.hint ? `\n💡 <b>Hint:</b> <i>${escapeHtml(err.hint)}</i>` : '';
                await bot.editMessageText(
                    `❌ <b>Command Saved, But Has Code Error!</b>\n` +
                    `━━━━━━━━━━━━━━━━━━━━━━\n` +
                    `📁 <b>File:</b> <code>commands/${escapeHtml(fileName)}</code>${lineInfo}\n` +
                    `🛑 <b>${escapeHtml(err.kind || 'Error')}:</b> <code>${escapeHtml(err.message || 'Unknown error')}</code>${hintInfo}\n\n` +
                    `<i>Fix the file and upload again — full details were also printed in the console.</i>`,
                    { chat_id: chatId, message_id: waitMsg.message_id, parse_mode: 'HTML' }
                );
            }
        } catch (error) {
            console.error('[ADDCMD ERROR]', error);
            bot.editMessageText(`❌ <b>System Error:</b> <code>${escapeHtml(error.message)}</code>`, {
                chat_id: chatId,
                message_id: waitMsg.message_id,
                parse_mode: 'HTML'
            }).catch(() => {});
        }
    });
};
