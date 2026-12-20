const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const config = require('../config');

module.exports = (bot) => {

    bot.onText(/^\/run\s+(\w+)\s+([\s\S]+)/, async (msg, match) => {
        const chatId = msg.chat.id;
        const userId = msg.from.id;
        const lang = match[1].toLowerCase();
        const code = match[2];

        // 🛡️ SECURITY CHECK: Owner ONLY (Direct server code execution)
        const isOwner = typeof bot.isOwner === 'function'
            ? bot.isOwner(userId)
            : Number(userId) === Number(config.ownerId);

        if (!isOwner) {
            return bot.sendMessage(chatId, "⛔ <b>Access Denied:</b> This command executes code directly on the server core. Bot Owner only!", { parse_mode: 'HTML' });
        }

        const loadingMsg = await bot.sendMessage(chatId, `⏳ <b>Executing <code>${lang}</code> on Local Server...</b>`, { parse_mode: 'HTML', reply_to_message_id: msg.message_id });

        // টেম্পোরারি ফোল্ডার তৈরি (যদি না থাকে)
        const tempDir = path.join(__dirname, '../temp');
        if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir);

        // ফাইলের নাম ও এক্সটেনশন সেট করা
        const fileName = `script_${Date.now()}`;
        let filePath = '';
        let executeCommand = '';

        if (lang === 'js' || lang === 'javascript' || lang === 'node') {
            filePath = path.join(tempDir, `${fileName}.js`);
            fs.writeFileSync(filePath, code);
            executeCommand = `node "${filePath}"`;
        } 
        else if (lang === 'php') {
            filePath = path.join(tempDir, `${fileName}.php`);
            fs.writeFileSync(filePath, code);
            executeCommand = `php "${filePath}"`;
        } 
        else if (lang === 'py' || lang === 'python') {
            filePath = path.join(tempDir, `${fileName}.py`);
            fs.writeFileSync(filePath, code);
            const pyBin = process.platform === 'win32' ? 'python' : 'python3';
            executeCommand = `${pyBin} "${filePath}"`;
        } 
        else {
            return bot.editMessageText(`❌ <b>Unsupported Language!</b>\n<i>Supported on this node: js, php, py</i>`, { chat_id: chatId, message_id: loadingMsg.message_id, parse_mode: 'HTML' });
        }

        // ⚡ কোড লোকালি রান করা (ম্যাক্সিমাম ৫ সেকেন্ড টাইমআউট দেওয়া হয়েছে লুপ থেকে বাঁচতে)
        exec(executeCommand, { timeout: 5000 }, (error, stdout, stderr) => {
            
            // কাজ শেষ হলে সার্ভার থেকে ফাইল মুছে ফেলা
            if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

            let output = stdout || stderr || "No output returned. (Execution Successful)";
            if (error && !stderr) {
                if (error.killed) output = "❌ Execution Timeout! (Code took more than 5 seconds)";
                else output = error.message;
            }

            if (output.length > 3900) {
                output = output.substring(0, 3900) + "\n\n... [Output Truncated]";
            }

            output = output.replace(/</g, '&lt;').replace(/>/g, '&gt;');

            const resultMsg = `💻 <b>Language:</b> <code>${lang.toUpperCase()}</code> (Local Execution)\n━━━━━━━━━━━━━━━━━━━━━━\n<b>Output:</b>\n<pre>${output}</pre>\n━━━━━━━━━━━━━━━━━━━━━━\n⚡ <i>CatHaxor Server Console</i>`;

            bot.editMessageText(resultMsg, { chat_id: chatId, message_id: loadingMsg.message_id, parse_mode: 'HTML' });
        });
    });
};
