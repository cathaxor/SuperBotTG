const axios = require('axios');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('../config');

module.exports = (bot) => {
    
    // ==========================================
    // 🗣️ COMMAND: /text2voice [lang]
    // ==========================================
    bot.onText(/^\/(?:text2voice|txt2voice|ttsfile)(?:\s+(\w+))?/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const lang = (match[1] || 'bn').toLowerCase(); 
        const reply = msg.reply_to_message;

        if (!reply || !reply.document) {
            return bot.sendMessage(chatId, `⚠️ <b>Usage:</b> Reply to a <code>.txt</code> file with <code>/text2voice bn</code>`, { parse_mode: 'HTML' });
        }

        const fileName = reply.document.file_name;
        if (!fileName.endsWith('.txt')) {
            return bot.sendMessage(chatId, "❌ <b>Format Error:</b> Only <code>.txt</code> files are supported!", { parse_mode: 'HTML' });
        }

        const waitMsg = await bot.sendMessage(chatId, "⏳ <i>Processing text & connecting to Custom TTS Engine...</i>", { parse_mode: 'HTML' });

        try {
            // 🛠️ ফাইল রিড করা
            const fileLink = await bot.getFileLink(reply.document.file_id);
            const response = await axios.get(fileLink, { responseType: 'arraybuffer', timeout: 120000 });
            let textData = Buffer.from(response.data).toString('utf-8');

            if (!textData.trim()) {
                return bot.editMessageText("❌ <b>Error:</b> Empty file.", { chat_id: chatId, message_id: waitMsg.message_id, parse_mode: 'HTML' });
            }

            // গুগল লিমিট বাইপাস করার জন্য ৩০০০ ক্যারেক্টার
            const SAFE_LIMIT = 3000; 
            if (textData.length > SAFE_LIMIT) {
                textData = textData.substring(0, SAFE_LIMIT);
            }

            // টেক্সট ক্লিন করা
            textData = textData.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();

            // 🧠 Custom Chunking Logic (টেক্সট ছোট ছোট টুকরো করা)
            const words = textData.split(' ');
            let chunks = [];
            let currentChunk = '';

            for (let word of words) {
                // গুগলের সেফ লিমিট হলো ২০০ ক্যারেক্টার, আমরা ১৫০ করে পাঠাবো
                if (currentChunk.length + word.length > 150) {
                    chunks.push(currentChunk.trim());
                    currentChunk = word + ' ';
                } else {
                    currentChunk += word + ' ';
                }
            }
            if (currentChunk.trim()) chunks.push(currentChunk.trim());

            bot.editMessageText(`🎙️ <i>Downloading ${chunks.length} audio chunks... Please wait.</i>`, { chat_id: chatId, message_id: waitMsg.message_id, parse_mode: 'HTML' });

            let audioBuffers = [];
            
            // 🌐 Direct Google Server Bypass
            for (let i = 0; i < chunks.length; i++) {
                const chunk = chunks[i];
                const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=${lang}&client=tw-ob&q=${encodeURIComponent(chunk)}`;

                try {
                    const audioRes = await axios.get(url, { responseType: 'arraybuffer', timeout: 90000 });
                    audioBuffers.push(Buffer.from(audioRes.data));
                    
                    // সার্ভার যেন ব্লক না মারে, তাই প্রতি রিকোয়েস্টের পর ৩০০ms গ্যাপ
                    await new Promise(r => setTimeout(r, 300));
                } catch (err) {
                    console.error(`Chunk ${i} failed:`, err.message);
                }
            }

            if (audioBuffers.length === 0) {
                throw new Error("Failed to fetch audio from Google Servers.");
            }

            bot.editMessageText("🛠️ <i>Merging chunks into a single MP3...</i>", { chat_id: chatId, message_id: waitMsg.message_id, parse_mode: 'HTML' });

            // 🎶 সবগুলো অডিও বাফার একসাথে জোড়া লাগানো (Native Merge)
            const finalBuffer = Buffer.concat(audioBuffers);
            
            const tempFileName = `tts_${crypto.randomBytes(4).toString('hex')}.mp3`;
            const tempFilePath = path.join(__dirname, '../', tempFileName);

            // ফাইনাল অডিও সেভ করা
            fs.writeFileSync(tempFilePath, finalBuffer);

            await bot.sendAudio(chatId, tempFilePath, {
                caption: `🎧 <b>Voice Generated Successfully!</b>\n🗣️ <b>Language:</b> <code>${lang.toUpperCase()}</code>\n━━━━━━━━━━━━━━━━━━━━━━\n⚡ <i>Powered by CatHaxor Custom Engine</i>`,
                parse_mode: 'HTML',
                title: fileName.replace('.txt', ''),
                performer: "CatHaxor TTS"
            });

            // ফাইল ক্লিনআপ
            fs.unlinkSync(tempFilePath);
            bot.deleteMessage(chatId, waitMsg.message_id).catch(()=>{});

        } catch (error) {
            console.error("Custom TTS Error:", error);
            const errorText = error.message || String(error);
            bot.editMessageText(`❌ <b>System Error:</b> <code>${errorText}</code>`, { chat_id: chatId, message_id: waitMsg.message_id, parse_mode: 'HTML' });
        }
    });
};
