const axios = require("axios");

module.exports = (bot) => {

bot.onText(/^\/fbdl (.+)/, async (msg, match) => {

const chatId = msg.chat.id;
const url = match[1];

const loading = await bot.sendMessage(
chatId,
"📥 Downloading Facebook Video...",
{ reply_to_message_id: msg.message_id }
);

try {

const api = `https://fb-dlx.vercel.app/api/fbvideodl?url=${encodeURIComponent(url)}`;

const res = await axios.get(api,{timeout:20000});

const data = res.data;

console.log("FB API:",data);

if(!data.success){
throw new Error("API failed");
}

const formats = data.data.formats;

let video = null;

// find video format
for(const f of formats){
if(f.video_ext === "mp4"){
video = f.url;
}
}

if(!video){
throw new Error("Video not found");
}

await bot.deleteMessage(chatId,loading.message_id);

await bot.sendVideo(chatId,video,{
caption:`🎬 ${data.data.title}\n\n⚡ Powered by Abdulla Tech 49`,
reply_to_message_id: msg.message_id
});

}catch(err){

console.log("FB ERROR:",err.message);

bot.editMessageText(
"❌ Download Failed\nVideo not found.",
{
chat_id:chatId,
message_id:loading.message_id
}
);

}

});

};
