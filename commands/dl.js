const axios = require("axios");

module.exports = (bot) => {

bot.onText(/\/dl (.+)/, async (msg, match) => {

const chatId = msg.chat.id;
const url = match[1];

const loading = await bot.sendMessage(
chatId,
"📥 <b>Downloading Video...</b>\nPlease wait...",
{
parse_mode:"HTML",
reply_to_message_id:msg.message_id
});

try{

const api = `https://insta-dlx.vercel.app/api/snapdownloader?url=${encodeURIComponent(url)}`;

const res = await axios.get(api,{timeout:20000});

const data = res.data;

console.log("DL:",data);

const video =
data.video ||
data.url ||
data.download ||
data.link;

const title = data.title || "Downloaded Video";

if(!video){
throw new Error("Video link not found");
}

// delete loading
await bot.deleteMessage(chatId,loading.message_id);

// send video directly
await bot.sendVideo(chatId, video,{
caption:`🎬 <b>${title}</b>\n\n⚡ Powered by Abdulla Tech 49`,
parse_mode:"HTML",
reply_to_message_id:msg.message_id
});

}catch(err){

console.log("Download Error:",err.message);

bot.editMessageText(
"❌ <b>Download Failed</b>\nServer busy or invalid link.",
{
chat_id:chatId,
message_id:loading.message_id,
parse_mode:"HTML"
});

}

});

};