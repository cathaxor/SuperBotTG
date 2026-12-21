// Force IPv4-first & disable Node 20+/24+ Happy Eyeballs autoSelectFamily (fixes EFATAL: AggregateError on Docker/Pterodactyl)
const dns = require('dns');
const net = require('net');
if (typeof dns.setDefaultResultOrder === 'function') dns.setDefaultResultOrder('ipv4first');
if (typeof net.setDefaultAutoSelectFamily === 'function') net.setDefaultAutoSelectFamily(false);

// Start full stdout/stderr ANSI capture FIRST so startup banner & all logs stream to Web Console
const consoleHub = require('./core/consoleHub');
consoleHub.initConsoleCapture();

const os = require('os');
const fs = require('fs');
const config = require('./config');
const pkg = require('./package.json');
const botManager = require('./core/botManager');
const scheduler = require('./core/scheduler');
const { startDashboardServer } = require('./dashboard/server');

const bootStart = Date.now();

const c = {
    reset: '\x1b[0m',
    bold: '\x1b[1m',
    dim: '\x1b[2m',
    red: '\x1b[38;2;255;85;85m',
    green: '\x1b[38;2;80;250;123m',
    yellow: '\x1b[38;2;241;250;140m',
    cyan: '\x1b[38;2;139;233;253m',
    magenta: '\x1b[38;2;255;121;198m',
    gray: '\x1b[38;2;98;114;164m',
    bgBlue: '\x1b[48;2;139;233;253m\x1b[38;2;40;42;54m',
    bgGreen: '\x1b[48;2;80;250;123m\x1b[38;2;40;42;54m',
    bgRed: '\x1b[48;2;255;85;85m\x1b[38;2;248;248;242m',
    bgYellow: '\x1b[48;2;241;250;140m\x1b[38;2;40;42;54m'
};

// ==========================================
// ⚡ SYSTEM STARTUP BANNER — CATHAXOR CLOUD
// ==========================================
const sky = '\x1b[38;2;56;189;248m';
const ind = '\x1b[38;2;129;140;248m';
console.log('');
console.log(`${c.bold}${c.cyan}   ______      __  __  __                      ${sky}   ________                __${c.reset}`);
console.log(`${c.bold}${c.cyan}  / ____/___ _/ /_/ / / /___ __  ______  _____ ${sky}  / ____/ /___  __  ______/ /${c.reset}`);
console.log(`${c.bold}${c.cyan} / /   / __ \`/ __/ /_/ / __ \`/ |/_/ __ \\/ ___/ ${ind} / /   / / __ \\/ / / / __  / ${c.reset}`);
console.log(`${c.bold}${c.cyan}/ /___/ /_/ / /_/ __  / /_/ />  </ /_/ / /     ${ind}/ /___/ / /_/ / /_/ / /_/ /  ${c.reset}`);
console.log(`${c.bold}${c.cyan}\\____/\\__,_/\\__/_/ /_/\\__,_/_/|_|\\____/_/      ${ind}\\____/_/\\____/\\__,_/\\__,_/   ${c.reset}`);
console.log(`${c.gray}╔════════════════════════════════════════════════════════════════════════════╗${c.reset}`);
console.log(`${c.gray}║${c.reset} ${c.bgBlue}${c.bold} CATHAXOR CLOUD v${pkg.version} ${c.reset}  ${c.dim}Node ${process.version} | ${os.platform()}/${os.arch()} | PID ${process.pid}${c.reset}`);
console.log(`${c.gray}╚════════════════════════════════════════════════════════════════════════════╝${c.reset}\n`);

// ==========================================
// 🛡️ MANDATORY SECURITY INTEGRITY CHECK (security/gban.js)
// ==========================================
const gbanPath = './security/gban.js';
if (!fs.existsSync(gbanPath)) {
    console.error(`\n${c.bgRed}${c.bold} [FATAL SECURITY ERROR] security/gban.js is missing! ${c.reset}`);
    console.error(`${c.red}SuperBotTG requires security/gban.js to run. Process terminated.${c.reset}\n`);
    process.exit(1);
}

