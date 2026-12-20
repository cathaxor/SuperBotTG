const axios = require('axios');

module.exports = (bot) => {
    
    // কমান্ড: /ttstalk <username> অথবা /tiktok <username>
    bot.onText(/^\/(ttstalk|tiktok)(?:\s+(.+))?/, async (msg, match) => {
        const chatId = msg.chat.id;
        const messageId = msg.message_id;
        const username = match[2];

        // যদি ইউজার কোনো ইউজারনেম না দেয়
        if (!username) {
            let text = `⚠️ <b>Missing Username!</b>\n`;
            text += `👉 <b>Usage:</b> <code>/ttstalk &lt;username&gt;</code>\n`;
            text += `<i>Example: <code>/ttstalk abdulla_trz</code></i>`;
            
            return bot.sendMessage(chatId, text, {
                parse_mode: 'HTML',
                reply_to_message_id: messageId
            });
        }

        // যদি ইউজার ভুলে নামের আগে '@' দিয়ে দেয়, সেটা রিমুভ করা
        const cleanUsername = username.replace('@', '').trim();

        const waitMsg = await bot.sendMessage(chatId, "🕵️‍♂️ <b>Stalking Target...</b>\n<i>Extracting TikTok database, please wait...</i>", {
            parse_mode: 'HTML',
            reply_to_message_id: messageId
        });

        try {
            const apiUrl = `https://api.giftedtech.co.ke/api/stalk/tiktokstalk?apikey=gifted&username=${encodeURIComponent(cleanUsername)}`;
            const response = await axios.get(apiUrl, { timeout: 90000 });

            // API রেসপন্স ভ্যালিডেশন
            if (!response.data || !response.data.success || !response.data.result) {
                throw new Error("Target not found or API is down.");
            }

            const data = response.data.result;

            // HTML এরর এড়াতে স্পেশাল ক্যারেক্টার ফিল্টার করা
            const safeName = (data.name || "Unknown").replace(/</g, '&lt;').replace(/>/g, '&gt;');
            const safeBio = (data.bio || "No bio").replace(/</g, '&lt;').replace(/>/g, '&gt;');
            
            // ডাটা ফরম্যাটিং
            const isVerified = data.verified ? "✅ Yes" : "❌ No";
            const isPrivate = data.private ? "🔒 Yes" : "🔓 No";
            const website = data.website?.link ? data.website.link : "None";

            // সুন্দর ইনফরমেশন কার্ড তৈরি করা
            let captionText = `🎯 <b>TIKTOK STALKER OS</b>\n`;
            captionText += `━━━━━━━━━━━━━━━━━━━━━━\n`;
            captionText += `👤 <b>Name:</b> ${safeName}\n`;
            captionText += `🔖 <b>Username:</b> @${data.username}\n`;
            captionText += `🆔 <b>UID:</b> <code>${data.id}</code>\n`;
            captionText += `━━━━━━━━━━━━━━━━━━━━━━\n`;
            captionText += `👥 <b>Followers:</b> ${data.followers.toLocaleString()}\n`;
            captionText += `🫂 <b>Following:</b> ${data.following.toLocaleString()}\n`;
            captionText += `❤️ <b>Total Likes:</b> ${data.likes.toLocaleString()}\n`;
            captionText += `━━━━━━━━━━━━━━━━━━━━━━\n`;
            captionText += `📝 <b>Bio:</b> \n<i>${safeBio}</i>\n`;
            captionText += `━━━━━━━━━━━━━━━━━━━━━━\n`;
            captionText += `🌐 <b>Website:</b> ${website}\n`;
            captionText += `✔️ <b>Verified:</b> ${isVerified}\n`;
            captionText += `🔐 <b>Private Acc:</b> ${isPrivate}\n`;
            captionText += `━━━━━━━━━━━━━━━━━━━━━━\n`;
            captionText += `⚡ <i>Stalked by CatHaxor System</i>`;

            await bot.editMessageText("📤 <b>Data extracted! Uploading profile avatar...</b>", {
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
            console.error("TikTok Stalk Error:", error.message);
            // এরর হলে ইউজারকে জানানো
            await bot.editMessageText("❌ <b>Stalking Failed!</b>\n<i>User not found, account is banned, or API is busy.</i>", {
                chat_id: chatId,
                message_id: waitMsg.message_id,
                parse_mode: 'HTML'
            }).catch(() => {});
        }
    });
};
