const path = require('path');
const crypto = require('crypto');
const config = require('../config');
const { DATA_DIR, readJsonFile, writeJsonFile } = require('./storage');
const { hashPassword, verifyPassword, signSession, verifySession } = require('./cryptoUtil');

const ACCOUNTS_FILE = path.join(DATA_DIR, 'accounts.json');
const SITE_SETTINGS_FILE = path.join(DATA_DIR, 'site_settings.json');

const DEFAULT_SITE_SETTINGS = {
    siteTitle: 'CatHaxor Bot Cloud',
    noticeEnabled: false,
    noticeText: '⚡ Notice: This is a self-hosted community cloud server. Occasional brief downtime may occur during load-shedding or maintenance.',
    allowRegistration: true
};

function parseUserAgent(uaRaw = '') {
    const ua = String(uaRaw || '');
    if (!ua) return { browser: 'Unknown', os: 'Unknown', device: 'Unknown', summary: 'Unknown Device' };

    let browser = 'Browser';
    if (/Edg\//i.test(ua)) browser = 'Edge';
    else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
    else if (/Firefox\//i.test(ua)) browser = 'Firefox';
    else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
    else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) browser = 'Safari';
    else if (/Telegram/i.test(ua)) browser = 'Telegram WebView';
    else if (/curl|axios|node/i.test(ua)) browser = 'API Client';

    let osName = 'Unknown OS';
    if (/Android/i.test(ua)) osName = 'Android';
    else if (/iPhone|iPad|iPod/i.test(ua)) osName = 'iOS';
    else if (/Windows NT/i.test(ua)) osName = 'Windows';
    else if (/Mac OS X|Macintosh/i.test(ua)) osName = 'macOS';
    else if (/Linux/i.test(ua)) osName = 'Linux';

    const device = /Mobile|Android|iPhone|iPod/i.test(ua)
        ? 'Mobile'
        : (/iPad|Tablet/i.test(ua) ? 'Tablet' : 'Desktop');

    return {
        browser,
        os: osName,
        device,
        summary: `${browser} · ${osName} (${device})`
    };
}

function extractClientMeta(req) {
    if (!req) return {};
    const cfIp = req.headers?.['cf-connecting-ip'];
    const xff = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
    const rawIp = String(cfIp || xff || req.ip || req.socket?.remoteAddress || 'Unknown').trim();
    const ip = rawIp.replace(/^::ffff:/i, '') || 'Unknown';
    const country = String(req.headers?.['cf-ipcountry'] || '').trim().toUpperCase() || 'Unknown';
    const userAgent = String(req.headers?.['user-agent'] || '').slice(0, 280);
    const language = String(req.headers?.['accept-language'] || '').split(',')[0].trim().slice(0, 24) || 'Unknown';
    const parsed = parseUserAgent(userAgent);
    return {
        ip,
        country,
        browser: parsed.browser,
        os: parsed.os,
        device: parsed.device,
        deviceSummary: parsed.summary,
        userAgent,
        language
    };
}

function getAccounts() {
    const list = readJsonFile(ACCOUNTS_FILE, []);
    return Array.isArray(list) ? list : [];
}

function saveAccounts(list) {
    writeJsonFile(ACCOUNTS_FILE, list);
}

function getSiteSettings() {
    return { ...DEFAULT_SITE_SETTINGS, ...readJsonFile(SITE_SETTINGS_FILE, DEFAULT_SITE_SETTINGS) };
}

function updateSiteSettings(patch) {
    const updated = { ...getSiteSettings(), ...patch };
    writeJsonFile(SITE_SETTINGS_FILE, updated);
    return updated;
}

function getEnvAdminDigest() {
    return crypto
        .createHash('sha256')
        .update(`${String(config.web.adminUsername || '').trim().toLowerCase()}:${String(config.web.adminPassword || '')}`)
        .digest('hex');
}

// Auto-create initial Superadmin account from .env AND sync whenever .env ADMIN_USERNAME / ADMIN_PASSWORD changes
function ensureSuperadmin() {
    const accounts = getAccounts();
    const envDigest = getEnvAdminDigest();
    const existing = accounts.find(a => a.role === 'superadmin');

    if (!existing) {
        accounts.push({
            id: 'acc_superadmin',
            username: config.web.adminUsername.toLowerCase(),
            displayName: config.web.adminUsername,
            passwordHash: hashPassword(config.web.adminPassword),
            envSyncDigest: envDigest,
            role: 'superadmin',
            banned: false,
            agreedTerms: true,
            agreedAt: new Date().toISOString(),
            registeredIp: 'Host Server',
            registeredCountry: 'HOST',
            registeredDevice: 'Host Superadmin',
            loginCount: 0,
            createdAt: new Date().toISOString()
        });
        saveAccounts(accounts);
        return;
    }

    if (existing.envSyncDigest !== envDigest) {
        existing.username = config.web.adminUsername.toLowerCase();
        existing.displayName = config.web.adminUsername;
        existing.passwordHash = hashPassword(config.web.adminPassword);
        existing.envSyncDigest = envDigest;
        existing.updatedAt = new Date().toISOString();
        saveAccounts(accounts);
    }
}

ensureSuperadmin();

function registerAccount({ username, password, agreedTerms }, clientMeta = {}) {
    const site = getSiteSettings();
    if (!site.allowRegistration) {
        return { ok: false, error: 'Registration is currently paused by the administrator.' };
    }
    if (!agreedTerms) {
        return { ok: false, error: 'You must agree to the Security & Cloud Hosting Agreement to continue.' };
    }

    const cleanUser = String(username || '').trim();
    const lowerUser = cleanUser.toLowerCase();

    if (!/^[a-zA-Z0-9_]{3,24}$/.test(cleanUser)) {
        return { ok: false, error: 'Username must be 3–24 characters (letters, numbers, underscore only — no spaces).' };
    }
    const cleanPass = String(password || '');
    if (cleanPass.length < 6 || cleanPass.length > 128) {
        return { ok: false, error: 'Password must be 6–128 characters long.' };
    }

    const accounts = getAccounts();
    if (accounts.some(a => a.username === lowerUser)) {
        return { ok: false, error: 'This username is already taken. Try another one.' };
    }

    const nowIso = new Date().toISOString();
    const account = {
        id: 'acc_' + crypto.randomBytes(6).toString('hex'),
        username: lowerUser,
        displayName: cleanUser,
        passwordHash: hashPassword(cleanPass),
        role: 'user',
        banned: false,
        agreedTerms: true,
        agreedAt: nowIso,
        registeredIp: clientMeta.ip || 'Unknown',
        registeredCountry: clientMeta.country || 'Unknown',
        registeredDevice: clientMeta.deviceSummary || 'Unknown',
        registeredBrowser: clientMeta.browser || 'Unknown',
        registeredOs: clientMeta.os || 'Unknown',
        registeredUserAgent: clientMeta.userAgent || '',
        registeredLanguage: clientMeta.language || 'Unknown',
        lastLoginIp: clientMeta.ip || 'Unknown',
        lastLoginCountry: clientMeta.country || 'Unknown',
        lastLoginDevice: clientMeta.deviceSummary || 'Unknown',
        lastLoginAt: nowIso,
        loginCount: 1,
        createdAt: nowIso
    };

    accounts.push(account);
    saveAccounts(accounts);

    const token = signSession({ id: account.id, username: account.username, role: account.role });
    return { ok: true, token, user: sanitizeAccount(account) };
}

function loginAccount({ username, password }, clientMeta = {}) {
    const lowerUser = String(username || '').trim().toLowerCase();
    const cleanPass = String(password || '');
    if (!lowerUser || !cleanPass) {
        return { ok: false, error: 'Please enter both username and password.' };
    }

    const accounts = getAccounts();
    const account = accounts.find(a => a.username === lowerUser);

    if (!account || !verifyPassword(cleanPass, account.passwordHash)) {
        return { ok: false, error: 'Invalid username or password.' };
    }
    if (account.banned) {
        return { ok: false, error: 'This account has been suspended by the administrator.' };
    }

    // Track live login IP, country, device & count for Superadmin audit visibility
    if (clientMeta.ip) {
        account.lastLoginIp = clientMeta.ip;
        if (!account.registeredIp || account.registeredIp === 'Unknown') account.registeredIp = clientMeta.ip;
    }
    if (clientMeta.country && clientMeta.country !== 'Unknown') {
        account.lastLoginCountry = clientMeta.country;
        if (!account.registeredCountry || account.registeredCountry === 'Unknown') account.registeredCountry = clientMeta.country;
    }
    if (clientMeta.deviceSummary) {
        account.lastLoginDevice = clientMeta.deviceSummary;
        if (!account.registeredDevice || account.registeredDevice === 'Unknown') account.registeredDevice = clientMeta.deviceSummary;
    }
    if (clientMeta.userAgent) account.lastLoginUserAgent = clientMeta.userAgent;
    if (clientMeta.language && (!account.registeredLanguage || account.registeredLanguage === 'Unknown')) {
        account.registeredLanguage = clientMeta.language;
    }
    account.lastLoginAt = new Date().toISOString();
    account.loginCount = Number(account.loginCount || 0) + 1;
    saveAccounts(accounts);

    const token = signSession({ id: account.id, username: account.username, role: account.role });
    return { ok: true, token, user: sanitizeAccount(account) };
}

function changeAccountCredentials(accountId, { currentPassword, newPassword, newUsername }) {
    const accounts = getAccounts();
    const acc = accounts.find(a => a.id === accountId);
    if (!acc) return { ok: false, error: 'Account not found.' };

    if (!verifyPassword(String(currentPassword || ''), acc.passwordHash)) {
        return { ok: false, error: 'Current password is incorrect.' };
    }

    let changed = false;

    if (newUsername !== undefined && String(newUsername).trim() !== '') {
        const cleanUser = String(newUsername).trim();
        const lowerUser = cleanUser.toLowerCase();
        if (!/^[a-zA-Z0-9_]{3,24}$/.test(cleanUser)) {
            return { ok: false, error: 'Username must be 3–24 characters (letters, numbers, underscore only).' };
        }
        if (lowerUser !== acc.username && accounts.some(a => a.username === lowerUser && a.id !== acc.id)) {
            return { ok: false, error: 'This username is already taken.' };
        }
        acc.username = lowerUser;
        acc.displayName = cleanUser;
        changed = true;
    }

    if (newPassword !== undefined && String(newPassword) !== '') {
        const pw = String(newPassword);
        if (pw.length < 6 || pw.length > 128) {
            return { ok: false, error: 'New password must be 6–128 characters long.' };
        }
        acc.passwordHash = hashPassword(pw);
        if (acc.role === 'superadmin') acc.envSyncDigest = getEnvAdminDigest();
        changed = true;
    }

    if (!changed) {
        return { ok: false, error: 'Enter a new password or username to update.' };
    }

    acc.updatedAt = new Date().toISOString();
    saveAccounts(accounts);

    const token = signSession({ id: acc.id, username: acc.username, role: acc.role });
    return { ok: true, token, user: sanitizeAccount(acc) };
}

function getAccountFromToken(token) {
    const payload = verifySession(token);
    if (!payload) return null;
    const account = getAccounts().find(a => a.id === payload.id);
    if (!account || account.banned) return null;
    return sanitizeAccount(account);
}

function sanitizeAccount(acc) {
    return {
        id: acc.id,
        username: acc.username,
        displayName: acc.displayName || acc.username,
        role: acc.role,
        banned: Boolean(acc.banned),
        agreedTerms: Boolean(acc.agreedTerms),
        createdAt: acc.createdAt
    };
}

function sanitizeAccountAdmin(acc) {
    return {
        ...sanitizeAccount(acc),
        agreedAt: acc.agreedAt || acc.createdAt || null,
        registeredIp: acc.registeredIp || 'N/A',
        registeredCountry: acc.registeredCountry || 'N/A',
        registeredDevice: acc.registeredDevice || 'N/A',
        registeredBrowser: acc.registeredBrowser || 'N/A',
        registeredOs: acc.registeredOs || 'N/A',
        registeredUserAgent: acc.registeredUserAgent || acc.lastLoginUserAgent || '',
        registeredLanguage: acc.registeredLanguage || 'N/A',
        lastLoginIp: acc.lastLoginIp || acc.registeredIp || 'N/A',
        lastLoginCountry: acc.lastLoginCountry || acc.registeredCountry || 'N/A',
        lastLoginDevice: acc.lastLoginDevice || acc.registeredDevice || 'N/A',
        lastLoginAt: acc.lastLoginAt || acc.createdAt || null,
        loginCount: Number(acc.loginCount || 0)
    };
}

function listAllAccounts() {
    return getAccounts().map(sanitizeAccount);
}

function listAllAccountsDetailed() {
    return getAccounts().map(sanitizeAccountAdmin);
}

function setAccountBanned(accountId, banned) {
    const accounts = getAccounts();
    const acc = accounts.find(a => a.id === accountId);
    if (!acc) return { ok: false, error: 'Account not found.' };
    if (acc.role === 'superadmin') return { ok: false, error: 'Cannot ban Superadmin account.' };
    acc.banned = Boolean(banned);
    saveAccounts(accounts);
    return { ok: true, account: sanitizeAccountAdmin(acc) };
}

module.exports = {
    extractClientMeta,
    registerAccount,
    loginAccount,
    changeAccountCredentials,
    getAccountFromToken,
    listAllAccounts,
    listAllAccountsDetailed,
    setAccountBanned,
    getSiteSettings,
    updateSiteSettings
};
