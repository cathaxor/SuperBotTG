const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Zero-dependency .env loader
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        const eqIdx = line.indexOf('=');
        if (eqIdx === -1) continue;
        const key = line.slice(0, eqIdx).trim();
        let val = line.slice(eqIdx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1);
        }
        if (!(key in process.env)) {
            process.env[key] = val;
        }
    }
}

// Fallback persistent secret if APP_SECRET isn't configured in .env
const getAppSecret = () => {
    if (process.env.APP_SECRET && process.env.APP_SECRET.length >= 16) {
        return process.env.APP_SECRET;
    }
    const secretFile = path.join(__dirname, 'data', '.app_secret');
    try {
        if (!fs.existsSync(path.dirname(secretFile))) {
            fs.mkdirSync(path.dirname(secretFile), { recursive: true });
        }
        if (fs.existsSync(secretFile)) {
            return fs.readFileSync(secretFile, 'utf8').trim();
        }
        const generated = crypto.randomBytes(32).toString('hex');
        fs.writeFileSync(secretFile, generated, 'utf8');
        return generated;
    } catch {
        return crypto.createHash('sha256').update(process.env.BOT_TOKEN || 'cathaxor-fallback-secret').digest('hex');
    }
};

module.exports = {
    botToken: process.env.BOT_TOKEN || '',
    ownerId: Number(process.env.OWNER_ID || 0),

    web: {
        // Pterodactyl automatically injects SERVER_PORT
        port: Number(process.env.SERVER_PORT || process.env.PORT || 3000),
        appSecret: getAppSecret(),
        adminUsername: process.env.ADMIN_USERNAME || 'admin',
        adminPassword: process.env.ADMIN_PASSWORD || 'SuperBotAdmin123!'
    },

    github: {
        repo: process.env.GITHUB_REPO || 'CATHAXOR/SuperBotTG',
        branch: process.env.GITHUB_BRANCH || 'main',
        gbanUrl: process.env.GBAN_URL || 'https://raw.githubusercontent.com/abdullarahaman/gbantg/main/banlist.json'
    },

    imgbb: {
        apiKey: process.env.IMGBB_API_KEY || ''
    }
};
