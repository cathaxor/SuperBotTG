const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');

const ROOT_DIR = path.join(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const BOTS_DIR = path.join(DATA_DIR, 'bots');

// In-memory write-through JSON cache (eliminates repeated synchronous disk reads on ARM/SD-card hosts)
const jsonCache = new Map();
const safeClone = (val) => {
    try { return structuredClone(val); } catch { return JSON.parse(JSON.stringify(val)); }
};

const ensureDir = (dir) => {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
};

ensureDir(DATA_DIR);
ensureDir(BOTS_DIR);

const DEFAULT_SETTINGS = {
    botName: 'CatHaxor Bot',
    brandFooter: '⚡ Powered by CatHaxor',
    welcomeMessage: '👋 <b>Hello {name}!</b>\nWelcome to our group. Please follow the rules and enjoy your stay! 🌟',
    antiLink: true,
    autoDownloader: true,
    disabledCommands: []
};

function getBotDataDir(botId) {
    const safeId = String(botId || 'main').replace(/[^a-zA-Z0-9_-]/g, '');
    const dir = path.join(BOTS_DIR, safeId);
    ensureDir(dir);
    return dir;
}

// One-time safe migration of legacy root JSON DBs into data/bots/main/
function migrateLegacyMainData() {
    const mainDir = getBotDataDir('main');
    const legacyFiles = ['admins.json', 'vips.json', 'users.json', 'groups.json', 'vault.json', 'filestore.json'];
    for (const file of legacyFiles) {
        const legacyPath = path.join(ROOT_DIR, file);
        const targetPath = path.join(mainDir, file);
        if (fs.existsSync(legacyPath) && !fs.existsSync(targetPath)) {
            try {
                fs.copyFileSync(legacyPath, targetPath);
            } catch {}
        }
    }
}

migrateLegacyMainData();

function readJsonFile(filePath, defaultVal) {
    if (jsonCache.has(filePath)) {
        return safeClone(jsonCache.get(filePath));
    }
    try {
        if (!fs.existsSync(filePath)) {
            ensureDir(path.dirname(filePath));
            const cloned = safeClone(defaultVal);
            fs.writeFileSync(filePath, JSON.stringify(cloned, null, 2), 'utf8');
            jsonCache.set(filePath, cloned);
            return safeClone(cloned);
        }
        const raw = fs.readFileSync(filePath, 'utf8').trim();
        if (!raw) {
            const cloned = safeClone(defaultVal);
            jsonCache.set(filePath, cloned);
            return safeClone(cloned);
        }
        const parsed = JSON.parse(raw);
        jsonCache.set(filePath, parsed);
        return safeClone(parsed);
    } catch {
        return safeClone(defaultVal);
    }
}

function writeJsonFile(filePath, data) {
    ensureDir(path.dirname(filePath));
    const cloned = safeClone(data);
    jsonCache.set(filePath, cloned);
    fs.writeFileSync(filePath, JSON.stringify(cloned, null, 2), 'utf8');
}

function readBotJson(botId, fileName, defaultVal) {
    const filePath = path.join(getBotDataDir(botId), fileName);
    return readJsonFile(filePath, defaultVal);
}

function writeBotJson(botId, fileName, data) {
    const filePath = path.join(getBotDataDir(botId), fileName);
    writeJsonFile(filePath, data);
}

function getBotSettings(botId) {
    const saved = readBotJson(botId, 'settings.json', DEFAULT_SETTINGS);
    return {
        ...DEFAULT_SETTINGS,
        ...saved,
        disabledCommands: Array.isArray(saved.disabledCommands) ? saved.disabledCommands : []
    };
}

function saveBotSettings(botId, patch) {
    const current = getBotSettings(botId);
    const updated = {
        ...current,
        ...patch,
        disabledCommands: Array.isArray(patch.disabledCommands)
            ? [...new Set(patch.disabledCommands.map(c => String(c).toLowerCase().trim()).filter(Boolean))]
            : current.disabledCommands
    };
    writeBotJson(botId, 'settings.json', updated);
    return updated;
}

function getCustomCommands(botId) {
    const list = readBotJson(botId, 'custom_commands.json', []);
    return Array.isArray(list) ? list : [];
}

function saveCustomCommands(botId, list) {
    writeBotJson(botId, 'custom_commands.json', Array.isArray(list) ? list : []);
    return list;
}

// Create a clean isolated ZIP backup of ONLY one bot's data (no tokens, no host secrets)
function createBotBackupBuffer(botId) {
    const dir = getBotDataDir(botId);
    const zip = new AdmZip();
    const files = fs.readdirSync(dir);
    for (const file of files) {
        if (!file.endsWith('.json')) continue;
        const full = path.join(dir, file);
        if (fs.statSync(full).isFile()) {
            zip.addLocalFile(full);
        }
    }
    return zip.toBuffer();
}

function deleteBotData(botId) {
    if (botId === 'main') return;
    const dir = getBotDataDir(botId);
    for (const k of jsonCache.keys()) {
        if (k.startsWith(dir)) jsonCache.delete(k);
    }
    if (fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true });
    }
}

module.exports = {
    DATA_DIR,
    BOTS_DIR,
    DEFAULT_SETTINGS,
    getBotDataDir,
    readJsonFile,
    writeJsonFile,
    readBotJson,
    writeBotJson,
    getBotSettings,
    saveBotSettings,
    getCustomCommands,
    saveCustomCommands,
    createBotBackupBuffer,
    deleteBotData
};
