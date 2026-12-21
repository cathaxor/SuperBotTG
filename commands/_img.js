const axios = require('axios');

// ব্যবহারকারীদের ছবির লিংক টেম্পোরারি সেভ রাখার জন্য
let userImages = {}; 

module.exports = (bot) => {
    
    // API Configuration
    const API_BASE = "http://65.109.80.126:20392/nayan/";

    // ==========================================
    // 1. COMMAND HANDLER: /img
    // ==========================================
    bot.onText(/^\/img(?:@[a-zA-Z0-9_]+)?$/i, async (msg) => {
        const chatId = msg.chat.id;
        const userId = msg.from.id;
        if (typeof bot.isVipOrAdmin === 'function' && !bot.isVipOrAdmin(userId)) {
            return bot.sendMessage(chatId, "⚠️ <b>Access Denied!</b>\nOnly VIP users can use this command.", { parse_mode: "HTML" });
        }
        
        if (!msg.reply_to_message || !msg.reply_to_message.photo) {
            return bot.sendMessage(chatId, "❌ এই কমান্ডটি কাজ করতে হলে আপনাকে একটি ছবির (Photo) রিপ্লাইয়ে <code>/img</code> লিখতে হবে।", { parse_mode: "HTML" });
        }

        try {
            const photoArray = msg.reply_to_message.photo;
            const fileId = photoArray[photoArray.length - 1].file_id; 
            const fileLink = await bot.getFileLink(fileId);

            // লিংক সেভ করা
            userImages[chatId] = fileLink;

            const options = {
                reply_to_message_id: msg.message_id,
                reply_markup: {
                    inline_keyboard: [
                        [{ text: "1️⃣ Upscale", callback_data: "img_upscale" }, { text: "2️⃣ Enhance", callback_data: "img_enhance" }],
                        [{ text: "3️⃣ Remove Text", callback_data: "img_rmtext" }, { text: "4️⃣ Remove Watermark", callback_data: "img_rmwtmk" }],
                        [{ text: "5️⃣ OCR (Get Text)", callback_data: "img_ocr" }, { text: "6️⃣ Remove BG", callback_data: "img_rmbg" }],
                        [{ text: "7️⃣ AI Generate (Prompt)", callback_data: "img_aigen" }]
                    ]
                }
            };

            bot.sendMessage(chatId, "📸 <b>Image Tools Menu</b>\nঅপশন সিলেক্ট করুন:", { parse_mode: "HTML", ...options });

        } catch (error) {
            console.error(error);
            bot.sendMessage(chatId, "❌ ছবির লিংক পেতে সমস্যা হয়েছে।");
        }
    });

    // ==========================================
    // 2. BUTTON HANDLER
    // ==========================================
    bot.on('callback_query', async (query) => {
        const data = query.data || '';
        if (!data.startsWith('img_') || !query.message) return;
        const chatId = query.message.chat.id;

        bot.answerCallbackQuery(query.id, { text: "Processing... Please wait ⏳" }).catch(() => {});

        const fileLink = userImages[chatId];
        if (!fileLink) {
            return bot.sendMessage(chatId, "❌ সেশন এক্সপায়ার হয়ে গেছে। আবার <code>/img</code> কমান্ড দিন।", { parse_mode: "HTML" });
        }

        try {
            // AI Generate Logic
            if (data === "img_aigen") {
                const promptMsg = await bot.sendMessage(chatId, "📝 আপনার AI প্রম্পটটি লিখুন (রিপ্লাইতে):", {
                    reply_markup: { force_reply: true }
                });
                
                bot.onReplyToMessage(chatId, promptMsg.message_id, async (replyMsg) => {
                    const prompt = replyMsg.text;
                    // FIX: ai-generate2 কে ডিফল্ট করা হয়েছে কারণ ai-generate ফেইল করছিল
                    const mainUrl = `${API_BASE}ai-generate2?url=${encodeURIComponent(fileLink)}&prompt=${encodeURIComponent(prompt)}`;
                    
                    bot.sendMessage(chatId, "✨ জেনারেট করা হচ্ছে... (সময় লাগতে পারে)");
                    await processAndSendImage(bot, chatId, mainUrl, "generated_image", "AI Generated Image", replyMsg.message_id);
                });
                return;
            }

            // Other Tools Logic
            let apiUrl = "";
            let jsonKey = "";
            let captionText = "";

            switch (data) {
                case "img_upscale":
                    apiUrl = `${API_BASE}upscale?url=${encodeURIComponent(fileLink)}`;
                    jsonKey = "upscaled";
                    captionText = "Upscaled Image";
                    break;
                case "img_enhance":
                    apiUrl = `${API_BASE}enhanced?url=${encodeURIComponent(fileLink)}`;
                    jsonKey = "enhanced_image";
                    captionText = "Enhanced Image";
                    break;
                case "img_rmtext":
                    apiUrl = `${API_BASE}rmtext?url=${encodeURIComponent(fileLink)}`;
                    jsonKey = "removed_text_image";
                    captionText = "Text Removed";
                    break;
                case "img_rmwtmk":
                    apiUrl = `${API_BASE}rmwtmk?url=${encodeURIComponent(fileLink)}`;
                    jsonKey = "watermark_removed_image";
                    captionText = "Watermark Removed";
                    break;
                case "img_rmbg":
                    apiUrl = `${API_BASE}rmbg?url=${encodeURIComponent(fileLink)}`;
                    jsonKey = "removed_background_image";
                    captionText = "Background Removed";
                    break;
                case "img_ocr":
                    apiUrl = `${API_BASE}ocr?url=${encodeURIComponent(fileLink)}`;
                    await processOCR(bot, chatId, apiUrl, query.message.message_id);
                    return; 
            }

            if (apiUrl) {
                await processAndSendImage(bot, chatId, apiUrl, jsonKey, captionText, query.message.message_id);
            }

        } catch (error) {
            console.error(error);
            bot.sendMessage(chatId, "❌ প্রসেসিং এ সমস্যা হয়েছে।");
        }
    });
};

