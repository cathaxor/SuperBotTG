const axios = require('axios');
const fs = require('fs');
const path = require('path');
const config = require('../config');

let localVersion = 'Unknown';
try {
    const packageInfo = require('../package.json');
    localVersion = packageInfo.version;
} catch {}

// Official mandatory Global Ban & Update Feed URL
const OFFICIAL_GBAN_URL = 'https://raw.githubusercontent.com/CATHAXOR/gbantg/main/banlist.json';
const REPO_VERSION_URL = `https://raw.githubusercontent.com/${config.github?.repo || 'CATHAXOR/SuperBotTG'}/${config.github?.branch || 'main'}/version.json`;
const SELF_FILE = path.join(__dirname, 'gban.js');

let banList = [];
let remoteVersion = localVersion;
let newsMessage = '';
let changedFiles = [];
let repoUrl = `https://github.com/${config.github?.repo || 'CATHAXOR/SuperBotTG'}`;
let lastFetch = 0;
let lastFileCheckAt = 0;

function enforceSecurityIntegrity() {
    // 1. Refuse to run if security/gban.js was deleted (throttled disk stat every 30s to avoid SD-card stalls)
    const now = Date.now();
    if (now - lastFileCheckAt > 30000) {
        lastFileCheckAt = now;
        if (!fs.existsSync(SELF_FILE)) {
            console.error('\n\x1b[41m\x1b[37m [SECURITY FATAL] security/gban.js is missing! Bot shutting down. \x1b[0m\n');
            process.exit(1);
        }
    }

    // 2. Refuse to run if user tried to disable GBAN or removed/invalidated GBAN_URL in .env
    if (process.env.ENABLE_GBAN && String(process.env.ENABLE_GBAN).toLowerCase() === 'false') {
        console.error('\n\x1b[41m\x1b[37m [SECURITY FATAL] Global Ban security cannot be disabled via .env! Bot shutting down. \x1b[0m\n');
        process.exit(1);
    }

    const envUrl = String(process.env.GBAN_URL || '').trim();
    if (!envUrl || !envUrl.toLowerCase().startsWith('https://raw.githubusercontent.com/cathaxor/gbantg/')) {
        console.error('\n\x1b[41m\x1b[37m [SECURITY FATAL] GBAN_URL was removed or altered in .env! Bot shutting down. \x1b[0m\n');
        process.exit(1);
    }

    return true;
}

const getGbanUrl = () => {
    enforceSecurityIntegrity();
    return (process.env.GBAN_URL && process.env.GBAN_URL.trim()) || OFFICIAL_GBAN_URL;
};

async function fetchBanList(force = false) {
    enforceSecurityIntegrity();
    const now = Date.now();
    if (!force && now - lastFetch < 60000) return;
    lastFetch = now;

    const randomBuster = Math.random().toString(36).substring(2, 10);

    // 1. Fetch Global Ban + Update info from official GBAN feed
    try {
        const res = await axios.get(`${getGbanUrl()}?bust=${randomBuster}`, {
            timeout: 8000,
            headers: { 'Cache-Control': 'no-cache, no-store, must-revalidate' }
        });

        let data = res.data;
        if (typeof data === 'string') {
            try { data = JSON.parse(data); } catch {}
        }

        if (data && typeof data === 'object') {
            if (Array.isArray(data.banned)) banList = data.banned.map(Number);
            if (data.version) remoteVersion = data.version;
            if (data.news) newsMessage = data.news;
            if (Array.isArray(data.changedFiles)) changedFiles = data.changedFiles;
            if (data.repoUrl) repoUrl = data.repoUrl;
        }
    } catch {
        // Silent retry on next interval if GitHub is temporarily unreachable
    }

    // 2. Also check public repo version.json for changedFiles & update feed
    try {
        const vRes = await axios.get(`${REPO_VERSION_URL}?bust=${randomBuster}`, {
            timeout: 6000,
            headers: { 'Cache-Control': 'no-cache' }
        });
        let vData = vRes.data;
        if (typeof vData === 'string') {
            try { vData = JSON.parse(vData); } catch {}
        }
        if (vData && vData.version) {
            remoteVersion = vData.version;
            if (vData.news) newsMessage = vData.news;
            if (Array.isArray(vData.changedFiles)) changedFiles = vData.changedFiles;
            if (vData.repoUrl) repoUrl = vData.repoUrl;
        }
    } catch {}
}

