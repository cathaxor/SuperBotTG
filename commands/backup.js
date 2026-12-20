const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');
const config = require('../config');

module.exports = (bot) => {

    // ==========================================
    // 🛡️ COMMAND: /backup (Owner Only)
    // ==========================================
    bot.onText(/^\/backup$/, async (msg) => {
        const chatId = msg.chat.id;
        const userId = msg.from.id;
        const OWNER_ID = Number(config.ownerId);

        // 👮 Security Check
        if (userId !== OWNER_ID) {
            return bot.sendMessage(chatId, "⛔ <b>Access Denied!</b> This high-clearance command is reserved for the Owner only.", { parse_mode: 'HTML' });
        }

        const waitMsg = await bot.sendMessage(chatId, "🗄️ <b>Initializing Full System Backup...</b>\n<i>Compressing files (excluding node_modules)...</i>", { parse_mode: 'HTML' });

        try {
            const zip = new AdmZip();
            const rootDir = path.join(__dirname, '../'); // বটের মেইন ডিরেক্টরি
            const backupFileName = `CatHaxor_Backup_${new Date().getTime()}.zip`;
            const backupPath = path.join(__dirname, `../${backupFileName}`);

            // 📂 ফাইলগুলো ফিল্টার করে জিপে অ্যাড করা
            const files = fs.readdirSync(rootDir);

            files.forEach(file => {
                const filePath = path.join(rootDir, file);
                const stats = fs.statSync(filePath);

                // 🚫 বাদ দেওয়ার লিস্ট: node_modules, .git, .env, data (user/sub-bot encrypted data), temp, এবং জিপ ফাইল
                if (
                    file === 'node_modules' ||
                    file === '.git' ||
                    file === '.npm' ||
                    file === '.env' ||
                    file === '.env.local' ||
                    file === 'data' ||
                    file === 'SuperBotTG-Public' ||
                    file === 'temp' ||
                    file === backupFileName ||
                    file.endsWith('.zip')
                ) {
                    return;
                }

                if (stats.isDirectory()) {
                    zip.addLocalFolder(filePath, file);
                } else {
                    zip.addLocalFile(filePath);
                }
            });

            // 💾 জিপ ফাইলটি সার্ভারে সাময়িকভাবে সেভ করা
            zip.writeZip(backupPath);

            await bot.editMessageText("📤 <b>Backup Complete!</b>\n<i>Uploading to secure Telegram cloud...</i>", { chat_id: chatId, message_id: waitMsg.message_id, parse_mode: 'HTML' });

            // 📤 টেলিগ্রামে ডকুমেন্ট হিসেবে পাঠানো
            await bot.sendDocument(chatId, backupPath, {
                caption: `✅ <b>SYSTEM BACKUP SUCCESSFUL</b>\n━━━━━━━━━━━━━━━━━━━━━━\n📅 <b>Date:</b> <code>${new Date().toLocaleString()}</code>\n🛡️ <b>Scope:</b> Full Source (Excl. node_modules)\n━━━━━━━━━━━━━━━━━━━━━━\n⚡ <i>CatHaxor Security Core</i>`,
                parse_mode: 'HTML'
            });

            // 🧹 কাজ শেষে সার্ভার থেকে জিপ ফাইলটি ডিলিট করে দেওয়া (স্পেস বাঁচানোর জন্য)
            fs.unlinkSync(backupPath);
            await bot.deleteMessage(chatId, waitMsg.message_id).catch(() => {});

        } catch (error) {
            console.error("Backup Error:", error.message);
            bot.editMessageText(`❌ <b>Backup Failed!</b>\n<code>${error.message}</code>`, { chat_id: chatId, message_id: waitMsg.message_id, parse_mode: 'HTML' });
        }
    });
};
