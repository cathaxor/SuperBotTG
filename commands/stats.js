const os = require('os');
const pkg = require('../package.json');
const storage = require('../core/storage');
const { escapeHtml, getFooter } = require('../core/cmdHelper');

// ==========================================
// 📐 FORMATTING & VISUAL METER HELPERS
// ==========================================
const formatBytes = (bytes) => {
    const n = Number(bytes) || 0;
    if (n <= 0) return '0 B';
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.min(sizes.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
    const val = n / Math.pow(1024, i);
    return `${val >= 100 || i === 0 ? Math.round(val) : val.toFixed(1)} ${sizes[i]}`;
};

const formatUptime = (seconds) => {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    const d = Math.floor(total / 86400);
    const h = Math.floor((total % 86400) / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    if (d > 0) return `${d}d ${h}h ${m}m`;
    if (h > 0) return `${h}h ${m}m ${s}s`;
    return `${m}m ${s}s`;
};

const makeMeter = (percent, slots = 10) => {
    const pct = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
    const filled = Math.round((pct / 100) * slots);
    return '▰'.repeat(filled) + '▱'.repeat(slots - filled);
};

const getPingBadge = (ms) => {
    if (ms < 230) return '🟢 Fast';
    if (ms < 450) return '🟡 Good';
    return '🔴 High';
};

const getHealthBadge = (ramPct, cpuPct) => {
    const peak = Math.max(ramPct, cpuPct);
    if (peak >= 85) return '🔴 HIGH LOAD';
    if (peak >= 70) return '🟡 ELEVATED';
    return '🟢 OPTIMAL';
};

const getTimeStamp = () => {
    const now = new Date();
    return now.toTimeString().slice(0, 8);
};

const collectMetrics = (bot, pingMs = 0) => {
    const botId = bot.botId || 'main';
    const settings = typeof bot.getSettings === 'function' ? bot.getSettings() : storage.getBotSettings(botId);

    const cpus = os.cpus() || [];
    const cpuCores = cpus.length || 1;
    const rawModel = (cpus[0]?.model || 'Virtual CPU').replace(/\s+/g, ' ').trim();
    const cpuModel = rawModel.length > 34 ? rawModel.slice(0, 31) + '...' : rawModel;
    const cpuSpeed = cpus[0]?.speed ? `${cpus[0].speed} MHz` : 'Auto';

    const loads = os.loadavg ? os.loadavg() : [0, 0, 0];
    const cpuPct = Math.min(100, Math.max(1, Math.round(((loads[0] || 0) / cpuCores) * 100)));

    const totalMem = os.totalmem() || 1;
    const freeMem = os.freemem() || 0;
    const usedMem = Math.max(0, totalMem - freeMem);
    const ramPct = Math.round((usedMem / totalMem) * 100);

    const memUsage = process.memoryUsage();
    const rss = memUsage.rss || 0;
    const heapUsed = memUsage.heapUsed || 0;
    const heapTotal = memUsage.heapTotal || 1;
    const heapPct = Math.round((heapUsed / heapTotal) * 100);

    // Per-bot isolated counters
    const users = storage.readBotJson(botId, 'users.json', []);
    const groups = storage.readBotJson(botId, 'groups.json', []);
    const admins = storage.readBotJson(botId, 'admins.json', []);
    const vips = storage.readBotJson(botId, 'vips.json', []);
    const filestore = storage.readBotJson(botId, 'filestore.json', { files: {} });
    const customCmds = storage.getCustomCommands(botId) || [];

    const totalCmds = bot.registeredCommands instanceof Map ? bot.registeredCommands.size : 0;
    const disabledSet = new Set(Array.isArray(settings.disabledCommands) ? settings.disabledCommands : []);
    const activeCmds = Math.max(0, totalCmds - [...disabledSet].filter(c => bot.registeredCommands?.has(c)).length);
    const totalModules = bot.moduleRegistry instanceof Map ? bot.moduleRegistry.size : 0;
    const storedFiles = filestore && filestore.files ? Object.keys(filestore.files).length : 0;

    return {
        botId,
        botTitle: (settings.botName || 'SuperBotTG').toUpperCase(),
        botUsername: bot.botUsername || bot.me?.username || '',
        footer: getFooter(bot),
        version: pkg.version || '4.1.1',
        pingMs,
        cpuCores,
        cpuModel,
        cpuSpeed,
        loads,
        cpuPct,
        totalMem,
        freeMem,
        usedMem,
        ramPct,
        rss,
        heapUsed,
        heapTotal,
        heapPct,
        nodeVersion: process.version,
        platform: os.type(),
        release: os.release(),
        arch: os.arch(),
        pid: process.pid,
        botUptime: formatUptime(process.uptime()),
        serverUptime: formatUptime(os.uptime()),
        usersCount: Array.isArray(users) ? users.length : 0,
        groupsCount: Array.isArray(groups) ? groups.length : 0,
        adminsCount: Array.isArray(admins) ? admins.length : 0,
        vipsCount: Array.isArray(vips) ? vips.length : 0,
        totalCmds,
        activeCmds,
        totalModules,
        customCmdsCount: customCmds.length,
        storedFiles,
        settings
    };
};

// ==========================================
// 🎨 RENDERERS (3 MODERN INTERACTIVE VIEWS)
// ==========================================
const buildKeyboard = (activeTab) => ({
    inline_keyboard: [
        [
            { text: `${activeTab === 'ov' ? '• ' : ''}📊 Overview`, callback_data: 'st_ov' },
            { text: `${activeTab === 'hw' ? '• ' : ''}🖥️ Hardware`, callback_data: 'st_hw' },
            { text: `${activeTab === 'bot' ? '• ' : ''}🤖 Bot Info`, callback_data: 'st_bot' }
        ],
        [
            { text: '🔄 Refresh Live', callback_data: `st_ref_${activeTab}` },
            { text: '🏓 Ping Test', callback_data: 'st_ping' }
        ]
    ]
});

const renderOverview = (m) => {
    const health = getHealthBadge(m.ramPct, m.cpuPct);
    const pingText = m.pingMs > 0 ? `<code>${m.pingMs}ms</code> · ${getPingBadge(m.pingMs)}` : `<code>Live</code> · 🟢 Connected`;

    return (
        `⚡ <b>${escapeHtml(m.botTitle)} · LIVE TELEMETRY</b>\n` +
        `<i>v${escapeHtml(m.version)}  •  ${health}</i>\n\n` +
        `<blockquote>🤖 <b>BOT PERFORMANCE</b>\n` +
        `• <b>API Latency:</b> ${pingText}\n` +
        `• <b>Bot Uptime:</b> <code>${m.botUptime}</code>\n` +
        `• <b>Process RAM:</b> <code>${formatBytes(m.rss)}</code> <i>(Heap ${m.heapPct}%)</i>\n` +
        `• <b>Audience:</b> <code>${m.usersCount}</code> users · <code>${m.groupsCount}</code> groups\n` +
        `• <b>Commands:</b> <code>${m.activeCmds}/${m.totalCmds}</code> active <i>(${m.totalModules} modules)</i></blockquote>\n\n` +
        `<blockquote>🖥️ <b>SERVER RESOURCES</b>\n` +
        `• <b>RAM:</b> <code>${makeMeter(m.ramPct)}</code> <b>${m.ramPct}%</b>\n` +
        `  <i>${formatBytes(m.usedMem)} used of ${formatBytes(m.totalMem)}</i>\n` +
        `• <b>CPU:</b> <code>${makeMeter(m.cpuPct)}</code> <b>${m.cpuPct}%</b> <i>(${m.cpuCores} Cores)</i>\n` +
        `• <b>Runtime:</b> <code>Node ${m.nodeVersion}</code> · <code>${escapeHtml(m.platform)}/${m.arch}</code></blockquote>\n\n` +
        `🕒 <i>Updated ${getTimeStamp()}  •  ${m.footer}</i>`
    );
};

const renderHardware = (m) => {
    const loadStr = m.loads.map(v => Number(v || 0).toFixed(2)).join(' / ');
    return (
        `🖥️ <b>${escapeHtml(m.botTitle)} · SERVER &amp; RUNTIME</b>\n` +
        `<i>Host Hardware &amp; Memory Diagnostics</i>\n\n` +
        `<blockquote>🧠 <b>PROCESSOR</b>\n` +
        `• <b>Model:</b> <code>${escapeHtml(m.cpuModel)}</code>\n` +
        `• <b>Cores / Speed:</b> <code>${m.cpuCores} vCPU</code> · <code>${m.cpuSpeed}</code>\n` +
        `• <b>Load Avg (1/5/15m):</b> <code>${loadStr}</code>\n` +
        `• <b>CPU Meter:</b> <code>${makeMeter(m.cpuPct)}</code> <b>${m.cpuPct}%</b></blockquote>\n\n` +
        `<blockquote>💾 <b>MEMORY ALLOCATION</b>\n` +
        `• <b>System RAM:</b> <code>${makeMeter(m.ramPct)}</code> <b>${m.ramPct}%</b>\n` +
        `• <b>Used / Free:</b> <code>${formatBytes(m.usedMem)}</code> / <code>${formatBytes(m.freeMem)}</code>\n` +
        `• <b>Total RAM:</b> <code>${formatBytes(m.totalMem)}</code>\n` +
        `• <b>Bot RSS:</b> <code>${formatBytes(m.rss)}</code>\n` +
        `• <b>V8 Heap:</b> <code>${formatBytes(m.heapUsed)}</code> / <code>${formatBytes(m.heapTotal)}</code> (<b>${m.heapPct}%</b>)</blockquote>\n\n` +
        `<blockquote>🌐 <b>SYSTEM ENVIRONMENT</b>\n` +
        `• <b>OS:</b> <code>${escapeHtml(m.platform)} ${escapeHtml(m.release)} (${m.arch})</code>\n` +
        `• <b>Node.js:</b> <code>${m.nodeVersion}</code> · <b>PID:</b> <code>${m.pid}</code>\n` +
        `• <b>Bot / Host Uptime:</b> <code>${m.botUptime}</code> / <code>${m.serverUptime}</code></blockquote>\n\n` +
        `🕒 <i>Updated ${getTimeStamp()}  •  ${m.footer}</i>`
    );
};

const renderBotInfo = (m) => {
    const s = m.settings || {};
    const flag = (val) => (val ? '🟢 ON' : '⚪ OFF');
    return (
        `🤖 <b>${escapeHtml(m.botTitle)} · BOT INSIGHTS</b>\n` +
        `<i>Isolated Workspace &amp; Feature Telemetry</i>\n\n` +
        `<blockquote>🪪 <b>INSTANCE IDENTITY</b>\n` +
        `• <b>Bot Handle:</b> ${m.botUsername ? `<code>@${escapeHtml(m.botUsername)}</code>` : `<code>${escapeHtml(m.botId)}</code>`}\n` +
        `• <b>Platform:</b> <code>SuperBotTG v${escapeHtml(m.version)}</code>\n` +
        `• <b>Uptime:</b> <code>${m.botUptime}</code></blockquote>\n\n` +
        `<blockquote>📈 <b>WORKSPACE COUNTERS</b>\n` +
        `• <b>Users / Groups:</b> <code>${m.usersCount}</code> / <code>${m.groupsCount}</code>\n` +
        `• <b>Admins / VIPs:</b> <code>${m.adminsCount}</code> / <code>${m.vipsCount}</code>\n` +
        `• <b>Built-in Commands:</b> <code>${m.activeCmds}/${m.totalCmds}</code> active\n` +
        `• <b>Custom Commands:</b> <code>${m.customCmdsCount}</code>\n` +
        `• <b>TG File Store:</b> <code>${m.storedFiles}</code> saved files</blockquote>\n\n` +
        `<blockquote>⚙️ <b>AUTOMATION STATUS</b>\n` +
        `• <b>Auto-Downloader:</b> ${flag(s.autoDownload !== false)}\n` +
        `• <b>Group Welcome:</b> ${flag(Boolean(s.welcomeEnabled))}\n` +
        `• <b>Anti-Link Shield:</b> ${flag(Boolean(s.antiLinkEnabled))}</blockquote>\n\n` +
        `🕒 <i>Updated ${getTimeStamp()}  •  ${m.footer}</i>`
    );
};

const renderView = (tab, metrics) => {
    if (tab === 'hw') return renderHardware(metrics);
    if (tab === 'bot') return renderBotInfo(metrics);
    return renderOverview(metrics);
};

const renderPingCard = (bot, latencyMs) => {
    const mem = formatBytes(process.memoryUsage().rss);
    return (
        `🏓 <b>PONG! — CONNECTION LIVE</b>\n\n` +
        `<blockquote>⚡ <b>API Latency:</b> <code>${latencyMs}ms</code> · ${getPingBadge(latencyMs)}\n` +
        `⏱️ <b>Bot Uptime:</b> <code>${formatUptime(process.uptime())}</code>\n` +
        `🔋 <b>Process RAM:</b> <code>${mem}</code>\n` +
        `🟢 <b>Engine:</b> <code>SuperBotTG v${escapeHtml(pkg.version || '4.1.1')}</code></blockquote>\n\n` +
        `🕒 <i>Checked ${getTimeStamp()}  •  ${getFooter(bot)}</i>`
    );
};

// ==========================================
// 🚀 REGISTER COMMANDS & CALLBACKS
// ==========================================
async function measureWarmApiPing(bot) {
    const t0 = Date.now();
    try {
        await bot.getMe();
        return Math.max(1, Date.now() - t0);
    } catch {
        return bot.lastApiLatencyMs || Math.max(1, Date.now() - t0);
    }
}

module.exports = (bot) => {

    // ⚡ MODERN PING COMMAND (single-message instant response via warm socket)
    bot.onText(/^\/ping$/i, async (msg) => {
        const latency = await measureWarmApiPing(bot);
        await bot.sendMessage(msg.chat.id, renderPingCard(bot, latency), {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id,
            reply_markup: {
                inline_keyboard: [[
                    { text: '🔄 Re-Ping', callback_data: 'st_reping' },
                    { text: '📊 Full Stats', callback_data: 'st_ov' }
                ]]
            }
        }).catch(() => {});
    });

    // 📊 MODERN INTERACTIVE STATS COMMAND (no loading flicker, single warm send)
    bot.onText(/^\/stats$/i, async (msg) => {
        const chatId = msg.chat.id;
        const pingMs = await measureWarmApiPing(bot);
        const metrics = collectMetrics(bot, pingMs);

        await bot.sendMessage(chatId, renderOverview(metrics), {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id,
            reply_markup: buildKeyboard('ov')
        }).catch(() => {});
    });

    // 🎛️ INTERACTIVE TELEMETRY BUTTONS (parallel answer + edit = 2x faster response!)
    bot.on('callback_query', async (query) => {
        const data = query.data || '';
        if (!data.startsWith('st_')) return;

        const chatId = query.message?.chat?.id;
        const messageId = query.message?.message_id;
        if (!chatId || !messageId) return;

        try {
            if (data === 'st_ping' || data === 'st_reping') {
                const latency = await measureWarmApiPing(bot);
                await Promise.all([
                    bot.editMessageText(renderPingCard(bot, latency), {
                        chat_id: chatId,
                        message_id: messageId,
                        parse_mode: 'HTML',
                        reply_markup: {
                            inline_keyboard: [[
                                { text: '🔄 Re-Ping', callback_data: 'st_reping' },
                                { text: '📊 Full Stats', callback_data: 'st_ov' }
                            ]]
                        }
                    }).catch(() => {}),
                    bot.answerCallbackQuery(query.id, { text: `🏓 ${latency}ms` }).catch(() => {})
                ]);
                return;
            }

            let tab = 'ov';
            let toastMsg = '';
            if (data === 'st_hw') { tab = 'hw'; toastMsg = '🖥️ Server & Runtime'; }
            else if (data === 'st_bot') { tab = 'bot'; toastMsg = '🤖 Bot Insights'; }
            else if (data === 'st_ov') { tab = 'ov'; toastMsg = '📊 Live Overview'; }
            else if (data.startsWith('st_ref_')) {
                tab = data.replace('st_ref_', '') || 'ov';
                toastMsg = '⚡ Live metrics refreshed!';
            }

            // On explicit Refresh, measure live warm API RTT first (no socket collision); on tab switch, reuse latest live RTT for instant swap
            const pingMs = data.startsWith('st_ref_')
                ? await measureWarmApiPing(bot)
                : (bot.lastApiLatencyMs || await measureWarmApiPing(bot));
            const metrics = collectMetrics(bot, pingMs);

            await Promise.all([
                bot.editMessageText(renderView(tab, metrics), {
                    chat_id: chatId,
                    message_id: messageId,
                    parse_mode: 'HTML',
                    reply_markup: buildKeyboard(tab)
                }).catch(() => {}),
                bot.answerCallbackQuery(query.id, { text: toastMsg || 'Updated!' }).catch(() => {})
            ]);
        } catch {
            bot.answerCallbackQuery(query.id).catch(() => {});
        }
    });
};
