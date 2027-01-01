process.env.NTBA_FIX_350 = process.env.NTBA_FIX_350 || '1';
const TelegramBot = require('node-telegram-bot-api');
const axios = require('axios');
const https = require('https');
const path = require('path');
const fs = require('fs');
const os = require('os');
const vm = require('vm');
const crypto = require('crypto');
const config = require('../config');
const storage = require('./storage');
const consoleHub = require('./consoleHub');
const { encryptSecret, decryptSecret } = require('./cryptoUtil');

const BOT_ASCII_LINES = [
    '   ______      __  __  __                         ________                __',
    '  / ____/___ _/ /_/ / / /___ __  ______  _____   / ____/ /___  __  ______/ /',
    ' / /   / __ `/ __/ /_/ / __ `/ |/_/ __ \\/ ___/  / /   / / __ \\/ / / / __  / ',
    '/ /___/ /_/ / /_/ __  / /_/ />  </ /_/ / /     / /___/ / /_/ / /_/ / /_/ /  ',
    '\\____/\\__,_/\\__/_/ /_/\\__,_/_/|_|\\____/_/      \\____/_/\\____/\\__,_/\\__,_/   '
];

const SUBBOTS_FILE = path.join(storage.DATA_DIR, 'subbots.json');
const COMMANDS_DIR = path.join(__dirname, '../commands');

// Restricted strictly to Host Main Bot (never loaded on Sub-Bots)
const HOST_ONLY_MODULES = new Set(['restart', 'addcmd', 'autoreset', 'backup', 'run']);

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

// Live watcher state
let commandWatcher = null;
const watchDebounce = new Map();
const commandDiagnostics = new Map(); // modName -> { file, kind, message, line, snippet, hint, ts }

// ==========================================
// 🔍 ZERO-CONFIG COMMAND AUTO-DISCOVERY
// ==========================================
function discoverCommandModules(isSubBot = false) {
    if (!fs.existsSync(COMMANDS_DIR)) return [];
    const files = fs.readdirSync(COMMANDS_DIR)
        .filter(f => f.endsWith('.js') && !f.startsWith('.') && !f.startsWith('_'))
        .map(f => f.slice(0, -3));

    const filtered = isSubBot
        ? files.filter(name => !HOST_ONLY_MODULES.has(name))
        : files;

    // Load help.js first, then alphabetical for deterministic command order
    filtered.sort((a, b) => {
        if (a === 'help') return -1;
        if (b === 'help') return 1;
        return a.localeCompare(b);
    });

    return filtered;
}

// Extract exact line & code preview when a command file has a syntax, require, or runtime error
function parseErrorDetails(err, filePath) {
    const kind = err?.code === 'MODULE_NOT_FOUND' ? 'MissingPackage' : (err?.name || 'Error');
    const message = err?.message || String(err);
    let line = null;
    let snippet = '';
    let hint = '';

    if (err?.code === 'MODULE_NOT_FOUND') {
        const pkgMatch = message.match(/Cannot find module '([^']+)'/);
        if (pkgMatch && !pkgMatch[1].startsWith('.') && !pkgMatch[1].startsWith('/')) {
            hint = `Run: npm install ${pkgMatch[1]}`;
        } else if (pkgMatch) {
            hint = `Check the relative file path "${pkgMatch[1]}" inside this command.`;
        }
    }

    const stack = String(err?.stack || '');
    const baseName = filePath ? path.basename(filePath) : '';
    const lineMatch =
        (filePath && stack.match(new RegExp(`${baseName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:(\\d+)`))) ||
        stack.match(/:(\d+):(\d+)/);

    if (lineMatch) {
        line = Number(lineMatch[1]);
        if (filePath && fs.existsSync(filePath) && line > 0) {
            try {
                const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
                snippet = (lines[line - 1] || '').trim().slice(0, 120);
            } catch {}
        }
    }

    if (kind === 'SyntaxError' && !hint) {
        hint = 'Check for missing brackets ), }, ], quotes, or commas near the line shown above.';
    }

    return { kind, message, line, snippet, hint };
}

function printCommandErrorBox(phase, modName, details, trigger = '') {
    const fileLabel = `commands/${modName}.js`;
    const loc = details.line ? `${fileLabel}:${details.line}` : fileLabel;
    const header = trigger ? `[CMD-ERROR | ${phase} | ${trigger}]` : `[CMD-ERROR | ${phase}]`;

    console.error(`\n\x1b[41m\x1b[37m\x1b[1m ${header} ${loc} \x1b[0m`);
    console.error(`\x1b[31m  ✖ ${details.kind}:\x1b[0m ${details.message}`);
    if (details.snippet) {
        console.error(`\x1b[90m  │ Line ${details.line}:\x1b[0m \x1b[33m${details.snippet}\x1b[0m`);
    }
    if (details.hint) {
        console.error(`\x1b[36m  💡 Hint:\x1b[0m ${details.hint}`);
    }
    console.error('');
}

