const crypto = require('crypto');
const axios = require('axios');

// ==========================================
// ✨ SMART DAILY UTILITIES & FUN COMMANDS
// Commands: /id, /poll, /remind, /calc, /pass, /base64, /hash,
// /wiki, /quote, /choose, /coin, /dice
// ==========================================
const escapeHtml = (str = '') =>
    String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const QUOTES = [
    { q: 'Simplicity is the soul of efficiency.', a: 'Austin Freeman' },
    { q: 'First, solve the problem. Then, write the code.', a: 'John Johnson' },
    { q: 'Programs must be written for people to read, and only incidentally for machines to execute.', a: 'Harold Abelson' },
    { q: 'Stay hungry, stay foolish.', a: 'Steve Jobs' },
    { q: 'Small daily improvements over time lead to stunning results.', a: 'Robin Sharma' },
    { q: 'Make it work, make it right, make it fast.', a: 'Kent Beck' },
    { q: 'The best error message is the one that never shows up.', a: 'Thomas Fuchs' },
    { q: 'Code is like humor. When you have to explain it, it is bad.', a: 'Cory House' }
];

// Safe arithmetic evaluator (no eval / no Function — shunting-yard parser)
function safeCalc(expr) {
    const clean = String(expr || '').replace(/\s+/g, '');
    if (!/^[0-9+\-*/().%^]+$/.test(clean) || clean.length > 80) {
        throw new Error('Only numbers and + - * / % ^ ( ) are allowed.');
    }
    const tokens = clean.match(/\d+(\.\d+)?|[+\-*/%^()]/g) || [];
    const prec = { '+': 1, '-': 1, '*': 2, '/': 2, '%': 2, '^': 3 };
    const out = [];
    const ops = [];

    for (let i = 0; i < tokens.length; i++) {
        const t = tokens[i];
        if (!isNaN(t)) {
            out.push(parseFloat(t));
        } else if (t === '(') {
            ops.push(t);
        } else if (t === ')') {
            while (ops.length && ops[ops.length - 1] !== '(') out.push(ops.pop());
            if (!ops.length) throw new Error('Mismatched parentheses');
            ops.pop();
        } else {
            while (ops.length && prec[ops[ops.length - 1]] >= prec[t] && t !== '^') {
                out.push(ops.pop());
            }
            ops.push(t);
        }
    }
    while (ops.length) {
        const op = ops.pop();
        if (op === '(') throw new Error('Mismatched parentheses');
        out.push(op);
    }

    const st = [];
    for (const item of out) {
        if (typeof item === 'number') st.push(item);
        else {
            const b = st.pop();
            const a = st.pop();
            if (a === undefined || b === undefined) throw new Error('Invalid expression');
            if (item === '+') st.push(a + b);
            else if (item === '-') st.push(a - b);
            else if (item === '*') st.push(a * b);
            else if (item === '/') { if (b === 0) throw new Error('Division by zero'); st.push(a / b); }
            else if (item === '%') st.push(a % b);
            else if (item === '^') st.push(Math.pow(a, b));
        }
    }
    if (st.length !== 1 || !Number.isFinite(st[0])) throw new Error('Invalid math expression');
    return Number(st[0].toFixed(8));
}

