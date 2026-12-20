const TelegramBot = require('node-telegram-bot-api');
const axios = require('axios');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const config = require('../config');
const storage = require('./storage');
const { encryptSecret, decryptSecret } = require('./cryptoUtil');

const SUBBOTS_FILE = path.join(storage.DATA_DIR, 'subbots.json');

const SHARED_COMMAND_MODULES = [
    'help', 'admin', 'vip', 'group', 'utility', 'dl',
    'recon', 'stats', 'img', 'toolx', 'flux', 'gpt',
    'gem', 'fbdl', 'tikdl', 'spo', 'yt', 'catdl',
    'fake', 'gen', 'tempmail', 'namso', 'prp', 'bin',
    'encode', 'deepimg', 'igstalk', 'sora', 'ttstalk',
    'tts', 'anonchat', 'vault', 'filestore', 'text2voice',
    'userlist', 'broadcast', 'imgbb', 'qr', 'short',
    'weather', 'obfuscator', 'notes', 'extras'
];

// Restricted strictly to Host Main Bot (never loaded on Sub-Bots)
const HOST_ONLY_MODULES = ['restart', 'addcmd', 'autoreset', 'backup', 'run'];

const MAX_LOG_BUFFER = 200;

// Mandatory security/gban.js check — bots refuse to boot if removed or tampered
const gbanPath = path.join(__dirname, '../security/gban.js');
if (!fs.existsSync(gbanPath)) {
    console.error('\n\x1b[41m\x1b[37m [FATAL SECURITY ERROR] security/gban.js is missing! Shutting down. \x1b[0m\n');
    process.exit(1);
}
const gbanModule = require(gbanPath);
if (typeof gbanModule.enforceSecurityIntegrity !== 'function' || typeof gbanModule.isGloballyBanned !== 'function') {
    console.error('\n\x1b[41m\x1b[37m [FATAL SECURITY ERROR] security/gban.js integrity check failed! Shutting down. \x1b[0m\n');
    process.exit(1);
}
gbanModule.enforceSecurityIntegrity();

// Active runtime instances: botId -> { bot, meta, status, startedAt, lastError, logs, sseClients }
const runtimeMap = new Map();

function readSubBotRegistry() {
    const list = storage.readJsonFile(SUBBOTS_FILE, []);
    return Array.isArray(list) ? list : [];
}

function writeSubBotRegistry(list) {
    storage.writeJsonFile(SUBBOTS_FILE, list);
}

function extractCommandsFromRegex(regex) {
    if (!(regex instanceof RegExp)) return [];
    const src = regex.source;
    if (/\\\/start\\s\+file_/i.test(src)) return [];

    const found = new Set();
    const groupRegex = /\\\/\(\?:?([a-zA-Z0-9_|]+)\)/g;
    let m;
    while ((m = groupRegex.exec(src)) !== null) {
        m[1].split('|').forEach(cmd => {
            const clean = cmd.trim().toLowerCase();
            if (clean) found.add(clean);
        });
    }
    const singleRegex = /\\\/([a-zA-Z][a-zA-Z0-9_]*)/g;
    while ((m = singleRegex.exec(src)) !== null) {
        const clean = m[1].trim().toLowerCase();
        if (clean) found.add(clean);
    }
    return [...found];
}

function getOrCreateRuntimeEntry(botId, meta) {
    if (!runtimeMap.has(botId)) {
        runtimeMap.set(botId, {
            botId,
            bot: null,
            meta,
            status: 'stopped',
            startedAt: null,
            lastError: null,
            logs: [],
            sseClients: new Set(),
            loadedModules: 0
        });
    } else if (meta) {
        runtimeMap.get(botId).meta = meta;
    }
    return runtimeMap.get(botId);
}