// ==========================================
// HELPER FUNCTIONS (No Errors & No Warnings)
// ==========================================

async function processAndSendImage(bot, chatId, url, key, caption, replyId) {
    const config = { timeout: 180000, validateStatus: () => true }; 

    try {
        bot.sendChatAction(chatId, 'upload_photo');
        
        console.log(`Fetching API: ${url}`);
        let res = await axios.get(url, config);

        // Fallback Logic (Swapped order)
        if (res.status !== 200 || !res.data || !res.data[key]) {
            if (url.includes('ai-generate2')) {
                console.log("ℹ️ Standard API busy, trying legacy endpoint...");
                const fallbackUrl = url.replace('ai-generate2', 'ai-generate');
                res = await axios.get(fallbackUrl, config);
            }
        }

        if (res.data && res.data[key]) {
            const imageUrl = res.data[key];
            // console.log(`Downloading Image...`); // কনসোল ক্লিন রাখার জন্য কমেন্ট করা হলো

            // বাফার ডাউনলোড
            const imageResponse = await axios.get(imageUrl, {
                responseType: 'arraybuffer',
                timeout: 180000
            });

            const buffer = Buffer.from(imageResponse.data, 'binary');
            
            // FIX: Deprecation Warning সমাধান করতে 'fileOptions' যোগ করা হলো
            const fileOptions = {
                filename: 'image.jpg',
                contentType: 'image/jpeg'
            };

            await bot.sendPhoto(chatId, buffer, { 
                caption: `✔️ ${caption}`, 
                reply_to_message_id: replyId 
            }, fileOptions);

        } else {
            console.log("Failed JSON:", res.data);
            bot.sendMessage(chatId, "❌ API থেকে ছবি জেনারেট করা সম্ভব হয়নি।", { reply_to_message_id: replyId });
        }

    } catch (e) {
        console.error("Error:", e.message);
        bot.sendMessage(chatId, "❌ সার্ভার এরর।", { reply_to_message_id: replyId });
    }
}

async function processOCR(bot, chatId, url, replyId) {
    try {
        bot.sendChatAction(chatId, 'typing');
        const res = await axios.get(url, { timeout: 120000 });
        if (res.data && res.data.text) {
            const safeTxt = String(res.data.text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').slice(0, 3800);
            await bot.sendMessage(chatId, `📄 <b>Extracted Text:</b>\n\n<pre>${safeTxt}</pre>`, { parse_mode: "HTML", reply_to_message_id: replyId });
        } else {
            bot.sendMessage(chatId, "❌ টেক্সট পাওয়া যায়নি।", { reply_to_message_id: replyId });
        }
    } catch (e) {
        bot.sendMessage(chatId, "❌ OCR failed.", { reply_to_message_id: replyId });
    }
}
