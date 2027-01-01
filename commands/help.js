const fs = require('fs');
const path = require('path');
const config = require('../config');
const pkg = require('../package.json');

const OWNER_ID = Number(config.ownerId);

// =====================================
// 📚 CATEGORY DEFINITIONS
// =====================================
const CATEGORIES = [
    { id: 'dl',    short: 'Media & DL',  title: 'DOWNLOADERS & MEDIA',   icon: '📥', level: 0 },
    { id: 'group', short: 'Group Mod',   title: 'GROUP AUTO-MODERATION', icon: '👥', level: 0 },
    { id: 'ai',    short: 'AI Studio',   title: 'AI & GENERATORS',       icon: '🤖', level: 0 },
    { id: 'store', short: 'File Store',  title: 'FILE STORE & SOCIAL',   icon: '🗄️', level: 0 },
    { id: 'util',  short: 'Utilities',   title: 'SMART UTILITIES',       icon: '🛠️', level: 0 },
    { id: 'recon', short: 'Recon',       title: 'RECON & LOOKUP',        icon: '🔍', level: 0 },
    { id: 'other', short: 'Custom',      title: 'CUSTOM & AUTO-LOADED',  icon: '🧩', level: 0 },
    { id: 'admin', short: 'Admin',       title: 'ADMIN CONTROLS',        icon: '🛡️', level: 2 },
    { id: 'owner', short: 'Owner',       title: 'OWNER CORE',            icon: '⚡', level: 3 }
];