function pushBotLog(botId, level, tag, message, echoConsole = false) {
    const rt = runtimeMap.get(botId);
    const entry = {
        ts: new Date().toLocaleTimeString('en-US', { hour12: false }),
        level,
        tag,
        message: String(message || '').slice(0, 300)
    };

    if (rt) {
        rt.logs.push(entry);
        if (rt.logs.length > MAX_LOG_BUFFER) rt.logs.shift();
        const payload = `data: ${JSON.stringify(entry)}\n\n`;
        for (const res of rt.sseClients) {
            try { res.write(payload); } catch { rt.sseClients.delete(res); }
        }
    }

    if (echoConsole) {
        const colors = {
            info: '\x1b[36m',
            cmd: '\x1b[33m',
            ok: '\x1b[32m',
            warn: '\x1b[33m',
            err: '\x1b[31m',
            msg: '\x1b[37m'
        };
        const col = colors[level] || '\x1b[37m';
        const prefix = botId === 'main' ? '\x1b[35m[MAIN]\x1b[0m' : `\x1b[34m[${botId}]\x1b[0m`;
        console.log(`\x1b[90m[${entry.ts}]\x1b[0m ${prefix} ${col}[${tag}]\x1b[0m ${entry.message}`);
    }
}

// Validate a Telegram Bot Token via Telegram Bot API without leaking token
async function validateTelegramToken(botToken) {
    const clean = String(botToken || '').trim();
    if (!/^\d{6,15}:[A-Za-z0-9_-]{25,60}$/.test(clean)) {
        return { ok: false, error: 'Invalid Telegram Bot Token format. Copy the exact token from @BotFather.' };
    }
    try {
        const res = await axios.get(`https://api.telegram.org/bot${clean}/getMe`, { timeout: 10000 });
        if (res.data?.ok && res.data?.result) {
            return { ok: true, botInfo: res.data.result };
        }
        return { ok: false, error: 'Telegram rejected this Bot Token.' };
    } catch (err) {
        const desc = err.response?.data?.description || 'Could not verify token with Telegram API.';
        return { ok: false, error: desc };
    }
}

function renderTemplate(str, msg, settings) {
    const name = msg.from?.first_name || 'User';
    const username = msg.from?.username ? `@${msg.from.username}` : name;
    const uid = String(msg.from?.id || '');
    const date = new Date().toLocaleDateString('en-US', { timeZone: 'Asia/Dhaka' });
    return String(str || '')
        .replace(/\{name\}/gi, name)
        .replace(/\{username\}/gi, username)
        .replace(/\{uid\}/gi, uid)
        .replace(/\{botName\}/gi, settings.botName || 'Bot')
        .replace(/\{date\}/gi, date);
}

