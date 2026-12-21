const express = require('express');
const path = require('path');
const auth = require('../core/auth');
const storage = require('../core/storage');
const botManager = require('../core/botManager');
const updater = require('../core/updater');
const consoleHub = require('../core/consoleHub');
const marketplace = require('../core/marketplace');
const scheduler = require('../core/scheduler');
const pkg = require('../package.json');

const COOKIE_NAME = 'cathaxor_session';

function parseCookies(req) {
    const out = {};
    const raw = req.headers.cookie;
    if (!raw) return out;
    raw.split(';').forEach(pair => {
        const idx = pair.indexOf('=');
        if (idx === -1) return;
        const k = pair.slice(0, idx).trim();
        const v = decodeURIComponent(pair.slice(idx + 1).trim());
        out[k] = v;
    });
    return out;
}

function extractSessionToken(req) {
    // 1. Authorization: Bearer <token> (works 100% on mobile WebViews, Safari ITP & Cloudflare)
    const authHeader = String(req.headers.authorization || '').trim();
    if (authHeader.toLowerCase().startsWith('bearer ')) {
        const bearer = authHeader.slice(7).trim();
        if (bearer) return bearer;
    }
    // 2. HttpOnly Session Cookie
    const cookies = parseCookies(req);
    if (cookies[COOKIE_NAME]) return cookies[COOKIE_NAME];
    // 3. Query param fallback for EventSource SSE & direct ZIP download links
    if (req.query && typeof req.query.token === 'string' && req.query.token.trim()) {
        return req.query.token.trim();
    }
    return null;
}

