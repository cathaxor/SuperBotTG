const fs = require('fs');
const path = require('path');
const config = require('../config');

const OWNER_ID = Number(config.ownerId);

// =====================================
// 📚 CATEGORY DEFINITIONS
// =====================================
const CATEGORIES = [
    { id: 'dl', title: 'DOWNLOADERS & MEDIA', icon: '📥', level: 0 },
    { id: 'group', title: 'GROUP MANAGEMENT', icon: '👥', level: 0 },
    { id: 'ai', title: 'AI & GENERATORS', icon: '🤖', level: 0 },
    { id: 'store', title: 'FILE STORE & SOCIAL', icon: '🗄️', level: 0 },
    { id: 'util', title: 'UTILITIES & TOOLS', icon: '🛠️', level: 0 },
    { id: 'recon', title: 'RECON & LOOKUP', icon: '🔍', level: 0 },
    { id: 'other', title: 'CUSTOM / AUTO-DETECTED', icon: '🧩', level: 0 },
    { id: 'admin', title: 'ADMIN CONTROLS', icon: '🔴', level: 2 },
    { id: 'owner', title: 'OWNER CORE', icon: '⚡', level: 3 }
];

// =====================================
// 📖 BEGINNER-FRIENDLY COMMAND METADATA
// (Any new command NOT listed here is STILL auto-detected from bot.registeredCommands!)
// =====================================
const COMMAND_META = {
    // --- Core / Help ---
    start:      { cat: 'util',  level: 0, usage: '/start', desc: 'Open the welcome menu & command guide.', example: '/start' },
    help:       { cat: 'util',  level: 0, usage: '/help [command]', desc: 'Browse all bot commands or get help on a specific command.', example: '/help yt' },
    myid:       { cat: 'util',  level: 0, usage: '/myid', desc: 'View your Telegram Name, Username, UID & Premium status.', example: '/myid' },
    id:         { cat: 'util',  level: 0, usage: '/id [reply]', desc: 'Quickly get Your UID, Chat ID & Replied User ID.', example: '/id' },
    stats:      { cat: 'util',  level: 0, usage: '/stats', desc: 'Check live server CPU, RAM, uptime & bot performance.', example: '/stats' },
    ping:       { cat: 'util',  level: 0, usage: '/ping', desc: 'Check live Telegram API latency and bot uptime.', example: '/ping' },
    poll:       { cat: 'util',  level: 0, usage: '/poll Question | Opt1 | Opt2', desc: 'Create an interactive Telegram poll in seconds.', example: '/poll Best OS? | Linux | Windows' },
    remind:     { cat: 'util',  level: 0, usage: '/remind <10m|2h> <text>', desc: 'Set a timed reminder (5s up to 12h).', example: '/remind 15m Check server logs' },
    calc:       { cat: 'util',  level: 0, usage: '/calc <math_expr>', desc: 'Fast safe math calculator supporting + - * / % ^ ().', example: '/calc (12 * 8) + 4' },
    pass:       { cat: 'util',  level: 0, usage: '/pass [length]', desc: 'Generate a strong cryptographic random password.', example: '/pass 20' },
    base64:     { cat: 'util',  level: 0, usage: '/base64 <enc|dec> <text>', desc: 'Encode or decode Base64 text instantly.', example: '/base64 enc Hello' },
    hash:       { cat: 'util',  level: 0, usage: '/hash <md5|sha256> <text>', desc: 'Generate MD5, SHA256 or SHA512 hash of text.', example: '/hash sha256 secret' },
    wiki:       { cat: 'util',  level: 0, usage: '/wiki <topic>', desc: 'Fetch instant Wikipedia summary for any topic.', example: '/wiki Telegram' },
    quote:      { cat: 'util',  level: 0, usage: '/quote', desc: 'Get a random tech or motivational quote.', example: '/quote' },
    choose:     { cat: 'util',  level: 0, usage: '/choose A | B | C', desc: 'Randomly pick one option from your list.', example: '/choose Coffee | Tea' },
    coin:       { cat: 'util',  level: 0, usage: '/coin', desc: 'Flip a virtual coin (Heads or Tails).', example: '/coin' },
    dice:       { cat: 'util',  level: 0, usage: '/dice', desc: 'Roll an animated Telegram dice.', example: '/dice' },

    // --- Group Management & Auto-Mod ---
    welcome:    { cat: 'group', level: 0, usage: '/welcome [on|off|text]', desc: 'Enable, disable, or set a custom group welcome message.', example: '/welcome Hello {name}, welcome to {group}!' },
    goodbye:    { cat: 'group', level: 0, usage: '/goodbye [on|off|text]', desc: 'Send an automatic farewell message when members leave.', example: '/goodbye on' },
    antilink:   { cat: 'group', level: 0, usage: '/antilink [on|off]', desc: 'Auto-delete links from non-admins and issue strikes.', example: '/antilink on' },
    autokick:   { cat: 'group', level: 0, usage: '/autokick [on|off|limit]', desc: 'Auto-kick repeat offenders when they hit the warning limit.', example: '/autokick 3' },
    antiflood:  { cat: 'group', level: 0, usage: '/antiflood [on|off|limit]', desc: 'Auto-detect & block rapid spam flooding in groups.', example: '/antiflood 6' },
    addword:    { cat: 'group', level: 0, usage: '/addword <word>', desc: 'Add a toxic/banned word to the auto-delete filter.', example: '/addword spamword' },
    delword:    { cat: 'group', level: 0, usage: '/delword <word>', desc: 'Remove a word from the group badword filter.', example: '/delword spamword' },
    wordlist:   { cat: 'group', level: 0, usage: '/wordlist', desc: 'List all blocked words in the current group.', example: '/wordlist' },
    save:       { cat: 'group', level: 0, usage: '/save <name> <text>', desc: 'Save a reusable note in the chat (fetch with #name).', example: '/save links https://cathaxor.com' },
    note:       { cat: 'group', level: 0, usage: '/note <name>', desc: 'Retrieve a saved note (or just type #name).', example: '/note links' },
    notes:      { cat: 'group', level: 0, usage: '/notes', desc: 'List all saved notes in this chat.', example: '/notes' },
    delnote:    { cat: 'group', level: 0, usage: '/delnote <name>', desc: 'Delete a saved note from this chat.', example: '/delnote links' },
    filter:     { cat: 'group', level: 0, usage: '/filter keyword | reply', desc: 'Auto-reply whenever someone types a keyword.', example: '/filter help | Type /help!' },
    filters:    { cat: 'group', level: 0, usage: '/filters', desc: 'List all active auto-reply keyword filters.', example: '/filters' },
    delfilter:  { cat: 'group', level: 0, usage: '/delfilter <keyword>', desc: 'Delete an auto-reply keyword filter.', example: '/delfilter help' },
    kick:       { cat: 'group', level: 0, usage: '/kick [reply/uid]', desc: 'Kick a member out of the group (they can rejoin).', example: 'Reply to a user with /kick' },
    kickme:     { cat: 'group', level: 0, usage: '/kickme', desc: 'Kick yourself out of the group (non-admins).', example: '/kickme' },
    ban:        { cat: 'group', level: 0, usage: '/ban [reply/uid]', desc: 'Permanently ban a member from the group.', example: 'Reply to a user with /ban' },
    unban:      { cat: 'group', level: 0, usage: '/unban <uid>', desc: 'Unban a previously banned user ID.', example: '/unban 123456789' },
    mute:       { cat: 'group', level: 0, usage: '/mute [minutes] (reply)', desc: 'Mute a member permanently or for N minutes.', example: 'Reply with /mute 15' },
    unmute:     { cat: 'group', level: 0, usage: '/unmute [reply/uid]', desc: 'Restore full messaging permissions to a muted user.', example: 'Reply with /unmute' },
    warn:       { cat: 'group', level: 0, usage: '/warn [reason] (reply)', desc: 'Issue a warning (hits limit -> Auto-Kick or Auto-Mute).', example: 'Reply with /warn Spamming' },
    unwarn:     { cat: 'group', level: 0, usage: '/unwarn (reply)', desc: 'Remove 1 warning from a replied member.', example: 'Reply with /unwarn' },
    warns:      { cat: 'group', level: 0, usage: '/warns [reply]', desc: 'Check warning count for yourself or a replied user.', example: '/warns' },
    pin:        { cat: 'group', level: 0, usage: '/pin (reply)', desc: 'Pin the replied message in the group.', example: 'Reply with /pin' },
    unpin:      { cat: 'group', level: 0, usage: '/unpin [reply]', desc: 'Unpin the replied or latest pinned message.', example: '/unpin' },
    del:        { cat: 'group', level: 0, usage: '/del (reply)', desc: 'Delete the replied message immediately.', example: 'Reply with /del' },
    purge:      { cat: 'group', level: 0, usage: '/purge [count|reply]', desc: 'Bulk delete recent messages in the group (up to 100).', example: '/purge 15' },
    promote:    { cat: 'group', level: 0, usage: '/promote (reply)', desc: 'Promote a replied user to Group Admin.', example: 'Reply with /promote' },
    demote:     { cat: 'group', level: 0, usage: '/demote (reply)', desc: 'Demote a replied Group Admin back to member.', example: 'Reply with /demote' },
    lock:       { cat: 'group', level: 0, usage: '/lock <links|media|stickers|all>', desc: 'Lock links, media, stickers, or all non-admin messages.', example: '/lock stickers' },
    unlock:     { cat: 'group', level: 0, usage: '/unlock <links|media|stickers|all>', desc: 'Unlock a previously locked chat restriction.', example: '/unlock stickers' },
    rules:      { cat: 'group', level: 0, usage: '/rules [set <text>]', desc: 'View group rules or set new rules (Admins).', example: '/rules set Be respectful!' },
    groupinfo:  { cat: 'group', level: 0, usage: '/groupinfo', desc: 'Show group ID, members, Auto-Kick, Anti-Flood & locks.', example: '/groupinfo' },
    userinfo:   { cat: 'group', level: 0, usage: '/userinfo [reply]', desc: 'Inspect a user\'s UID, role, username & warning count.', example: 'Reply with /userinfo' },
    admins:     { cat: 'group', level: 0, usage: '/admins', desc: 'List all human administrators in the group.', example: '/admins' },

    // --- Downloaders & Media ---
    yt:         { cat: 'dl',    level: 0, usage: '/yt <youtube_url>', desc: 'Download YouTube videos & Shorts (also auto-detects any YT link sent in chat!).', example: '/yt https://youtube.com/shorts/abc123' },
    yta:        { cat: 'dl',    level: 0, usage: '/yta <youtube_url>', desc: 'Extract and download Audio only from a YouTube video/Short.', example: '/yta https://youtu.be/dQw4w9WgXcQ' },
    dl:         { cat: 'dl',    level: 0, usage: '/dl <link>', desc: 'All-in-one media downloader for supported social links.', example: '/dl https://...' },
    fbdl:       { cat: 'dl',    level: 0, usage: '/fbdl <fb_url>', desc: 'Download Facebook videos and reels in HD/SD.', example: '/fbdl https://fb.watch/...' },
    tikdl:      { cat: 'dl',    level: 0, usage: '/tikdl <tiktok_url>', desc: 'Download TikTok videos without watermark.', example: '/tikdl https://vt.tiktok.com/...' },
    spo:        { cat: 'dl',    level: 0, usage: '/spo <spotify_url>', desc: 'Download Spotify songs directly as audio.', example: '/spo https://open.spotify.com/track/...' },
    img:        { cat: 'dl',    level: 0, usage: '/img (reply to photo)', desc: 'AI upscale, remove background, or edit a replied photo.', example: 'Reply to a photo with /img' },
    upload:     { cat: 'dl',    level: 0, usage: '/upload (reply to image)', desc: 'Upload any photo to ImgBB and get direct/HTML/BBCode links.', example: 'Reply to a photo with /upload' },
    tts:        { cat: 'dl',    level: 0, usage: '/tts <text>', desc: 'Convert text into spoken AI voice audio.', example: '/tts Hello welcome to the bot' },
    text2voice: { cat: 'dl',    level: 0, usage: '/text2voice [lang] (reply .txt)', desc: 'Convert an uploaded text file into a voice audio file.', example: 'Reply to a .txt file with /text2voice bn' },

    // --- AI & Generators ---
    prp:        { cat: 'ai',    level: 0, usage: '/prp <question>', desc: 'Ask Perplexity AI for web-grounded answers (alias: /ask).', example: '/prp Latest Node.js LTS version' },
    gem:        { cat: 'ai',    level: 0, usage: '/gem <question>', desc: 'Ask Gemini AI for answers and explanations.', example: '/gem Summarize REST vs GraphQL' },
    gpt:        { cat: 'ai',    level: 0, usage: '/gpt <question>', desc: 'Ask ChatGPT for coding, writing, or general help.', example: '/gpt Write an email template' },
    flux:       { cat: 'ai',    level: 0, usage: '/flux <prompt>', desc: 'Generate high-resolution AI images with Flux.', example: '/flux Cyberpunk cat in neon Dhaka' },
    deepimg:    { cat: 'ai',    level: 0, usage: '/deepimg <prompt>', desc: 'Generate creative AI artwork with DeepImg.', example: '/deepimg Futuristic city at sunset' },
    sora:       { cat: 'ai',    level: 0, usage: '/sora <prompt>', desc: 'Generate AI visuals using Sora generator (aliases: /imagine, /draw).', example: '/sora Astronaut riding a horse' },

    // --- File Store & Social ---
    store:      { cat: 'store', level: 0, usage: '/store [note] (or reply to file)', desc: 'Save any Telegram file/media and get a permanent Hash ID & Share Link.', example: 'Reply to a PDF/video with /store My Notes' },
    get:        { cat: 'store', level: 0, usage: '/get <hash>', desc: 'Retrieve any saved file from TG File Store using its Hash ID.', example: '/get 4A9F2C81B0E3' },
    fileinfo:   { cat: 'store', level: 0, usage: '/fileinfo <hash>', desc: 'Check file name, size, uploader & download count for a hash.', example: '/fileinfo 4A9F2C81B0E3' },
    myfiles:    { cat: 'store', level: 0, usage: '/myfiles', desc: 'View a list of all files you have uploaded to TG File Store.', example: '/myfiles' },
    delfile:    { cat: 'store', level: 0, usage: '/delfile <hash>', desc: 'Delete a file you uploaded from TG File Store.', example: '/delfile 4A9F2C81B0E3' },
    drop:       { cat: 'store', level: 0, usage: '/drop (reply to file)', desc: 'Quick-drop a file into Cloud Vault and get a 6-char code.', example: 'Reply to a file with /drop' },
    pickup:     { cat: 'store', level: 0, usage: '/pickup <code>', desc: 'Retrieve a file dropped with /drop using its 6-char code.', example: '/pickup A7F2B9' },
    chat:       { cat: 'store', level: 0, usage: '/chat', desc: 'Start a random anonymous 1-on-1 chat with another user.', example: '/chat' },
    skip:       { cat: 'store', level: 0, usage: '/skip', desc: 'Skip your current anonymous chat partner and find a new one.', example: '/skip' },
    stop:       { cat: 'store', level: 0, usage: '/stop', desc: 'End your current anonymous chat session.', example: '/stop' },
    tempmail:   { cat: 'store', level: 0, usage: '/tempmail', desc: 'Generate a free disposable email address for signups.', example: '/tempmail' },
    inbox:      { cat: 'store', level: 0, usage: '/inbox <email>', desc: 'Check received messages in your temp mail inbox.', example: '/inbox user@example.com' },
    read:       { cat: 'store', level: 0, usage: '/read <email> <msg_id>', desc: 'Read the full content of a temp mail message.', example: '/read user@example.com 65abc...' },
    secret:     { cat: 'store', level: 0, usage: '/secret', desc: 'Access VIP-only tools and exclusive content.', example: '/secret' },

    // --- Utilities & Tools ---
    qr:         { cat: 'util',  level: 0, usage: '/qr <text_or_link>', desc: 'Generate a high-resolution QR code image for any link or text.', example: '/qr https://google.com' },
    short:      { cat: 'util',  level: 0, usage: '/short <url>', desc: 'Shorten long URLs using TinyURL.', example: '/short https://example.com/very/long/url' },
    ip:         { cat: 'util',  level: 0, usage: '/ip <ip_address>', desc: 'Lookup country, city & ISP details of an IP address.', example: '/ip 8.8.8.8' },
    tr:         { cat: 'util',  level: 0, usage: '/tr <lang> <text>', desc: 'Translate text into any language using 2-letter ISO code.', example: '/tr bn Good morning' },
    dict:       { cat: 'util',  level: 0, usage: '/dict <word>', desc: 'Get English dictionary definition, phonetic & example.', example: '/dict resilient' },
    weather:    { cat: 'util',  level: 0, usage: '/weather <city>', desc: 'Check live temperature and weather forecast for any city.', example: '/weather Dhaka' },
    encode:     { cat: 'util',  level: 0, usage: '/encode', desc: 'Obfuscate and protect an uploaded .js JavaScript file.', example: '/encode (then send a .js file)' },
    obfuscate:  { cat: 'util',  level: 0, usage: '/obfuscate <js_code>', desc: 'Obfuscate inline or replied JavaScript code (alias: /obf).', example: '/obfuscate console.log("hi")' },

    // --- Recon & Lookup ---
    igstalk:    { cat: 'recon', level: 0, usage: '/igstalk <username>', desc: 'View public Instagram profile info & follower stats.', example: '/igstalk instagram' },
    ttstalk:    { cat: 'recon', level: 0, usage: '/ttstalk <username>', desc: 'View public TikTok profile info & statistics.', example: '/ttstalk tiktok' },
    site:       { cat: 'recon', level: 0, usage: '/site <url>', desc: 'Scan a website for headers, status & tech recon info.', example: '/site https://example.com' },
    bin:        { cat: 'recon', level: 0, usage: '/bin <6-8 digits>', desc: 'Lookup Bank Identification Number (BIN) card metadata.', example: '/bin 457173' },
    gen:        { cat: 'recon', level: 0, usage: '/gen <bin>', desc: 'Generate Luhn-valid test card numbers for dev/testing.', example: '/gen 457173' },
    namso:      { cat: 'recon', level: 0, usage: '/namso <format>', desc: 'Advanced pattern-based test card generator.', example: '/namso 457173xxxxxxxxxx' },
    fake:       { cat: 'recon', level: 0, usage: '/fake [country_code]', desc: 'Generate a random fake identity/address for QA testing.', example: '/fake US' },
    toolx:      { cat: 'recon', level: 0, usage: '/toolx', desc: 'Browse categorized cybersecurity & pentesting tool references.', example: '/toolx' },

    // --- Admin Commands (Level 2) ---
    broadcast:  { cat: 'admin', level: 2, usage: '/broadcast', desc: 'Broadcast any message/media to all registered users & groups.', example: '/broadcast' },
    userlist:   { cat: 'admin', level: 2, usage: '/userlist', desc: 'View total registered users and groups in the bot database.', example: '/userlist' },
    addvip:     { cat: 'admin', level: 2, usage: '/addvip <user_id>', desc: 'Grant VIP membership to a user ID.', example: '/addvip 123456789' },
    delvip:     { cat: 'admin', level: 2, usage: '/delvip <user_id>', desc: 'Revoke VIP membership from a user ID.', example: '/delvip 123456789' },
    viplist:    { cat: 'admin', level: 2, usage: '/viplist', desc: 'List all current VIP user IDs.', example: '/viplist' },
    genkey:     { cat: 'admin', level: 2, usage: '/genkey <Client>-<Bot>', desc: 'Generate a new remote license key in GitHub database.', example: '/genkey Rahim-@MyBot' },
    keylist:    { cat: 'admin', level: 2, usage: '/keylist', desc: 'List all remote license keys, bound IPs & statuses.', example: '/keylist' },
    setip:      { cat: 'admin', level: 2, usage: '/setip <Key> <IP>', desc: 'Manually bind a license key to a server IP address.', example: '/setip CATHAXOR-XXXX 1.2.3.4' },
    banlicense: { cat: 'admin', level: 2, usage: '/banlicense <Key>', desc: 'Revoke and ban a client license key remotely.', example: '/banlicense CATHAXOR-XXXX' },

    // --- Owner Commands (Level 3) ---
    addadmin:   { cat: 'owner', level: 3, usage: '/addadmin <user_id>', desc: 'Promote a user ID to Bot Admin.', example: '/addadmin 123456789' },
    deladmin:   { cat: 'owner', level: 3, usage: '/deladmin <user_id>', desc: 'Demote an Admin user ID back to regular user.', example: '/deladmin 123456789' },
    adminlist:  { cat: 'owner', level: 3, usage: '/adminlist', desc: 'View all configured Bot Admin IDs.', example: '/adminlist' },
    run:        { cat: 'owner', level: 3, usage: '/run <js|php|py> <code>', desc: 'Execute code directly on the server (Owner only).', example: '/run js console.log(1+1)' },
    addcmd:     { cat: 'owner', level: 3, usage: '/addcmd', desc: 'Upload and inject a new .js command module directly via Telegram.', example: '/addcmd (then upload .js file)' },
    backup:     { cat: 'owner', level: 3, usage: '/backup', desc: 'Create and send a full source ZIP backup (excludes .env & node_modules).', example: '/backup' },
    autoreset:  { cat: 'owner', level: 3, usage: '/autoreset [on|off]', desc: 'Toggle automatic 2-hour scheduled bot restarts.', example: '/autoreset on' },
    restart:    { cat: 'owner', level: 3, usage: '/restart', desc: 'Reboot the bot process immediately (alias: /reboot).', example: '/restart' }
};

