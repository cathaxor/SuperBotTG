const fs = require('fs');
const path = require('path');
const config = require('../config'); // ওনার আইডি চেক করার জন্য

// ইউজারের স্টেট মনে রাখার জন্য
const addCmdSessions = new Map();

module.exports = (bot) => {
    // ১. কমান্ড ট্রিগার
    bot.onText(/\/addcmd/, (msg) => {
        const chatId = msg.chat.id;
        const userId = msg.from.id;

        // 🚨 SECURITY CHECK: শুধু Owner এই কাজ করতে পারবে
        if (userId !== config.ownerId) {
            return bot.sendMessage(chatId, "❌ <b>Access Denied!</b> Only the Bot Owner can add new commands.", { parse_mode: 'HTML' });
        }

        // ইউজারের সেশন স্টার্ট করা হলো
        addCmdSessions.set(userId, { step: 1 });
        bot.sendMessage(chatId, "📁 <b>Command Installer Ready!</b>\n\nPlease send me the new command file (must be a <code>.js</code> file).", { parse_mode: 'HTML' });
    });

    // ২. ফাইল রিসিভ করা
    bot.on('document', async (msg) => {
        const chatId = msg.chat.id;
        const userId = msg.from.id;

        // চেক করা যে ইউজার /addcmd দিয়েছে কিনা
        if (!addCmdSessions.has(userId)) return;
        const session = addCmdSessions.get(userId);

        if (session.step === 1) {
            const doc = msg.document;
            
            // ফাইলটি .js কিনা চেক করা
            if (!doc.file_name.endsWith('.js')) {
                addCmdSessions.delete(userId);
                return bot.sendMessage(chatId, "❌ <b>Error:</b> Please send a valid Node.js (<code>.js</code>) file! Action cancelled.", { parse_mode: 'HTML' });
            }

            const waitMsg = await bot.sendMessage(chatId, "⏳ <b>Downloading file...</b>", { parse_mode: 'HTML' });

            try {
                // ১. ফাইল ডাউনলোড (path.basename prevents path traversal)
                const fileId = doc.file_id;
                const fileName = path.basename(doc.file_name);
                const cmdName = fileName.replace('.js', ''); // .js বাদ দিয়ে শুধু নাম (যেমন: 'fake')

                if (!/^[a-zA-Z0-9_-]+$/.test(cmdName)) {
                    addCmdSessions.delete(userId);
                    return bot.editMessageText("❌ <b>Error:</b> Invalid filename. Only letters, numbers, `_` and `-` are allowed.", {
                        chat_id: chatId,
                        message_id: waitMsg.message_id,
                        parse_mode: 'HTML'
                    });
                }

                // ফাইলটি commands ফোল্ডারে ডাউনলোড হবে
                const downloadedFilePath = await bot.downloadFile(fileId, __dirname); 
                
                // টেলিগ্রাম আজেবাজে নামে সেভ করে, তাই আমরা আসল নামে রিনেম করে দিচ্ছি
                const finalFilePath = path.join(__dirname, fileName);
                fs.renameSync(downloadedFilePath, finalFilePath);

                bot.editMessageText(`✅ <b>File saved as:</b> <code>${fileName}</code>\n⏳ <b>Registering in core/botManager.js...</b>`, { 
                    chat_id: chatId, 
                    message_id: waitMsg.message_id, 
                    parse_mode: 'HTML' 
                });

                // ২. core/botManager.js আপডেট করা
                const mgrPath = path.join(__dirname, '../core/botManager.js');
                let mgrCode = fs.readFileSync(mgrPath, 'utf8');

                if (mgrCode.includes(`'${cmdName}'`) || mgrCode.includes(`"${cmdName}"`)) {
                    addCmdSessions.delete(userId);
                    return bot.editMessageText(`⚠️ <b>Notice:</b> Command <code>${cmdName}</code> was already registered!\n✅ <b>File Updated on disk!</b>\n🔄 <i>Run <code>/restart</code> to apply changes cleanly.</i>`, { 
                        chat_id: chatId, 
                        message_id: waitMsg.message_id, 
                        parse_mode: 'HTML' 
                    });
                }

                const modListRegex = /(const\s+SHARED_COMMAND_MODULES\s*=\s*\[[\s\S]*?)([\s\r\n]*\];)/;
                
                if (modListRegex.test(mgrCode)) {
                    mgrCode = mgrCode.replace(modListRegex, `$1,\n    '${cmdName}'$2`);
                    fs.writeFileSync(mgrPath, mgrCode, 'utf8');
                    
                    try {
                        require(`./${fileName}`)(bot);
                        
                        bot.editMessageText(`🎉 <b>Command Injected Successfully!</b>\n\n📁 <b>File:</b> <code>${fileName}</code>\n⚙️ <b>Config:</b> <code>core/botManager.js</code> updated.\n🚀 <b>Status:</b> Loaded & Ready to use!`, { 
                            chat_id: chatId, 
                            message_id: waitMsg.message_id, 
                            parse_mode: 'HTML' 
                        });
                    } catch (loadErr) {
                        bot.sendMessage(chatId, `❌ <b>Code Error inside the file:</b>\n<code>${loadErr.message}</code>`, { parse_mode: 'HTML' });
                    }
                } else {
                    bot.sendMessage(chatId, "❌ <b>Could not find <code>SHARED_COMMAND_MODULES</code> in core/botManager.js.</b> Manual update required.", { parse_mode: 'HTML' });
                }
                
                addCmdSessions.delete(userId);

            } catch (error) {
                console.error(error);
                bot.sendMessage(chatId, "❌ <b>System failed to process the file.</b>", { parse_mode: 'HTML' });
                addCmdSessions.delete(userId);
            }
        }
    });
};
