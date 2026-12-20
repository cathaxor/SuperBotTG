const axios = require("axios");

module.exports = (bot) => {

bot.onText(/^\/tikdl (.+)/, async (msg, match) => {

const chatId = msg.chat.id;
const url = match[1];

const loading = await bot.sendMessage(
chatId,
"📥 Downloading TikTok Video...",
{ reply_to_message_id: msg.message_id }
);

try {

const api = `https://tiktok-dlx.vercel.app/api/snaptik?url=${encodeURIComponent(url)}`;

const res = await axios.get(api,{timeout:20000});
const data = res.data;

console.log("TikTok API:", data);

// video detect
let video =
data.no_watermark_hd ||
data.no_watermark ||
data.watermark;

if(!video){
throw new Error("Video link not found");
}

const title = data.title || "TikTok Video";
const author = data.author || "Unknown";

await bot.deleteMessage(chatId,loading.message_id);

await bot.sendVideo(chatId, video,{
caption:`🎬 ${title}\n👤 ${author}\n\n⚡ Powered by Abdulla Tech 49`,
reply_to_message_id: msg.message_id
});

}catch(err){

console.log("TikTok ERROR:", err.message);

bot.editMessageText(
"❌ Download Failed\nInvalid TikTok link or API error.",
{
chat_id:chatId,
message_id:loading.message_id
}
);

}

});

};