const axios = require('axios');

module.exports = (bot) => {
    
    // কমান্ড: /igstalk <username> অথবা /ig <username> অথবা /instagram <username>
    bot.onText(/^\/(igstalk|ig|instagram)(?:\s+(.+))?/, async (msg, match) => {
        const chatId = msg.chat.id;
        const messageId = msg.message_id;
        const username = match[2];

        // যদি ইউজার কোনো ইউজারনেম না দেয়
        if (!username) {
            let text = `⚠️ <b>Missing Username!</b>\n`;
            text += `👉 <b>Usage:</b> <code>/igstalk &lt;username&gt;</code>\n`;
            text += `<i>Example: <code>/igstalk abdulla_trzz</code></i>`;
            
            return bot.sendMessage(chatId, text, {
                parse_mode: 'HTML',
                reply_to_message_id: messageId
            });
        }

        // নামের আগে '@' থাকলে রিমুভ করা
        const cleanUsername = username.replace('@', '').trim();

        const waitMsg = await bot.sendMessage(chatId, "🕵️‍♂️ <b>Stalking Instagram Target...</b>\n<i>Bypassing Meta servers, please wait...</i>", {
            parse_mode: 'HTML',
            reply_to_message_id: messageId
        });

        try {
            const apiUrl = `https://api.giftedtech.co.ke/api/stalk/igstalk?apikey=gifted&username=${encodeURIComponent(cleanUsername)}`;
            const response = await axios.get(apiUrl, { timeout: 90000 });

            // API রেসপন্স ভ্যালিডেশন
            if (!response.data || !response.data.success || !response.data.result) {
                throw new Error("Target not found or API is down.");
            }

            const data = response.data.result;

            // HTML এরর এড়াতে স্পেশাল ক্যারেক্টার ফিল্টার করা
            const safeName = (data.full_name || "Unknown").replace(/</g, '&lt;').replace(/>/g, '&gt;');
            const safeBio = (data.description || "No bio available").replace(/</g, '&lt;').replace(/>/g, '&gt;');
            
            // প্রাইভেট অ্যাকাউন্ট কিনা চেক করা
            const isPrivate = data.is_private ? "🔒 Yes (Private Account)" : "🔓 No (Public Account)";

            // সুন্দর ইনফরমেশন কার্ড তৈরি করা
            let captionText = `📸 <b>INSTAGRAM STALKER OS</b>\n`;
            captionText += `━━━━━━━━━━━━━━━━━━━━━━\n`;
            captionText += `👤 <b>Name:</b> ${safeName}\n`;
            captionText += `🔖 <b>Username:</b> @${data.username}\n`;
            captionText += `━━━━━━━━━━━━━━━━━━━━━━\n`;
            captionText += `📊 <b>Total Posts:</b> ${data.posts}\n`;
            captionText += `👥 <b>Followers:</b> ${data.followers}\n`;
            captionText += `🫂 <b>Following:</b> ${data.following}\n`;
            captionText += `━━━━━━━━━━━━━━━━━━━━━━\n`;
            captionText += `📝 <b>Bio:</b> \n<i>${safeBio}</i>\n`;
            captionText += `━━━━━━━━━━━━━━━━━━━━━━\n`;
            captionText += `🔐 <b>Privacy:</b> ${isPrivate}\n`;
            captionText += `━━━━━━━━━━━━━━━━━━━━━━\n`;
            captionText += `⚡ <i>Stalked by CatHaxor System</i>`;

            await bot.editMessageText("📤 <b>Data extracted! Fetching high-res avatar...</b>", {
                chat_id: chatId,
                message_id: waitMsg.message_id,
                parse_mode: "HTML"
            });

            // টার্গেটের প্রোফাইল পিকচারসহ ইনফো সেন্ড করা
            await bot.sendPhoto(chatId, data.avatar, {
                caption: captionText,
                parse_mode: 'HTML',
                reply_to_message_id: messageId,
                reply_markup: {
                    inline_keyboard: [[{ text: '👨‍💻 CATHAXOR DEV', url: 'https://t.me/cathaxor' }]]
                }
            });

            // সাকসেস হলে ওয়েটিং মেসেজটি ডিলিট করে দেওয়া
            await bot.deleteMessage(chatId, waitMsg.message_id).catch(() => {});

        } catch (error) {
            console.error("IG Stalk Error:", error.message);
            // এরর হলে ইউজারকে জানানো
            await bot.editMessageText("❌ <b>Stalking Failed!</b>\n<i>User not found, account is suspended, or API is busy.</i>", {
                chat_id: chatId,
                message_id: waitMsg.message_id,
                parse_mode: 'HTML'
            }).catch(() => {});
        }
    });
};