let gbanModule;
try {
    gbanModule = require(gbanPath);
    if (
        !gbanModule ||
        typeof gbanModule.enforceSecurityIntegrity !== 'function' ||
        typeof gbanModule.isGloballyBanned !== 'function' ||
        typeof gbanModule.printSecurityCredits !== 'function'
    ) {
        throw new Error('Corrupted or tampered security/gban.js exports.');
    }
    gbanModule.enforceSecurityIntegrity();
} catch (err) {
    console.error(`\n${c.bgRed}${c.bold} [FATAL SECURITY ERROR] ${err.message} ${c.reset}\n`);
    process.exit(1);
}

(async () => {
    // 1. Start Web Dashboard & Superadmin Panel (Cloudflare Tunnel / Pterodactyl ready)
    startDashboardServer(config.web.port);

    // 2. Start Main Bot (if BOT_TOKEN configured)
    if (config.botToken) {
        const mainRes = await botManager.startMainBot();
        if (mainRes.ok) {
            const failTxt = mainRes.failedModules > 0 ? ` | ${c.red}${mainRes.failedModules} failed${c.reset}` : '';
            console.log(`${c.green}[✔]${c.reset} ${c.cyan}Main Bot Initialized${c.reset} ${c.dim}(${mainRes.loadedModules} modules, ${mainRes.commandCount} commands${failTxt}${c.dim})${c.reset}`);
        }
    } else {
        console.log(`${c.yellow}[WARN] BOT_TOKEN not set in .env — running Web Dashboard & Sub-Bots only.${c.reset}`);
    }

    // 3. Auto-boot saved Unlimited Sub-Bots
    await botManager.bootSavedSubBots();

    // 4. Start Zero-Config Live Command Auto-Loader Watcher & Scheduled Auto-Post Engine
    botManager.startCommandWatcher();
    scheduler.startSchedulerLoop();
    console.log(`${c.green}[✔]${c.reset} ${c.cyan}Auto-Command Loader & Scheduler Active${c.reset} ${c.dim}(hot-reload + group/channel auto-post)${c.reset}`);

    // Show concise summary if any command files had errors on boot
    const cmdErrors = botManager.getCommandDiagnostics();
    if (cmdErrors.length > 0) {
        console.log(`\n${c.bgYellow}${c.bold} COMMAND DIAGNOSTICS (${cmdErrors.length} issue${cmdErrors.length > 1 ? 's' : ''}) ${c.reset}`);
        for (const diag of cmdErrors) {
            const loc = diag.line ? `${diag.file}:${diag.line}` : diag.file;
            console.log(`  ${c.red}✖${c.reset} ${c.bold}${loc}${c.reset} → ${c.yellow}${diag.kind}${c.reset}: ${diag.message}`);
            if (diag.hint) console.log(`    ${c.dim}💡 ${diag.hint}${c.reset}`);
        }
        console.log('');
    }

    const allBots = botManager.getAllBotsSummary();
    const onlineCount = allBots.filter(b => b.status === 'running').length;

    const bootMs = Date.now() - bootStart;
    console.log(`${c.gray}──────────────────────────────────────────────────────────────${c.reset}`);
    console.log(
        `${c.bgGreen}${c.bold} READY ${c.reset} ` +
        `${c.cyan}Bots Online:${c.reset} ${c.green}${onlineCount}/${allBots.length}${c.reset}  ` +
        `${c.gray}|${c.reset}  ${c.cyan}Web Port:${c.reset} ${c.yellow}${config.web.port}${c.reset}  ` +
        `${c.gray}|${c.reset}  ${c.cyan}Boot:${c.reset} ${c.dim}${bootMs}ms${c.reset}`
    );

    // 5. Sync Security (gban.js) & Periodic GitHub Update Watcher
    if (gbanModule) {
        try {
            await gbanModule.printSecurityCredits();
            gbanModule.startPeriodicUpdateWatcher();
        } catch (e) {
            console.log(`${c.yellow}[WARN] Could not sync GBAN/Update feed: ${e.message}${c.reset}`);
        }
    }
})();

// ==========================================
// 🚨 GLOBAL ERROR HANDLERS
// ==========================================
process.on('uncaughtException', (err) => {
    console.error(`\n${c.bgRed}${c.bold} [FATAL EXCEPTION] ${c.reset}`);
    console.error(`${c.red}${err.stack}${c.reset}`);
});

process.on('unhandledRejection', (reason) => {
    console.error(`\n${c.bgYellow}${c.bold} [UNHANDLED REJECTION] ${c.reset}`);
    console.error(`${c.yellow}${reason}${c.reset}`);
});
