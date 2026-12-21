const config = require('../config'); // Config ফাইল থেকে Owner ID নিবে

module.exports = (bot) => {
    // কমান্ড: /restart বা /reboot
    bot.onText(/^\/(restart|reboot)(?:@[a-zA-Z0-9_]+)?$/i, async (msg) => {
        const chatId = msg.chat.id;
        const userId = msg.from.id;

        // 🔒 PERMISSION CHECK (শুধুমাত্র Owner এর জন্য)
        const isOwner = typeof bot.isOwner === 'function' ? bot.isOwner(userId) : Number(userId) === Number(config.ownerId);
        if (!isOwner) {
            return bot.sendMessage(chatId, "❌ <b>Access Denied!</b>\n<i>Only the Bot Owner can use this command.</i>", { parse_mode: 'HTML' });
        }

        try {
            // ওয়েটিং মেসেজ
            await bot.sendMessage(chatId, "🔄 <b>System Rebooting...</b>\n<i>Please wait 3-5 seconds. The bot will be back online shortly!</i>", { parse_mode: 'HTML' });

            // কনসোলে লগ দেখানো
            console.log("\n⚠️ [ SYSTEM ] Reboot initiated by Owner...");

            // ১ সেকেন্ড পর প্রসেস কিল করবে (যাতে মেসেজটি সেন্ড হওয়ার সময় পায়)
            setTimeout(() => {
                process.exit(1); // এটি স্ক্রিপ্ট বন্ধ করবে, এবং PufferPanel/PM2 অটোমেটিক রিস্টার্ট করবে
            }, 1000);

        } catch (error) {
            console.error("Restart Error:", error);
            bot.sendMessage(chatId, "❌ <b>Failed to initiate restart.</b>", { parse_mode: 'HTML' });
        }
    });
};