// Pre-validate syntax with vm.Script, bust require cache, and verify module exports
function validateAndRequireCommand(modName) {
    const modPath = path.join(COMMANDS_DIR, `${modName}.js`);
    if (!fs.existsSync(modPath)) {
        return { ok: false, deleted: true, error: { kind: 'FileMissing', message: 'File no longer exists.' } };
    }

    // 1. Fast Syntax Pre-Check (gives exact line number before executing any top-level code)
    try {
        const source = fs.readFileSync(modPath, 'utf8');
        new vm.Script(source, { filename: modPath });
    } catch (syntaxErr) {
        return { ok: false, modPath, error: parseErrorDetails(syntaxErr, modPath) };
    }

    // 2. Bust require cache and require fresh module
    try {
        const resolved = require.resolve(modPath);
        delete require.cache[resolved];
        const exported = require(modPath);
        if (typeof exported !== 'function') {
            return {
                ok: false,
                modPath,
                error: {
                    kind: 'InvalidExport',
                    message: `commands/${modName}.js does not export a function (got ${typeof exported}).`,
                    line: null,
                    snippet: '',
                    hint: 'Wrap your command in: module.exports = (bot) => { ... };'
                }
            };
        }
        return { ok: true, fn: exported, modPath };
    } catch (reqErr) {
        return { ok: false, modPath, error: parseErrorDetails(reqErr, modPath) };
    }
}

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
    const groupRegex = /\\\/\((?:\?:)?([a-zA-Z0-9_|]+)\)/g;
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
            loadedModules: 0,
            metrics: {
                messagesHandled: 0,
                commandsExecuted: 0,
                errorsCount: 0,
                lastActivityAt: null,
                recentExecs: []
            }
        });
    } else if (meta) {
        runtimeMap.get(botId).meta = meta;
    }
    const entry = runtimeMap.get(botId);
    if (!entry.metrics) {
        entry.metrics = { messagesHandled: 0, commandsExecuted: 0, errorsCount: 0, lastActivityAt: null, recentExecs: [] };
    }
    return entry;
}