// =====================================
// 📖 COMMAND METADATA (Auto-Discovery covers any unlisted new command too!)
// =====================================
const COMMAND_META = {
    // --- Utilities & Core ---
    start:      { cat: 'util',  level: 0, usage: '/start', desc: 'Open the interactive welcome & command menu.', example: '/start' },
    help:       { cat: 'util',  level: 0, usage: '/help [command]', desc: 'Browse categories or inspect any command in detail.', example: '/help yt' },
    myid:       { cat: 'util',  level: 0, usage: '/myid', desc: 'View your Telegram profile, UID, role & tier.', example: '/myid' },
    id:         { cat: 'util',  level: 0, usage: '/id [reply]', desc: 'Get Your UID, Chat ID & replied user ID.', example: '/id' },
    stats:      { cat: 'util',  level: 0, usage: '/stats', desc: 'Check live server RAM, CPU, uptime & bot metrics.', example: '/stats' },
    ping:       { cat: 'util',  level: 0, usage: '/ping', desc: 'Check Telegram API latency & bot uptime.', example: '/ping' },
    poll:       { cat: 'util',  level: 0, usage: '/poll Q | Opt1 | Opt2', desc: 'Create an interactive Telegram poll.', example: '/poll Best OS? | Linux | Windows' },
    remind:     { cat: 'util',  level: 0, usage: '/remind <10m|2h> <text>', desc: 'Set a timed reminder (5s up to 12h).', example: '/remind 15m Check server' },
    calc:       { cat: 'util',  level: 0, usage: '/calc <expr>', desc: 'Safe math calculator supporting + - * / % ^ ().', example: '/calc (12 * 8) + 4' },
    pass:       { cat: 'util',  level: 0, usage: '/pass [length]', desc: 'Generate a strong cryptographic password.', example: '/pass 20' },
    base64:     { cat: 'util',  level: 0, usage: '/base64 <enc|dec> <text>', desc: 'Encode or decode Base64 text instantly.', example: '/base64 enc Hello' },
    hash:       { cat: 'util',  level: 0, usage: '/hash <md5|sha256> <text>', desc: 'Generate MD5, SHA256 or SHA512 hash.', example: '/hash sha256 secret' },
    wiki:       { cat: 'util',  level: 0, usage: '/wiki <topic>', desc: 'Fetch instant Wikipedia summary.', example: '/wiki Node.js' },
    quote:      { cat: 'util',  level: 0, usage: '/quote', desc: 'Get a random tech or motivational quote.', example: '/quote' },
    choose:     { cat: 'util',  level: 0, usage: '/choose A | B | C', desc: 'Randomly pick one option from your list.', example: '/choose Coffee | Tea' },
    coin:       { cat: 'util',  level: 0, usage: '/coin', desc: 'Flip a virtual coin (Heads or Tails).', example: '/coin' },
    dice:       { cat: 'util',  level: 0, usage: '/dice', desc: 'Roll an animated Telegram dice.', example: '/dice' },
    qr:         { cat: 'util',  level: 0, usage: '/qr <text_or_link>', desc: 'Generate an HD QR code image.', example: '/qr https://cathaxor.com' },
    short:      { cat: 'util',  level: 0, usage: '/short <url>', desc: 'Shorten long URLs via TinyURL.', example: '/short https://example.com/long' },
    ip:         { cat: 'util',  level: 0, usage: '/ip <address>', desc: 'Lookup country, city & ISP for any IP.', example: '/ip 8.8.8.8' },
    tr:         { cat: 'util',  level: 0, usage: '/tr <lang> <text>', desc: 'Translate text into any language (ISO code).', example: '/tr bn Good morning' },
    dict:       { cat: 'util',  level: 0, usage: '/dict <word>', desc: 'English dictionary meaning, phonetic & example.', example: '/dict resilient' },
    weather:    { cat: 'util',  level: 0, usage: '/weather <city>', desc: 'Check live temperature & weather forecast.', example: '/weather Dhaka' },
    encode:     { cat: 'util',  level: 0, usage: '/encode', desc: 'Obfuscate an uploaded .js JavaScript file.', example: '/encode (then send .js)' },
    obfuscate:  { cat: 'util',  level: 0, usage: '/obfuscate <code>', desc: 'Obfuscate inline/replied JS code.', example: '/obfuscate console.log("hi")' },

    // --- Marketplace Official Plugins (auto-appear when installed) ---
    sticker:       { cat: 'util',  level: 0, usage: '/sticker <keyword>', desc: 'Search Telegram sticker packs with 1-tap Add & WebP preview.', example: '/sticker cat' },
    brat:          { cat: 'util',  level: 0, usage: '/brat <text>', desc: 'Generate viral Brat meme PNG & 1-tap Telegram sticker.', example: '/brat SuperBotTG' },
    tweet:         { cat: 'util',  level: 0, usage: '/tweet Name | user | text', desc: 'Create a realistic verified Dark/Light Tweet card.', example: '/tweet CatHaxor | cathaxor | Hello World!' },
    spocard:       { cat: 'util',  level: 0, usage: '/spocard Song | Artist | Album', desc: 'Generate an HD Spotify Now-Playing card image.', example: '/spocard Starboy | The Weeknd | Starboy' },
    flagquiz:      { cat: 'group', level: 0, usage: '/flagquiz', desc: 'Interactive Guess-the-Flag quiz game for groups & DMs.', example: '/flagquiz' },
    logoquiz:      { cat: 'group', level: 0, usage: '/logoquiz', desc: 'Interactive Brand Logo quiz game for groups & DMs.', example: '/logoquiz' },
    mathquiz:      { cat: 'group', level: 0, usage: '/mathquiz', desc: 'Interactive Speed Math quiz challenge with live timer.', example: '/mathquiz' },
    prayer:        { cat: 'util',  level: 0, usage: '/prayer [city]', desc: 'Live daily prayer times (Fajr–Isha), Sehri/Iftar & Hijri date.', example: '/prayer Dhaka' },
    nextprayer:    { cat: 'util',  level: 0, usage: '/nextprayer [city]', desc: 'Check the exact next upcoming Namaz/Waqt time.', example: '/nextprayer Dhaka' },
    prayermonth:   { cat: 'util',  level: 0, usage: '/prayermonth [city] [month] [year]', desc: 'Paginated monthly prayer & Sehri/Iftar calendar.', example: '/prayermonth Dhaka' },
    ramadan:       { cat: 'util',  level: 0, usage: '/ramadan [city]', desc: 'Monthly Sehri, Fajr, Maghrib & Iftar timetable.', example: '/ramadan Dhaka' },
    qibla:         { cat: 'util',  level: 0, usage: '/qibla [city | lat lng]', desc: 'Exact Qibla direction angle, distance to Kaaba & live PNG compass.', example: '/qibla Dhaka' },
    asma:          { cat: 'util',  level: 0, usage: '/asma [1-99 | random | word]', desc: '99 Names of Allah (Asma Al-Husna) interactive viewer & search.', example: '/asma 1' },
    '99names':     { cat: 'util',  level: 0, usage: '/99names [page]', desc: 'Browse all 99 Names of Allah with Arabic & meanings.', example: '/99names' },
    hijri:         { cat: 'util',  level: 0, usage: '/hijri', desc: 'Today Hijri date, converter, 12 Islamic months & upcoming holidays.', example: '/hijri' },
    gtoh:          { cat: 'util',  level: 0, usage: '/gtoh <DD-MM-YYYY>', desc: 'Convert any Gregorian date into Hijri Islamic date.', example: '/gtoh 21-12-2026' },
    htog:          { cat: 'util',  level: 0, usage: '/htog <DD-MM-YYYY>', desc: 'Convert any Hijri Islamic date into Gregorian date.', example: '/htog 01-09-1448' },
    holidays:      { cat: 'util',  level: 0, usage: '/holidays', desc: 'View next Hijri holiday & special Islamic days.', example: '/holidays' },
    islamicmonths: { cat: 'util',  level: 0, usage: '/islamicmonths', desc: 'List all 12 Islamic (Hijri) months in Arabic & English.', example: '/islamicmonths' },
    quran:         { cat: 'util',  level: 0, usage: '/quran [surah:ayah | random | search <word>]', desc: 'Read Al-Quran with Arabic, Bangla, English & Tilawat MP3 audio.', example: '/quran 2:255' },
    ayah:          { cat: 'util',  level: 0, usage: '/ayah [surah:ayah | random]', desc: 'Fetch any Quran Ayah with Bangla translation & Mishary Alafasy audio.', example: '/ayah 2:255' },
    surah:         { cat: 'util',  level: 0, usage: '/surah [1-114]', desc: 'Browse all 114 Surahs or read any Surah with Bangla & English.', example: '/surah 112' },
    crypto:        { cat: 'util',  level: 0, usage: '/crypto [coin]', desc: 'Live BTC, ETH, TON, SOL prices in USD & BDT.', example: '/crypto btc' },
    rate:       { cat: 'util',  level: 0, usage: '/rate [amt] [from] [to]', desc: 'Live currency exchange converter (USD/BDT/EUR).', example: '/rate 100 USD BDT' },
    technews:   { cat: 'util',  level: 0, usage: '/technews', desc: 'Top trending tech & developer stories (HackerNews).', example: '/technews' },
    giveaway:   { cat: 'group', level: 0, usage: '/giveaway <prize>', desc: 'Host an interactive 1-click Join & Draw giveaway.', example: '/giveaway 1 Month VIP' },
    font:       { cat: 'util',  level: 0, usage: '/font <text>', desc: 'Transform text into 6 stylish Unicode fonts.', example: '/font SuperBotTG' },
    truth:      { cat: 'util',  level: 0, usage: '/truth', desc: 'Get a random fun Truth question for group games.', example: '/truth' },
    dare:       { cat: 'util',  level: 0, usage: '/dare', desc: 'Get a random fun Dare challenge for group games.', example: '/dare' },
    '8ball':    { cat: 'util',  level: 0, usage: '/8ball <question>', desc: 'Ask the Magic 8-Ball any yes/no question.', example: '/8ball Will it rain today?' },
    love:       { cat: 'util',  level: 0, usage: '/love <name1> & <name2>', desc: 'Calculate fun love compatibility meter.', example: '/love Romeo & Juliet' },
    time:       { cat: 'util',  level: 0, usage: '/time', desc: 'Live world clocks for Dhaka, London, NY, Tokyo & Makkah.', example: '/time' },

    // --- Group Management & Auto-Mod ---
    welcome:    { cat: 'group', level: 0, usage: '/welcome [on|off|text]', desc: 'Enable, disable, or customize group welcome.', example: '/welcome Welcome {name}!' },
    goodbye:    { cat: 'group', level: 0, usage: '/goodbye [on|off|text]', desc: 'Send auto farewell when a member leaves.', example: '/goodbye on' },
    antilink:   { cat: 'group', level: 0, usage: '/antilink [on|off]', desc: 'Auto-delete links posted by non-admins.', example: '/antilink on' },
    autokick:   { cat: 'group', level: 0, usage: '/autokick [on|off|limit]', desc: 'Auto-kick repeat offenders at warning limit.', example: '/autokick 3' },
    antiflood:  { cat: 'group', level: 0, usage: '/antiflood [on|off|limit]', desc: 'Block rapid spam flooding automatically.', example: '/antiflood 6' },
    addword:    { cat: 'group', level: 0, usage: '/addword <word>', desc: 'Add a word to the group auto-delete filter.', example: '/addword spamword' },
    delword:    { cat: 'group', level: 0, usage: '/delword <word>', desc: 'Remove a word from the badword filter.', example: '/delword spamword' },
    wordlist:   { cat: 'group', level: 0, usage: '/wordlist', desc: 'List all blocked words in this group.', example: '/wordlist' },
    save:       { cat: 'group', level: 0, usage: '/save <name> <text>', desc: 'Save a chat note (retrieve via #name).', example: '/save site https://cathaxor.com' },
    note:       { cat: 'group', level: 0, usage: '/note <name>', desc: 'Fetch a saved note (or type #name).', example: '/note site' },
    notes:      { cat: 'group', level: 0, usage: '/notes', desc: 'List all saved notes in this chat.', example: '/notes' },
    delnote:    { cat: 'group', level: 0, usage: '/delnote <name>', desc: 'Delete a saved note.', example: '/delnote site' },
    filter:     { cat: 'group', level: 0, usage: '/filter keyword | reply', desc: 'Auto-reply whenever someone says a keyword.', example: '/filter help | Type /help!' },
    filters:    { cat: 'group', level: 0, usage: '/filters', desc: 'List all active auto-reply filters.', example: '/filters' },
    delfilter:  { cat: 'group', level: 0, usage: '/delfilter <keyword>', desc: 'Delete an auto-reply keyword filter.', example: '/delfilter help' },
    kick:       { cat: 'group', level: 0, usage: '/kick [reply/uid]', desc: 'Kick a member from the group.', example: 'Reply with /kick' },
    kickme:     { cat: 'group', level: 0, usage: '/kickme', desc: 'Kick yourself out of the group.', example: '/kickme' },
    ban:        { cat: 'group', level: 0, usage: '/ban [reply/uid]', desc: 'Permanently ban a member from the group.', example: 'Reply with /ban' },
    unban:      { cat: 'group', level: 0, usage: '/unban <uid>', desc: 'Unban a previously banned user ID.', example: '/unban 123456789' },
    mute:       { cat: 'group', level: 0, usage: '/mute [min] (reply)', desc: 'Mute a member permanently or for N minutes.', example: 'Reply with /mute 15' },
    unmute:     { cat: 'group', level: 0, usage: '/unmute [reply/uid]', desc: 'Restore messaging permissions to a user.', example: 'Reply with /unmute' },
    warn:       { cat: 'group', level: 0, usage: '/warn [reason] (reply)', desc: 'Warn a member (auto-kick/mute at limit).', example: 'Reply with /warn Spam' },
    unwarn:     { cat: 'group', level: 0, usage: '/unwarn (reply)', desc: 'Remove 1 warning from a member.', example: 'Reply with /unwarn' },
    warns:      { cat: 'group', level: 0, usage: '/warns [reply]', desc: 'Check warning count for a user.', example: '/warns' },
    pin:        { cat: 'group', level: 0, usage: '/pin (reply)', desc: 'Pin the replied message in the group.', example: 'Reply with /pin' },
    unpin:      { cat: 'group', level: 0, usage: '/unpin [reply]', desc: 'Unpin the replied or latest pinned message.', example: '/unpin' },
    del:        { cat: 'group', level: 0, usage: '/del (reply)', desc: 'Delete the replied message immediately.', example: 'Reply with /del' },
    purge:      { cat: 'group', level: 0, usage: '/purge [count|reply]', desc: 'Bulk delete recent messages (up to 100).', example: '/purge 15' },
    promote:    { cat: 'group', level: 0, usage: '/promote (reply)', desc: 'Promote a member to Group Admin.', example: 'Reply with /promote' },
    demote:     { cat: 'group', level: 0, usage: '/demote (reply)', desc: 'Demote a Group Admin back to member.', example: 'Reply with /demote' },
    lock:       { cat: 'group', level: 0, usage: '/lock <links|media|stickers|all>', desc: 'Lock links, media, stickers, or all chat.', example: '/lock stickers' },
    unlock:     { cat: 'group', level: 0, usage: '/unlock <links|media|stickers|all>', desc: 'Unlock a chat restriction.', example: '/unlock stickers' },
    rules:      { cat: 'group', level: 0, usage: '/rules [set <text>]', desc: 'View or update group rules.', example: '/rules set Be respectful!' },
    groupinfo:  { cat: 'group', level: 0, usage: '/groupinfo', desc: 'Show group ID, members, locks & automod.', example: '/groupinfo' },
    userinfo:   { cat: 'group', level: 0, usage: '/userinfo [reply]', desc: 'Inspect user UID, role & warnings.', example: 'Reply with /userinfo' },
    admins:     { cat: 'group', level: 0, usage: '/admins', desc: 'List all human admins in the group.', example: '/admins' },

    // --- Downloaders & Media ---
    yt:         { cat: 'dl',    level: 0, usage: '/yt <youtube_url>', desc: 'Download YouTube videos & Shorts (auto-detects links in chat too!).', example: '/yt https://youtube.com/shorts/abc123' },
    yta:        { cat: 'dl',    level: 0, usage: '/yta <youtube_url>', desc: 'Extract high-quality M4A audio from YouTube.', example: '/yta https://youtu.be/dQw4w9WgXcQ' },
    dl:         { cat: 'dl',    level: 0, usage: '/dl <video_url>', desc: 'All-in-one downloader (YouTube, FB, TikTok & more).', example: '/dl https://...' },
    fbdl:       { cat: 'dl',    level: 0, usage: '/fbdl <fb_url>', desc: 'Download Facebook videos & reels in HD/SD.', example: '/fbdl https://fb.watch/...' },
    tikdl:      { cat: 'dl',    level: 0, usage: '/tikdl <tiktok_url>', desc: 'Download TikTok videos without watermark.', example: '/tikdl https://vt.tiktok.com/...' },
    spo:        { cat: 'dl',    level: 0, usage: '/spo <spotify_url>', desc: 'Download Spotify track directly as audio.', example: '/spo https://open.spotify.com/track/...' },
    song:       { cat: 'dl',    level: 0, usage: '/song <song name>', desc: 'Search any song by name & download HD audio in 1 tap.', example: '/song Alan Walker Faded' },
    lyrics:     { cat: 'dl',    level: 0, usage: '/lyrics <song name>', desc: 'Fetch instant song lyrics + 1-tap audio download.', example: '/lyrics Kesariya Arijit Singh' },
    topdf:      { cat: 'util',  level: 0, usage: '/topdf [filename]', desc: 'Convert 1–30 photos into a crisp A4 or Auto-Fit PDF.', example: '/topdf Physics Notes' },
    img:        { cat: 'dl',    level: 0, usage: '/img (reply photo)', desc: '7-in-1 VIP AI Image Studio (Upscale, Enhance, OCR, Remove BG).', example: 'Reply to photo with /img' },
    upload:     { cat: 'dl',    level: 0, usage: '/upload (reply photo)', desc: 'Upload photo to ImgBB for direct/HTML/BBCode links.', example: 'Reply to photo with /upload' },
    tts:        { cat: 'dl',    level: 0, usage: '/tts <text>', desc: 'Convert Bengali/English text into a voice note.', example: '/tts Hello welcome!' },
    tinyasr:    { cat: 'ai',    level: 0, usage: '/tinyasr [lang|offline] (reply voice/song/video)  |  /stt', desc: '99+ Language Voice & Song Transcriber — Whisper Large v3 Pro + Telegram TinyASR Offline WASM (M4A/MP3/OGG/MP4).', example: 'Reply to any song or voice note with /tinyasr' },
    text2voice: { cat: 'dl',    level: 0, usage: '/text2voice [lang] (reply .txt)', desc: 'Convert a .txt file into a full MP3 audio.', example: 'Reply .txt with /text2voice bn' },

    // --- AI & Generators ---
    prp:        { cat: 'ai',    level: 0, usage: '/prp <question>', desc: 'Ask Perplexity AI for researched answers.', example: '/prp Latest Node.js LTS' },
    gem:        { cat: 'ai',    level: 0, usage: '/gem [question]  |  /ai [question]', desc: 'Multi-Model AI Studio (Flash, Deep Study & Coder Pro) with 1-tap switcher.', example: '/gem Explain Docker in Bangla' },
    tr:         { cat: 'util',  level: 0, usage: '/tr [lang] <text> (or reply)', desc: 'Smart Translator (20+ languages, auto 🇧🇩⇄🇺🇸, 1-tap switcher & 🔊 Voice).', example: '/tr bn Good morning friend' },
    tldr:       { cat: 'ai',    level: 0, usage: '/tldr [bn|en] <url|text> (or reply)', desc: 'Summarize YouTube transcripts, web articles, long texts & .txt files via AI.', example: '/tldr https://youtu.be/aircAruvnKk' },
    ocr:        { cat: 'ai',    level: 0, usage: '/ocr (reply photo)', desc: 'Extract Bangla, English, Arabic & math text from any photo or note.', example: 'Reply to photo with /ocr' },
    solve:      { cat: 'ai',    level: 0, usage: '/solve [question] (or reply photo)', desc: 'AI Study Solver — solves math, science, MCQ & code photos step-by-step.', example: 'Reply to math photo with /solve' },
    gpt:        { cat: 'ai',    level: 0, usage: '/gpt <question>', desc: 'Ask ChatGPT (VIP/Admin) for code & help.', example: '/gpt Write an Express route' },
    flux:       { cat: 'ai',    level: 0, usage: '/flux <prompt>', desc: 'Generate HD AI images with FLUX.', example: '/flux Cyberpunk Dhaka night' },
    deepimg:    { cat: 'ai',    level: 0, usage: '/deepimg <prompt>', desc: 'Generate AI artwork with DeepImg.', example: '/deepimg Futuristic city' },
    sora:       { cat: 'ai',    level: 0, usage: '/sora <prompt>', desc: 'Generate AI visuals with Sora.', example: '/sora Astronaut riding a horse' },

    // --- File Store & Social ---
    store:      { cat: 'store', level: 0, usage: '/store [note] (or reply/caption a file)', desc: 'Upload 1 or multiple files & get permanent SHA-256 Hash + Share Link.', example: '/store (then send file, or reply with /store)' },
    get:        { cat: 'store', level: 0, usage: '/get <hash>  |  /file [hash]', desc: 'Download a saved file by Hash/Link, or use /file alone to upload.', example: '/get 4A9F2C81B0E3' },
    fileinfo:   { cat: 'store', level: 0, usage: '/fileinfo <hash>', desc: 'Check file name, size & download count.', example: '/fileinfo 4A9F2C81B0E3' },
    myfiles:    { cat: 'store', level: 0, usage: '/myfiles', desc: 'List all files you uploaded to File Store.', example: '/myfiles' },
    delfile:    { cat: 'store', level: 0, usage: '/delfile <hash>', desc: 'Delete your uploaded file from File Store.', example: '/delfile 4A9F2C81B0E3' },
    drop:       { cat: 'store', level: 0, usage: '/drop (reply file)', desc: 'Drop a secret file into Vault & get a 6-char code.', example: 'Reply to file with /drop' },
    pickup:     { cat: 'store', level: 0, usage: '/pickup <code>', desc: 'Retrieve a secret Vault drop by code.', example: '/pickup A7F2B9' },
    chat:       { cat: 'store', level: 0, usage: '/chat', desc: 'Start a random anonymous 1-on-1 chat.', example: '/chat' },
    skip:       { cat: 'store', level: 0, usage: '/skip', desc: 'Skip current anonymous chat partner.', example: '/skip' },
    stop:       { cat: 'store', level: 0, usage: '/stop', desc: 'End your anonymous chat session.', example: '/stop' },
    tempmail:   { cat: 'store', level: 0, usage: '/tempmail', desc: 'Generate a disposable temporary email.', example: '/tempmail' },
    inbox:      { cat: 'store', level: 0, usage: '/inbox <email>', desc: 'Check messages in your temp mail inbox.', example: '/inbox user@mail.tm' },
    read:       { cat: 'store', level: 0, usage: '/read <email> <id>', desc: 'Read a specific temp mail message.', example: '/read user@mail.tm 65abc...' },
    secret:     { cat: 'store', level: 0, usage: '/secret', desc: 'Verify VIP access & exclusive perks.', example: '/secret' },

    // --- Recon & Lookup ---
    igstalk:    { cat: 'recon', level: 0, usage: '/igstalk <username>', desc: 'View public Instagram profile stats.', example: '/igstalk abdullah_trzz' },
    ttstalk:    { cat: 'recon', level: 0, usage: '/ttstalk <username>', desc: 'View public TikTok profile stats.', example: '/ttstalk tiktok' },
    ghstalk:    { cat: 'recon', level: 0, usage: '/ghstalk <username>  |  /github <user>', desc: 'Inspect GitHub profile, repos, bio & followers.', example: '/ghstalk CATHAXOR' },
    subdomains: { cat: 'recon', level: 0, usage: '/subdomains <domain>', desc: 'Scan public certificate logs & subdomains for any domain.', example: '/subdomains cathaxor.com' },
    ssweb:      { cat: 'util',  level: 0, usage: '/ssweb <url>  |  /screenshot <url>', desc: 'Capture live Desktop/Mobile website screenshot (Light/Dark).', example: '/ssweb cathaxor.com' },
    pinterest:  { cat: 'dl',    level: 0, usage: '/pinterest <query>  |  /imgsearch <query>', desc: 'Search HD Pinterest & Bing images with Prev/Next gallery.', example: '/pinterest cyberpunk wallpaper' },
    country:    { cat: 'util',  level: 0, usage: '/country <name>', desc: 'Get country flag, capital, calling code, area & map link.', example: '/country Bangladesh' },
    site:       { cat: 'recon', level: 0, usage: '/site <domain>', desc: 'Scan website IP, geo, latency & security headers.', example: '/site cathaxor.com' },
    bin:        { cat: 'recon', level: 0, usage: '/bin <6-8 digits>', desc: 'Lookup Bank Identification Number (BIN) info.', example: '/bin 457173' },
    gen:        { cat: 'recon', level: 0, usage: '/gen <bin>', desc: 'Generate Luhn-valid test card numbers.', example: '/gen 457173' },
    namso:      { cat: 'recon', level: 0, usage: '/namso <pattern>', desc: 'Pattern-based test card generator.', example: '/namso 457173xxxxxxxxxx' },
    fake:       { cat: 'recon', level: 0, usage: '/fake [country]', desc: 'Generate random QA test identity & address.', example: '/fake US' },
    toolx:      { cat: 'recon', level: 0, usage: '/toolx', desc: 'Browse cybersecurity & recon references.', example: '/toolx' },

    // --- Admin Commands (Level 2) ---
    broadcast:  { cat: 'admin', level: 2, usage: '/broadcast', desc: 'Broadcast message/media to all users & groups.', example: '/broadcast' },
    userlist:   { cat: 'admin', level: 2, usage: '/userlist', desc: 'View registered users & groups count.', example: '/userlist' },
    schedules:  { cat: 'admin', level: 2, usage: '/schedules', desc: 'View, test, pause/resume or delete Scheduled Auto-Posts.', example: '/schedules' },
    chatid:     { cat: 'util',  level: 0, usage: '/chatid [reply fwd]', desc: 'Get Group or forwarded Channel ID (-100...) for Auto-Post.', example: '/chatid' },
    addvip:     { cat: 'admin', level: 2, usage: '/addvip <uid>', desc: 'Grant VIP access to a user ID.', example: '/addvip 123456789' },
    delvip:     { cat: 'admin', level: 2, usage: '/delvip <uid>', desc: 'Revoke VIP access from a user ID.', example: '/delvip 123456789' },
    viplist:    { cat: 'admin', level: 2, usage: '/viplist', desc: 'List all VIP user IDs.', example: '/viplist' },

    // --- Owner Commands (Level 3) ---
    addadmin:   { cat: 'owner', level: 3, usage: '/addadmin <uid>', desc: 'Promote a user ID to Bot Admin.', example: '/addadmin 123456789' },
    deladmin:   { cat: 'owner', level: 3, usage: '/deladmin <uid>', desc: 'Demote an Admin back to regular user.', example: '/deladmin 123456789' },
    adminlist:  { cat: 'owner', level: 3, usage: '/adminlist', desc: 'List all configured Bot Admins.', example: '/adminlist' },
    run:        { cat: 'owner', level: 3, usage: '/run <lang> <code>', desc: 'Execute script on host server (Host Owner).', example: '/run js console.log(1+1)' },
    addcmd:     { cat: 'owner', level: 3, usage: '/addcmd', desc: 'Upload a .js file to hot-load live (Host Owner).', example: '/addcmd' },
    backup:     { cat: 'owner', level: 3, usage: '/backup', desc: 'Create and download isolated ZIP backup.', example: '/backup' },
    autoreset:  { cat: 'owner', level: 3, usage: '/autoreset [on|off]', desc: 'Toggle automatic scheduled restarts.', example: '/autoreset on' },
    restart:    { cat: 'owner', level: 3, usage: '/restart', desc: 'Restart the bot instance immediately.', example: '/restart' }
};

