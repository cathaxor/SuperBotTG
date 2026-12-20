const fs = require('fs');
const path = require('path');
const axios = require('axios');
const AdmZip = require('adm-zip');
const { exec } = require('child_process');
const config = require('../config');
const pkg = require('../package.json');

const ROOT_DIR = path.join(__dirname, '..');
const TEMP_DIR = path.join(ROOT_DIR, 'temp');

// Only these code files/folders are ever overwritten during an update.
// .env, data/ (all user accounts, sub-bots, DBs), and node_modules/ are STRICTLY preserved.
const ALLOWED_FILES = new Set(['index.js', 'config.js', 'package.json', 'version.json', '.env.example', '.gitignore']);
const ALLOWED_PREFIXES = ['core/', 'commands/', 'dashboard/', 'security/'];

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

function isAllowedUpdatePath(relPath) {
    const normalized = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!normalized || normalized.includes('..')) return false;
    if (ALLOWED_FILES.has(normalized)) return true;
    return ALLOWED_PREFIXES.some(prefix => normalized.startsWith(prefix));
}

async function checkForUpdates() {
    const repo = config.github.repo;
    const branch = config.github.branch || 'main';
    const bust = Date.now();
    const versionUrl = `https://raw.githubusercontent.com/${repo}/${branch}/version.json?t=${bust}`;
    const gbanUrl = `${config.github.gbanUrl}?t=${bust}`;

    let remoteData = null;
    try {
        const res = await axios.get(versionUrl, { timeout: 8000, headers: { 'Cache-Control': 'no-cache' } });
        remoteData = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
    } catch {
        // Fallback to GBAN URL metadata if version.json isn't published on the main repo yet
        try {
            const res = await axios.get(gbanUrl, { timeout: 8000, headers: { 'Cache-Control': 'no-cache' } });
            remoteData = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
        } catch (err) {
            return {
                ok: false,
                localVersion: pkg.version,
                remoteVersion: pkg.version,
                updateAvailable: false,
                error: err.message,
                repoUrl: `https://github.com/${repo}`
            };
        }
    }

    const remoteVersion = remoteData?.version || pkg.version;
    const changedFiles = Array.isArray(remoteData?.changedFiles) ? remoteData.changedFiles : [];
    const repoUrl = remoteData?.repoUrl || `https://github.com/${repo}`;

    return {
        ok: true,
        localVersion: pkg.version,
        remoteVersion,
        updateAvailable: isRemoteNewer(remoteVersion, pkg.version),
        news: remoteData?.news || '',
        changedFiles,
        repoUrl,
        checkedAt: new Date().toISOString()
    };
}

async function applyGitHubZipUpdate() {
    const repo = config.github.repo;
    const branch = config.github.branch || 'main';
    const zipUrl = `https://github.com/${repo}/archive/refs/heads/${branch}.zip`;

    if (!fs.existsSync(TEMP_DIR)) fs.mkdirSync(TEMP_DIR, { recursive: true });
    const zipPath = path.join(TEMP_DIR, `update_${Date.now()}.zip`);

    const oldDeps = JSON.stringify(pkg.dependencies || {});

    try {
        const response = await axios.get(zipUrl, {
            responseType: 'arraybuffer',
            timeout: 45000,
            headers: { 'User-Agent': 'CatHaxor-Updater' }
        });

        fs.writeFileSync(zipPath, Buffer.from(response.data));

        const zip = new AdmZip(zipPath);
        const entries = zip.getEntries();
        const updatedFiles = [];

        for (const entry of entries) {
            if (entry.isDirectory) continue;
            // GitHub archive entries start with "<repo>-<branch>/"
            const firstSlash = entry.entryName.indexOf('/');
            if (firstSlash === -1) continue;
            const relPath = entry.entryName.slice(firstSlash + 1);
            if (!isAllowedUpdatePath(relPath)) continue;

            const destPath = path.join(ROOT_DIR, relPath);
            const destDir = path.dirname(destPath);
            if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });
            fs.writeFileSync(destPath, entry.getData());
            updatedFiles.push(relPath);
        }

        if (updatedFiles.length === 0) {
            throw new Error('Archive downloaded but no valid code files were found.');
        }

        // Check if package.json dependencies changed
        let ranNpmInstall = false;
        try {
            const newPkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
            if (JSON.stringify(newPkg.dependencies || {}) !== oldDeps) {
                ranNpmInstall = true;
                await new Promise((resolve, reject) => {
                    exec('npm install --omit=dev', { cwd: ROOT_DIR, timeout: 120000 }, (err) => {
                        if (err) reject(err);
                        else resolve();
                    });
                });
            }
        } catch (npmErr) {
            console.error('[Updater npm install warning]:', npmErr.message);
        }

        // Schedule graceful restart (Pterodactyl container automatically restarts on exit)
        setTimeout(() => {
            console.log('\x1b[32m[UPDATER] Restarting process to load updated code...\x1b[0m');
            process.exit(1);
        }, 2000);

        return {
            ok: true,
            updatedCount: updatedFiles.length,
            updatedFiles,
            ranNpmInstall,
            message: 'Update applied safely (.env and data/ preserved). Restarting server in 2 seconds...'
        };
    } finally {
        if (fs.existsSync(zipPath)) {
            try { fs.unlinkSync(zipPath); } catch {}
        }
    }
}

module.exports = {
    checkForUpdates,
    applyGitHubZipUpdate
};
