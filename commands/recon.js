const axios = require('axios');
const url = require('url');

module.exports = (bot) => {

    // ==========================================
    // WEBSITE RECON / INFO GATHERING
    // Command: /site [domain]
    // ==========================================
    bot.onText(/\/site (.+)/, async (msg, match) => {
        const chatId = msg.chat.id;
        let target = match[1].toLowerCase();

        // URL ক্লিন করা (http/https বাদ দেওয়া IP লুকআপের জন্য)
        let domain = target.replace(/^https?:\/\//, '').replace(/\/$/, '');
        
        // টার্গেট URL ঠিক করা (HTTP রিকোয়েস্টের জন্য)
        let requestUrl = target.startsWith('http') ? target : `http://${target}`;

        const loadingMsg = await bot.sendMessage(chatId, `🔍 **Scanning Target:** \`${domain}\`\nPlease wait...`, { parse_mode: "Markdown", reply_to_message_id: msg.message_id });

        try {
            const startTime = Date.now();

            // ১. IP এবং Geo Location বের করা
            const ipRes = await axios.get(`http://ip-api.com/json/${domain}?fields=status,message,country,countryCode,regionName,city,zip,lat,lon,timezone,isp,org,as,query`);
            const geoData = ipRes.data;

            if (geoData.status === 'fail') {
                return bot.editMessageText(`❌ **Target Not Found.**\nCould not resolve: ${domain}`, { chat_id: chatId, message_id: loadingMsg.message_id });
            }

            // ২. HTTP Headers এবং Server Info বের করা
            let headerInfo = {};
            let statusCode = "N/A";
            
            try {
                const headRes = await axios.head(requestUrl, { 
                    timeout: 5000,
                    validateStatus: () => true // সব স্ট্যাটাস কোড এক্সেপ্ট করবে
                });
                headerInfo = headRes.headers;
                statusCode = headRes.status;
            } catch (e) {
                statusCode = "Timeout/Error";
            }

            const endTime = Date.now();
            const latency = endTime - startTime;

            // ৩. রিপোর্ট তৈরি করা
            const message = `
🕵️‍♂️ **WEBSITE RECONNAISSANCE**
⚡ <i>Powered by Abdulla Tech 49</i>

🔗 **Target:** \`${domain}\`
⏱ **Latency:** ${latency}ms
📡 **Status:** ${statusCode}

🌍 **GEO-LOCATION INFO**
├ <b>IP:</b> <code>${geoData.query}</code>
├ <b>Location:</b> ${geoData.city}, ${geoData.country} (${geoData.countryCode})
├ <b>ISP:</b> ${geoData.isp}
└ <b>Timezone:</b> ${geoData.timezone}

⚙️ **SERVER & TECH**
├ <b>Server:</b> ${headerInfo['server'] || 'Hidden'}
├ <b>Powered By:</b> ${headerInfo['x-powered-by'] || 'Hidden'}
├ <b>Content Type:</b> ${headerInfo['content-type'] || 'N/A'}
└ <b>Connection:</b> ${headerInfo['connection'] || 'N/A'}

🔒 **SECURITY HEADERS**
├ <b>Strict-Transport:</b> ${headerInfo['strict-transport-security'] ? '✅ Yes' : '❌ No'}
├ <b>X-Frame-Options:</b> ${headerInfo['x-frame-options'] ? '✅ Yes' : '❌ No'}
└ <b>X-XSS-Protection:</b> ${headerInfo['x-xss-protection'] ? '✅ Yes' : '❌ No'}
            `;

            // রিপোর্ট পাঠানো
            await bot.editMessageText(message, {
                chat_id: chatId,
                message_id: loadingMsg.message_id,
                parse_mode: 'HTML',
                disable_web_page_preview: true
            });

        } catch (error) {
            console.error(error);
            bot.editMessageText("❌ **Scan Failed.**\nAn internal error occurred.", { chat_id: chatId, message_id: loadingMsg.message_id, parse_mode: 'Markdown' });
        }
    });
};