module.exports = (bot) => {

    // 1. /id — Instant User, Chat & Replied IDs
    bot.onText(/^\/id$/i, (msg) => {
        let txt = `🆔 <b>TELEGRAM IDs</b>\n━━━━━━━━━━━━━━━━━━━━━━\n`;
        txt += `› <b>Your UID:</b> <code>${msg.from.id}</code>\n`;
        txt += `› <b>Chat ID:</b> <code>${msg.chat.id}</code>\n`;
        if (msg.reply_to_message?.from) {
            txt += `› <b>Replied User:</b> ${escapeHtml(msg.reply_to_message.from.first_name)} (<code>${msg.reply_to_message.from.id}</code>)\n`;
        }
        bot.sendMessage(msg.chat.id, txt, { parse_mode: 'HTML', reply_to_message_id: msg.message_id });
    });

    // 2. /poll Question | Opt1 | Opt2 ...
    bot.onText(/^\/poll(?:\s+([\s\S]+))?$/i, async (msg, match) => {
        const raw = match[1] ? match[1].trim() : '';
        const parts = raw.split('|').map(s => s.trim()).filter(Boolean);
        if (parts.length < 3 || parts.length > 11) {
            return bot.sendMessage(
                msg.chat.id,
                `📊 <b>POLL CREATOR</b>\nUsage: <code>/poll Best language? | JavaScript | Python | Go</code>\n<i>(Provide question + 2 to 10 options separated by |)</i>`,
                { parse_mode: 'HTML' }
            );
        }
        const [question, ...options] = parts;
        try {
            await bot.sendPoll(msg.chat.id, question.slice(0, 255), options.map(o => o.slice(0, 100)), { is_anonymous: false });
        } catch (err) {
            bot.sendMessage(msg.chat.id, `❌ <b>Poll Error:</b> <code>${escapeHtml(err.message)}</code>`, { parse_mode: 'HTML' });
        }
    });

    // 3. /remind <10s|5m|2h> <message>
    bot.onText(/^\/remind(?:\s+(\d+)([smh]))?(?:\s+([\s\S]+))?$/i, (msg, match) => {
        const amount = match[1] ? parseInt(match[1], 10) : 0;
        const unit = match[2] ? match[2].toLowerCase() : null;
        const text = match[3] ? match[3].trim() : '';

        if (!amount || !unit || !text) {
            return bot.sendMessage(msg.chat.id, '⏰ <b>Usage:</b> <code>/remind 10m Check server backup</code>\n<i>Units: s (seconds), m (minutes), h (hours — max 12h)</i>', { parse_mode: 'HTML' });
        }

        const mult = unit === 's' ? 1000 : unit === 'm' ? 60000 : 3600000;
        const ms = amount * mult;
        if (ms < 5000 || ms > 12 * 3600000) {
            return bot.sendMessage(msg.chat.id, '⚠️ Reminder must be between <b>5 seconds</b> and <b>12 hours</b>.', { parse_mode: 'HTML' });
        }

        bot.sendMessage(msg.chat.id, `⏰ <b>Reminder Set!</b> I will remind you in <code>${amount}${unit}</code>.`, { parse_mode: 'HTML', reply_to_message_id: msg.message_id });

        setTimeout(() => {
            const mention = msg.from.username ? `@${msg.from.username}` : escapeHtml(msg.from.first_name || 'User');
            bot.sendMessage(msg.chat.id, `🔔 <b>REMINDER for ${mention}</b>\n━━━━━━━━━━━━━━━━━━━━━━\n📝 ${escapeHtml(text)}`, { parse_mode: 'HTML' }).catch(() => {});
        }, ms).unref();
    });

    // 4. /calc <expression>
    bot.onText(/^\/calc(?:\s+(.+))?$/i, (msg, match) => {
        const expr = match[1] ? match[1].trim() : '';
        if (!expr) return bot.sendMessage(msg.chat.id, '🧮 <b>Usage:</b> <code>/calc (25 * 4) + 18 / 2</code>', { parse_mode: 'HTML' });
        try {
            const result = safeCalc(expr);
            bot.sendMessage(msg.chat.id, `🧮 <b>Calculator</b>\n<code>${escapeHtml(expr)}</code> = <b><code>${result}</code></b>`, { parse_mode: 'HTML', reply_to_message_id: msg.message_id });
        } catch (err) {
            bot.sendMessage(msg.chat.id, `❌ <b>Math Error:</b> <i>${escapeHtml(err.message)}</i>`, { parse_mode: 'HTML' });
        }
    });

    // 5. /pass [length]
    bot.onText(/^\/pass(?:\s+(\d+))?$/i, (msg, match) => {
        const len = Math.max(8, Math.min(48, parseInt(match[1], 10) || 16));
        const charset = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*_-+=';
        const bytes = crypto.randomBytes(len);
        let pass = '';
        for (let i = 0; i < len; i++) pass += charset[bytes[i] % charset.length];
        bot.sendMessage(msg.chat.id, `🔐 <b>SECURE PASSWORD (${len} chars)</b>\n<code>${escapeHtml(pass)}</code>`, { parse_mode: 'HTML' });
    });

    // 6. /base64 <enc|dec> <text>
    bot.onText(/^\/base64(?:\s+(enc|dec))?(?:\s+([\s\S]+))?$/i, (msg, match) => {
        const mode = match[1] ? match[1].toLowerCase() : null;
        const input = match[2] ? match[2].trim() : '';
        if (!mode || !input) {
            return bot.sendMessage(msg.chat.id, '🔤 <b>Usage:</b>\n<code>/base64 enc Hello World</code>\n<code>/base64 dec SGVsbG8gV29ybGQ=</code>', { parse_mode: 'HTML' });
        }
        try {
            const out = mode === 'enc'
                ? Buffer.from(input, 'utf8').toString('base64')
                : Buffer.from(input, 'base64').toString('utf8');
            bot.sendMessage(msg.chat.id, `🔤 <b>Base64 (${mode.toUpperCase()})</b>\n<code>${escapeHtml(out.slice(0, 3500))}</code>`, { parse_mode: 'HTML' });
        } catch {
            bot.sendMessage(msg.chat.id, '❌ Invalid Base64 input.');
        }
    });

    // 7. /hash <md5|sha256> <text>
    bot.onText(/^\/hash(?:\s+(md5|sha256|sha512))?(?:\s+([\s\S]+))?$/i, (msg, match) => {
        const algo = match[1] ? match[1].toLowerCase() : null;
        const input = match[2] ? match[2].trim() : '';
        if (!algo || !input) {
            return bot.sendMessage(msg.chat.id, '🔑 <b>Usage:</b> <code>/hash sha256 mytext</code> (md5, sha256, sha512)', { parse_mode: 'HTML' });
        }
        const digest = crypto.createHash(algo).update(input, 'utf8').digest('hex');
        bot.sendMessage(msg.chat.id, `🔑 <b>${algo.toUpperCase()} Hash</b>\n<code>${digest}</code>`, { parse_mode: 'HTML' });
    });

    // 8. /wiki <topic>
    bot.onText(/^\/wiki(?:\s+(.+))?$/i, async (msg, match) => {
        const query = match[1] ? match[1].trim() : '';
        if (!query) return bot.sendMessage(msg.chat.id, '📚 <b>Usage:</b> <code>/wiki Node.js</code>', { parse_mode: 'HTML' });
        const wait = await bot.sendMessage(msg.chat.id, `🔍 <i>Searching Wikipedia for "${escapeHtml(query)}"...</i>`, { parse_mode: 'HTML' });
        try {
            const res = await axios.get(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(query)}`, {
                timeout: 10000,
                headers: { 'User-Agent': 'SuperBotTG/3.1' }
            });
            const d = res.data;
            const out =
                `📚 <b>${escapeHtml(d.title || query)}</b>\n━━━━━━━━━━━━━━━━━━━━━━\n` +
                `${escapeHtml((d.extract || 'No summary found.').slice(0, 1200))}\n\n` +
                (d.content_urls?.desktop?.page ? `🔗 <a href="${d.content_urls.desktop.page}">Read full article</a>` : '');
            bot.editMessageText(out, { chat_id: msg.chat.id, message_id: wait.message_id, parse_mode: 'HTML', disable_web_page_preview: true });
        } catch {
            bot.editMessageText(`❌ No Wikipedia article found for <code>${escapeHtml(query)}</code>.`, { chat_id: msg.chat.id, message_id: wait.message_id, parse_mode: 'HTML' });
        }
    });

    // 9. /quote
    bot.onText(/^\/quote$/i, (msg) => {
        const item = QUOTES[Math.floor(Math.random() * QUOTES.length)];
        bot.sendMessage(msg.chat.id, `💬 <i>"${escapeHtml(item.q)}"</i>\n— <b>${escapeHtml(item.a)}</b>`, { parse_mode: 'HTML' });
    });

    // 10. /choose <a | b | c>
    bot.onText(/^\/choose(?:\s+(.+))?$/i, (msg, match) => {
        const raw = match[1] ? match[1].trim() : '';
        const opts = raw.split('|').map(s => s.trim()).filter(Boolean);
        if (opts.length < 2) return bot.sendMessage(msg.chat.id, '🎯 <b>Usage:</b> <code>/choose Pizza | Burger | Biryani</code>', { parse_mode: 'HTML' });
        const pick = opts[Math.floor(Math.random() * opts.length)];
        bot.sendMessage(msg.chat.id, `🎯 <b>I choose:</b> <code>${escapeHtml(pick)}</code>`, { parse_mode: 'HTML', reply_to_message_id: msg.message_id });
    });

    // 11. /coin & /dice
    bot.onText(/^\/coin$/i, (msg) => {
        const side = Math.random() < 0.5 ? 'HEADS' : 'TAILS';
        bot.sendMessage(msg.chat.id, `🪙 Coin landed on: <b>${side}</b>!`, { parse_mode: 'HTML', reply_to_message_id: msg.message_id });
    });

    bot.onText(/^\/dice$/i, (msg) => {
        bot.sendDice(msg.chat.id, { reply_to_message_id: msg.message_id }).catch(() => {});
    });
};