const escapeHtml = (str = '') =>
    String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const getUserRole = (bot, userId) => {
    const uid = Number(userId);
    const isOwner = typeof bot.isOwner === 'function' ? bot.isOwner(uid) : uid === OWNER_ID;
    if (isOwner) return { level: 3, name: 'OWNER', badge: '👑 OWNER' };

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
    if (isAdmin) return { level: 2, name: 'ADMIN', badge: '🛡️ ADMIN' };

    const isVip = typeof bot.isVipOrAdmin === 'function' ? bot.isVipOrAdmin(uid) : false;
    if (isVip) return { level: 1, name: 'VIP', badge: '💎 VIP' };

    return { level: 0, name: 'USER', badge: '👤 USER' };
};

// Automatically discover every enabled command + Web Dashboard custom commands for THIS bot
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
                : `Auto-loaded command from "${info.moduleName}.js". Send /${cmd} to try it.`,
            example: meta ? meta.example : `/${cmd}`
        });
    }

    // Include custom commands created from the Web Dashboard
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
            desc: c.description || 'Custom command configured from Web Dashboard.',
            example: `/${trigger}`
        });
    }

    return entries;
};

const findCommandByQuery = (commands, query) => {
    const q = query.replace(/^\//, '').trim().toLowerCase();
    return commands.find(c => c.cmd === q || c.aliases.includes(q));
};

// =====================================
// 🎨 MODERN INTERACTIVE HELP VIEWS
// =====================================
const buildHomeView = (bot, userName, role, commands) => {
    const settings = typeof bot.getSettings === 'function' ? bot.getSettings() : {};
    const botTitle = escapeHtml(settings.botName || 'SuperBotTG');
    const footer = escapeHtml(settings.brandFooter || '⚡ Powered by SuperBotTG');

    const grouped = new Map();
    commands.forEach(c => {
        if (!grouped.has(c.cat)) grouped.set(c.cat, []);
        grouped.get(c.cat).push(c);
    });

    const activeCats = CATEGORIES.filter(cat => role.level >= cat.level && (grouped.get(cat.id)?.length || 0) > 0);
    const catSummary = activeCats
        .map((cat, idx) => {
            const branch = idx === activeCats.length - 1 ? '└' : '├';
            return `${branch} ${cat.icon} <b>${cat.short}</b> · <code>${grouped.get(cat.id).length}</code>`;
        })
        .join('\n');

    const text =
        `⚡ <b>${botTitle}</b>  ·  <code>v${escapeHtml(pkg.version)}</code>\n\n` +
        `<blockquote>👋 <b>Welcome, ${escapeHtml(userName)}!</b>\n` +
        `${role.badge}  |  📦 <b>${commands.length}</b> Active Commands</blockquote>\n\n` +
        `<b>📂 Command Categories</b>\n` +
        `${catSummary}\n\n` +
        `<blockquote>💡 <b>Quick Tips</b>\n` +
        `• Tap any button below to explore commands\n` +
        `• Send <code>/help yt</code> or <code>/help store</code> for usage\n` +
        `• Paste any YouTube, Shorts, FB or TikTok link directly for auto-download!</blockquote>\n` +
        `<i>${footer}</i>`;

    // Crisp 2-column category keyboard
    const keyboard = [];
    for (let i = 0; i < activeCats.length; i += 2) {
        const row = [];
        const c1 = activeCats[i];
        row.push({ text: `${c1.icon} ${c1.short} (${grouped.get(c1.id).length})`, callback_data: `hlp_cat_${c1.id}_0` });
        if (activeCats[i + 1]) {
            const c2 = activeCats[i + 1];
            row.push({ text: `${c2.icon} ${c2.short} (${grouped.get(c2.id).length})`, callback_data: `hlp_cat_${c2.id}_0` });
        }
        keyboard.push(row);
    }

    keyboard.push([
        { text: `📋 All Commands (${commands.length})`, callback_data: 'hlp_all_0' },
        { text: '🚀 Quick Guide', callback_data: 'hlp_guide' }
    ]);
    keyboard.push([
        { text: '👤 My Profile', callback_data: 'hlp_profile' },
        { text: '✖️ Close', callback_data: 'hlp_close' }
    ]);

    return { text, reply_markup: { inline_keyboard: keyboard } };
};

const buildCategoryView = (bot, catId, commands, page = 0) => {
    const PAGE_SIZE = 10;
    const cat = CATEGORIES.find(c => c.id === catId) || { icon: '🧩', title: 'COMMANDS', short: 'Commands' };
    const list = commands.filter(c => c.cat === catId);
    const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    const safePage = Math.max(0, Math.min(page, totalPages - 1));
    const slice = list.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

    const settings = typeof bot.getSettings === 'function' ? bot.getSettings() : {};
    const footer = escapeHtml(settings.brandFooter || '⚡ Powered by SuperBotTG');

    const body = slice.map(item => {
        const aliasStr = item.aliases.length > 0
            ? ` <i>(${item.aliases.slice(0, 2).map(a => '/' + a).join(', ')})</i>`
            : '';
        return `▸ <code>${escapeHtml(item.usage)}</code>${aliasStr}\n   <i>${escapeHtml(item.desc)}</i>`;
    }).join('\n\n');

    const pageBadge = totalPages > 1 ? `  ·  <code>Page ${safePage + 1}/${totalPages}</code>` : '';
    const text =
        `${cat.icon} <b>${cat.title}</b> (${list.length})${pageBadge}\n\n` +
        `<blockquote>${body || '<i>No commands in this category.</i>'}</blockquote>\n\n` +
        `💡 <i>Tip: Type <code>/help &lt;command&gt;</code> for an example.</i>\n` +
        `<i>${footer}</i>`;

    const keyboard = [];
    if (totalPages > 1) {
        const nav = [];
        if (safePage > 0) nav.push({ text: '◀ Prev', callback_data: `hlp_cat_${catId}_${safePage - 1}` });
        nav.push({ text: `${safePage + 1} / ${totalPages}`, callback_data: 'hlp_noop' });
        if (safePage < totalPages - 1) nav.push({ text: 'Next ▶', callback_data: `hlp_cat_${catId}_${safePage + 1}` });
        keyboard.push(nav);
    }

    keyboard.push([
        { text: '🏠 Home', callback_data: 'hlp_home' },
        { text: '📋 All', callback_data: 'hlp_all_0' },
        { text: '✖️ Close', callback_data: 'hlp_close' }
    ]);

    return { text, reply_markup: { inline_keyboard: keyboard } };
};

const buildAllCommandsPage = (bot, commands, page = 0) => {
    const PAGE_SIZE = 12;
    const totalPages = Math.max(1, Math.ceil(commands.length / PAGE_SIZE));
    const safePage = Math.max(0, Math.min(page, totalPages - 1));
    const slice = commands.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

    const rows = slice.map((item, i) => {
        const num = safePage * PAGE_SIZE + i + 1;
        return `<b>${num}.</b> <code>${escapeHtml(item.usage)}</code>\n   <i>${escapeHtml(item.desc)}</i>`;
    }).join('\n');

    const text =
        `📋 <b>ALL LIVE COMMANDS</b>  ·  <code>Page ${safePage + 1}/${totalPages}</code>\n\n` +
        `<blockquote>${rows}</blockquote>\n\n` +
        `💡 <i>Type <code>/help &lt;cmd&gt;</code> for full details &amp; example.</i>`;

    const navRow = [];
    if (safePage > 0) navRow.push({ text: '◀ Prev', callback_data: `hlp_all_${safePage - 1}` });
    navRow.push({ text: `${safePage + 1} / ${totalPages}`, callback_data: 'hlp_noop' });
    if (safePage < totalPages - 1) navRow.push({ text: 'Next ▶', callback_data: `hlp_all_${safePage + 1}` });

    return {
        text,
        reply_markup: {
            inline_keyboard: [
                navRow,
                [
                    { text: '🏠 Home Menu', callback_data: 'hlp_home' },
                    { text: '✖️ Close', callback_data: 'hlp_close' }
                ]
            ]
        }
    };
};

const buildQuickGuideView = (bot) => {
    const settings = typeof bot.getSettings === 'function' ? bot.getSettings() : {};
    const botTitle = escapeHtml(settings.botName || 'SuperBotTG');
    const text =
        `🚀 <b>${botTitle} — QUICK START GUIDE</b>\n\n` +
        `<blockquote><b>1. Auto Media Downloader</b>\n` +
        `Just paste any YouTube, Shorts, Facebook or TikTok URL directly in chat — or use <code>/yt</code>, <code>/yta</code>, <code>/fbdl</code>, <code>/tikdl</code>, <code>/spo</code>.</blockquote>\n\n` +
        `<blockquote><b>2. Group Auto-Protection</b>\n` +
        `Add me as Group Admin and enable:\n` +
        `• <code>/welcome on</code> · <code>/antilink on</code>\n` +
        `• <code>/autokick 3</code> · <code>/antiflood 6</code>\n` +
        `• <code>/save rules Be nice!</code> · <code>/filter hi | Hello!</code></blockquote>\n\n` +
        `<blockquote><b>3. Smart Telegram File Store Wizard</b>\n` +
        `Tap <code>/file</code> or <code>/store</code> to pick a file type or <b>Auto-Detect</b>, upload 1 or multiple files, attach a custom note &amp; tap <b>Done &amp; Save</b>! Browse anytime with <code>/myfiles</code>.</blockquote>\n\n` +
        `<blockquote><b>4. AI, Live Telemetry &amp; Daily Tools</b>\n` +
        `Try <code>/stats</code> (interactive monitor), <code>/flux</code>, <code>/gem</code>, <code>/prp</code>, <code>/tts</code>, <code>/tr bn Hello</code>, <code>/weather Dhaka</code>, <code>/qr</code>, <code>/wiki</code> &amp; <code>/tempmail</code>!</blockquote>`;

    return {
        text,
        reply_markup: {
            inline_keyboard: [
                [
                    { text: '📥 Media', callback_data: 'hlp_cat_dl_0' },
                    { text: '👥 Group', callback_data: 'hlp_cat_group_0' },
                    { text: '🤖 AI', callback_data: 'hlp_cat_ai_0' }
                ],
                [
                    { text: '🏠 Home Menu', callback_data: 'hlp_home' },
                    { text: '✖️ Close', callback_data: 'hlp_close' }
                ]
            ]
        }
    };
};

const buildProfileView = (bot, fromUser, includeBackBtn = false) => {
    const firstName = escapeHtml(fromUser?.first_name || 'User');
    const username = fromUser?.username ? `@${escapeHtml(fromUser.username)}` : 'None';
    const isPremium = fromUser?.is_premium ? 'Telegram Premium ⭐' : 'Standard';
    const role = getUserRole(bot, fromUser?.id);

    const text =
        `👤 <b>USER PROFILE CARD</b>\n\n` +
        `<blockquote><b>Name:</b> ${firstName}\n` +
        `<b>Username:</b> ${username}\n` +
        `<b>User ID:</b> <code>${fromUser?.id}</code>\n` +
        `<b>Bot Role:</b> <b>${role.badge}</b>\n` +
        `<b>Account:</b> ${isPremium}</blockquote>`;

    const opts = { parse_mode: 'HTML' };
    if (includeBackBtn) {
        opts.reply_markup = {
            inline_keyboard: [[
                { text: '🏠 Home Menu', callback_data: 'hlp_home' },
                { text: '✖️ Close', callback_data: 'hlp_close' }
            ]]
        };
    }
    return { text, ...opts };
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

        // Ignore TG File Store deep links (/start file_<hash>) so filestore.js handles them
        if (match[1].toLowerCase() === 'start' && arg && /^file_/i.test(arg)) {
            return;
        }

        const role = getUserRole(bot, userId);
        const commands = getLiveCommands(bot, role.level);

        // 🔍 Single-Command Inspector: /help <command>
        if (arg) {
            const found = findCommandByQuery(commands, arg);
            if (!found) {
                return bot.sendMessage(
                    chatId,
                    `❌ <b>Command Not Found</b>\nNo active command matches <code>/${escapeHtml(arg.replace(/^\//, ''))}</code>.\n\n<i>Tap below or type <code>/help</code> to browse all commands.</i>`,
                    {
                        parse_mode: 'HTML',
                        reply_to_message_id: msg.message_id,
                        reply_markup: { inline_keyboard: [[{ text: '🏠 Open Menu', callback_data: 'hlp_home' }]] }
                    }
                );
            }

            const cat = CATEGORIES.find(c => c.id === found.cat) || { icon: '🧩', title: 'OTHER' };
            const aliasLine = found.aliases.length > 0
                ? `<b>Aliases:</b> ${found.aliases.map(a => `<code>/${a}</code>`).join(', ')}\n`
                : '';

            const detailMsg =
                `📖 <b>COMMAND INSPECTOR</b>  ·  <code>/${found.cmd}</code>\n\n` +
                `<blockquote>${aliasLine}` +
                `<b>Category:</b> ${cat.icon} ${cat.title}\n` +
                `<b>Module:</b> <code>${escapeHtml(found.moduleName)}.js</code>\n` +
                `<b>Description:</b> <i>${escapeHtml(found.desc)}</i></blockquote>\n\n` +
                `📌 <b>Usage:</b>\n<code>${escapeHtml(found.usage)}</code>\n\n` +
                `💡 <b>Example:</b>\n<code>${escapeHtml(found.example)}</code>`;

            return bot.sendMessage(chatId, detailMsg, {
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id,
                reply_markup: {
                    inline_keyboard: [[
                        { text: `${cat.icon} Back to ${cat.short || 'Category'}`, callback_data: `hlp_cat_${found.cat}_0` },
                        { text: '🏠 Home', callback_data: 'hlp_home' }
                    ]]
                }
            });
        }

        const home = buildHomeView(bot, userName, role, commands);
        return bot.sendMessage(chatId, home.text, {
            parse_mode: 'HTML',
            disable_web_page_preview: true,
            reply_to_message_id: msg.message_id,
            reply_markup: home.reply_markup
        });
    });

    // =====================================
    // 🔘 INLINE HELP NAVIGATION
    // =====================================
    bot.on('callback_query', async (query) => {
        const data = query.data || '';
        if (!data.startsWith('hlp_')) return;

        if (data === 'hlp_noop') {
            return bot.answerCallbackQuery(query.id).catch(() => {});
        }

        const msg = query.message;
        if (!msg) return bot.answerCallbackQuery(query.id).catch(() => {});
        const chatId = msg.chat.id;

        if (data === 'hlp_close') {
            bot.answerCallbackQuery(query.id, { text: 'Menu closed' }).catch(() => {});
            return bot.deleteMessage(chatId, msg.message_id).catch(() => {});
        }

        bot.answerCallbackQuery(query.id).catch(() => {});

        const userId = query.from.id;
        const userName = query.from.first_name || 'User';
        const role = getUserRole(bot, userId);
        const commands = getLiveCommands(bot, role.level);

        let view;
        if (data === 'hlp_home') {
            view = buildHomeView(bot, userName, role, commands);
        } else if (data === 'hlp_guide') {
            view = buildQuickGuideView(bot);
        } else if (data === 'hlp_profile') {
            view = buildProfileView(bot, query.from, true);
        } else if (data.startsWith('hlp_cat_')) {
            const parts = data.slice('hlp_cat_'.length).split('_');
            const page = parts.length > 1 ? (parseInt(parts[parts.length - 1], 10) || 0) : 0;
            const catId = parts.length > 1 ? parts.slice(0, -1).join('_') : parts[0];
            view = buildCategoryView(bot, catId, commands, page);
        } else if (data.startsWith('hlp_all_')) {
            const page = parseInt(data.replace('hlp_all_', ''), 10) || 0;
            view = buildAllCommandsPage(bot, commands, page);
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
    // 🆔 /myid PROFILE COMMAND
    // =====================================
    bot.onText(/^\/myid$/i, (msg) => {
        const view = buildProfileView(bot, msg.from, false);
        bot.sendMessage(msg.chat.id, view.text, {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });
    });
};
