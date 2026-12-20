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
            createdAt: new Date().toISOString()
        });
        saveAccounts(accounts);
        return;
    }

    // If Superadmin changed ADMIN_USERNAME or ADMIN_PASSWORD inside .env, sync it cleanly on restart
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

    const account = {
        id: 'acc_' + crypto.randomBytes(6).toString('hex'),
        username: lowerUser,
        displayName: cleanUser,
        passwordHash: hashPassword(cleanPass),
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
        // Preserve current .env digest so Web UI password persists across restarts until .env itself is edited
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
    changeAccountCredentials,
    getAccountFromToken,
    listAllAccounts,
    setAccountBanned,
    getSiteSettings,
    updateSiteSettings
};
