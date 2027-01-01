const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { fork } = require('child_process');
const { pipeline } = require('stream/promises');
const { downloadHttp } = require('./cmdHelper');

// ==========================================
// 🎙️ TINYASR OFFLINE ENGINE MANAGER
// Powered by dkaraush/tinyasr (TelegramMessenger/TinyASR, Apache 2.0)
//   • Streams & caches models directly to disk (data/tinyasr/) — low RAM
//   • Runs inference inside an isolated short-lived child process (0 MB idle RAM)
//   • Serializes concurrent jobs via queue so Orange Pi never hits RAM spikes
// ==========================================

const CACHE_DIR = path.join(__dirname, '../data/tinyasr');
const WORKER_SCRIPT = path.join(__dirname, 'tinyAsrWorker.js');
const HF_BASE = 'https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models';
const WASM_URL = 'https://dkaraush.github.io/tinyasr/web/tinyasr.wasm';

const SUPPORTED_LANGS = {
    bn: { code: 'bn', name: 'বাংলা (Bengali)', flag: '🇧🇩', file: 'bn.tzf', url: `${HF_BASE}/bn.tzf.gz`, sizeMb: 34.2 },
    en: { code: 'en', name: 'English', flag: '🇺🇸', file: 'en-ru-uk.tzf', url: `${HF_BASE}/en-ru-uk.tzf.gz`, sizeMb: 31.9 },
    hi: { code: 'hi', name: 'हिन्दी (Hindi)', flag: '🇮🇳', file: 'hi-mr-ur.tzf', url: `${HF_BASE}/hi-mr-ur.tzf.gz`, sizeMb: 30.4 },
    ur: { code: 'ur', name: 'اردو (Urdu)', flag: '🇵🇰', file: 'hi-mr-ur.tzf', url: `${HF_BASE}/hi-mr-ur.tzf.gz`, sizeMb: 30.4 },
    ar: { code: 'ar', name: 'العربية (Arabic)', flag: '🇸🇦', file: 'ar.tzf', url: `${HF_BASE}/ar.tzf.gz`, sizeMb: 31.0 },
    ru: { code: 'ru', name: 'Русский (Russian)', flag: '🇷🇺', file: 'en-ru-uk.tzf', url: `${HF_BASE}/en-ru-uk.tzf.gz`, sizeMb: 31.9 },
    es: { code: 'es', name: 'Español (Spanish)', flag: '🇪🇸', file: 'en-es-it-pt.tzf', url: `${HF_BASE}/en-es-it-pt.tzf.gz`, sizeMb: 30.7 },
    fr: { code: 'fr', name: 'Français (French)', flag: '🇫🇷', file: 'fr-de.tzf', url: `${HF_BASE}/fr-de.tzf.gz`, sizeMb: 31.5 },
    de: { code: 'de', name: 'Deutsch (German)', flag: '🇩🇪', file: 'fr-de.tzf', url: `${HF_BASE}/fr-de.tzf.gz`, sizeMb: 31.5 },
    id: { code: 'id', name: 'Bahasa Indonesia', flag: '🇮🇩', file: 'id-ms.tzf', url: `${HF_BASE}/id-ms.tzf.gz`, sizeMb: 31.0 },
    tr: { code: 'tr', name: 'Türkçe (Turkish)', flag: '🇹🇷', file: 'tr-az.tzf', url: `${HF_BASE}/tr-az.tzf.gz`, sizeMb: 31.0 }
};

const LANG_ALIASES = {
    bangla: 'bn', bengali: 'bn', bd: 'bn',
    english: 'en', eng: 'en', us: 'en', uk: 'en',
    hindi: 'hi', urdu: 'ur', arabic: 'ar', arab: 'ar',
    russian: 'ru', spanish: 'es', french: 'fr', german: 'de',
    indonesian: 'id', turkish: 'tr'
};

function resolveAsrLang(input) {
    if (!input) return null;
    const key = String(input).trim().toLowerCase();
    if (key === 'auto') return 'auto';
    const mapped = LANG_ALIASES[key] || key;
    return SUPPORTED_LANGS[mapped] || null;
}

const activeDownloads = new Map();

// Stream-download directly to disk (+ stream gunzip) so RAM stays flat even on 35MB models
async function ensureAsset(url, fileName, isGzipped = false) {
    if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });
    const destPath = path.join(CACHE_DIR, fileName);
    if (fs.existsSync(destPath) && fs.statSync(destPath).size > 4096) {
        return destPath;
    }

    if (activeDownloads.has(fileName)) {
        return activeDownloads.get(fileName);
    }

    const promise = (async () => {
        const tmpPath = `${destPath}.part_${Date.now()}`;
        try {
            const res = await downloadHttp.get(url, {
                responseType: 'stream',
                timeout: 180000,
                maxContentLength: 80 * 1024 * 1024
            });

            const writer = fs.createWriteStream(tmpPath);
            if (isGzipped) {
                await pipeline(res.data, zlib.createGunzip(), writer);
            } else {
                await pipeline(res.data, writer);
            }

            if (!fs.existsSync(tmpPath) || fs.statSync(tmpPath).size < 4096) {
                throw new Error(`Downloaded asset ${fileName} is invalid`);
            }
            fs.renameSync(tmpPath, destPath);
            return destPath;
        } catch (err) {
            try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch {}
            throw err;
        } finally {
            activeDownloads.delete(fileName);
        }
    })();

    activeDownloads.set(fileName, promise);
    return promise;
}

