const axios = require("axios");

module.exports = (bot) => {

bot.onText(/^\/spo (.+)/, async (msg, match) => {

const chatId = msg.chat.id;
const url = match[1];

const loading = await bot.sendMessage(
chatId,
"🎵 Downloading Spotify Track...",
{ reply_to_message_id: msg.message_id }
);

try {

const api = `https://spoti-dlx.vercel.app/api/spotmate?url=${encodeURIComponent(url)}`;

const res = await axios.get(api,{timeout:20000});

const data = res.data;

console.log("Spotify API:",data);

if(data.status !== "success"){
throw new Error("Spotify API failed");
}

const title = data.title;
const artist = data.artist;
const album = data.album;
const thumb = data.thumbnail;
const audio = data.download_link;

await bot.deleteMessage(chatId,loading.message_id);

// send audio
await bot.sendAudio(chatId,audio,{
caption:`🎵 ${title}\n👤 ${artist}\n💿 ${album}\n\n⚡ Powered by Abdulla Tech 49`,
reply_to_message_id: msg.message_id
});

}catch(err){

console.log("Spotify ERROR:",err.message);

bot.editMessageText(
"❌ Spotify Download Failed",
{
chat_id:chatId,
message_id:loading.message_id
}
);

}

});

};