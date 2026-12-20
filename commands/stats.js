const os = require('os');

// ==========================================
// HELPER FUNCTIONS
// ==========================================

// 1. Byte to MB/GB Converter
const formatBytes = (bytes) => {
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    if (bytes === 0) return '0 Byte';
    const i = parseInt(Math.floor(Math.log(bytes) / Math.log(1024)));
    return Math.round(bytes / Math.pow(1024, i), 2) + ' ' + sizes[i];
};

// 2. Time Formatter (Seconds -> Day/Hour/Min)
const formatUptime = (seconds) => {
    const d = Math.floor(seconds / (3600 * 24));
    const h = Math.floor(seconds % (3600 * 24) / 3600);
    const m = Math.floor(seconds % 3600 / 60);
    const s = Math.floor(seconds % 60);
    return `${d}d ${h}h ${m}m ${s}s`;
};

module.exports = (bot) => {

    // ⚡ QUICK PING COMMAND
    bot.onText(/^\/ping$/i, async (msg) => {
        const start = Date.now();
        const sent = await bot.sendMessage(msg.chat.id, '⚡ <i>Pinging...</i>', { parse_mode: 'HTML', reply_to_message_id: msg.message_id });
        const latency = Date.now() - start;
        await bot.editMessageText(
            `🏓 <b>Pong!</b>\n› <b>Latency:</b> <code>${latency}ms</code>\n› <b>Uptime:</b> <code>${formatUptime(process.uptime())}</code>`,
            { chat_id: msg.chat.id, message_id: sent.message_id, parse_mode: 'HTML' }
        ).catch(() => {});
    });

    // ==========================================
    // 📊 ADVANCED STATS COMMAND
    // ==========================================
    bot.onText(/^\/stats$/i, async (msg) => {
        const chatId = msg.chat.id;
        
        // পিং মাপার জন্য সময় শুরু
        const start = Date.now();
        
        // লোডিং মেসেজ (Cyberpunk Style)
        const loadingMsg = await bot.sendMessage(chatId, '⚙️ <b>Initializing System Scan...</b>', { parse_mode: 'HTML' });

        // System Info সংগ্রহ করা
        const cpuCores = os.cpus().length;
        const cpuModel = os.cpus()[0].model.trim();
        const totalMem = os.totalmem();
        const freeMem = os.freemem();
        const usedMem = totalMem - freeMem;
        
        // বট নিজে কতটুকু RAM ব্যবহার করছে
        const processMem = process.memoryUsage().rss; 
        
        const nodeVersion = process.version;
        const platform = os.type(); // e.g., Linux, Windows_NT
        const arch = os.arch();
        const botUptime = formatUptime(process.uptime());
        const serverUptime = formatUptime(os.uptime());

        // RAM Progress Bar তৈরি (Graphical)
        const percentage = Math.round((usedMem / totalMem) * 100);
        const filled = Math.round(percentage / 10);
        // প্রফেশনাল লুকের জন্য '▒' ব্যবহার করা হয়েছে
        const bar = '█'.repeat(filled) + '▒'.repeat(10 - filled);

        // Health Status ক্যালকুলেশন
        let health = "🟢 OPTIMAL";
        if (percentage > 85) health = "🔴 CRITICAL";
        else if (percentage > 70) health = "🟡 WARNING";

        // পিং ক্যালকুলেশন
        const end = Date.now();
        const ping = end - start;

        const botTitle = (bot.getSettings ? bot.getSettings().botName : 'SUPERBOTTG').toUpperCase();
        const message = `
🖥️ <b>[ ${botTitle} SYSTEM MONITOR ]</b> 🖥️
━━━━━━━━━━━━━━━━━━━━━━
⚙️ <b>HARDWARE METRICS</b>
├ 🧠 <b>CPU:</b> ${cpuCores} Cores
├ 🖨 <b>Model:</b> <code>${cpuModel}</code>
├ 💽 <b>RAM:</b> <code>[${bar}]</code> ${percentage}%
└ 💾 <b>Sys:</b> ${formatBytes(usedMem)} / ${formatBytes(totalMem)}

🤖 <b>BOT PERFORMANCE</b>
├ ⚡ <b>Ping:</b> <code>${ping}ms</code>
├ 🔋 <b>Process RAM:</b> ${formatBytes(processMem)}
├ ⏱️ <b>Bot Uptime:</b> ${botUptime}
└ ⏱️ <b>Sys Uptime:</b> ${serverUptime}

🌐 <b>ENVIRONMENT</b>
├ 🖥 <b>OS:</b> ${platform} (${arch})
└ 🛠 <b>Node:</b> ${nodeVersion}
━━━━━━━━━━━━━━━━━━━━━━
📊 <b>STATUS:</b> ${health}
`;

        // মেসেজ আপডেট করে রেজাল্ট দেখানো
        await bot.editMessageText(message, {
            chat_id: chatId,
            message_id: loadingMsg.message_id,
            parse_mode: 'HTML'
        });
    });
};
