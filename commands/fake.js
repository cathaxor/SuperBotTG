const axios = require('axios');

module.exports = (bot) => {
    // কমান্ড: /fake <country_code> (যেমন: /fake us)
    bot.onText(/\/fake\s*(.*)/, async (msg, match) => {
        const chatId = msg.chat.id;
        let query = match[1].trim();

        // যদি ইউজার কোনো দেশের কোড না দেয়, তাহলে ডিফল্ট 'us' ধরে নিবে
        if (!query) {
            query = "us"; 
        }

        // ওয়েটিং মেসেজ
        const waitMsg = await bot.sendMessage(chatId, `⏳ <b>Generating Fake Identity for:</b> <code>${query.toUpperCase()}</code>...`, { parse_mode: 'HTML' });

        try {
            // API কল
            const apiUrl = `https://fake-xyz.vercel.app/api/address?q=${query}`;
            const res = await axios.get(apiUrl);
            
            // ডাটা চেক (ভুল কান্ট্রি কোড দিলে API ফাঁকা অ্যারে দিতে পারে)
            if (!res.data || res.data.length === 0) {
                return bot.editMessageText("❌ <b>No data found!</b>\n<i>Try using a valid 2-letter country code like: us, uk, ca, au, bd etc.</i>", { 
                    chat_id: chatId, 
                    message_id: waitMsg.message_id, 
                    parse_mode: 'HTML' 
                });
            }

            const data = res.data[0];

            // সুন্দর করে মেসেজ সাজানো
            const captionText = `
🕵️‍♂️ <b>FAKE IDENTITY GENERATOR</b> 🕵️‍♂️
━━━━━━━━━━━━━━━━━━━━
👤 <b>Name:</b> <code>${data["Full Name"]}</code>
⚥ <b>Gender:</b> ${data["Gender"]}
🎂 <b>Birthday:</b> <code>${data["Birthday"]}</code>

📍 <b>[ ADDRESS DETAILS ]</b>
🏠 <b>Street:</b> <code>${data["Address"]}</code>
🏙️ <b>City:</b> ${data["City"]}
🗺️ <b>State:</b> ${data["State"]}
📮 <b>Zip Code:</b> <code>${data["Zip"]}</code>
🌍 <b>Country:</b> ${data["Country"]} ${data["Flag Emoji"]}

📞 <b>[ CONTACT & INFO ]</b>
📱 <b>Phone:</b> <code>${data["Phone Number"]}</code>
💵 <b>Currency:</b> ${data["Currency"]}
⏰ <b>Time Zone:</b> ${data["Time Zone"]}
━━━━━━━━━━━━━━━━━━━━
⚡ <i>Powered by Abdulla Tech 49</i>`;

            // ওয়েটিং মেসেজ ডিলিট করে দেশের পতাকাসহ পুরো ডাটা পাঠানো
            await bot.deleteMessage(chatId, waitMsg.message_id);
            await bot.sendPhoto(chatId, data["Country Flag"], {
                caption: captionText,
                parse_mode: 'HTML'
            });

        } catch (error) {
            console.error(error);
            // ওয়েটিং মেসেজ এডিট করে এরর দেখানো
            bot.editMessageText("❌ <b>Error fetching identity. API might be down!</b>", { 
                chat_id: chatId, 
                message_id: waitMsg.message_id, 
                parse_mode: 'HTML' 
            });
        }
    });
};
