const axios = require('axios');
const config = require('../config');

module.exports = (bot) => {

    // ==========================================
    // 🖼️ COMMAND: /upload or /imgbb
    // ==========================================
    bot.onText(/^\/upload$|^\/imgbb$/, async (msg) => {
        const chatId = msg.chat.id;

        // চেক করা হচ্ছে ইউজার কোনো ছবিতে রিপ্লাই করেছে কি না
        let photo = msg.reply_to_message ? msg.reply_to_message.photo : null;
        let document = msg.reply_to_message ? msg.reply_to_message.document : null;

        // অথবা ইউজার ছবির ক্যাপশনে কমান্ড দিয়েছে কি না
        if (msg.photo) photo = msg.photo;
        if (msg.document && msg.document.mime_type && msg.document.mime_type.startsWith('image/')) document = msg.document;

        if (!photo && !document) {
            let usageMsg = `⚠️ <b>Usage Error!</b>\n`;
            usageMsg += `━━━━━━━━━━━━━━━━━━━━━━\n`;
            usageMsg += `Please reply to an image with <code>/upload</code> or send an image with the caption <code>/upload</code>.`;
            return bot.sendMessage(chatId, usageMsg, { parse_mode: 'HTML' });
        }

        const waitMsg = await bot.sendMessage(chatId, "⏳ <i>Uploading image to ImgBB cloud... Please wait.</i>", { parse_mode: 'HTML' });

        try {
            // ছবির হাই-রেজুলেশন ফাইল আইডি বের করা
            let fileId = photo ? photo[photo.length - 1].file_id : document.file_id;
            
            // টেলিগ্রাম থেকে ছবির লিংক নেওয়া
            const fileLink = await bot.getFileLink(fileId);

            // ছবিটাকে বাফার হিসেবে ডাউনলোড করে Base64 এ কনভার্ট করা
            const imageResponse = await axios.get(fileLink, { responseType: 'arraybuffer', timeout: 120000 });
            const base64Image = Buffer.from(imageResponse.data, 'binary').toString('base64');

            // 🔑 ImgBB API Key (Loaded from .env)
            const apiKey = config.imgbb.apiKey;

            // ImgBB সার্ভারে POST রিকোয়েস্ট পাঠানো
            const formData = new URLSearchParams();
            formData.append('key', apiKey);
            formData.append('image', base64Image);

            const uploadRes = await axios.post('https://api.imgbb.com/1/upload', formData, {
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                timeout: 120000
            });

            if (!uploadRes.data.success) {
                throw new Error("API returned failed status");
            }

            const data = uploadRes.data.data;

            // HTML এর < এবং > গুলোকে টেলিগ্রামের জন্য সেফ করা হচ্ছে
            const htmlCode = `&lt;a href="${data.url_viewer}"&gt;&lt;img src="${data.url}" alt="${data.title || 'image'}" border="0"&gt;&lt;/a&gt;`;
            const bbCode = `[url=${data.url_viewer}][img]${data.url}[/img][/url]`;

            // সুন্দর করে মেসেজ সাজানো
            let resultMsg = `✅ <b>IMAGE UPLOADED SUCCESSFULLY!</b>\n`;
            resultMsg += `━━━━━━━━━━━━━━━━━━━━━━\n`;
            resultMsg += `🔗 <b>Direct Link:</b>\n<code>${data.url}</code>\n\n`;
            resultMsg += `🌐 <b>HTML Code:</b>\n<code>${htmlCode}</code>\n\n`;
            resultMsg += `📝 <b>BBCode:</b>\n<code>${bbCode}</code>\n\n`;
            resultMsg += `🗑️ <b>Delete Link:</b>\n<code>${data.delete_url}</code>\n`;
            resultMsg += `━━━━━━━━━━━━━━━━━━━━━━\n`;
            resultMsg += `⚡ <i>Powered by CatHaxor Cloud</i>`;

            bot.editMessageText(resultMsg, { 
                chat_id: chatId, 
                message_id: waitMsg.message_id, 
                parse_mode: 'HTML',
                disable_web_page_preview: true
            }).catch(() => {});

        } catch (error) {
            console.error("[ImgBB Error]:", error.message);
            bot.editMessageText(`❌ <b>Error:</b> Could not upload the image. Make sure the file is a valid image.`, { 
                chat_id: chatId, 
                message_id: waitMsg.message_id, 
                parse_mode: 'HTML' 
            }).catch(() => {});
        }
    });
};