function isModelCached(langCode) {
    const info = SUPPORTED_LANGS[langCode];
    if (!info) return false;
    const p = path.join(CACHE_DIR, info.file);
    return fs.existsSync(p) && fs.statSync(p).size > 1024 * 1024;
}

function runWorkerJob(payload, timeoutMs = 120000) {
    return new Promise((resolve, reject) => {
        const child = fork(WORKER_SCRIPT, [], {
            stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
            execArgv: []
        });

        let settled = false;
        let stderrText = '';

        const finish = (err, data) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            try { child.kill('SIGKILL'); } catch {}
            if (err) reject(err);
            else resolve(data);
        };

        const timer = setTimeout(() => {
            finish(new Error('TinyASR transcription timed out. Try a shorter audio clip.'));
        }, timeoutMs);

        child.stderr?.on('data', (chunk) => {
            if (stderrText.length < 600) stderrText += chunk.toString('utf8');
        });

        child.on('message', (msg) => {
            if (msg?.ok) finish(null, msg);
            else finish(new Error(msg?.error || 'TinyASR worker failed'));
        });

        child.on('error', (err) => finish(err));
        child.on('exit', (code) => {
            if (!settled) {
                finish(new Error(stderrText.trim() || `TinyASR worker exited unexpectedly (code ${code})`));
            }
        });

        child.send(payload);
    });
}

// Serialize TinyASR worker jobs (1 at a time) to guarantee safe RAM usage on 256MB-1GB hosts
let queueTail = Promise.resolve();
function enqueueJob(fn) {
    const next = queueTail.then(fn, fn);
    queueTail = next.catch(() => {});
    return next;
}

async function transcribeWithTinyAsr(audioPath, { lang = 'auto', onStatus = null } = {}) {
    return enqueueJob(async () => {
        const notify = (msg) => {
            if (typeof onStatus === 'function') {
                try { onStatus(msg); } catch {}
            }
        };

        // 1. Ensure tiny core runtime assets (~3.6MB total, cached permanently)
        const needCore =
            !fs.existsSync(path.join(CACHE_DIR, 'tinyasr.wasm')) ||
            !fs.existsSync(path.join(CACHE_DIR, 'silero_vad.onnx'));
        if (needCore) notify('⬇️ <i>Downloading TinyASR WASM runtime (~3.6 MB, one-time)...</i>');

        const [wasmPath, vadPath, paraPath] = await Promise.all([
            ensureAsset(WASM_URL, 'tinyasr.wasm', false),
            ensureAsset(`${HF_BASE}/silero_vad.onnx.gz`, 'silero_vad.onnx', true),
            ensureAsset(`${HF_BASE}/tinypar.tpar.gz`, 'tinypar.tpar', true).catch(() => null)
        ]);

        // 2. Resolve target language (auto-detect via 3.7MB tinylid or explicit code)
        let targetInfo = null;
        let autoDetected = null;

        if (!lang || lang === 'auto') {
            notify('🔎 <i>Detecting spoken language (TinyLID)...</i>');
            const lidModelPath = await ensureAsset(`${HF_BASE}/tinylid.bin.gz`, 'tinylid.bin', true).catch(() => null);
            if (lidModelPath) {
                try {
                    const lidRes = await runWorkerJob({ task: 'detect', audioPath, wasmPath, lidModelPath }, 45000);
                    const top = (lidRes.ranked || []).find(r => SUPPORTED_LANGS[r.code] && r.prob >= 0.18);
                    if (top) {
                        targetInfo = SUPPORTED_LANGS[top.code];
                        autoDetected = { code: top.code, confidence: Math.round(top.prob * 100) };
                    }
                } catch {}
            }
            // Default to Bengali (handles Banglish + English code-switching natively!)
            if (!targetInfo) {
                targetInfo = SUPPORTED_LANGS.bn;
            }
        } else {
            targetInfo = typeof lang === 'object' ? lang : (SUPPORTED_LANGS[lang] || SUPPORTED_LANGS.bn);
        }

        // 3. Ensure target language INT4 Zipformer model (~30–34MB, one-time disk cache)
        if (!isModelCached(targetInfo.code)) {
            notify(`⬇️ <i>Downloading TinyASR ${targetInfo.flag} ${targetInfo.name} model (~${targetInfo.sizeMb} MB, one-time)...</i>`);
        }
        const modelPath = await ensureAsset(targetInfo.url, targetInfo.file, true);

        // 4. Transcribe completely offline inside isolated child worker
        notify(`🎙️ <i>Transcribing offline with TinyASR (${targetInfo.flag} ${targetInfo.name})...</i>`);
        const res = await runWorkerJob(
            {
                task: 'transcribe',
                audioPath,
                wasmPath,
                vadPath,
                paraPath,
                modelPath,
                langCode: targetInfo.code,
                beam: 1
            },
            150000
        );

        return {
            ...res,
            langInfo: targetInfo,
            autoDetected,
            modelFile: targetInfo.file
        };
    });
}

module.exports = {
    CACHE_DIR,
    SUPPORTED_LANGS,
    resolveAsrLang,
    isModelCached,
    transcribeWithTinyAsr
};
