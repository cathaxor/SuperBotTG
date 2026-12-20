const JavaScriptObfuscator = require('javascript-obfuscator');
const fs = require('fs');
const path = require('path');

module.exports = (bot) => {
    // 🔐 COMMAND: /obfuscate বা /obf
    bot.onText(/\/(obfuscate|obf)(?:\s+([\s\S]+))?/, async (msg, match) => {
        const chatId = msg.chat.id;
        const messageId = msg.message_id;

        // ইউজার সরাসরি কোড দিলে সেটা নিবে, নাহলে রিপ্লাই করা মেসেজ থেকে নিবে
        let jsCode = match[2];
        if (!jsCode && msg.reply_to_message && msg.reply_to_message.text) {
            jsCode = msg.reply_to_message.text;
        }

        if (!jsCode) {
            return bot.sendMessage(chatId, "⚠️ <b>Usage:</b>\nReply to any JS code message with <code>/obfuscate</code> OR type <code>/obfuscate [your_code]</code>.", { parse_mode: 'HTML' });
        }

        const waitMsg = await bot.sendMessage(chatId, "⏳ <i>Encrypting & Obfuscating code... Please wait.</i>", { parse_mode: 'HTML', reply_to_message_id: messageId });

        try {
            // হাই-লেভেল সিকিউরিটি অপশন দিয়ে কোড অবফাসকেট করা
            const obfuscationResult = JavaScriptObfuscator.obfuscate(jsCode, {
                compact: true,
                controlFlowFlattening: true,
                controlFlowFlatteningThreshold: 1,
                numbersToExpressions: true,
                simplify: true,
                stringArrayShuffle: true,
                splitStrings: true,
                stringArrayThreshold: 1,
                deadCodeInjection: true // হ্যাকারদের কনফিউজ করার জন্য ফেক কোড ঢুকাবে
            });

            const obfuscatedCode = obfuscationResult.getObfuscatedCode();

            // কোডটি একটি টেম্পোরারি ফাইলে সেভ করা
            const fileName = `CatHaxor_Protected_${Date.now()}.js`;
            const tempFilePath = path.join(__dirname, '../', fileName);
            fs.writeFileSync(tempFilePath, obfuscatedCode);

            // ফাইলটি টেলিগ্রামে সেন্ড করা
            await bot.sendDocument(chatId, tempFilePath, {
                caption: "✅ <b>Code Obfuscated Successfully!</b>\n━━━━━━━━━━━━━━━━━━\n🛡️ <i>Protected by CatHaxor System</i>",
                parse_mode: 'HTML',
                reply_to_message_id: messageId
            });

            // কাজ শেষ হলে ফাইল এবং ওয়েটিং মেসেজ মুছে ফেলা
            fs.unlinkSync(tempFilePath);
            bot.deleteMessage(chatId, waitMsg.message_id).catch(() => {});

        } catch (error) {
            bot.editMessageText("❌ <b>Error:</b> Could not obfuscate. Make sure you provided valid JavaScript code.", {
                chat_id: chatId,
                message_id: waitMsg.message_id,
                parse_mode: 'HTML'
            });
        }
    });
};