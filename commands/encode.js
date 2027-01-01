const fs = require('fs');
const path = require('path');
const JavaScriptObfuscator = require('javascript-obfuscator');
const { http, TEMP_DIR, getFooter, safeEdit, safeDelete } = require('../core/cmdHelper');

const MAX_JS_BYTES = 512 * 1024; // 512KB safety cap to prevent OOM on low-RAM hosts

module.exports = (bot) => {
    const awaitingFile = new Map();
    const getSessionKey = (chatId, userId) => `${chatId}_${userId}`;

    // 1. /encode trigger (/obfuscate is handled by obfuscator.js)
    bot.onText(/^\/encode(?:@[a-zA-Z0-9_]+)?$/i, (msg) => {
        const chatId = msg.chat.id;
        const sKey = getSessionKey(chatId, msg.from.id);

        // Expire stale sessions older than 10 minutes
        const now = Date.now();
        for (const [k, ts] of awaitingFile.entries()) {
            if (now - ts > 10 * 60 * 1000) awaitingFile.delete(k);
        }
        awaitingFile.set(sKey, now);

        const text =
            `🛡️ <b>JAVASCRIPT OBFUSCATOR</b> 🛡️\n` +
            `━━━━━━━━━━━━━━━━━━━━━━\n` +
            `📁 <b>Action:</b> Send me the <code>.js</code> file you want to encode (max 512KB).\n` +
            `⚙️ <b>Level:</b> HARDCORE (Unreadable)\n\n` +
            `<i>Waiting for your file...</i> ⏳`;

        bot.sendMessage(chatId, text, { parse_mode: 'HTML', reply_to_message_id: msg.message_id }).catch(() => {});
    });

    // 2. Receive & obfuscate .js document safely inside TEMP_DIR
    bot.on('document', async (msg) => {
        if (!msg.from) return;
        const chatId = msg.chat.id;
        const sKey = getSessionKey(chatId, msg.from.id);

        if (!awaitingFile.has(sKey)) return;

        const doc = msg.document || {};
        const safeName = path.basename(String(doc.file_name || '')).replace(/[^a-zA-Z0-9._-]/g, '_');

        if (!safeName || !safeName.toLowerCase().endsWith('.js')) {
            return bot.sendMessage(chatId, '❌ <b>Invalid File!</b>\nPlease send a valid JavaScript (<code>.js</code>) file.', {
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            }).catch(() => {});
        }

        awaitingFile.delete(sKey);

        if (doc.file_size && doc.file_size > MAX_JS_BYTES) {
            return bot.sendMessage(chatId, '⚠️ <b>File Too Large!</b>\nMaximum supported size for hardcore obfuscation is <code>512 KB</code>.', {
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            }).catch(() => {});
        }

        const waitMsg = await bot.sendMessage(chatId, '⚙️ <b>Encrypting Code... (Hardcore Level)</b>\n<i>Please wait a few seconds.</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        let tempFilePath = null;

        try {
            const fileLink = await bot.getFileLink(doc.file_id);
            const response = await http.get(fileLink, {
                responseType: 'text',
                timeout: 25000,
                maxContentLength: MAX_JS_BYTES + 65536
            });
            const originalCode = String(response.data || '');
            if (!originalCode.trim()) throw new Error('Empty JS file');

            const obfuscationResult = JavaScriptObfuscator.obfuscate(originalCode, {
                compact: true,
                controlFlowFlattening: true,
                controlFlowFlatteningThreshold: 0.75,
                numbersToExpressions: true,
                simplify: true,
                stringArrayShuffle: true,
                splitStrings: true,
                stringArrayThreshold: 0.85,
                deadCodeInjection: true,
                deadCodeInjectionThreshold: 0.3,
                disableConsoleOutput: false
            });

            const obfuscatedCode = obfuscationResult.getObfuscatedCode();
            if (!fs.existsSync(TEMP_DIR)) fs.mkdirSync(TEMP_DIR, { recursive: true });
            const outputFileName = `encoded_${safeName}`;
            tempFilePath = path.join(TEMP_DIR, `${Date.now()}_${outputFileName}`);
            fs.writeFileSync(tempFilePath, obfuscatedCode, 'utf8');

            await bot.sendDocument(
                chatId,
                tempFilePath,
                {
                    caption: `✅ <b>Obfuscation Complete!</b>\n🛡️ <i>Your code is now protected and unreadable.</i>\n━━━━━━━━━━━━━━━━━━━━━━\n<i>${getFooter(bot)}</i>`,
                    parse_mode: 'HTML',
                    reply_to_message_id: msg.message_id
                },
                { filename: outputFileName, contentType: 'application/javascript' }
            );

            safeDelete(bot, chatId, waitMsg.message_id);
        } catch (error) {
            console.error('Encode Error:', error.message);
            safeEdit(bot, chatId, waitMsg.message_id, '❌ <b>Failed to obfuscate the file!</b>\n<i>The file might be too large or contain syntax errors.</i>');
        } finally {
            if (tempFilePath && fs.existsSync(tempFilePath)) {
                try { fs.unlinkSync(tempFilePath); } catch {}
            }
        }
    });
};
