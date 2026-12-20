const crypto = require('crypto');
const config = require('../config');

const getKey = () =>
    crypto.createHash('sha256').update(String(config.web.appSecret)).digest();

// ==========================================
// 🔐 AES-256-GCM ENCRYPTION (For Sub-Bot Tokens)
// ==========================================
function encryptSecret(plaintext) {
    if (!plaintext) return '';
    const key = getKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptSecret(payload) {
    if (!payload || typeof payload !== 'string') return '';
    const parts = payload.split(':');
    if (parts.length !== 3) return '';
    const [ivHex, tagHex, dataHex] = parts;
    const key = getKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
        decipher.update(Buffer.from(dataHex, 'hex')),
        decipher.final()
    ]);
    return decrypted.toString('utf8');
}

// ==========================================
// 🔑 PASSWORD HASHING (Node Built-in scrypt)
// ==========================================
function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
    return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
    if (!password || !storedHash || !storedHash.includes(':')) return false;
    const [salt, keyHex] = storedHash.split(':');
    const derived = crypto.scryptSync(String(password), salt, 64);
    const keyBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
}

// ==========================================
// 🍪 SIGNED SESSION TOKENS (HMAC-SHA256)
// ==========================================
function signSession(payload, ttlMs = 7 * 24 * 60 * 60 * 1000) {
    const data = { ...payload, exp: Date.now() + ttlMs };
    const b64 = Buffer.from(JSON.stringify(data), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', getKey()).update(b64).digest('base64url');
    return `${b64}.${sig}`;
}

function verifySession(token) {
    if (!token || typeof token !== 'string' || !token.includes('.')) return null;
    const [b64, sig] = token.split('.');
    const expected = crypto.createHmac('sha256', getKey()).update(b64).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    try {
        const parsed = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8'));
        if (!parsed.exp || Date.now() > parsed.exp) return null;
        return parsed;
    } catch {
        return null;
    }
}

module.exports = {
    encryptSecret,
    decryptSecret,
    hashPassword,
    verifyPassword,
    signSession,
    verifySession
};