const escapeHtml = (str = '') =>
    String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const getUserRole = (bot, userId) => {
    const uid = Number(userId);
    const isOwner = typeof bot.isOwner === 'function' ? bot.isOwner(uid) : uid === OWNER_ID;
    if (isOwner) return { level: 3, name: 'OWNER' };

    let isAdmin = typeof bot.isAdmin === 'function' ? bot.isAdmin(uid) : false;
    if (!isAdmin && typeof bot.isAdmin !== 'function') {
        try {
            const p = path.join(__dirname, '../admins.json');
            if (fs.existsSync(p)) {
                const list = JSON.parse(fs.readFileSync(p, 'utf8'));
                isAdmin = Array.isArray(list) && list.includes(uid);
            }
        } catch {}
    }
    if (isAdmin) return { level: 2, name: 'ADMIN' };
    return { level: 0, name: 'USER' };
};

// Automatically read all enabled registered commands + custom commands for THIS bot
const getLiveCommands = (bot, userLevel) => {
    const entries = [];
    const registered = bot.registeredCommands instanceof Map ? bot.registeredCommands : new Map();
    const settings = typeof bot.getSettings === 'function' ? bot.getSettings() : { disabledCommands: [] };
    const disabled = Array.isArray(settings.disabledCommands) ? settings.disabledCommands : [];

    for (const [cmd, info] of registered.entries()) {
        if (cmd !== 'start' && cmd !== 'help' && disabled.includes(cmd)) continue;
        const aliases = info.aliases ? [...info.aliases] : [];
        const meta = COMMAND_META[cmd] || aliases.map(a => COMMAND_META[a]).find(Boolean);
        const level = meta ? meta.level : 0;
        if (userLevel < level) continue;

        entries.push({
            cmd,
            aliases,
            moduleName: info.moduleName || 'unknown',
            cat: meta ? meta.cat : 'other',
            level,
            usage: meta ? meta.usage : `/${cmd}`,
            desc: meta
                ? meta.desc
                : `Auto-detected command from module "${info.moduleName}". Send /${cmd} to try it.`,
            example: meta ? meta.example : `/${cmd}`
        });
    }

    // Also include custom commands created from the Web Dashboard!
    const customCmds = typeof bot.getCustomCommands === 'function' ? bot.getCustomCommands() : [];
    for (const c of customCmds) {
        if (c.enabled === false || !c.trigger) continue;
        const trigger = String(c.trigger).toLowerCase();
        if (entries.some(e => e.cmd === trigger)) continue;
        entries.push({
            cmd: trigger,
            aliases: [],
            moduleName: 'custom',
            cat: 'other',
            level: 0,
            usage: `/${trigger}`,
            desc: c.description || 'Custom command configured by the Bot Owner.',
            example: `/${trigger}`
        });
    }

    return entries;
};