// Attach safe custom commands + sub-bot scoped /restart & /backup
function attachSubBotFeatures(bot, botId) {
    // 1) Custom Commands runtime (created from Web Dashboard)
    bot.on('message', async (msg) => {
        if (!msg.text || !msg.text.startsWith('/') || !msg.from) return;
        const trigger = msg.text.split(/\s+/)[0].split('@')[0].slice(1).toLowerCase();
        if (!trigger) return;

        const customList = storage.getCustomCommands(botId);
        const found = customList.find(c => c.enabled !== false && String(c.trigger || '').toLowerCase() === trigger);
        if (!found) return;

        const settings = storage.getBotSettings(botId);
        const text = renderTemplate(found.response || '', msg, settings);

        const opts = { parse_mode: 'HTML', disable_web_page_preview: true };
        if (Array.isArray(found.buttons) && found.buttons.length > 0) {
            const validButtons = found.buttons
                .filter(b => b.text && b.url && /^https?:\/\//i.test(b.url))
                .map(b => [{ text: b.text, url: b.url }]);
            if (validButtons.length > 0) {
                opts.reply_markup = { inline_keyboard: validButtons };
            }
        }

        try {
            if (found.mediaUrl && /^https?:\/\//i.test(found.mediaUrl)) {
                await bot.sendPhoto(msg.chat.id, found.mediaUrl, { ...opts, caption: text });
            } else {
                await bot.sendMessage(msg.chat.id, text || '✅ Command executed.', opts);
            }
        } catch {
            bot.sendMessage(msg.chat.id, text.replace(/<[^>]+>/g, '') || '✅ Command executed.').catch(() => {});
        }
    });

    // 2) Sub-bot scoped /restart & /backup (only touches THIS sub-bot, never the host!)
    if (bot.isSubBot) {
        bot.onText(/^\/(restart|reboot)$/i, async (msg) => {
            if (!bot.isOwner(msg.from.id)) {
                return bot.sendMessage(msg.chat.id, '⛔ <b>Access Denied:</b> Only this bot\'s Owner can restart it.', { parse_mode: 'HTML' });
            }
            await bot.sendMessage(msg.chat.id, '🔄 <b>Restarting your Sub-Bot...</b>', { parse_mode: 'HTML' });
            setTimeout(() => {
                restartBot(botId).catch(() => {});
            }, 800);
        });

        bot.onText(/^\/backup$/i, async (msg) => {
            if (!bot.isOwner(msg.from.id)) {
                return bot.sendMessage(msg.chat.id, '⛔ <b>Access Denied:</b> Only this bot\'s Owner can backup bot data.', { parse_mode: 'HTML' });
            }
            try {
                const buf = storage.createBotBackupBuffer(botId);
                await bot.sendDocument(
                    msg.chat.id,
                    buf,
                    { caption: `🗄️ <b>Sub-Bot Data Backup</b>\n📅 <code>${new Date().toLocaleString()}</code>`, parse_mode: 'HTML' },
                    { filename: `${botId}_backup_${Date.now()}.zip`, contentType: 'application/zip' }
                );
            } catch (err) {
                bot.sendMessage(msg.chat.id, `❌ <b>Backup Failed:</b> <code>${err.message}</code>`, { parse_mode: 'HTML' });
            }
        });
    }
}

async function startBotInstance({ botId, token, ownerTelegramId, isSubBot, meta }) {
    const rt = getOrCreateRuntimeEntry(botId, meta);

    // Stop any previous polling instance cleanly
    if (rt.bot) {
        try { await rt.bot.stopPolling(); } catch {}
        rt.bot = null;
    }

    if (!token) {
        rt.status = 'error';
        rt.lastError = 'Bot token is missing.';
        pushBotLog(botId, 'err', 'BOOT', 'Missing Bot Token.', !isSubBot);
        return { ok: false, error: rt.lastError };
    }

    const bot = new TelegramBot(token, { polling: true });
    if (typeof bot.setMaxListeners === 'function') bot.setMaxListeners(70);

    // Attach isolated per-bot context
    bot.botId = botId;
    bot.isSubBot = Boolean(isSubBot);
    bot.ownerId = Number(ownerTelegramId || 0);
    bot.dataDir = storage.getBotDataDir(botId);
    bot.getSettings = () => storage.getBotSettings(botId);
    bot.getCustomCommands = () => storage.getCustomCommands(botId);
    bot.readBotJson = (file, def) => storage.readBotJson(botId, file, def);
    bot.writeBotJson = (file, data) => storage.writeBotJson(botId, file, data);
    bot.pushLog = (level, tag, message) => pushBotLog(botId, level, tag, message, !isSubBot);

    bot.isOwner = (userId) => Number(userId) === bot.ownerId;
    bot.isAdmin = (userId) => {
        const uid = Number(userId);
        if (uid === bot.ownerId) return true;
        const admins = storage.readBotJson(botId, 'admins.json', []);
        return Array.isArray(admins) && admins.map(Number).includes(uid);
    };
    bot.isVipOrAdmin = (userId) => {
        const uid = Number(userId);
        if (uid === bot.ownerId) return true;
        const admins = storage.readBotJson(botId, 'admins.json', []);
        const vips = storage.readBotJson(botId, 'vips.json', []);
        return (Array.isArray(admins) && admins.map(Number).includes(uid)) ||
               (Array.isArray(vips) && vips.map(Number).includes(uid));
    };

    // Ensure core DB files exist in this bot's dataDir
    storage.readBotJson(botId, 'admins.json', []);
    storage.readBotJson(botId, 'vips.json', []);
    storage.readBotJson(botId, 'users.json', []);
    storage.readBotJson(botId, 'groups.json', []);

    // Command registry & live command On/Off toggle wrapper
    bot.registeredCommands = new Map();
    bot.loadedModules = [];
    let currentModule = 'core';

    const origOnText = bot.onText.bind(bot);
    bot.onText = (regexp, callback) => {
        const cmds = extractCommandsFromRegex(regexp);
        const primary = cmds[0] || null;
        const aliases = cmds.slice(1);

        if (primary && primary !== 'cancel') {
            if (!bot.registeredCommands.has(primary)) {
                bot.registeredCommands.set(primary, {
                    cmd: primary,
                    aliases: new Set(aliases),
                    moduleName: currentModule,
                    pattern: regexp.source
                });
            } else {
                aliases.forEach(a => bot.registeredCommands.get(primary).aliases.add(a));
            }
        }

        // Wrap callback to enforce live Command On/Off Toggles from Web Dashboard
        const guardedCallback = (msg, match) => {
            if (primary && primary !== 'start' && primary !== 'help') {
                const disabled = bot.getSettings().disabledCommands || [];
                const allNames = [primary, ...aliases];
                if (allNames.some(name => disabled.includes(name))) {
                    return; // Command disabled by bot owner in Web Dashboard
                }
            }
            return callback(msg, match);
        };

        return origOnText(regexp, guardedCallback);
    };

    // Mandatory Global Ban Interceptor (verifies integrity & blocks ALL handlers cleanly)
    const gbanNoticeCooldown = new Map();
    const origProcessUpdate = bot.processUpdate.bind(bot);
    bot.processUpdate = (update) => {
        gbanModule.enforceSecurityIntegrity();
        const fromUser =
            update.message?.from ||
            update.edited_message?.from ||
            update.callback_query?.from ||
            update.inline_query?.from;
        const chatId =
            update.message?.chat?.id ||
            update.edited_message?.chat?.id ||
            update.callback_query?.message?.chat?.id;

        if (!fromUser || bot.isOwner(fromUser.id)) {
            return origProcessUpdate(update);
        }

        gbanModule.isGloballyBanned(fromUser.id)
            .then((isBanned) => {
                if (isBanned) {
                    pushBotLog(botId, 'warn', 'GBAN', `Blocked globally banned UID ${fromUser.id}`, !isSubBot);
                    const now = Date.now();
                    if (now - (gbanNoticeCooldown.get(fromUser.id) || 0) > 10000) {
                        gbanNoticeCooldown.set(fromUser.id, now);
                        if (update.callback_query) {
                            bot.answerCallbackQuery(update.callback_query.id, {
                                text: '🚫 You are Globally Banned!',
                                show_alert: true
                            }).catch(() => {});
                        } else if (chatId) {
                            bot.sendMessage(chatId, '🚫 <b>You are Globally Banned!</b>', { parse_mode: 'HTML' }).catch(() => {});
                        }
                    }
                    return;
                }
                origProcessUpdate(update);
            })
            .catch(() => origProcessUpdate(update));
    };

    // Live Message & Button Logger (feeds Web Console SSE + Host Terminal for Main Bot)
    bot.on('message', (msg) => {
        if (!msg.from) return;
        const chatTag = msg.chat.type === 'private' ? 'PRV' : 'GRP';
        const isCmd = Boolean(msg.text && msg.text.startsWith('/'));
        const tag = isCmd ? 'CMD' : (msg.document ? 'FILE' : (msg.photo ? 'IMG' : (msg.video ? 'VID' : 'MSG')));
        const preview = (msg.text || msg.caption || (msg.document ? `[${msg.document.file_name}]` : `[${tag}]`))
            .replace(/\r?\n/g, ' ')
            .slice(0, 90);
        pushBotLog(botId, isCmd ? 'cmd' : 'msg', `${chatTag}/${tag}`, `${msg.from.first_name || 'User'} (${msg.from.id}) › ${preview}`, !isSubBot);
    });

    bot.on('callback_query', (q) => {
        if (!q.from) return;
        pushBotLog(botId, 'info', 'BTN', `${q.from.first_name || 'User'} (${q.from.id}) › ${q.data}`, !isSubBot);
    });

    bot.on('polling_error', (err) => {
        const msg = err?.message || String(err);
        if (msg.includes('cb is not a function')) return;
        rt.lastError = msg;
        pushBotLog(botId, 'err', 'NET', msg, !isSubBot);
        if (msg.includes('401 Unauthorized') || msg.includes('409 Conflict')) {
            rt.status = 'error';
        }
    });

    // Load command modules
    const modulesToLoad = isSubBot
        ? [...SHARED_COMMAND_MODULES]
        : [...SHARED_COMMAND_MODULES, ...HOST_ONLY_MODULES];

    let loaded = 0;
    for (const modName of modulesToLoad) {
        currentModule = modName;
        const modPath = path.join(__dirname, '../commands', `${modName}.js`);
        if (!fs.existsSync(modPath)) continue;
        try {
            require(modPath)(bot);
            bot.loadedModules.push(modName);
            loaded++;
        } catch (err) {
            pushBotLog(botId, 'err', 'MOD', `Failed to load ${modName}: ${err.message}`, !isSubBot);
        }
    }
    currentModule = 'custom';
    attachSubBotFeatures(bot, botId);

    rt.bot = bot;
    rt.status = 'running';
    rt.startedAt = Date.now();
    rt.lastError = null;
    rt.loadedModules = loaded;

    // Fetch live bot username cleanly
    bot.getMe().then((me) => {
        rt.meta = {
            ...(rt.meta || {}),
            botUsername: me.username,
            botFirstName: me.first_name,
            telegramBotId: me.id
        };
        pushBotLog(botId, 'ok', 'ONLINE', `@${me.username} is live (${loaded} modules, ${bot.registeredCommands.size} commands)`, true);
    }).catch((err) => {
        rt.status = 'error';
        rt.lastError = err.message;
        pushBotLog(botId, 'err', 'AUTH', `getMe failed: ${err.message}`, true);
    });

    return { ok: true, loadedModules: loaded, commandCount: bot.registeredCommands.size };
}

async function startMainBot() {
    const meta = {
        id: 'main',
        isSubBot: false,
        ownerAccountId: 'acc_superadmin',
        ownerUsername: config.web.adminUsername,
        ownerTelegramId: config.ownerId,
        createdAt: new Date().toISOString()
    };
    return startBotInstance({
        botId: 'main',
        token: config.botToken,
        ownerTelegramId: config.ownerId,
        isSubBot: false,
        meta
    });
}

async function bootSavedSubBots() {
    const list = readSubBotRegistry();
    for (const rec of list) {
        getOrCreateRuntimeEntry(rec.id, rec);
        if (rec.autoStart !== false) {
            const plainToken = decryptSecret(rec.encryptedToken);
            if (plainToken) {
                await startBotInstance({
                    botId: rec.id,
                    token: plainToken,
                    ownerTelegramId: rec.ownerTelegramId,
                    isSubBot: true,
                    meta: rec
                });
            }
        }
    }
}

async function createSubBot({ ownerAccountId, ownerUsername, ownerTelegramId, botToken, botName }) {
    const uid = Number(ownerTelegramId);
    if (!uid || !Number.isInteger(uid) || uid <= 0) {
        return { ok: false, error: 'Please enter a valid numeric Telegram User ID.' };
    }

    const check = await validateTelegramToken(botToken);
    if (!check.ok) return { ok: false, error: check.error };

    const list = readSubBotRegistry();
    if (list.some(b => b.telegramBotId === check.botInfo.id)) {
        return { ok: false, error: `Bot @${check.botInfo.username} is already hosted on this server.` };
    }

    const botId = 'sub_' + crypto.randomBytes(5).toString('hex');
    const record = {
        id: botId,
        isSubBot: true,
        ownerAccountId,
        ownerUsername,
        ownerTelegramId: uid,
        telegramBotId: check.botInfo.id,
        botUsername: check.botInfo.username,
        botFirstName: check.botInfo.first_name,
        encryptedToken: encryptSecret(String(botToken).trim()),
        autoStart: true,
        createdAt: new Date().toISOString()
    };

    list.push(record);
    writeSubBotRegistry(list);

    storage.saveBotSettings(botId, {
        botName: (botName && botName.trim()) || check.botInfo.first_name || `@${check.botInfo.username}`,
        brandFooter: `⚡ Powered by ${(botName && botName.trim()) || check.botInfo.first_name}`
    });

    await startBotInstance({
        botId,
        token: String(botToken).trim(),
        ownerTelegramId: uid,
        isSubBot: true,
        meta: record
    });

    return { ok: true, bot: getBotSummary(botId) };
}

async function stopBot(botId) {
    const rt = runtimeMap.get(botId);
    if (!rt) return { ok: false, error: 'Bot not found.' };

    if (rt.bot) {
        try { await rt.bot.stopPolling(); } catch {}
        rt.bot = null;
    }
    rt.status = 'stopped';
    rt.startedAt = null;
    pushBotLog(botId, 'warn', 'STOP', 'Bot stopped from Web Dashboard.', botId === 'main');

    if (botId !== 'main') {
        const list = readSubBotRegistry();
        const item = list.find(b => b.id === botId);
        if (item) {
            item.autoStart = false;
            writeSubBotRegistry(list);
        }
    }
    return { ok: true, bot: getBotSummary(botId) };
}

async function startBot(botId) {
    if (botId === 'main') {
        await startMainBot();
        return { ok: true, bot: getBotSummary('main') };
    }

    const list = readSubBotRegistry();
    const rec = list.find(b => b.id === botId);
    if (!rec) return { ok: false, error: 'Sub-bot not found.' };

    rec.autoStart = true;
    writeSubBotRegistry(list);

    const token = decryptSecret(rec.encryptedToken);
    if (!token) return { ok: false, error: 'Stored encrypted token could not be decrypted. Please re-enter token.' };

    await startBotInstance({
        botId,
        token,
        ownerTelegramId: rec.ownerTelegramId,
        isSubBot: true,
        meta: rec
    });

    return { ok: true, bot: getBotSummary(botId) };
}

async function restartBot(botId) {
    await stopBot(botId);
    return startBot(botId);
}

async function updateSubBotConfig(botId, { ownerTelegramId, botToken }) {
    if (botId === 'main') {
        return { ok: false, error: 'Main Bot token/owner must be changed in .env.' };
    }
    const list = readSubBotRegistry();
    const rec = list.find(b => b.id === botId);
    if (!rec) return { ok: false, error: 'Sub-bot not found.' };

    if (ownerTelegramId !== undefined && String(ownerTelegramId).trim() !== '') {
        const uid = Number(ownerTelegramId);
        if (!uid || !Number.isInteger(uid)) return { ok: false, error: 'Invalid Telegram User ID.' };
        rec.ownerTelegramId = uid;
    }

    let needRestart = false;
    if (botToken && String(botToken).trim()) {
        const check = await validateTelegramToken(botToken);
        if (!check.ok) return { ok: false, error: check.error };
        rec.encryptedToken = encryptSecret(String(botToken).trim());
        rec.telegramBotId = check.botInfo.id;
        rec.botUsername = check.botInfo.username;
        rec.botFirstName = check.botInfo.first_name;
        needRestart = true;
    }

    writeSubBotRegistry(list);
    if (needRestart || runtimeMap.get(botId)?.status === 'running') {
        await restartBot(botId);
    }
    return { ok: true, bot: getBotSummary(botId) };
}

async function deleteSubBot(botId) {
    if (botId === 'main') return { ok: false, error: 'Main Bot cannot be deleted.' };
    await stopBot(botId);
    runtimeMap.delete(botId);
    const list = readSubBotRegistry().filter(b => b.id !== botId);
    writeSubBotRegistry(list);
    storage.deleteBotData(botId);
    return { ok: true };
}

async function broadcastFromWeb(botId, { text, photoUrl }) {
    const rt = runtimeMap.get(botId);
    if (!rt || !rt.bot || rt.status !== 'running') {
        return { ok: false, error: 'Bot must be ONLINE to send a broadcast.' };
    }
    const users = storage.readBotJson(botId, 'users.json', []);
    const groups = storage.readBotJson(botId, 'groups.json', []);
    const userIds = users.map(u => (typeof u === 'object' ? u.uid : u));
    const groupIds = groups.map(g => (typeof g === 'object' ? g.uid : g));
    const targets = [...new Set([...userIds, ...groupIds])].filter(Boolean);

    if (targets.length === 0) {
        return { ok: false, error: 'No registered users or groups found for this bot yet.' };
    }

    let success = 0;
    let failed = 0;
    for (const targetId of targets) {
        try {
            if (photoUrl && /^https?:\/\//i.test(photoUrl)) {
                await rt.bot.sendPhoto(targetId, photoUrl, { caption: text || '', parse_mode: 'HTML' });
            } else {
                await rt.bot.sendMessage(targetId, text, { parse_mode: 'HTML', disable_web_page_preview: true });
            }
            success++;
        } catch {
            failed++;
        }
        await new Promise(r => setTimeout(r, 45));
    }

    pushBotLog(botId, 'ok', 'BCAST', `Web broadcast finished: ${success}/${targets.length} delivered`, botId === 'main');
    return { ok: true, total: targets.length, success, failed };
}

function getBotSummary(botId) {
    const rt = runtimeMap.get(botId);
    const rec = botId === 'main'
        ? { id: 'main', isSubBot: false, ownerAccountId: 'acc_superadmin', ownerUsername: config.web.adminUsername, ownerTelegramId: config.ownerId }
        : readSubBotRegistry().find(b => b.id === botId);

    if (!rt && !rec) return null;

    const settings = storage.getBotSettings(botId);
    const users = storage.readBotJson(botId, 'users.json', []);
    const groups = storage.readBotJson(botId, 'groups.json', []);
    const admins = storage.readBotJson(botId, 'admins.json', []);
    const vips = storage.readBotJson(botId, 'vips.json', []);
    const filestore = storage.readBotJson(botId, 'filestore.json', { files: {} });
    const customCommands = storage.getCustomCommands(botId);

    const registeredList = [];
    if (rt?.bot?.registeredCommands instanceof Map) {
        for (const [cmd, info] of rt.bot.registeredCommands.entries()) {
            registeredList.push({
                cmd,
                aliases: [...(info.aliases || [])],
                moduleName: info.moduleName,
                disabled: settings.disabledCommands.includes(cmd)
            });
        }
    }

    return {
        id: botId,
        isSubBot: botId !== 'main',
        ownerAccountId: rec?.ownerAccountId || rt?.meta?.ownerAccountId,
        ownerUsername: rec?.ownerUsername || rt?.meta?.ownerUsername || 'Owner',
        ownerTelegramId: rec?.ownerTelegramId || rt?.meta?.ownerTelegramId || 0,
        botUsername: rt?.meta?.botUsername || rec?.botUsername || 'pending',
        botFirstName: rt?.meta?.botFirstName || rec?.botFirstName || settings.botName,
        status: rt?.status || 'stopped',
        startedAt: rt?.startedAt || null,
        lastError: rt?.lastError || null,
        createdAt: rec?.createdAt || null,
        tokenEncrypted: true, // Never exposes raw or encrypted token to any API
        settings,
        stats: {
            users: Array.isArray(users) ? users.length : 0,
            groups: Array.isArray(groups) ? groups.length : 0,
            admins: Array.isArray(admins) ? admins.length : 0,
            vips: Array.isArray(vips) ? vips.length : 0,
            files: filestore?.files ? Object.keys(filestore.files).length : 0,
            customCommands: customCommands.length,
            activeCommands: registeredList.filter(c => !c.disabled).length,
            totalCommands: registeredList.length
        },
        commands: registeredList
    };
}

function getAllBotsSummary() {
    const ids = new Set(['main', ...readSubBotRegistry().map(b => b.id)]);
    return [...ids].map(id => getBotSummary(id)).filter(Boolean);
}

function getBotsForAccount(account) {
    const all = getAllBotsSummary();
    if (account.role === 'superadmin') return all;
    return all.filter(b => b.isSubBot && b.ownerAccountId === account.id);
}

function getGlobalTelemetry(totalAccounts) {
    const all = getAllBotsSummary();
    const onlineBots = all.filter(b => b.status === 'running').length;
    const stoppedBots = all.filter(b => b.status === 'stopped').length;
    const errorBots = all.filter(b => b.status === 'error').length;
    const totalSubBots = all.filter(b => b.isSubBot).length;
    const mem = process.memoryUsage();

    return {
        totalBots: all.length,
        totalSubBots,
        onlineBots,
        stoppedBots,
        errorBots,
        totalAccounts,
        nodeVersion: process.version,
        platform: `${os.platform()}/${os.arch()}`,
        uptimeSec: Math.floor(process.uptime()),
        ramUsedMb: Number((mem.rss / 1024 / 1024).toFixed(1)),
        totalRamMb: Number((os.totalmem() / 1024 / 1024).toFixed(0)),
        cpuCores: os.cpus().length
    };
}

function getRuntime(botId) {
    return runtimeMap.get(botId) || null;
}

module.exports = {
    startMainBot,
    bootSavedSubBots,
    createSubBot,
    startBot,
    stopBot,
    restartBot,
    updateSubBotConfig,
    deleteSubBot,
    broadcastFromWeb,
    getBotSummary,
    getAllBotsSummary,
    getBotsForAccount,
    getGlobalTelemetry,
    getRuntime,
    pushBotLog
};