function setSessionCookie(req, res, token) {
    const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
    const isHttps = req.secure || forwardedProto === 'https';
    const parts = [
        `${COOKIE_NAME}=${encodeURIComponent(token)}`,
        'Path=/',
        'HttpOnly',
        'SameSite=Lax',
        `Max-Age=${7 * 24 * 60 * 60}`
    ];
    if (isHttps) parts.push('Secure');
    res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res) {
    res.setHeader('Set-Cookie', `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

function createDashboardApp() {
    const app = express();

    // Essential for Cloudflare Tunnel / Reverse Proxy HTTPS & Real Client IPs
    app.set('trust proxy', 1);
    app.use(express.json({ limit: '2mb' }));

    // Live Website Activity Logger (streams every page visit & API action to the Pterodactyl-style Web Console)
    app.use((req, res, next) => {
        consoleHub.recordHttpRequest();
        const url = req.originalUrl || req.url || '/';
        const pathOnly = url.split('?')[0];
        // Skip noisy static asset & telemetry polling endpoints so console stays crisp & readable
        const isSilent =
            pathOnly === '/api/admin/console/stats' ||
            pathOnly === '/api/admin/console/stream' ||
            /^\/api\/bots\/[^/]+\/logs\/stream$/.test(pathOnly) ||
            /\.(css|js|ico|png|svg|woff2?)$/i.test(pathOnly);

        if (!isSilent) {
            const start = Date.now();
            res.on('finish', () => {
                const ms = Date.now() - start;
                const st = res.statusCode;
                const stCol = st >= 500 ? '\x1b[31m' : (st >= 400 ? '\x1b[33m' : '\x1b[32m');
                const ip = (req.headers['cf-connecting-ip'] || req.ip || '').replace(/^::ffff:/, '');
                const ts = new Date().toLocaleTimeString('en-US', { hour12: false });
                console.log(`\x1b[90m[${ts}]\x1b[0m \x1b[36m[WEB]\x1b[0m ${stCol}${st}\x1b[0m \x1b[1m${req.method}\x1b[0m ${pathOnly} \x1b[90m(${ms}ms • ${ip})\x1b[0m`);
            });
        }
        next();
    });

    // Static Dashboard UI with strict no-cache so Cloudflare/Mobile browsers NEVER serve stale mismatched CSS/JS
    app.use(express.static(path.join(__dirname, 'public'), {
        etag: false,
        setHeaders: (res, filePath) => {
            if (/\.(html|css|js)$/i.test(filePath)) {
                res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
                res.setHeader('Pragma', 'no-cache');
                res.setHeader('Expires', '0');
            }
        }
    }));

    // Auth middleware (supports BOTH Bearer token & HttpOnly cookie)
    const requireAuth = (req, res, next) => {
        const token = extractSessionToken(req);
        const user = auth.getAccountFromToken(token);
        if (!user) return res.status(401).json({ ok: false, error: 'Authentication required. Please sign in again.' });
        req.user = user;
        next();
    };

    const requireSuperadmin = (req, res, next) => {
        if (!req.user || req.user.role !== 'superadmin') {
            return res.status(403).json({ ok: false, error: 'Superadmin access required.' });
        }
        next();
    };

    const requireBotAccess = (req, res, next) => {
        const botId = req.params.id;
        const summary = botManager.getBotSummary(botId);
        if (!summary) return res.status(404).json({ ok: false, error: 'Bot not found.' });
        if (req.user.role !== 'superadmin' && summary.ownerAccountId !== req.user.id) {
            return res.status(403).json({ ok: false, error: 'You do not have permission to manage this bot.' });
        }
        req.botSummary = summary;
        next();
    };

    // ==========================================
    // 🌐 PUBLIC SITE & AUTH ROUTES
    // ==========================================
    app.get('/api/site', (req, res) => {
        const all = botManager.getAllBotsSummary();
        res.json({
            ok: true,
            site: auth.getSiteSettings(),
            publicStats: {
                onlineBots: all.filter(b => b.status === 'running').length,
                totalBots: all.length
            }
        });
    });

    app.post('/api/auth/register', (req, res) => {
        const clientMeta = auth.extractClientMeta(req);
        const result = auth.registerAccount(req.body || {}, clientMeta);
        if (!result.ok) {
            console.log(`\x1b[33m[WEB-AUTH]\x1b[0m Register rejected (${clientMeta.ip}): ${result.error}`);
            return res.status(400).json(result);
        }
        setSessionCookie(req, res, result.token);
        console.log(`\x1b[32m[WEB-AUTH]\x1b[0m New account registered: ${result.user.username} (IP: ${clientMeta.ip} • ${clientMeta.country} • ${clientMeta.deviceSummary})`);
        res.json({ ok: true, user: result.user, token: result.token });
    });

    app.post('/api/auth/login', (req, res) => {
        const clientMeta = auth.extractClientMeta(req);
        const result = auth.loginAccount(req.body || {}, clientMeta);
        if (!result.ok) {
            console.log(`\x1b[33m[WEB-AUTH]\x1b[0m Login failed for "${String(req.body?.username || '').slice(0, 32)}" (${clientMeta.ip}): ${result.error}`);
            return res.status(401).json(result);
        }
        setSessionCookie(req, res, result.token);
        console.log(`\x1b[32m[WEB-AUTH]\x1b[0m Login success: ${result.user.username} (${result.user.role} • IP: ${clientMeta.ip})`);
        res.json({ ok: true, user: result.user, token: result.token });
    });

    app.post('/api/auth/logout', (req, res) => {
        clearSessionCookie(res);
        res.json({ ok: true });
    });

    app.get('/api/auth/me', (req, res) => {
        const token = extractSessionToken(req);
        const user = auth.getAccountFromToken(token);
        if (!user) return res.json({ ok: true, user: null });
        res.json({ ok: true, user });
    });

    app.post('/api/auth/change-password', requireAuth, (req, res) => {
        const result = auth.changeAccountCredentials(req.user.id, req.body || {});
        if (!result.ok) return res.status(400).json(result);
        setSessionCookie(req, res, result.token);
        console.log(`\x1b[36m[WEB-AUTH]\x1b[0m Credentials updated for: ${result.user.username}`);
        res.json({ ok: true, user: result.user, token: result.token });
    });

    // ==========================================
    // 🤖 USER & SUB-BOT ROUTES (UNLIMITED SUB-BOTS)
    // ==========================================
    app.get('/api/bots', requireAuth, (req, res) => {
        res.json({ ok: true, bots: botManager.getBotsForAccount(req.user) });
    });

    app.post('/api/bots', requireAuth, async (req, res) => {
        const { ownerTelegramId, botToken, botName, agreedTerms } = req.body || {};
        if (!agreedTerms) {
            return res.status(400).json({ ok: false, error: 'Please accept the Encryption & Self-Hosted Uptime Agreement.' });
        }
        const result = await botManager.createSubBot({
            ownerAccountId: req.user.id,
            ownerUsername: req.user.username,
            ownerTelegramId,
            botToken,
            botName
        });
        if (!result.ok) return res.status(400).json(result);
        res.json(result);
    });

    app.get('/api/bots/:id', requireAuth, requireBotAccess, (req, res) => {
        res.json({ ok: true, bot: botManager.getBotSummary(req.params.id) });
    });

    app.post('/api/bots/:id/start', requireAuth, requireBotAccess, async (req, res) => {
        res.json(await botManager.startBot(req.params.id));
    });

    app.post('/api/bots/:id/stop', requireAuth, requireBotAccess, async (req, res) => {
        res.json(await botManager.stopBot(req.params.id));
    });

    app.post('/api/bots/:id/restart', requireAuth, requireBotAccess, async (req, res) => {
        res.json(await botManager.restartBot(req.params.id));
    });

    app.patch('/api/bots/:id/config', requireAuth, requireBotAccess, async (req, res) => {
        const result = await botManager.updateSubBotConfig(req.params.id, req.body || {});
        if (!result.ok) return res.status(400).json(result);
        res.json(result);
    });

    app.delete('/api/bots/:id', requireAuth, requireBotAccess, async (req, res) => {
        const result = await botManager.deleteSubBot(req.params.id);
        if (!result.ok) return res.status(400).json(result);
        res.json(result);
    });

    // --- Bot Customization & Command Toggles ---
    app.patch('/api/bots/:id/settings', requireAuth, requireBotAccess, (req, res) => {
        const body = req.body || {};
        const patch = {};
        if (typeof body.botName === 'string') patch.botName = body.botName.trim().slice(0, 60) || 'My Bot';
        if (typeof body.brandFooter === 'string') patch.brandFooter = body.brandFooter.trim().slice(0, 120);
        if (typeof body.welcomeMessage === 'string') patch.welcomeMessage = body.welcomeMessage.slice(0, 1000);
        if (typeof body.antiLink === 'boolean') patch.antiLink = body.antiLink;
        if (typeof body.autoDownloader === 'boolean') patch.autoDownloader = body.autoDownloader;
        if (Array.isArray(body.disabledCommands)) patch.disabledCommands = body.disabledCommands;

        const settings = storage.saveBotSettings(req.params.id, patch);
        botManager.pushBotLog(req.params.id, 'info', 'CFG', 'Bot settings updated from Web Dashboard.', req.params.id === 'main');
        res.json({ ok: true, settings, bot: botManager.getBotSummary(req.params.id) });
    });

    // --- Custom Commands Builder ---
    app.get('/api/bots/:id/custom-commands', requireAuth, requireBotAccess, (req, res) => {
        res.json({ ok: true, commands: storage.getCustomCommands(req.params.id) });
    });

    app.post('/api/bots/:id/custom-commands', requireAuth, requireBotAccess, (req, res) => {
        const { trigger, description, response, mediaUrl, buttons, enabled } = req.body || {};
        const cleanTrigger = String(trigger || '').replace(/^\//, '').trim().toLowerCase();
        if (!/^[a-z0-9_]{2,24}$/.test(cleanTrigger)) {
            return res.status(400).json({ ok: false, error: 'Trigger must be 2–24 letters/numbers/underscore (e.g. rules, price).' });
        }
        if (!response && !mediaUrl) {
            return res.status(400).json({ ok: false, error: 'Please provide a response message or image URL.' });
        }

        const list = storage.getCustomCommands(req.params.id).filter(c => c.trigger !== cleanTrigger);
        const cleanButtons = Array.isArray(buttons)
            ? buttons.filter(b => b && b.text && b.url && /^https?:\/\//i.test(b.url)).slice(0, 5)
            : [];

        list.push({
            trigger: cleanTrigger,
            description: String(description || 'Custom command').trim().slice(0, 100),
            response: String(response || '').slice(0, 3500),
            mediaUrl: mediaUrl && /^https?:\/\//i.test(mediaUrl) ? mediaUrl.trim() : '',
            buttons: cleanButtons,
            enabled: enabled !== false,
            updatedAt: new Date().toISOString()
        });

        storage.saveCustomCommands(req.params.id, list);
        botManager.pushBotLog(req.params.id, 'ok', 'CUSTOM', `Saved custom command /${cleanTrigger}`, req.params.id === 'main');
        res.json({ ok: true, commands: list });
    });

    app.delete('/api/bots/:id/custom-commands/:trigger', requireAuth, requireBotAccess, (req, res) => {
        const t = String(req.params.trigger || '').toLowerCase();
        const list = storage.getCustomCommands(req.params.id).filter(c => c.trigger !== t);
        storage.saveCustomCommands(req.params.id, list);
        res.json({ ok: true, commands: list });
    });

    // --- Admin & VIP Manager ---
    app.get('/api/bots/:id/roles', requireAuth, requireBotAccess, (req, res) => {
        res.json({
            ok: true,
            admins: storage.readBotJson(req.params.id, 'admins.json', []),
            vips: storage.readBotJson(req.params.id, 'vips.json', [])
        });
    });

    app.post('/api/bots/:id/roles', requireAuth, requireBotAccess, (req, res) => {
        const { role, action, uid } = req.body || {};
        const targetUid = Number(uid);
        if (!['admin', 'vip'].includes(role) || !['add', 'remove'].includes(action) || !targetUid || !Number.isInteger(targetUid)) {
            return res.status(400).json({ ok: false, error: 'Invalid role, action, or Telegram UID.' });
        }
        const fileName = role === 'admin' ? 'admins.json' : 'vips.json';
        let list = storage.readBotJson(req.params.id, fileName, []).map(Number);
        if (action === 'add' && !list.includes(targetUid)) list.push(targetUid);
        if (action === 'remove') list = list.filter(id => id !== targetUid);
        storage.writeBotJson(req.params.id, fileName, list);
        res.json({
            ok: true,
            admins: storage.readBotJson(req.params.id, 'admins.json', []),
            vips: storage.readBotJson(req.params.id, 'vips.json', [])
        });
    });

    // --- Web Broadcast ---
    app.post('/api/bots/:id/broadcast', requireAuth, requireBotAccess, async (req, res) => {
        const { text, photoUrl } = req.body || {};
        if (!text && !photoUrl) {
            return res.status(400).json({ ok: false, error: 'Please enter a broadcast message or photo URL.' });
        }
        const result = await botManager.broadcastFromWeb(req.params.id, { text, photoUrl });
        if (!result.ok) return res.status(400).json(result);
        res.json(result);
    });

    // --- TG File Store Manager ---
    app.get('/api/bots/:id/files', requireAuth, requireBotAccess, (req, res) => {
        const store = storage.readBotJson(req.params.id, 'filestore.json', { files: {} });
        const list = Object.values(store.files || {}).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        res.json({ ok: true, files: list });
    });

    app.delete('/api/bots/:id/files/:hash', requireAuth, requireBotAccess, (req, res) => {
        const hash = String(req.params.hash || '').toUpperCase();
        const store = storage.readBotJson(req.params.id, 'filestore.json', { files: {} });
        if (store.files && store.files[hash]) {
            delete store.files[hash];
            storage.writeBotJson(req.params.id, 'filestore.json', store);
        }
        res.json({ ok: true });
    });

    // --- Per-Bot Scheduled Auto-Post Manager (Groups & Channels) ---
    app.get('/api/bots/:id/schedules', requireAuth, requireBotAccess, (req, res) => {
        res.json({
            ok: true,
            schedules: scheduler.getSchedules(req.params.id),
            connectedGroups: scheduler.getConnectedGroups(req.params.id),
            timezones: scheduler.ALLOWED_TIMEZONES
        });
    });

    app.post('/api/bots/:id/schedules', requireAuth, requireBotAccess, (req, res) => {
        const result = scheduler.createSchedule(req.params.id, req.body || {});
        if (!result.ok) return res.status(400).json(result);
        res.json(result);
    });

    app.patch('/api/bots/:id/schedules/:schId', requireAuth, requireBotAccess, (req, res) => {
        const result = scheduler.updateSchedule(req.params.id, req.params.schId, req.body || {});
        if (!result.ok) return res.status(400).json(result);
        res.json(result);
    });

    app.post('/api/bots/:id/schedules/:schId/send-now', requireAuth, requireBotAccess, async (req, res) => {
        const result = await scheduler.executeSchedule(req.params.id, req.params.schId, true);
        if (!result.ok) return res.status(400).json(result);
        res.json(result);
    });

    app.delete('/api/bots/:id/schedules/:schId', requireAuth, requireBotAccess, (req, res) => {
        const result = scheduler.deleteSchedule(req.params.id, req.params.schId);
        if (!result.ok) return res.status(400).json(result);
        res.json(result);
    });

    // --- Per-Bot Isolated Backup ZIP Download ---
    app.get('/api/bots/:id/backup', requireAuth, requireBotAccess, (req, res) => {
        try {
            const buf = storage.createBotBackupBuffer(req.params.id);
            res.setHeader('Content-Type', 'application/zip');
            res.setHeader('Content-Disposition', `attachment; filename="${req.params.id}_backup_${Date.now()}.zip"`);
            res.send(buf);
        } catch (err) {
            res.status(500).json({ ok: false, error: err.message });
        }
    });

    // --- Live Console Logs (Cloudflare-Safe SSE Stream) ---
    app.get('/api/bots/:id/logs/stream', requireAuth, requireBotAccess, (req, res) => {
        const rt = botManager.getRuntime(req.params.id);
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no'); // Prevents Cloudflare / Nginx buffering
        res.flushHeaders();

        if (rt) {
            // Send existing log history immediately
            rt.logs.forEach(entry => {
                res.write(`data: ${JSON.stringify(entry)}\n\n`);
            });
            rt.sseClients.add(res);
        }

        // 15-second heartbeat keeps SSE alive through Cloudflare Tunnel (100s timeout)
        const heartbeat = setInterval(() => {
            try { res.write(': keepalive\n\n'); } catch {}
        }, 15000);

        req.on('close', () => {
            clearInterval(heartbeat);
            if (rt) rt.sseClients.delete(res);
        });
    });

    // ==========================================
    // 🛡️ SUPERADMIN ADMIN PANEL ROUTES
    // ==========================================
    app.get('/api/admin/overview', requireAuth, requireSuperadmin, (req, res) => {
        const rawAccounts = auth.listAllAccountsDetailed();
        const bots = botManager.getAllBotsSummary();
        const telemetry = botManager.getGlobalTelemetry(rawAccounts.length);

        const accounts = rawAccounts.map(acc => {
            const owned = bots.filter(b =>
                acc.role === 'superadmin' ? !b.isSubBot || b.ownerAccountId === acc.id : b.ownerAccountId === acc.id
            );
            const runningBots = owned.filter(b => b.status === 'running').length;
            const stoppedBots = owned.filter(b => b.status !== 'running').length;
            const totalBotUsers = owned.reduce((s, b) => s + (b.stats?.users || 0), 0);
            const totalBotGroups = owned.reduce((s, b) => s + (b.stats?.groups || 0), 0);
            const totalCommandsExecuted = owned.reduce((s, b) => s + (b.resources?.commandsExecuted || 0), 0);
            const totalRamMb = Number(owned.reduce((s, b) => s + (b.resources?.ramEstMb || 0), 0).toFixed(1));
            return {
                ...acc,
                botSummary: {
                    totalBots: owned.length,
                    runningBots,
                    stoppedBots,
                    totalBotUsers,
                    totalBotGroups,
                    totalCommandsExecuted,
                    totalRamMb,
                    bots: owned.map(b => ({
                        id: b.id,
                        botUsername: b.botUsername,
                        status: b.status,
                        users: b.stats?.users || 0,
                        groups: b.stats?.groups || 0,
                        activeCommands: b.stats?.activeCommands || 0,
                        totalCommands: b.stats?.totalCommands || 0,
                        ramEstMb: b.resources?.ramEstMb || 0,
                        cpuLoadPct: b.resources?.cpuLoadPct || 0,
                        loadLevel: b.resources?.loadLevel || 'off'
                    }))
                }
            };
        });

        res.json({
            ok: true,
            telemetry,
            bots,
            accounts,
            site: auth.getSiteSettings()
        });
    });

    app.post('/api/admin/accounts/:id/ban', requireAuth, requireSuperadmin, (req, res) => {
        const { banned } = req.body || {};
        const result = auth.setAccountBanned(req.params.id, banned);
        if (!result.ok) return res.status(400).json(result);
        res.json(result);
    });

    app.patch('/api/admin/site', requireAuth, requireSuperadmin, (req, res) => {
        const body = req.body || {};
        const patch = {};
        if (typeof body.siteTitle === 'string') patch.siteTitle = body.siteTitle.trim().slice(0, 60) || 'CatHaxor Bot Cloud';
        if (typeof body.noticeEnabled === 'boolean') patch.noticeEnabled = body.noticeEnabled;
        if (typeof body.noticeText === 'string') patch.noticeText = body.noticeText.trim().slice(0, 400);
        if (typeof body.allowRegistration === 'boolean') patch.allowRegistration = body.allowRegistration;
        res.json({ ok: true, site: auth.updateSiteSettings(patch) });
    });

    app.get('/api/admin/update/check', requireAuth, requireSuperadmin, async (req, res) => {
        res.json(await updater.checkForUpdates());
    });

    app.post('/api/admin/update/apply', requireAuth, requireSuperadmin, async (req, res) => {
        try {
            const result = await updater.applyGitHubZipUpdate();
            res.json(result);
        } catch (err) {
            res.status(500).json({ ok: false, error: err.message });
        }
    });

    // ==========================================
    // 💻 PTERODACTYL-STYLE FULL HOST LIVE CONSOLE (SUPERADMIN ONLY)
    // ==========================================
    app.get('/api/admin/console/stream', requireAuth, requireSuperadmin, (req, res) => {
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders();

        consoleHub.addSseClient(res);

        const heartbeat = setInterval(() => {
            try { res.write(': keepalive\n\n'); } catch {}
        }, 15000);

        req.on('close', () => {
            clearInterval(heartbeat);
            consoleHub.removeSseClient(res);
        });
    });

    app.get('/api/admin/console/stats', requireAuth, requireSuperadmin, (req, res) => {
        const bots = botManager.getAllBotsSummary();
        const stats = consoleHub.getLiveStats({
            onlineBots: bots.filter(b => b.status === 'running').length,
            totalBots: bots.length,
            version: pkg.version
        });
        res.json({ ok: true, stats });
    });

    app.post('/api/admin/console/command', requireAuth, requireSuperadmin, async (req, res) => {
        const raw = String(req.body?.command || '').trim();
        if (!raw) return res.status(400).json({ ok: false, error: 'Empty command.' });

        console.log(`\x1b[34mcontainer@superbottg:~$\x1b[0m \x1b[1m${raw}\x1b[0m`);

        const [cmdRaw, ...args] = raw.split(/\s+/);
        const cmd = cmdRaw.toLowerCase();

        try {
            if (cmd === 'help') {
                console.log(
                    `\x1b[36m[CONSOLE COMMANDS]\x1b[0m\n` +
                    `  \x1b[33mstatus\x1b[0m              Show live server CPU, RAM, Uptime & bots count\n` +
                    `  \x1b[33mbots\x1b[0m                List all hosted bots & live status\n` +
                    `  \x1b[33mstart <botId>\x1b[0m       Start a bot (e.g. start main)\n` +
                    `  \x1b[33mstop <botId>\x1b[0m        Stop a bot\n` +
                    `  \x1b[33mrestart <botId>\x1b[0m     Restart a bot (e.g. restart main)\n` +
                    `  \x1b[33mreload <module>\x1b[0m     Hot-reload a command file (e.g. reload yt)\n` +
                    `  \x1b[33mreloadall\x1b[0m           Hot-reload all discovered commands in commands/\n` +
                    `  \x1b[33mdiag\x1b[0m                Show any command syntax/load errors\n` +
                    `  \x1b[33mversion\x1b[0m             Show SuperBotTG & Node.js version\n` +
                    `  \x1b[33mclear\x1b[0m               Clear server console log buffer`
                );
            } else if (cmd === 'status' || cmd === 'mem') {
                const bots = botManager.getAllBotsSummary();
                const s = consoleHub.getLiveStats({
                    onlineBots: bots.filter(b => b.status === 'running').length,
                    totalBots: bots.length
                });
                console.log(`\x1b[32m[STATUS]\x1b[0m SuperBotTG v${pkg.version} | Bots: ${s.onlineBots}/${s.totalBots} | CPU: ${s.cpuPercent}% | RAM: ${s.ramUsedMb}MB / ${s.totalRamMb}MB | HTTP Req: ${s.httpRequests} | Uptime: ${s.uptimeSec}s`);
            } else if (cmd === 'version') {
                console.log(`\x1b[36m[VERSION]\x1b[0m SuperBotTG v${pkg.version} | Node ${process.version} | PID ${process.pid}`);
            } else if (cmd === 'bots') {
                const bots = botManager.getAllBotsSummary();
                bots.forEach(b => {
                    const col = b.status === 'running' ? '\x1b[32m' : '\x1b[31m';
                    console.log(`  • ${col}[${b.status.toUpperCase()}]\x1b[0m ${b.id} — @${b.botUsername} (Owner: ${b.ownerUsername}, Users: ${b.stats.users}, Cmds: ${b.stats.activeCommands}/${b.stats.totalCommands})`);
                });
            } else if (cmd === 'start' && args[0]) {
                const r = await botManager.startBot(args[0]);
                console.log(r.ok ? `\x1b[32m[OK]\x1b[0m Started bot "${args[0]}"` : `\x1b[31m[ERR]\x1b[0m ${r.error}`);
            } else if (cmd === 'stop' && args[0]) {
                const r = await botManager.stopBot(args[0]);
                console.log(r.ok ? `\x1b[33m[STOP]\x1b[0m Stopped bot "${args[0]}"` : `\x1b[31m[ERR]\x1b[0m ${r.error}`);
            } else if (cmd === 'restart' && args[0]) {
                const r = await botManager.restartBot(args[0]);
                console.log(r.ok ? `\x1b[32m[OK]\x1b[0m Restarted bot "${args[0]}"` : `\x1b[31m[ERR]\x1b[0m ${r.error}`);
            } else if (cmd === 'reload' && args[0]) {
                const modName = args[0].replace(/\.js$/, '');
                botManager.hotReloadModule(modName, 'CONSOLE');
            } else if (cmd === 'reloadall') {
                const mods = botManager.discoverCommandModules(false);
                let okCount = 0;
                for (const m of mods) {
                    const r = botManager.hotReloadModule(m, 'CONSOLE');
                    if (r.ok) okCount++;
                }
                console.log(`\x1b[32m[CONSOLE]\x1b[0m Reloaded ${okCount}/${mods.length} command modules live.`);
            } else if (cmd === 'diag') {
                const diags = botManager.getCommandDiagnostics();
                if (diags.length === 0) {
                    console.log('\x1b[32m[DIAG]\x1b[0m All command modules are healthy (0 errors).');
                } else {
                    diags.forEach(d => console.log(`\x1b[31m[DIAG]\x1b[0m ${d.file}${d.line ? ':' + d.line : ''} → ${d.kind}: ${d.message}`));
                }
            } else if (cmd === 'clear') {
                consoleHub.clearBuffer();
                return res.json({ ok: true, cleared: true });
            } else {
                console.log(`\x1b[33m[CONSOLE]\x1b[0m Unknown command "${cmd}". Type "help" for available commands.`);
            }
            res.json({ ok: true });
        } catch (err) {
            console.error(`\x1b[31m[CONSOLE ERR]\x1b[0m ${err.message}`);
            res.status(500).json({ ok: false, error: err.message });
        }
    });

    // ==========================================
    // 🧩 COMMAND MARKETPLACE & COMMUNITY BOT DIRECTORY
    // ==========================================
    const assertBotOwnership = (req, botId) => {
        if (!botId) return { ok: true, bot: null };
        const summary = botManager.getBotSummary(botId);
        if (!summary) return { ok: false, status: 404, error: 'Selected bot not found.' };
        if (req.user.role !== 'superadmin' && summary.ownerAccountId !== req.user.id) {
            return { ok: false, status: 403, error: 'You do not have permission to modify this bot.' };
        }
        return { ok: true, bot: summary };
    };

    app.get('/api/marketplace', requireAuth, (req, res) => {
        const botId = String(req.query.botId || '').trim();
        const check = assertBotOwnership(req, botId);
        if (!check.ok) return res.status(check.status).json({ ok: false, error: check.error });
        res.json({ ok: true, ...marketplace.getCatalogForBot(botId || null, req.user) });
    });

    app.post('/api/marketplace/official/:pluginId/install', requireAuth, (req, res) => {
        const botId = String(req.body?.botId || '').trim();
        const check = assertBotOwnership(req, botId);
        if (!check.ok) return res.status(check.status).json({ ok: false, error: check.error });
        const result = marketplace.installOfficialPlugin(req.params.pluginId, botId || null);
        if (!result.ok) return res.status(400).json(result);
        res.json(result);
    });

    app.post('/api/marketplace/official/:pluginId/uninstall', requireAuth, (req, res) => {
        const botId = String(req.body?.botId || '').trim();
        const removeFromDisk = Boolean(req.body?.removeFromDisk) && req.user.role === 'superadmin';
        const check = assertBotOwnership(req, botId);
        if (!check.ok) return res.status(check.status).json({ ok: false, error: check.error });
        const result = marketplace.uninstallOfficialPlugin(req.params.pluginId, botId || null, removeFromDisk);
        if (!result.ok) return res.status(400).json(result);
        res.json(result);
    });

    app.post('/api/marketplace/community', requireAuth, (req, res) => {
        const result = marketplace.publishCommunityPack(req.user, req.body || {});
        if (!result.ok) return res.status(400).json(result);
        res.json(result);
    });

    app.post('/api/marketplace/community/:packId/install', requireAuth, (req, res) => {
        const botId = String(req.body?.botId || '').trim();
        if (!botId) return res.status(400).json({ ok: false, error: 'Deploy or select a bot first to install.' });
        const check = assertBotOwnership(req, botId);
        if (!check.ok) return res.status(check.status).json({ ok: false, error: check.error });
        const result = marketplace.installCommunityPack(req.params.packId, botId);
        if (!result.ok) return res.status(400).json(result);
        res.json(result);
    });

    app.delete('/api/marketplace/community/:packId', requireAuth, (req, res) => {
        const result = marketplace.deleteCommunityPack(req.params.packId, req.user);
        if (!result.ok) return res.status(400).json(result);
        res.json(result);
    });

    app.post('/api/marketplace/bots', requireAuth, (req, res) => {
        const result = marketplace.listBotInDirectory(req.user, req.body || {});
        if (!result.ok) return res.status(400).json(result);
        res.json(result);
    });

    app.delete('/api/marketplace/bots/:botId', requireAuth, (req, res) => {
        const result = marketplace.removeBotFromDirectory(req.params.botId, req.user);
        if (!result.ok) return res.status(400).json(result);
        res.json(result);
    });

    app.post('/api/marketplace/bots/:botId/feature', requireAuth, requireSuperadmin, (req, res) => {
        const result = marketplace.toggleFeaturedBot(req.params.botId);
        if (!result.ok) return res.status(400).json(result);
        res.json(result);
    });

    // --- Custom Command Requests (Direct Admin Telegram Alert + Web Inbox) ---
    const getRequestDashboardUrl = (req) => {
        const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
        const host = req.get('host');
        return host ? `${proto}://${host}` : '';
    };

    app.get('/api/marketplace/requests', requireAuth, (req, res) => {
        res.json(marketplace.listCommandRequests(req.user));
    });

    app.post('/api/marketplace/requests', requireAuth, async (req, res) => {
        const result = await marketplace.submitCommandRequest(req.user, req.body || {}, {
            dashboardUrl: getRequestDashboardUrl(req)
        });
        if (!result.ok) return res.status(400).json(result);
        res.json(result);
    });

    app.patch('/api/marketplace/requests/:reqId', requireAuth, requireSuperadmin, async (req, res) => {
        const result = await marketplace.updateCommandRequest(req.params.reqId, req.body || {}, {
            dashboardUrl: getRequestDashboardUrl(req)
        });
        if (!result.ok) return res.status(400).json(result);
        res.json(result);
    });

    app.delete('/api/marketplace/requests/:reqId', requireAuth, (req, res) => {
        const result = marketplace.deleteCommandRequest(req.params.reqId, req.user);
        if (!result.ok) return res.status(400).json(result);
        res.json(result);
    });

    // ==========================================
    // 💻 WEB CODE STUDIO (SUPERADMIN ONLY — LIVE HOT-RELOAD)
    // ==========================================
    app.get('/api/studio/files', requireAuth, requireSuperadmin, (req, res) => {
        res.json({ ok: true, files: marketplace.listStudioFiles() });
    });

    app.get('/api/studio/files/:name', requireAuth, requireSuperadmin, (req, res) => {
        const result = marketplace.readStudioFile(req.params.name);
        if (!result.ok) return res.status(404).json(result);
        res.json(result);
    });

    app.post('/api/studio/files', requireAuth, requireSuperadmin, (req, res) => {
        const { name, code } = req.body || {};
        const result = marketplace.saveStudioFile(name, code);
        if (!result.ok) return res.status(400).json(result);
        res.json(result);
    });

    app.delete('/api/studio/files/:name', requireAuth, requireSuperadmin, (req, res) => {
        const result = marketplace.deleteStudioFile(req.params.name);
        if (!result.ok) return res.status(400).json(result);
        res.json(result);
    });

    // Fallback to SPA index.html
    app.get('*', (req, res) => {
        res.sendFile(path.join(__dirname, 'public', 'index.html'));
    });

    return app;
}

function startDashboardServer(port) {
    const app = createDashboardApp();
    // Bind 0.0.0.0 so Pterodactyl & Cloudflare Tunnel can reach it cleanly
    const server = app.listen(port, '0.0.0.0', () => {
        console.log(`\x1b[32m[✔]\x1b[0m \x1b[36mWeb Dashboard & Admin Panel\x1b[0m listening on \x1b[33mhttp://0.0.0.0:${port}\x1b[0m \x1b[90m(Cloudflare Tunnel Ready)\x1b[0m`);
    });
    return { app, server };
}

module.exports = { createDashboardApp, startDashboardServer };
