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
    noticeText: '⚡ Notice: This is a self-hosted server via Cloudflare Tunnel. Occasional downtime may occur during load-shedding or maintenance.',
    allowRegistration: true
};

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

// Auto-create initial Superadmin account from .env if missing
function ensureSuperadmin() {
    const accounts = getAccounts();
    const hasAdmin = accounts.some(a => a.role === 'superadmin');
    if (!hasAdmin) {
        accounts.push({
            id: 'acc_superadmin',
            username: config.web.adminUsername.toLowerCase(),
            displayName: config.web.adminUsername,
            passwordHash: hashPassword(config.web.adminPassword),
            role: 'superadmin',
            banned: false,
            agreedTerms: true,
            agreedAt: new Date().toISOString(),
            createdAt: new Date().toISOString()
        });
        saveAccounts(accounts);
    }
}

ensureSuperadmin();

function registerAccount({ username, password, agreedTerms }) {
    const site = getSiteSettings();
    if (!site.allowRegistration) {
        return { ok: false, error: 'Registration is currently paused by the administrator.' };
    }
    if (!agreedTerms) {
        return { ok: false, error: 'You must agree to the Security & Self-Hosted Uptime Agreement to continue.' };
    }

    const cleanUser = String(username || '').trim();
    const lowerUser = cleanUser.toLowerCase();

    if (!/^[a-zA-Z0-9_]{3,24}$/.test(cleanUser)) {
        return { ok: false, error: 'Username must be 3–24 characters (letters, numbers, underscore only).' };
    }
    if (!password || String(password).length < 6) {
        return { ok: false, error: 'Password must be at least 6 characters long.' };
    }

    const accounts = getAccounts();
    if (accounts.some(a => a.username === lowerUser)) {
        return { ok: false, error: 'This username is already taken.' };
    }

    const account = {
        id: 'acc_' + crypto.randomBytes(6).toString('hex'),
        username: lowerUser,
        displayName: cleanUser,
        passwordHash: hashPassword(password),
        role: 'user',
        banned: false,
        agreedTerms: true,
        agreedAt: new Date().toISOString(),
        createdAt: new Date().toISOString()
    };

    accounts.push(account);
    saveAccounts(accounts);

    const token = signSession({ id: account.id, username: account.username, role: account.role });
    return { ok: true, token, user: sanitizeAccount(account) };
}

function loginAccount({ username, password }) {
    const lowerUser = String(username || '').trim().toLowerCase();
    const accounts = getAccounts();
    const account = accounts.find(a => a.username === lowerUser);

    if (!account || !verifyPassword(password, account.passwordHash)) {
        return { ok: false, error: 'Invalid username or password.' };
    }
    if (account.banned) {
        return { ok: false, error: 'This account has been suspended by the administrator.' };
    }

    const token = signSession({ id: account.id, username: account.username, role: account.role });
    return { ok: true, token, user: sanitizeAccount(account) };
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

function listAllAccounts() {
    return getAccounts().map(sanitizeAccount);
}

function setAccountBanned(accountId, banned) {
    const accounts = getAccounts();
    const acc = accounts.find(a => a.id === accountId);
    if (!acc) return { ok: false, error: 'Account not found.' };
    if (acc.role === 'superadmin') return { ok: false, error: 'Cannot ban Superadmin account.' };
    acc.banned = Boolean(banned);
    saveAccounts(accounts);
    return { ok: true, account: sanitizeAccount(acc) };
}

module.exports = {
    registerAccount,
    loginAccount,
    getAccountFromToken,
    listAllAccounts,
    setAccountBanned,
    getSiteSettings,
    updateSiteSettings
};
