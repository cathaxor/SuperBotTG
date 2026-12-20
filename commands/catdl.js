const axios = require('axios');
const { alldown } = require('nayan-media-downloaders');

module.exports = (bot) => {
    bot.on('message', async (msg) => {
        const settings = typeof bot.getSettings === 'function' ? bot.getSettings() : { autoDownloader: true };
        if (settings.autoDownloader === false) return;

        const chatId = msg.chat.id;
        const text = msg.text;
        const messageId = msg.message_id;

        // মেসেজ টেক্সট না থাকলে বা অন্য বট মেসেজ দিলে ইগনোর করবে
        if (!text || msg.from.is_bot) return;

        // অন্য কোনো কমান্ড হলে ইগনোর করবে
        if (text.startsWith('/') && !text.startsWith('/catdl')) return;

        // লিংক ফিল্টার করা
        const urlRegex = /(https?:\/\/[^\s]+)/g;
        const urls = text.match(urlRegex);
        if (!urls) return;

        // YouTube disabled here — handled exclusively by commands/yt.js (@distube/ytdl-core)
        const supportedLinks = ["facebook.com", "fb.watch", "fb.gg", "instagram.com", "tiktok.com", "reels"];
        let linkToDownload = urls.find(url => supportedLinks.some(domain => url.includes(domain)));
        
        if (!linkToDownload) return;

        // 🛠️ FIX 1: লিংক ক্লিন করা (বিশেষ করে Instagram এর জন্য)
        // লিংকের শেষে ?stkn= বা অন্য হাবিজাবি থাকলে সেটা API-কে হ্যাং করে দেয়।
        if (linkToDownload.includes("instagram.com")) {
            linkToDownload = linkToDownload.split("?")[0]; 
        }

        const waitMsg = await bot.sendMessage(chatId, "👀 <b>Media Link Detected!</b>\n⏳ <i>Extracting video, please wait...</i>", {
            parse_mode: 'HTML',
            reply_to_message_id: messageId
        });

        try {
            // 🛠️ FIX 2: টাইমআউট ১৫ সেকেন্ড থেকে বাড়িয়ে ৪৫ সেকেন্ড করা হলো (45000 ms)
            const fetchPromise = alldown(linkToDownload);
            const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("API_TIMEOUT")), 45000));
            
            // যেটা আগে হবে (ডাটা আসবে অথবা ৪৫ সেকেন্ড পার হবে)
            const res = await Promise.race([fetchPromise, timeoutPromise]);

            const videoUrl = res?.data?.high || res?.data?.video || res?.data?.url || res?.data?.hd || res?.data?.sd;
            
            if (!videoUrl) throw new Error("API_EXTRACT_FAILED");

            const safeTitle = (res?.data?.title || "CatHaxor Auto Downloader").replace(/</g, '&lt;').replace(/>/g, '&gt;');
            
            let captionText = `🎬 <b>Title:</b> ${safeTitle}\n━━━━━━━━━━━━━━━━━━━━━━\n⚡ <i>Auto-Downloaded by CatHaxor</i>`;

            await bot.editMessageText("📥 <b>Downloading video...</b>\n<i>Uploading to Telegram...</i>", {
                chat_id: chatId,
                message_id: waitMsg.message_id,
                parse_mode: "HTML"
            });

            try {
                // ১. সরাসরি টেলিগ্রাম ক্লাউড দিয়ে ফাস্ট আপলোডের ট্রাই
                await bot.sendVideo(chatId, videoUrl, {
                    caption: captionText,
                    parse_mode: 'HTML',
                    reply_to_message_id: messageId
                });
            } catch (tgError) {
                // ২. ক্লাউড ফেইল করলে Stream মেথড (Buffer এর চেয়ে নিরাপদ)
                const vidResponse = await axios.get(videoUrl, { 
                    responseType: 'stream',
                    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
                });
                
                await bot.sendVideo(chatId, vidResponse.data, {
                    caption: captionText,
                    parse_mode: 'HTML',
                    reply_to_message_id: messageId
                });
            }

            // সাকসেস হলে ওয়েটিং মেসেজটি ডিলিট করে দেওয়া
            await bot.deleteMessage(chatId, waitMsg.message_id).catch(() => {});

        } catch (err) {
            console.error("Auto DL Error:", err.message);
            
            let errorMsg = "❌ <b>Auto Download Failed!</b>\n";
            if (err.message === "API_TIMEOUT") {
                errorMsg += "<i>Download server took too long to respond (Timed out after 45s).</i>";
            } else if (err.message === "API_EXTRACT_FAILED") {
                errorMsg += "<i>Could not find a downloadable video in this link. The API might be down.</i>";
            } else {
                errorMsg += "<i>The link might be private, broken, or unsupported.</i>";
            }

            await bot.editMessageText(errorMsg, {
                chat_id: chatId,
                message_id: waitMsg.message_id,
                parse_mode: "HTML"
            }).catch(() => {});
        }
    });
};