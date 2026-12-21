const JavaScriptObfuscator = require('javascript-obfuscator');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { getFooter, safeEdit, safeDelete } = require('../core/cmdHelper');

module.exports = (bot) => {
    // 🔐 COMMAND: /obfuscate বা /obf
    bot.onText(/^\/(obfuscate|obf)(?:@[a-zA-Z0-9_]+)?(?:\s+([\s\S]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const messageId = msg.message_id;

        let jsCode = match[2] ? match[2].trim() : '';
        if (!jsCode && msg.reply_to_message?.text) {
            jsCode = msg.reply_to_message.text;
        }

        if (!jsCode) {
            return bot.sendMessage(
                chatId,
                '⚠️ <b>Usage:</b>\nReply to any JS code message with <code>/obfuscate</code> OR type <code>/obfuscate &lt;your_code&gt;</code>.',
                { parse_mode: 'HTML', reply_to_message_id: messageId }
            );
        }

        const waitMsg = await bot.sendMessage(chatId, '⏳ <i>Encrypting &amp; Obfuscating code... Please wait.</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: messageId
        });

        const fileName = `SuperBotTG_Protected_${Date.now()}.js`;
        const tempFilePath = path.join(os.tmpdir(), fileName);

        try {
            const obfuscationResult = JavaScriptObfuscator.obfuscate(jsCode, {
                compact: true,
                controlFlowFlattening: true,
                controlFlowFlatteningThreshold: 1,
                numbersToExpressions: true,
                simplify: true,
                stringArrayShuffle: true,
                splitStrings: true,
                stringArrayThreshold: 1,
                deadCodeInjection: true
            });

            fs.writeFileSync(tempFilePath, obfuscationResult.getObfuscatedCode(), 'utf8');

            await bot.sendDocument(chatId, tempFilePath, {
                caption: `✅ <b>Code Obfuscated Successfully!</b>\n<i>${getFooter(bot)}</i>`,
                parse_mode: 'HTML',
                reply_to_message_id: messageId
            }, { filename: fileName, contentType: 'application/javascript' });

            safeDelete(bot, chatId, waitMsg.message_id);
        } catch {
            safeEdit(bot, chatId, waitMsg.message_id, '❌ <b>Error:</b> Could not obfuscate. Make sure you provided valid JavaScript code.');
        } finally {
            try { if (fs.existsSync(tempFilePath)) fs.unlinkSync(tempFilePath); } catch {}
        }
    });
};