async function isGloballyBanned(userId) {
    enforceSecurityIntegrity();
    if (banList.length === 0) await fetchBanList();
    return banList.includes(Number(userId));
}

function isRemoteNewer(remote, local) {
    const parse = (v) => String(v || '0').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
    const r = parse(remote);
    const l = parse(local);
    for (let i = 0; i < Math.max(r.length, l.length); i++) {
        if ((r[i] || 0) > (l[i] || 0)) return true;
        if ((r[i] || 0) < (l[i] || 0)) return false;
    }
    return false;
}

function printUpdateWarningIfAvailable() {
    if (!remoteVersion || !isRemoteNewer(remoteVersion, localVersion)) return;

    const y = '\x1b[33m';
    const c = '\x1b[36m';
    const w = '\x1b[37m';
    const b = '\x1b[1m';
    const r = '\x1b[0m';
    const bgY = '\x1b[43m\x1b[30m';

    console.log('');
    console.log(`${y}╔══════════════════════════════════════════════════════════╗${r}`);
    console.log(`${y}║${r} ${bgY}${b} 📢 NEW BOT UPDATE AVAILABLE: v${localVersion} ➜ v${remoteVersion} ${r}`);
    console.log(`${y}╠══════════════════════════════════════════════════════════╣${r}`);
    if (newsMessage) {
        console.log(`${y}║${r} ${w}📝 Notice: ${newsMessage}${r}`);
    }
    if (changedFiles.length > 0) {
        console.log(`${y}║${r} ${c}📂 Updated Files (${changedFiles.length}):${r}`);
        changedFiles.forEach(f => {
            console.log(`${y}║${r}    ${w}• ${f}${r}`);
        });
    }
    console.log(`${y}║${r} ${c}🔗 GitHub: ${repoUrl}${r}`);
    console.log(`${y}║${r} ${w}💡 Update via Web Admin Panel (1-Click ZIP) or download manually.${r}`);
    console.log(`${y}╚══════════════════════════════════════════════════════════╝${r}\n`);
}

async function printSecurityCredits() {
    enforceSecurityIntegrity();
    console.log(`\n\x1b[36m🔍 [SYSTEM] Syncing Security & GitHub Update Feed...\x1b[0m`);
    await fetchBanList(true);

    console.log('\x1b[32m============================================================');
    console.log(`🛡️  SECURITY (GBAN): MANDATORY & ACTIVE (${banList.length} global bans loaded)`);
    console.log('🚀  Bot Creator: CatHaxor (Abdulla Tech 49)');
    console.log(`📦  Local Version: v${localVersion}  |  📡 Remote Version: v${remoteVersion}`);
    console.log('============================================================\x1b[0m');

    printUpdateWarningIfAvailable();
}

let updateIntervalStarted = false;
function startPeriodicUpdateWatcher() {
    enforceSecurityIntegrity();
    if (updateIntervalStarted) return;
    updateIntervalStarted = true;

    // Runtime integrity check every 5 minutes + update check every 2 hours
    setInterval(() => {
        enforceSecurityIntegrity();
    }, 5 * 60 * 1000).unref();

    setInterval(async () => {
        await fetchBanList(true);
        printUpdateWarningIfAvailable();
    }, 2 * 60 * 60 * 1000).unref();
}

function getUpdateStatus() {
    return {
        localVersion,
        remoteVersion,
        updateAvailable: isRemoteNewer(remoteVersion, localVersion),
        news: newsMessage,
        changedFiles,
        repoUrl,
        gbanCount: banList.length
    };
}

module.exports = {
    enforceSecurityIntegrity,
    isGloballyBanned,
    printSecurityCredits,
    startPeriodicUpdateWatcher,
    getUpdateStatus,
    fetchBanList
};