function recordBotExec(rt, cpuMs) {
    if (!rt?.metrics) return;
    const now = Date.now();
    rt.metrics.lastActivityAt = now;
    rt.metrics.recentExecs.push({ ts: now, cpuMs: Math.max(0.05, Number(cpuMs || 0)) });
    const cutoff = now - 60000;
    while (rt.metrics.recentExecs.length > 0 && rt.metrics.recentExecs[0].ts < cutoff) {
        rt.metrics.recentExecs.shift();
    }
    if (rt.metrics.recentExecs.length > 400) {
        rt.metrics.recentExecs.splice(0, rt.metrics.recentExecs.length - 400);
    }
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

// Cleanly detach all listeners & registered commands owned by a module before reload/removal
function unloadCommandModuleFromBot(bot, modName) {
    if (!bot || !(bot.moduleRegistry instanceof Map)) return;
    const entry = bot.moduleRegistry.get(modName);
    if (!entry) return;

    for (const regexp of entry.textListeners) {
        try { bot.removeTextListener(regexp); } catch {}
    }
    for (const { event, fn } of entry.eventListeners) {
        try { bot.removeListener(event, fn); } catch {}
    }
    for (const cmd of entry.commands) {
        const rec = bot.registeredCommands.get(cmd);
        if (rec && rec.moduleName === modName) {
            bot.registeredCommands.delete(cmd);
        }
    }

    bot.moduleRegistry.delete(modName);
    bot.loadedModules = bot.loadedModules.filter(m => m !== modName);
}

// Load (or hot-reload) a single command module into a bot instance with full listener tracking & error boundary
function loadCommandModuleIntoBot(bot, modName, loadedResult = null, phase = 'LOAD') {
    unloadCommandModuleFromBot(bot, modName);

    const validated = loadedResult || validateAndRequireCommand(modName);
    if (!validated.ok) {
        commandDiagnostics.set(modName, {
            file: `commands/${modName}.js`,
            ...validated.error,
            ts: new Date().toISOString()
        });
        if (!bot.isSubBot) {
            printCommandErrorBox(phase, modName, validated.error);
            pushBotLog(bot.botId, 'err', 'CMD-ERR', `${modName}.js → ${validated.error.kind}: ${validated.error.message}`, false);
        }
        return { ok: false, error: validated.error };
    }

    const tracker = {
        modName,
        textListeners: [],
        eventListeners: [],
        commands: [],
        loadedAt: Date.now()
    };
    bot.moduleRegistry.set(modName, tracker);
    bot._activeModule = modName;

    try {
        validated.fn(bot);
        bot._activeModule = null;
        if (!bot.loadedModules.includes(modName)) bot.loadedModules.push(modName);
        commandDiagnostics.delete(modName);
        return { ok: true, commands: [...tracker.commands] };
    } catch (initErr) {
        bot._activeModule = null;
        unloadCommandModuleFromBot(bot, modName);
        const details = parseErrorDetails(initErr, validated.modPath);
        commandDiagnostics.set(modName, {
            file: `commands/${modName}.js`,
            ...details,
            ts: new Date().toISOString()
        });
        if (!bot.isSubBot) {
            printCommandErrorBox(phase, modName, details);
            pushBotLog(bot.botId, 'err', 'CMD-ERR', `${modName}.js init failed → ${details.message}`, false);
        }
        return { ok: false, error: details };
    }
}

// Hot-reload (or hot-load/unload) a command file across ALL running bots without restarting
function hotReloadModule(modName, phase = 'HOT-LOAD') {
    const modPath = path.join(COMMANDS_DIR, `${modName}.js`);
    const fileExists = fs.existsSync(modPath);
    const isHostOnly = HOST_ONLY_MODULES.has(modName);

    if (!fileExists) {
        let removedBots = 0;
        for (const rt of runtimeMap.values()) {
            if (rt.bot && rt.status === 'running') {
                unloadCommandModuleFromBot(rt.bot, modName);
                rt.loadedModules = rt.bot.loadedModules.length;
                removedBots++;
            }
        }
        commandDiagnostics.delete(modName);
        console.log(`\x1b[33m[HOT-UNLOAD]\x1b[0m Removed \x1b[1mcommands/${modName}.js\x1b[0m from ${removedBots} running bot(s).`);
        return { ok: true, action: 'unloaded', affectedBots: removedBots };
    }

    const validated = validateAndRequireCommand(modName);
    if (!validated.ok) {
        commandDiagnostics.set(modName, {
            file: `commands/${modName}.js`,
            ...validated.error,
            ts: new Date().toISOString()
        });
        printCommandErrorBox(phase, modName, validated.error);
        pushBotLog('main', 'err', 'HOT-ERR', `${modName}.js → ${validated.error.kind}: ${validated.error.message}`, false);
        return { ok: false, error: validated.error };
    }

    let updatedBots = 0;
    let discoveredCmds = [];

    for (const rt of runtimeMap.values()) {
        if (!rt.bot || rt.status !== 'running') continue;
        if (rt.bot.isSubBot && isHostOnly) continue;

        const res = loadCommandModuleIntoBot(rt.bot, modName, validated, phase);
        if (res.ok) {
            rt.loadedModules = rt.bot.loadedModules.length;
            updatedBots++;
            if (res.commands.length > discoveredCmds.length) discoveredCmds = res.commands;
        }
    }

    const cmdSummary = discoveredCmds.length > 0
        ? ` (${discoveredCmds.map(c => '/' + c).join(', ')})`
        : ' (event/listener module)';

    console.log(
        `\x1b[32m[${phase}]\x1b[0m \x1b[1mcommands/${modName}.js\x1b[0m loaded live${cmdSummary} → ${updatedBots} bot(s) updated.`
    );
    pushBotLog('main', 'ok', phase, `Loaded commands/${modName}.js${cmdSummary}`, false);

    return { ok: true, action: 'loaded', commands: discoveredCmds, affectedBots: updatedBots };
}

// Start live fs.watch on commands/ folder so any dropped/edited .js file loads automatically
function startCommandWatcher() {
    if (commandWatcher || !fs.existsSync(COMMANDS_DIR)) return;

    try {
        commandWatcher = fs.watch(COMMANDS_DIR, { persistent: false }, (eventType, filename) => {
            if (!filename || !filename.endsWith('.js') || filename.startsWith('.') || filename.startsWith('_')) return;
            const modName = filename.slice(0, -3);
            if (!/^[a-zA-Z0-9_-]+$/.test(modName)) return;

            // Debounce rapid editor/FTP multi-write events (500ms)
            if (watchDebounce.has(modName)) clearTimeout(watchDebounce.get(modName));
            const timer = setTimeout(() => {
                watchDebounce.delete(modName);
                hotReloadModule(modName, 'HOT-LOAD');
            }, 500);
            watchDebounce.set(modName, timer);
        });

        commandWatcher.on('error', (err) => {
            console.error(`\x1b[33m[WATCHER WARN]\x1b[0m Command folder watcher error: ${err.message}`);
        });
    } catch (err) {
        console.error(`\x1b[33m[WATCHER WARN]\x1b[0m Could not start live command watcher: ${err.message}`);
    }
}

function getCommandDiagnostics() {
    return [...commandDiagnostics.values()];
}

// Validate a Telegram Bot Token via Telegram Bot API without leaking token
async function validateTelegramToken(botToken) {
    const clean = String(botToken || '').trim();
    if (!/^\d{6,15}:[A-Za-z0-9_-]{25,60}$/.test(clean)) {
        return { ok: false, error: 'Invalid Telegram Bot Token format. Copy the exact token from @BotFather.' };
    }
    try {
        const res = await axios.get(`https://api.telegram.org/bot${clean}/getMe`, { timeout: 20000 });
        if (res.data?.ok && res.data?.result) {
            return { ok: true, botInfo: res.data.result };
        }
        return { ok: false, error: 'Telegram rejected this Bot Token.' };
    } catch (err) {
        const status = err.response?.status;
        const desc = err.response?.data?.description || '';
        if (status === 401 || status === 404 || /unauthorized|not found/i.test(desc)) {
            return { ok: false, error: 'Invalid or revoked Bot Token (Telegram rejected it). Copy an active token from @BotFather.' };
        }
        return { ok: false, error: desc || 'Could not verify token with Telegram API. Please try again.' };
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

    if (rt.bot) {
        if (rt._warmTimer) { clearInterval(rt._warmTimer); rt._warmTimer = null; }
        if (rt._apiAgent) { try { rt._apiAgent.destroy(); } catch {} rt._apiAgent = null; }
        try { await rt.bot.stopPolling(); } catch {}
        rt.bot = null;
    }

    if (!token) {
        rt.status = 'error';
        rt.lastError = 'Bot token is missing.';
        pushBotLog(botId, 'err', 'BOOT', 'Missing Bot Token.', !isSubBot);
        return { ok: false, error: rt.lastError };
    }

    // Dedicated persistent HTTPS pool with TLS session cache + LIFO reuse so replies never wait for cold handshakes
    const apiAgent = new https.Agent({
        keepAlive: true,
        keepAliveMsecs: 25000,
        maxSockets: 25,
        maxFreeSockets: 6,
        maxCachedSessions: 100,
        scheduling: 'lifo',
        family: 4
    });

    const botOpts = {
        polling: false,
        request: {
            timeout: 35000,
            agent: apiAgent
        }
    };
    const customApiBase = (process.env.TELEGRAM_API_BASE || '').trim().replace(/\/+$/, '');
    if (customApiBase && /^https?:\/\//i.test(customApiBase)) {
        botOpts.baseApiUrl = customApiBase;
    }

    const bot = new TelegramBot(token, botOpts);
    rt._apiAgent = apiAgent;
    bot.lastApiLatencyMs = 0;
    bot.lastApiCallAt = 0;

    // Bulletproof single-loop poller (eliminates node-telegram-bot-api's stop({cancel:true}) zombie-loop 409 Conflict bug!)
    let pollGen = 0;
    let pollRunning = false;
    let pollOffset = 0;
    let pollTimer = null;
    let pollConsecutiveErr = 0;

    const scheduleNextPoll = (gen, delayMs) => {
        if (!pollRunning || gen !== pollGen) return;
        if (pollTimer) clearTimeout(pollTimer);
        if (delayMs <= 0) {
            setImmediate(() => runPollCycle(gen));
        } else {
            pollTimer = setTimeout(() => {
                pollTimer = null;
                runPollCycle(gen);
            }, delayMs);
            if (typeof pollTimer.unref === 'function') pollTimer.unref();
        }
    };

    const runPollCycle = async (gen) => {
        if (!pollRunning || gen !== pollGen) return;
        try {
            const updates = await bot.getUpdates({ offset: pollOffset, timeout: 25 });
            if (!pollRunning || gen !== pollGen) return;
            pollConsecutiveErr = 0;
            if (rt.status === 'error' && rt.bot === bot) {
                rt.status = 'running';
                rt.lastError = null;
            }
            if (Array.isArray(updates) && updates.length > 0) {
                for (const u of updates) {
                    if (typeof u.update_id === 'number' && u.update_id >= pollOffset) {
                        pollOffset = u.update_id + 1;
                    }
                    try {
                        bot.processUpdate(u);
                    } catch {}
                }
            }
            scheduleNextPoll(gen, 0);
        } catch (err) {
            if (!pollRunning || gen !== pollGen) return;
            pollConsecutiveErr++;
            const errMsg = err?.message || String(err);
            // If webhook was previously set on this token, clear it once cleanly
            if (/409 Conflict.*webhook/i.test(errMsg)) {
                try { await bot.deleteWebHook(); } catch {}
            }
            bot.emit('polling_error', err);
            // Stop polling automatically on invalid/revoked token
            if (/401 Unauthorized/i.test(errMsg)) {
                pollRunning = false;
                return;
            }
            // Smart single-loop backoff (never spawns a second loop!)
            const is409 = /409 Conflict/i.test(errMsg);
            const delayMs = is409
                ? Math.min(10000, 4000 + pollConsecutiveErr * 1500)
                : Math.min(5000, 1200 * pollConsecutiveErr);
            scheduleNextPoll(gen, delayMs);
        }
    };

    bot.startPolling = () => {
        if (pollRunning) return Promise.resolve();
        pollRunning = true;
        pollGen++;
        pollConsecutiveErr = 0;
        const gen = pollGen;
        scheduleNextPoll(gen, 0);
        return Promise.resolve();
    };

    bot.stopPolling = () => {
        pollRunning = false;
        pollGen++;
        if (pollTimer) {
            clearTimeout(pollTimer);
            pollTimer = null;
        }
        return Promise.resolve();
    };

    bot.isPolling = () => pollRunning;

    // Lightweight non-blocking RTT tracker on actual API calls (skips long-poll getUpdates)
    if (typeof bot._request === 'function') {
        const origReq = bot._request.bind(bot);
        bot._request = (_path, options = {}) => {
            const isPoll = String(_path || '').startsWith('getUpdates');
            if (isPoll) return origReq(_path, options);
            const t0 = Date.now();
            bot.lastApiCallAt = t0;
            return origReq(_path, options).then((res) => {
                bot.lastApiLatencyMs = Math.max(1, Date.now() - t0);
                return res;
            });
        };
    }

    // Keep 1 warm TLS socket free in pool alongside long-polling so replies stay ~200ms even after idle periods
    rt._warmTimer = setInterval(() => {
        if (rt.bot !== bot || rt.status !== 'running') return;
        if (Date.now() - (bot.lastApiCallAt || 0) < 18000) return;
        bot.getMe().catch(() => {});
    }, 20000);
    if (typeof rt._warmTimer.unref === 'function') rt._warmTimer.unref();
    if (typeof bot.setMaxListeners === 'function') bot.setMaxListeners(100);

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

    // Command registry, module listener tracking & runtime error boundary
    bot.registeredCommands = new Map();
    bot.moduleRegistry = new Map();
    bot.loadedModules = [];
    bot._activeModule = null;

    const reportRuntimeErr = (modName, label, err) => {
        if (rt?.metrics) rt.metrics.errorsCount++;
        const modPath = modName && modName !== 'core' && modName !== 'custom'
            ? path.join(COMMANDS_DIR, `${modName}.js`)
            : null;
        const details = parseErrorDetails(err, modPath);
        printCommandErrorBox('RUNTIME', modName || 'unknown', details, label);
        pushBotLog(botId, 'err', 'RUNTIME', `${modName || 'cmd'} (${label}) → ${details.message}`, false);
    };

    const origOnText = bot.onText.bind(bot);
    bot.onText = (regexp, callback) => {
        const modName = bot._activeModule || 'custom';
        const cmds = extractCommandsFromRegex(regexp);
        const primary = cmds[0] || null;
        const aliases = cmds.slice(1);

        if (primary && primary !== 'cancel') {
            if (!bot.registeredCommands.has(primary)) {
                bot.registeredCommands.set(primary, {
                    cmd: primary,
                    aliases: new Set(aliases),
                    moduleName: modName,
                    pattern: regexp.source
                });
            } else {
                aliases.forEach(a => bot.registeredCommands.get(primary).aliases.add(a));
            }
        }

        const tracker = bot.moduleRegistry.get(modName);
        if (tracker) {
            tracker.textListeners.push(regexp);
            if (primary && primary !== 'cancel' && !tracker.commands.includes(primary)) {
                tracker.commands.push(primary);
            }
        }

        const guardedCallback = (msg, match) => {
            if (primary && primary !== 'start' && primary !== 'help') {
                const disabled = bot.getSettings().disabledCommands || [];
                const allNames = [primary, ...aliases];
                if (allNames.some(name => disabled.includes(name))) {
                    return;
                }
            }
            const hrStart = process.hrtime.bigint();
            if (rt?.metrics) rt.metrics.commandsExecuted++;
            try {
                const res = callback(msg, match);
                const syncMs = Number(process.hrtime.bigint() - hrStart) / 1e6;
                recordBotExec(rt, syncMs);
                if (res && typeof res.then === 'function') {
                    res.catch((err) => reportRuntimeErr(modName, primary ? `/${primary}` : 'regex', err));
                }
                return res;
            } catch (err) {
                const syncMs = Number(process.hrtime.bigint() - hrStart) / 1e6;
                recordBotExec(rt, syncMs);
                reportRuntimeErr(modName, primary ? `/${primary}` : 'regex', err);
            }
        };

        return origOnText(regexp, guardedCallback);
    };

    // Track & wrap bot.on / bot.once during module loading so hot-reload cleanly unloads listeners & catches runtime errors
    const origOn = bot.on.bind(bot);
    bot.on = (event, listener) => {
        const modName = bot._activeModule;
        if (!modName || typeof listener !== 'function') {
            return origOn(event, listener);
        }
        const safeListener = (...args) => {
            try {
                const res = listener(...args);
                if (res && typeof res.then === 'function') {
                    res.catch((err) => reportRuntimeErr(modName, `on:${event}`, err));
                }
                return res;
            } catch (err) {
                reportRuntimeErr(modName, `on:${event}`, err);
            }
        };
        const tracker = bot.moduleRegistry.get(modName);
        if (tracker) tracker.eventListeners.push({ event, fn: safeListener });
        return origOn(event, safeListener);
    };

    const origOnce = bot.once.bind(bot);
    bot.once = (event, listener) => {
        const modName = bot._activeModule;
        if (!modName || typeof listener !== 'function') {
            return origOnce(event, listener);
        }
        const safeListener = (...args) => {
            try {
                const res = listener(...args);
                if (res && typeof res.then === 'function') {
                    res.catch((err) => reportRuntimeErr(modName, `once:${event}`, err));
                }
                return res;
            } catch (err) {
                reportRuntimeErr(modName, `once:${event}`, err);
            }
        };
        const tracker = bot.moduleRegistry.get(modName);
        if (tracker) tracker.eventListeners.push({ event, fn: safeListener });
        return origOnce(event, safeListener);
    };

    // Mandatory Global Ban Interceptor (verifies integrity & blocks ALL handlers cleanly)
    const gbanNoticeCooldown = new Map();
    const origProcessUpdate = bot.processUpdate.bind(bot);
    bot.processUpdate = (update) => {
        if (rt?.metrics) {
            rt.metrics.messagesHandled++;
            rt.metrics.lastActivityAt = Date.now();
        }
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
    origOn('message', (msg) => {
        if (!msg.from) return;
        const chatTag = msg.chat.type === 'private' ? 'PRV' : 'GRP';
        const isCmd = Boolean(msg.text && msg.text.startsWith('/'));
        const tag = isCmd ? 'CMD' : (msg.document ? 'FILE' : (msg.photo ? 'IMG' : (msg.video ? 'VID' : 'MSG')));
        const preview = (msg.text || msg.caption || (msg.document ? `[${msg.document.file_name}]` : `[${tag}]`))
            .replace(/\r?\n/g, ' ')
            .slice(0, 90);
        pushBotLog(botId, isCmd ? 'cmd' : 'msg', `${chatTag}/${tag}`, `${msg.from.first_name || 'User'} (${msg.from.id}) › ${preview}`, !isSubBot);
    });

    origOn('callback_query', (q) => {
        if (!q.from) return;
        pushBotLog(botId, 'info', 'BTN', `${q.from.first_name || 'User'} (${q.from.id}) › ${q.data}`, !isSubBot);
    });

    let consecutiveNetErrors = 0;
    let lastNetWarnAt = 0;
    let last409WarnAt = 0;

    const TRANSIENT_NET_RX = /ETIMEDOUT|ESOCKETTIMEDOUT|ECONNRESET|ECONNREFUSED|socket hang up|EAI_AGAIN|ENOTFOUND|EPIPE|ENETUNREACH|502 Bad Gateway|503 Service|504 Gateway/i;

    origOn('message', () => {
        consecutiveNetErrors = 0;
        if (rt.status === 'running') rt.lastError = null;
    });

    origOn('polling_error', (err) => {
        const msg = err?.message || String(err);
        if (msg.includes('cb is not a function')) return;

        // Fatal token error: surface immediately
        if (msg.includes('401 Unauthorized')) {
            rt.lastError = msg;
            rt.status = 'error';
            pushBotLog(botId, 'err', 'NET', msg, !isSubBot);
            return;
        }

        // 409 Conflict (external duplicate instance or brief restart overlap): throttle log spam (1x / 30s)
        if (msg.includes('409 Conflict')) {
            rt.lastError = msg;
            const now = Date.now();
            if (now - last409WarnAt > 30000) {
                last409WarnAt = now;
                pushBotLog(botId, 'warn', 'NET', `${msg} (backing off cleanly — check if another instance is using this token)`, !isSubBot);
            }
            return;
        }

        // Transient ISP / NAT / Telegram long-poll hiccups: single-loop poller auto-retries with backoff (no restart spam!)
        if (TRANSIENT_NET_RX.test(msg)) {
            consecutiveNetErrors++;
            const now = Date.now();
            if (consecutiveNetErrors >= 3 && now - lastNetWarnAt > 60000) {
                lastNetWarnAt = now;
                pushBotLog(botId, 'warn', 'NET', `Temporary network hiccup (${consecutiveNetErrors}x) — auto-reconnecting cleanly...`, !isSubBot);
            }
            return;
        }

        const now = Date.now();
        if (now - lastNetWarnAt < 15000) return;
        lastNetWarnAt = now;
        rt.lastError = msg;
        pushBotLog(botId, 'err', 'NET', msg, !isSubBot);
    });

    // Zero-Config Dynamic Auto-Discovery: automatically loads EVERY .js file inside commands/
    const modulesToLoad = discoverCommandModules(isSubBot);
    let loaded = 0;
    let failed = 0;

    for (const modName of modulesToLoad) {
        const res = loadCommandModuleIntoBot(bot, modName, null, 'BOOT');
        if (res.ok) loaded++;
        else failed++;
    }

    bot._activeModule = null;
    attachSubBotFeatures(bot, botId);

    rt.bot = bot;
    rt.status = 'running';
    rt.startedAt = Date.now();
    rt.lastError = null;
    rt.loadedModules = loaded;

    // Start single-loop polling ONLY after all modules & error handlers are attached
    bot.startPolling();

    // Fetch bot identity with automatic retry on transient network glitches
    const verifyBotIdentity = async (attempt = 1) => {
        if (rt.bot !== bot) return;
        try {
            const me = await bot.getMe();
            if (rt.bot !== bot) return;
            bot.botUsername = me.username;
            bot.me = me;
            rt.meta = {
                ...(rt.meta || {}),
                botUsername: me.username,
                botFirstName: me.first_name,
                telegramBotId: me.id
            };
            rt.status = 'running';
            rt.lastError = null;
            const failSuffix = failed > 0 ? `, ${failed} failed` : '';
            for (const line of BOT_ASCII_LINES) {
                pushBotLog(botId, 'info', 'CLOUD', line, false);
            }
            pushBotLog(botId, 'ok', 'ONLINE', `@${me.username} is live (${loaded} modules${failSuffix}, ${bot.registeredCommands.size} commands)`, true);

            // Auto-sync Telegram's native "/" bottom-left Command Menu for both Main & Sub-Bots
            const disabled = new Set(bot.getSettings().disabledCommands || []);
            const menuCandidates = [
                { command: 'start', description: 'Open interactive welcome & command menu' },
                { command: 'help', description: 'Browse all command categories & examples' },
                { command: 'gem', description: 'Multi-Model AI Studio (Groq, Cohere, Edge)' },
                { command: 'tr', description: 'Smart Translator + Voice pronunciation' },
                { command: 'tldr', description: 'Summarize YouTube videos & web articles' },
                { command: 'ocr', description: 'Extract text from any photo (OCR)' },
                { command: 'solve', description: 'AI step-by-step photo & study solver' },
                { command: 'tinyasr', description: 'Offline Voice-to-Text (Bangla/English)' },
                { command: 'file', description: 'Open Smart TG File Store button wizard' },
                { command: 'topdf', description: 'Convert multiple photos into a clean PDF' },
                { command: 'song', description: 'Search & download any song by name' },
                { command: 'lyrics', description: 'Find song lyrics instantly' },
                { command: 'store', description: 'Save files & get permanent Hash + Link' },
                { command: 'myfiles', description: 'Browse & download your stored files' },
                { command: 'yt', description: 'Download YouTube videos & Shorts' },
                { command: 'dl', description: 'All-in-one video downloader (YT/FB/TT)' },
                { command: 'fbdl', description: 'Download Facebook videos & reels' },
                { command: 'tikdl', description: 'Download TikTok videos without watermark' },
                { command: 'spo', description: 'Download Spotify tracks as audio' },
                { command: 'tts', description: 'Convert text into a voice note' },
                { command: 'weather', description: 'Check live city weather forecast' },
                { command: 'qr', description: 'Generate an HD QR code image' },
                { command: 'stats', description: 'Interactive live bot & server telemetry' },
                { command: 'ping', description: 'Check Telegram API latency' }
            ];
            const activeMenu = menuCandidates.filter(c =>
                c.command === 'start' || c.command === 'help' ||
                (!disabled.has(c.command) && (bot.registeredCommands.has(c.command) || c.command === 'file'))
            );
            if (activeMenu.length > 0 && typeof bot.setMyCommands === 'function') {
                bot.setMyCommands(activeMenu).catch(() => {});
            }
        } catch (err) {
            const msg = err?.message || String(err);
            const isAuthFatal = msg.includes('401 Unauthorized') || msg.includes('404 Not Found');
            if (!isAuthFatal && attempt < 5) {
                const delayMs = attempt * 3000;
                pushBotLog(botId, 'warn', 'AUTH', `getMe temporary network error (${msg}) — retrying in ${delayMs / 1000}s (${attempt}/4)...`, !isSubBot);
                setTimeout(() => verifyBotIdentity(attempt + 1), delayMs);
                return;
            }
            rt.status = 'error';
            rt.lastError = msg;
            pushBotLog(botId, 'err', 'AUTH', `getMe failed: ${msg}`, true);
        }
    };
    verifyBotIdentity(1);

    return { ok: true, loadedModules: loaded, failedModules: failed, commandCount: bot.registeredCommands.size };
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
        if (rt._warmTimer) { clearInterval(rt._warmTimer); rt._warmTimer = null; }
        if (rt._apiAgent) { try { rt._apiAgent.destroy(); } catch {} rt._apiAgent = null; }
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

    const isRunning = rt?.status === 'running';
    const uptimeSec = isRunning && rt?.startedAt ? Math.max(0, Math.floor((Date.now() - rt.startedAt) / 1000)) : 0;

    // Live per-bot RAM & CPU footprint estimation (real execution timings + proportional process heap/RSS share)
    const now = Date.now();
    const recentExecs = (rt?.metrics?.recentExecs || []).filter(e => now - e.ts <= 60000);
    if (rt?.metrics) rt.metrics.recentExecs = recentExecs;
    const execCpuMs60s = recentExecs.reduce((acc, e) => acc + (e.cpuMs || 0), 0);
    const eventsPerMin = recentExecs.length;

    let ramEstMb = 0;
    let ramPercent = 0;
    let cpuLoadPct = 0;
    let loadLevel = 'off';

    if (isRunning) {
        const runningEntries = [...runtimeMap.values()].filter(r => r.status === 'running');
        const mem = process.memoryUsage();
        const processRssMb = mem.rss / 1024 / 1024;
        const totalHostRamMb = Math.max(os.totalmem() / 1024 / 1024, 512);
        // Reserve ~35% of RSS for shared Express dashboard & Node core, allocate remaining RSS proportionally across running bots
        const botPoolMb = Math.max(processRssMb * 0.65, runningEntries.length * 8);
        const myWeight = Math.max(1, (rt?.loadedModules || 10) + (Array.isArray(users) ? Math.min(users.length, 500) * 0.05 : 0) + (rt?.logs?.length || 0) * 0.02);
        const totalWeight = runningEntries.reduce((s, r) => s + Math.max(1, (r.loadedModules || 10) + (r.logs?.length || 0) * 0.02), 0) || 1;
        ramEstMb = Number(((botPoolMb * myWeight) / totalWeight).toFixed(1));
        ramPercent = Number(Math.min(100, (ramEstMb / totalHostRamMb) * 100).toFixed(2));

        const hostStats = consoleHub.getLiveStats();
        const hostCpu = Number(hostStats.cpuPercent || 0);
        const directCpuPct = (execCpuMs60s / 60000) * 100;
        const baseShare = runningEntries.length > 0 ? hostCpu / runningEntries.length : 0;
        cpuLoadPct = Number(Math.min(100, Math.max(directCpuPct, baseShare * (eventsPerMin > 0 ? 1.2 : 0.7))).toFixed(1));
        loadLevel = cpuLoadPct >= 45 || ramEstMb >= 250 ? 'high' : (cpuLoadPct >= 15 || eventsPerMin >= 15 ? 'medium' : 'low');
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
        uptimeSec,
        lastError: rt?.lastError || null,
        createdAt: rec?.createdAt || null,
        tokenEncrypted: true,
        settings,
        stats: {
            users: Array.isArray(users) ? users.length : 0,
            groups: Array.isArray(groups) ? groups.length : 0,
            admins: Array.isArray(admins) ? admins.length : 0,
            vips: Array.isArray(vips) ? vips.length : 0,
            files: filestore?.files ? Object.keys(filestore.files).length : 0,
            customCommands: customCommands.length,
            activeCommands: registeredList.filter(c => !c.disabled).length,
            totalCommands: registeredList.length,
            loadedModules: rt?.loadedModules || 0
        },
        resources: {
            uptimeSec,
            ramEstMb,
            ramPercent,
            cpuLoadPct,
            loadLevel,
            eventsPerMin,
            commandsExecuted: rt?.metrics?.commandsExecuted || 0,
            messagesHandled: rt?.metrics?.messagesHandled || 0,
            errorsCount: rt?.metrics?.errorsCount || 0,
            lastActivityAt: rt?.metrics?.lastActivityAt || null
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
    const totalUsersAllBots = all.reduce((s, b) => s + (b.stats?.users || 0), 0);
    const totalGroupsAllBots = all.reduce((s, b) => s + (b.stats?.groups || 0), 0);
    const totalCommandsExecuted = all.reduce((s, b) => s + (b.resources?.commandsExecuted || 0), 0);
    const live = consoleHub.getLiveStats();

    return {
        totalBots: all.length,
        totalSubBots,
        onlineBots,
        stoppedBots,
        errorBots,
        totalAccounts,
        totalUsersAllBots,
        totalGroupsAllBots,
        totalCommandsExecuted,
        nodeVersion: process.version,
        platform: `${os.platform()}/${os.arch()}`,
        uptimeSec: Math.floor(process.uptime()),
        cpuPercent: live.cpuPercent || 0,
        loadAvg1m: live.loadAvg1m || 0,
        ramUsedMb: live.ramUsedMb || 0,
        heapUsedMb: live.heapUsedMb || 0,
        totalRamMb: live.totalRamMb || Number((os.totalmem() / 1024 / 1024).toFixed(0)),
        cpuCores: os.cpus().length
    };
}

function getRuntime(botId) {
    return runtimeMap.get(botId) || null;
}

module.exports = {
    discoverCommandModules,
    startCommandWatcher,
    hotReloadModule,
    getCommandDiagnostics,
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
