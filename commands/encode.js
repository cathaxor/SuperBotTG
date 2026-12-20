const fs = require('fs');
const path = require('path');
const axios = require('axios');
const JavaScriptObfuscator = require('javascript-obfuscator');

// কোন ইউজার ফাইলের জন্য ওয়েট করছে তা ট্র্যাক করার ডাটাবেস
const awaitingFile = {};
const getSessionKey = (chatId, userId) => `${chatId}_${userId}`;

module.exports = (bot) => {
    
    // ==========================================
    // ১. কমান্ড ট্রিগার (/encode) - (/obfuscate is handled by obfuscator.js)
    // ==========================================
    bot.onText(/^\/encode\b/, (msg) => {
        const chatId = msg.chat.id;
        const sKey = getSessionKey(chatId, msg.from.id);
        
        // ইউজারের স্টেট 'true' করে দেওয়া হলো (সে ফাইল পাঠাবে)
        awaitingFile[sKey] = true;
        
        let text = `🛡️ <b>JAVASCRIPT OBFUSCATOR</b> 🛡️\n`;
        text += `━━━━━━━━━━━━━━━━━━━━━━\n`;
        text += `📁 <b>Action:</b> Send me the <code>.js</code> file you want to encode.\n`;
        text += `⚙️ <b>Level:</b> HARDCORE (Unreadable)\n\n`;
        text += `<i>Waiting for your file...</i> ⏳`;

        bot.sendMessage(chatId, text, { parse_mode: 'HTML' });
    });

    // ==========================================
    // ২. ফাইল রিসিভ এবং প্রসেসিং
    // ==========================================
    bot.on('document', async (msg) => {
        if (!msg.from) return;
        const chatId = msg.chat.id;
        const sKey = getSessionKey(chatId, msg.from.id);

        // যদি ইউজার /encode কমান্ড না দিয়ে এমনি ফাইল পাঠায়, তবে ইগনোর করবে
        if (!awaitingFile[sKey]) return;

        const doc = msg.document;

        // ফাইলটি .js কিনা চেক করা
        if (!doc.file_name.endsWith('.js')) {
            return bot.sendMessage(chatId, "❌ <b>Invalid File!</b>\nPlease send a valid JavaScript (<code>.js</code>) file.", { parse_mode: 'HTML' });
        }

        // ফাইল প্রসেস শুরু, তাই ওয়েটিং স্টেট মুছে দেওয়া হলো
        delete awaitingFile[sKey];
        
        const waitMsg = await bot.sendMessage(chatId, "⚙️ <b>Encrypting Code... (Hardcore Level)</b>\n<i>Please wait a few seconds.</i>", { parse_mode: 'HTML' });

        try {
            // টেলিগ্রাম সার্ভার থেকে ফাইল ডাউনলোড লিঙ্ক নেওয়া
            const fileLink = await bot.getFileLink(doc.file_id);
            
            // Axios দিয়ে ফাইলের ভেতরের কোড পড়া
            const response = await axios.get(fileLink, { responseType: 'text' });
            const originalCode = response.data;

            // ==========================================
            // 🧠 HARDCORE OBFUSCATION SETTINGS
            // ==========================================
            const obfuscationResult = JavaScriptObfuscator.obfuscate(originalCode, {
                compact: true,                        // কোড এক লাইনে করে দিবে
                controlFlowFlattening: true,          // কোডের স্ট্রাকচার ভেঙে দিবে
                controlFlowFlatteningThreshold: 1,    // ১০০% ফ্লাটেনিং
                numbersToExpressions: true,           // নাম্বারগুলোকে অংকে রূপান্তর করবে
                simplify: true,                       // ভ্যারিয়েবল নাম উল্টাপাল্টা করবে
                stringArrayShuffle: true,             // স্ট্রিংগুলো লুকিয়ে ফেলবে
                splitStrings: true,                   // স্ট্রিং ভেঙে ফেলবে
                stringArrayThreshold: 1,
                deadCodeInjection: true,              // ভুয়া কোড ঢুকিয়ে সাইজ বড় করবে (যাতে কেউ ডিকোড করতে না পারে)
                deadCodeInjectionThreshold: 0.4,
                disableConsoleOutput: false           // console.log কাজ করতে দিবে
            });

            const obfuscatedCode = obfuscationResult.getObfuscatedCode();

            // টেম্পোরারি ফাইলে এনকোড করা কোড সেভ করা
            const outputFileName = `encoded_${doc.file_name}`;
            const tempFilePath = path.join(__dirname, `../${outputFileName}`);
            fs.writeFileSync(tempFilePath, obfuscatedCode);

            // এনকোড করা ফাইল ইউজারকে পাঠানো
            await bot.sendDocument(chatId, tempFilePath, {
                caption: `✅ <b>Obfuscation Complete!</b>\n🛡️ <i>Your code is now fully protected and unreadable.</i>\n━━━━━━━━━━━━━━━━━━━━━━\n⚡ <i>Powered by CatHaxor</i>`,
                parse_mode: 'HTML'
            });

            // কাজ শেষ, তাই সার্ভার থেকে ফাইলটি ডিলিট করে দেওয়া হলো
            fs.unlinkSync(tempFilePath);
            
            // ওয়েটিং মেসেজ ডিলিট
            bot.deleteMessage(chatId, waitMsg.message_id);

        } catch (error) {
            console.error("Encode Error:", error.message);
            bot.editMessageText("❌ <b>Failed to obfuscate the file!</b>\n<i>The file might be too large or contain syntax errors.</i>", { 
                chat_id: chatId, 
                message_id: waitMsg.message_id, 
                parse_mode: 'HTML' 
            });
        }
    });
};