const findCommandByQuery = (commands, query) => {
    const q = query.replace(/^\//, '').trim().toLowerCase();
    return commands.find(c => c.cmd === q || c.aliases.includes(q));
};

const buildHomeView = (bot, userName, role, commands) => {
    const settings = typeof bot.getSettings === 'function' ? bot.getSettings() : {};
    const botTitle = escapeHtml((settings.botName || 'CATHAXOR TERMINAL').toUpperCase());
    const footer = escapeHtml(settings.brandFooter || '⚡ Auto-Synced Help System');

    const grouped = new Map();
    commands.forEach(c => {
        if (!grouped.has(c.cat)) grouped.set(c.cat, []);
        grouped.get(c.cat).push(c);
    });

    const activeCats = CATEGORIES.filter(cat => role.level >= cat.level && (grouped.get(cat.id)?.length || 0) > 0);

    let text = `❖ <b>${botTitle}</b> ❖\n`;
    text += `👤 <b>${escapeHtml(userName)}</b> ╎ 🛡️ <b>${role.name}</b>\n`;
    text += `📦 <b>Live Commands Detected:</b> <code>${commands.length}</code>\n`;
    text += `━━━━━━━━━━━━━━━━━━━━━━\n`;
    text += `👋 <b>New here?</b> Choose a category below to see every command with clear descriptions &amp; examples!\n\n`;

    activeCats.forEach(cat => {
        const count = grouped.get(cat.id).length;
        text += `${cat.icon} <b>${cat.title}</b> — <code>${count} cmds</code>\n`;
    });

    text += `\n💡 <b>Quick Tip:</b>\n`;
    text += `› Type <code>/help yt</code> or <code>/help store</code> for step-by-step usage.\n`;
    text += `› Send any YouTube, Shorts, FB, IG, or TikTok link directly for auto-download.\n`;
    text += `<i>${footer}</i>`;

    // Build 2-column category keyboard
    const keyboard = [];
    for (let i = 0; i < activeCats.length; i += 2) {
        const row = [];
        const c1 = activeCats[i];
        row.push({ text: `${c1.icon} ${c1.title.split(' ')[0]} (${grouped.get(c1.id).length})`, callback_data: `hlp_cat_${c1.id}` });
        if (activeCats[i + 1]) {
            const c2 = activeCats[i + 1];
            row.push({ text: `${c2.icon} ${c2.title.split(' ')[0]} (${grouped.get(c2.id).length})`, callback_data: `hlp_cat_${c2.id}` });
        }
        keyboard.push(row);
    }
    keyboard.push([{ text: `📋 View All Commands (${commands.length})`, callback_data: 'hlp_all_0' }]);

    return { text, reply_markup: { inline_keyboard: keyboard } };
};

const buildCategoryView = (catId, commands) => {
    const cat = CATEGORIES.find(c => c.id === catId) || { icon: '🧩', title: 'COMMANDS' };
    const list = commands.filter(c => c.cat === catId);

    let text = `${cat.icon} <b>${cat.title}</b> (${list.length})\n`;
    text += `━━━━━━━━━━━━━━━━━━━━━━\n\n`;

    list.forEach(item => {
        const aliasStr = item.aliases.length > 0 ? ` <i>(${item.aliases.map(a => '/' + a).join(', ')})</i>` : '';
        text += `▸ <code>${escapeHtml(item.usage)}</code>${aliasStr}\n`;
        text += `   <i>${escapeHtml(item.desc)}</i>\n\n`;
    });

    text += `💡 <i>Type <code>/help &lt;cmd&gt;</code> for an example.</i>`;

    return {
        text,
        reply_markup: {
            inline_keyboard: [
                [
                    { text: '⬅️ Back to Menu', callback_data: 'hlp_home' },
                    { text: '📋 All Commands', callback_data: 'hlp_all_0' }
                ]
            ]
        }
    };
};

const buildAllCommandsPage = (commands, page = 0) => {
    const PAGE_SIZE = 15;
    const totalPages = Math.max(1, Math.ceil(commands.length / PAGE_SIZE));
    const safePage = Math.max(0, Math.min(page, totalPages - 1));
    const slice = commands.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

    let text = `📋 <b>ALL LIVE COMMANDS</b> — Page ${safePage + 1}/${totalPages}\n`;
    text += `━━━━━━━━━━━━━━━━━━━━━━\n\n`;

    slice.forEach((item, i) => {
        const num = safePage * PAGE_SIZE + i + 1;
        text += `${num}. <code>${escapeHtml(item.usage)}</code>\n`;
        text += `   └ <i>${escapeHtml(item.desc)}</i>\n`;
    });

    text += `\n💡 <i>Type <code>/help &lt;cmd&gt;</code> for full details &amp; example.</i>`;

    const navRow = [];
    if (safePage > 0) navRow.push({ text: '◀️ Prev', callback_data: `hlp_all_${safePage - 1}` });
    navRow.push({ text: '🏠 Menu', callback_data: 'hlp_home' });
    if (safePage < totalPages - 1) navRow.push({ text: 'Next ▶️', callback_data: `hlp_all_${safePage + 1}` });

    return {
        text,
        reply_markup: { inline_keyboard: [navRow] }
    };
};

module.exports = (bot) => {

    // =====================================
    // 🚀 /start & /help (AUTO-DISCOVERY MENU)
    // =====================================
    bot.onText(/^\/(start|help)(?:\s+(.+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const userId = msg.from.id;
        const userName = msg.from.first_name || 'User';
        const arg = match[2] ? match[2].trim() : null;

        // Ignore TG File Store deep links (/start file_<hash>) so filestore.js handles them cleanly
        if (match[1].toLowerCase() === 'start' && arg && /^file_/i.test(arg)) {
            return;
        }

        const role = getUserRole(bot, userId);
        const commands = getLiveCommands(bot, role.level);

        // 🔍 Detailed Single-Command Lookup: /help <command>
        if (arg) {
            const found = findCommandByQuery(commands, arg);
            if (!found) {
                return bot.sendMessage(
                    chatId,
                    `❌ <b>Command Not Found!</b>\nNo active command matches <code>/${escapeHtml(arg.replace(/^\//, ''))}</code> (or it requires higher permission).\n\nType <code>/help</code> to see all available commands.`,
                    { parse_mode: 'HTML' }
                );
            }

            const cat = CATEGORIES.find(c => c.id === found.cat) || { icon: '🧩', title: 'OTHER' };
            const aliasLine = found.aliases.length > 0
                ? `› <b>Aliases:</b> ${found.aliases.map(a => `<code>/${a}</code>`).join(', ')}\n`
                : '';

            const detailMsg =
                `❖ <b>COMMAND GUIDE</b>\n` +
                `━━━━━━━━━━━━━━━━━━━━━━\n` +
                `› <b>Command:</b> <code>/${found.cmd}</code>\n` +
                aliasLine +
                `› <b>Category:</b> ${cat.icon} ${cat.title}\n` +
                `› <b>Module:</b> <code>${escapeHtml(found.moduleName)}.js</code>\n` +
                `› <b>What it does:</b> <i>${escapeHtml(found.desc)}</i>\n\n` +
                `📌 <b>Usage:</b>\n<code>${escapeHtml(found.usage)}</code>\n\n` +
                `💡 <b>Example:</b>\n<code>${escapeHtml(found.example)}</code>`;

            return bot.sendMessage(chatId, detailMsg, {
                parse_mode: 'HTML',
                reply_markup: {
                    inline_keyboard: [[{ text: '🏠 Open Full Menu', callback_data: 'hlp_home' }]]
                }
            });
        }

        // 📜 Interactive Category Home Menu
        const home = buildHomeView(bot, userName, role, commands);
        return bot.sendMessage(chatId, home.text, {
            parse_mode: 'HTML',
            disable_web_page_preview: true,
            reply_markup: home.reply_markup
        });
    });

    // =====================================
    // 🔘 INLINE HELP NAVIGATION
    // =====================================
    bot.on('callback_query', async (query) => {
        const data = query.data || '';
        if (!data.startsWith('hlp_')) return;

        bot.answerCallbackQuery(query.id).catch(() => {});

        const msg = query.message;
        const chatId = msg.chat.id;
        const userId = query.from.id;
        const userName = query.from.first_name || 'User';
        const role = getUserRole(bot, userId);
        const commands = getLiveCommands(bot, role.level);

        let view;
        if (data === 'hlp_home') {
            view = buildHomeView(bot, userName, role, commands);
        } else if (data.startsWith('hlp_cat_')) {
            const catId = data.replace('hlp_cat_', '');
            view = buildCategoryView(catId, commands);
        } else if (data.startsWith('hlp_all_')) {
            const page = parseInt(data.replace('hlp_all_', ''), 10) || 0;
            view = buildAllCommandsPage(commands, page);
        } else {
            return;
        }

        bot.editMessageText(view.text, {
            chat_id: chatId,
            message_id: msg.message_id,
            parse_mode: 'HTML',
            disable_web_page_preview: true,
            reply_markup: view.reply_markup
        }).catch(() => {});
    });

    // =====================================
    // 🆔 MYID COMMAND
    // =====================================
    bot.onText(/^\/myid$/i, (msg) => {
        const chatId = msg.chat.id;
        const userId = msg.from.id;
        const firstName = escapeHtml(msg.from.first_name || 'Unknown');
        const username = msg.from.username ? `@${msg.from.username}` : 'N/A';
        const isPremium = msg.from.is_premium ? 'PRO ⭐' : 'Standard';
        const role = getUserRole(bot, userId);

        const text =
            `❖ <b>DIGITAL PROFILE</b>\n` +
            `──────────────────────\n` +
            `› <b>Name:</b> ${firstName}\n` +
            `› <b>Alias:</b> ${username}\n` +
            `› <b>UID:</b> <code>${userId}</code>\n` +
            `› <b>Role:</b> <b>${role.name}</b>\n` +
            `› <b>Tier:</b> ${isPremium}\n` +
            `──────────────────────`;

        bot.sendMessage(chatId, text, { parse_mode: 'HTML' });
    });
};
