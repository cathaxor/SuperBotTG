const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { fork, execFileSync } = require('child_process');
const { pipeline } = require('stream/promises');
const { TEMP_DIR, http, downloadHttp } = require('./cmdHelper');

// ==========================================
// 🎙️ PURE OFFLINE TELEGRAM TINYASR ENGINE (ZERO EXTERNAL APIs!)
// Powered strictly by dkaraush/tinyasr (TelegramMessenger/TinyASR):
//   • All 37 official quantized INT4 Zipformer models (75+ languages)
//   • TinyLID + Silero VAD spoken language auto-detection (78 languages)
//   • TinyPar automatic punctuation & paragraph splitting
//   • On-demand static FFmpeg binary cache (supports OGG/MP3/M4A/MP4/WAV/FLAC/Video Notes 100% offline!)
//   • Isolated child-process WASM worker (0 MB idle RAM)
// ==========================================

const CACHE_DIR = path.join(__dirname, '../data/tinyasr');
const WORKER_SCRIPT = path.join(__dirname, 'tinyAsrWorker.js');
const HF_ROOT = 'https://huggingface.co/TelegramMessenger/TinyASR/resolve/main';
const HF_BASE = `${HF_ROOT}/models`;
const MODELS_JSON_URL = `${HF_ROOT}/models.json`;
const WASM_URL = 'https://dkaraush.github.io/tinyasr/web/tinyasr.wasm';
const FFMPEG_STATIC_BASE = 'https://github.com/eugeneware/ffmpeg-static/releases/download/b6.1.1';
const MAX_CACHED_TZF_MODELS = 5;

const LANG_META = {
    bn: { name: 'বাংলা (Bengali)', flag: '🇧🇩' },
    en: { name: 'English', flag: '🇺🇸' },
    hi: { name: 'हिन्दी (Hindi)', flag: '🇮🇳' },
    ur: { name: 'اردو (Urdu)', flag: '🇵🇰' },
    ar: { name: 'العربية (Arabic)', flag: '🇸🇦' },
    ja: { name: '日本語 (Japanese)', flag: '🇯🇵' },
    ko: { name: '한국어 (Korean)', flag: '🇰🇷' },
    zh: { name: '中文 (Chinese)', flag: '🇨🇳' },
    'zh-hans': { name: '中文 (Simplified)', flag: '🇨🇳' },
    'zh-hant': { name: '中文 (Traditional)', flag: '🇹🇼' },
    es: { name: 'Español (Spanish)', flag: '🇪🇸' },
    fr: { name: 'Français (French)', flag: '🇫🇷' },
    de: { name: 'Deutsch (German)', flag: '🇩🇪' },
    ru: { name: 'Русский (Russian)', flag: '🇷🇺' },
    pt: { name: 'Português (Portuguese)', flag: '🇧🇷' },
    it: { name: 'Italiano (Italian)', flag: '🇮🇹' },
    tr: { name: 'Türkçe (Turkish)', flag: '🇹🇷' },
    id: { name: 'Bahasa Indonesia', flag: '🇮🇩' },
    ms: { name: 'Bahasa Melayu', flag: '🇲🇾' },
    fa: { name: 'فارسی (Persian)', flag: '🇮🇷' },
    ta: { name: 'தமிழ் (Tamil)', flag: '🇮🇳' },
    te: { name: 'తెలుగు (Telugu)', flag: '🇮🇳' },
    pa: { name: 'ਪੰਜਾਬੀ (Punjabi)', flag: '🇮🇳' },
    gu: { name: 'ગુજરાતી (Gujarati)', flag: '🇮🇳' },
    mr: { name: 'मराठी (Marathi)', flag: '🇮🇳' },
    th: { name: 'ไทย (Thai)', flag: '🇹🇭' },
    vi: { name: 'Tiếng Việt (Vietnamese)', flag: '🇻🇳' },
    pl: { name: 'Polski (Polish)', flag: '🇵🇱' },
    uk: { name: 'Українська (Ukrainian)', flag: '🇺🇦' },
    nl: { name: 'Nederlands (Dutch)', flag: '🇳🇱' },
    sv: { name: 'Svenska (Swedish)', flag: '🇸🇪' },
    el: { name: 'Ελληνικά (Greek)', flag: '🇬🇷' },
    he: { name: 'עברית (Hebrew)', flag: '🇮🇱' },
    ro: { name: 'Română (Romanian)', flag: '🇷🇴' }
};

const LANG_ALIASES = {
    bangla: 'bn', bengali: 'bn', bd: 'bn',
    english: 'en', eng: 'en', us: 'en', uk: 'en',
    hindi: 'hi', urdu: 'ur', arabic: 'ar', arab: 'ar',
    japanese: 'ja', jp: 'ja', korean: 'ko', kr: 'ko',
    chinese: 'zh-hans', mandarin: 'zh-hans', cn: 'zh-hans', zh: 'zh-hans',
    spanish: 'es', french: 'fr', german: 'de',
    russian: 'ru', portuguese: 'pt', italian: 'it',
    turkish: 'tr', indonesian: 'id', malay: 'ms',
    persian: 'fa', farsi: 'fa', tamil: 'ta', telugu: 'te',
    punjabi: 'pa', gujarati: 'gu', marathi: 'mr',
    thai: 'th', vietnamese: 'vi', polish: 'pl',
    ukrainian: 'uk', dutch: 'nl', swedish: 'sv',
    greek: 'el', hebrew: 'he', romanian: 'ro'
};

// Fallback map covering major languages if offline before models.json is cached
const FALLBACK_TINYASR_MODELS = {
    bn: { file: 'bn.tzf', url: `${HF_BASE}/bn.tzf.gz`, tinyCode: 'bn' },
    en: { file: 'en-ru-uk.tzf', url: `${HF_BASE}/en-ru-uk.tzf.gz`, tinyCode: 'en' },
    ru: { file: 'en-ru-uk.tzf', url: `${HF_BASE}/en-ru-uk.tzf.gz`, tinyCode: 'ru' },
    uk: { file: 'en-ru-uk.tzf', url: `${HF_BASE}/en-ru-uk.tzf.gz`, tinyCode: 'uk' },
    hi: { file: 'hi-mr-ur.tzf', url: `${HF_BASE}/hi-mr-ur.tzf.gz`, tinyCode: 'hi' },
    ur: { file: 'hi-mr-ur.tzf', url: `${HF_BASE}/hi-mr-ur.tzf.gz`, tinyCode: 'ur' },
    mr: { file: 'hi-mr-ur.tzf', url: `${HF_BASE}/hi-mr-ur.tzf.gz`, tinyCode: 'mr' },
    ar: { file: 'ar.tzf', url: `${HF_BASE}/ar.tzf.gz`, tinyCode: 'ar' },
    es: { file: 'en-es-it-pt.tzf', url: `${HF_BASE}/en-es-it-pt.tzf.gz`, tinyCode: 'es' },
    it: { file: 'en-es-it-pt.tzf', url: `${HF_BASE}/en-es-it-pt.tzf.gz`, tinyCode: 'it' },
    pt: { file: 'en-es-it-pt.tzf', url: `${HF_BASE}/en-es-it-pt.tzf.gz`, tinyCode: 'pt' },
    fr: { file: 'fr-de.tzf', url: `${HF_BASE}/fr-de.tzf.gz`, tinyCode: 'fr' },
    de: { file: 'fr-de.tzf', url: `${HF_BASE}/fr-de.tzf.gz`, tinyCode: 'de' },
    ja: { file: 'ja.tzf', url: `${HF_BASE}/ja.tzf.gz`, tinyCode: 'ja' },
    ko: { file: 'ko.tzf', url: `${HF_BASE}/ko.tzf.gz`, tinyCode: 'ko' },
    'zh-hans': { file: 'zh.tzf', url: `${HF_BASE}/zh.tzf.gz`, tinyCode: 'zh-Hans' },
    zh: { file: 'zh.tzf', url: `${HF_BASE}/zh.tzf.gz`, tinyCode: 'zh-Hans' },
    tr: { file: 'tr-az.tzf', url: `${HF_BASE}/tr-az.tzf.gz`, tinyCode: 'tr' },
    id: { file: 'id-ms.tzf', url: `${HF_BASE}/id-ms.tzf.gz`, tinyCode: 'id' },
    ms: { file: 'id-ms.tzf', url: `${HF_BASE}/id-ms.tzf.gz`, tinyCode: 'ms' },
    fa: { file: 'fa.tzf', url: `${HF_BASE}/fa.tzf.gz`, tinyCode: 'fa' },
    vi: { file: 'vi.tzf', url: `${HF_BASE}/vi.tzf.gz`, tinyCode: 'vi' },
    th: { file: 'th-lo.tzf', url: `${HF_BASE}/th-lo.tzf.gz`, tinyCode: 'th' }
};

function formatLangDisplay(rawLang = '') {
    const clean = String(rawLang || '').trim();
    if (!clean) return { code: 'auto', name: 'Auto-Detected', flag: '🌐' };
    const low = clean.toLowerCase();
    const mappedCode = LANG_ALIASES[low] || (LANG_META[low] ? low : (LANG_META[low.split(/[-_]/)[0]] ? low.split(/[-_]/)[0] : low));
    const meta = LANG_META[mappedCode] || LANG_META[mappedCode.split(/[-_]/)[0]];
    if (meta) return { code: mappedCode.split(/[-_]/)[0], name: meta.name, flag: meta.flag };
    return { code: mappedCode.slice(0, 6), name: clean.toUpperCase(), flag: '🌐' };
}

function resolveUserLangArg(token) {
    if (!token) return null;
    const low = String(token).trim().toLowerCase();
    if (low === 'auto') return 'auto';
    if (LANG_ALIASES[low]) return LANG_ALIASES[low];
    if (LANG_META[low]) return low;
    if (/^[a-z]{2,3}(?:-[a-z]{2,8})?$/i.test(low)) return low;
    return null;
}

// --- Dynamic 37-Model / 75+ Language Official TinyASR Catalog ---
let cachedCatalog = null;

async function getTinyAsrCatalog() {
    if (cachedCatalog) return cachedCatalog;
    if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });
    const catalogFile = path.join(CACHE_DIR, 'models.json');

    let entries = null;
    if (fs.existsSync(catalogFile)) {
        try {
            entries = JSON.parse(fs.readFileSync(catalogFile, 'utf8'));
        } catch {}
    }
    if (!Array.isArray(entries) || entries.length === 0) {
        try {
            const res = await http.get(MODELS_JSON_URL, { timeout: 15000 });
            if (Array.isArray(res.data) && res.data.length > 0) {
                entries = res.data;
                fs.writeFileSync(catalogFile, JSON.stringify(entries), 'utf8');
            }
        } catch {}
    }

    const map = { ...FALLBACK_TINYASR_MODELS };
    const candidateCodes = new Set(['bn', 'en', 'hi', 'ur', 'ar']);

    if (Array.isArray(entries)) {
        // Only process actual `.tzf` speech models (skip tinylid.bin, tinypar.tpar, silero_vad.onnx)
        const tzfEntries = entries
            .filter(e => e?.model && /\.tzf(?:\.gz)?$/i.test(e.model) && Array.isArray(e.languages))
            .sort((a, b) => b.languages.length - a.languages.length); // Single-language models override regional packs

        for (const entry of tzfEntries) {
            const file = path.basename(entry.model).replace(/\.gz$/i, '');
            for (const rawCode of entry.languages) {
                const code = String(rawCode).trim();
                const low = code.toLowerCase();
                if (!low) continue;
                map[low] = { file, url: entry.model, tinyCode: code };
                const base = low.split(/[-_]/)[0];
                if (!map[base] || entry.languages.length === 1) {
                    map[base] = { file, url: entry.model, tinyCode: code };
                }
                // Keep canonical primary code for TinyLID (avoid duplicate dialect variants like ar-EG, hi-Deva)
                if (!code.includes('-') || low === 'zh-hans' || low === 'ku-sorani') {
                    candidateCodes.add(code);
                }
            }
        }
    }

    cachedCatalog = {
        map,
        candidatesCsv: Array.from(candidateCodes).join(',')
    };
    return cachedCatalog;
}

// --- Asset Downloader & Disk Cache Hygiene ---
const activeDownloads = new Map();

function pruneOldTzfModels(keepFile) {
    try {
        const files = fs.readdirSync(CACHE_DIR)
            .filter(f => f.endsWith('.tzf') && f !== keepFile)
            .map(f => {
                const full = path.join(CACHE_DIR, f);
                const st = fs.statSync(full);
                return { f, full, mtime: st.mtimeMs };
            })
            .sort((a, b) => b.mtime - a.mtime);

        // Keep at most MAX_CACHED_TZF_MODELS models on disk (including the newly loaded one)
        const toRemove = files.slice(Math.max(0, MAX_CACHED_TZF_MODELS - 1));
        for (const item of toRemove) {
            try { fs.unlinkSync(item.full); } catch {}
        }
    } catch {}
}

async function ensureAsset(url, fileName, isGzipped = false, executable = false) {
    if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });
    const destPath = path.join(CACHE_DIR, fileName);
    if (fs.existsSync(destPath) && fs.statSync(destPath).size > 4096) {
        try {
            const now = new Date();
            fs.utimesSync(destPath, now, now);
        } catch {}
        return destPath;
    }
    if (activeDownloads.has(fileName)) return activeDownloads.get(fileName);

    const promise = (async () => {
        const tmpPath = `${destPath}.part_${Date.now()}`;
        try {
            const res = await downloadHttp.get(url, {
                responseType: 'stream',
                timeout: 180000,
                maxContentLength: 100 * 1024 * 1024
            });
            const writer = fs.createWriteStream(tmpPath);
            if (isGzipped) await pipeline(res.data, zlib.createGunzip(), writer);
            else await pipeline(res.data, writer);

            if (!fs.existsSync(tmpPath) || fs.statSync(tmpPath).size < 4096) {
                throw new Error(`Downloaded asset ${fileName} is incomplete`);
            }
            if (executable && process.platform !== 'win32') {
                try { fs.chmodSync(tmpPath, 0o755); } catch {}
            }
            fs.renameSync(tmpPath, destPath);
            if (fileName.endsWith('.tzf')) pruneOldTzfModels(fileName);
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

// --- Universal Offline FFmpeg Resolver (System FFmpeg -> Auto-cached Static Binary) ---
let systemFfmpegChecked = false;
let hasSystemFfmpeg = false;

function checkSystemFfmpeg() {
    if (systemFfmpegChecked) return hasSystemFfmpeg;
    systemFfmpegChecked = true;
    try {
        execFileSync('ffmpeg', ['-version'], { stdio: 'ignore', timeout: 3000 });
        hasSystemFfmpeg = true;
    } catch {
        hasSystemFfmpeg = false;
    }
    return hasSystemFfmpeg;
}

function needsFfmpegForFile(audioPath) {
    try {
        const fd = fs.openSync(audioPath, 'r');
        const hdr = Buffer.alloc(12);
        const bytes = fs.readSync(fd, hdr, 0, 12, 0);
        fs.closeSync(fd);
        if (bytes < 4) return true;
        // Pure-WASM handles WAV, OGG Opus, and MP3 directly without FFmpeg!
        if (hdr.toString('ascii', 0, 4) === 'OggS') return false;
        if (bytes >= 12 && hdr.toString('ascii', 0, 4) === 'RIFF' && hdr.toString('ascii', 8, 12) === 'WAVE') return false;
        if (hdr.toString('ascii', 0, 3) === 'ID3') return false;
        if (hdr[0] === 0xff && (hdr[1] & 0xe0) === 0xe0) return false;
    } catch {}
    return true;
}

async function ensureFfmpegBinary(notify) {
    if (checkSystemFfmpeg()) return 'ffmpeg';

    const binName = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
    const localBin = path.join(CACHE_DIR, binName);
    if (fs.existsSync(localBin) && fs.statSync(localBin).size > 1000000) {
        return localBin;
    }

    const releaseName = `ffmpeg-${process.platform}-${process.arch}.gz`;
    const url = `${FFMPEG_STATIC_BASE}/${releaseName}`;
    notify('⬇️ <i>Installing offline FFmpeg audio decoder (~25 MB, one-time)...</i>');
    try {
        return await ensureAsset(url, binName, true, true);
    } catch {
        return null;
    }
}

// --- Isolated Child Process Worker Runner ---
function runWorkerJob(payload, timeoutMs = 150000) {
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
            finish(new Error('TinyASR timed out on this audio. Try a shorter clip (under 3 minutes).'));
        }, timeoutMs);

        child.stderr?.on('data', (chunk) => {
            if (stderrText.length < 600) stderrText += chunk.toString('utf8');
        });
        child.on('message', (msg) => {
            if (msg?.ok) finish(null, msg);
            else finish(new Error(msg?.error || 'TinyASR worker failed'));
        });
        child.on('error', (err) => finish(err));
        child.on('exit', (code, signal) => {
            if (!settled) {
                const reason = signal === 'SIGKILL'
                    ? 'TinyASR ran out of server memory on this clip. Try a shorter audio clip.'
                    : (stderrText.trim() || `TinyASR worker exited (code ${code})`);
                finish(new Error(reason));
            }
        });

        child.send(payload);
    });
}

// Serialize WASM runs so two simultaneous jobs never double RAM on low-RAM ARM64 hosts
let queueTail = Promise.resolve();
function enqueueJob(fn) {
    const next = queueTail.then(fn, fn);
    queueTail = next.catch(() => {});
    return next;
}

// ==========================================
// ⚡ MAIN 100% OFFLINE TINYASR TRANSCRIPTION ENTRY
// ==========================================
async function transcribeWithTinyAsr(audioPath, { lang = 'auto', beam = 4, onStatus = null } = {}) {
    return enqueueJob(async () => {
        const notify = (msg) => {
            if (typeof onStatus === 'function') {
                try { onStatus(msg); } catch {}
            }
        };

        if (!fs.existsSync(TEMP_DIR)) fs.mkdirSync(TEMP_DIR, { recursive: true });
        const pcmPath = path.join(TEMP_DIR, `pcm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.f32`);

        try {
            const { map: catalog, candidatesCsv } = await getTinyAsrCatalog();

            // 1. Ensure offline FFmpeg binary if file is M4A/MP4/AAC/FLAC/WebM/Video
            let ffmpegPath = null;
            if (needsFfmpegForFile(audioPath)) {
                ffmpegPath = await ensureFfmpegBinary(notify);
            } else if (checkSystemFfmpeg()) {
                ffmpegPath = 'ffmpeg';
            }

            // 2. Ensure core TinyASR runtime (WASM + Silero VAD + TinyPar)
            const needCore =
                !fs.existsSync(path.join(CACHE_DIR, 'tinyasr.wasm')) ||
                !fs.existsSync(path.join(CACHE_DIR, 'silero_vad.onnx'));
            if (needCore) notify('⬇️ <i>Downloading TinyASR WASM runtime (~3.6 MB, one-time)...</i>');

            const [wasmPath, vadPath, paraPath] = await Promise.all([
                ensureAsset(WASM_URL, 'tinyasr.wasm', false),
                ensureAsset(`${HF_BASE}/silero_vad.onnx.gz`, 'silero_vad.onnx', true),
                ensureAsset(`${HF_BASE}/tinypar.tpar.gz`, 'tinypar.tpar', true).catch(() => null)
            ]);

            // 3. Language Detection (TinyLID + Silero VAD) when mode is 'auto'
            let langCode = lang && lang !== 'auto' ? String(lang).toLowerCase() : null;
            let autoDetected = null;
            let decodedToPcm = false;

            if (!langCode) {
                notify('🔎 <i>Detecting spoken language offline (TinyLID + Silero VAD)...</i>');
                const lidModelPath = await ensureAsset(`${HF_BASE}/tinylid.bin.gz`, 'tinylid.bin', true).catch(() => null);
                if (lidModelPath) {
                    const lidRes = await runWorkerJob({
                        task: 'detect',
                        audioPath,
                        ffmpegPath,
                        pcmOutPath: pcmPath,
                        wasmPath,
                        lidModelPath,
                        vadPath,
                        candidatesCsv
                    }, 60000);

                    decodedToPcm = fs.existsSync(pcmPath);

                    if (lidRes.detectedCode) {
                        const detLow = String(lidRes.detectedCode).toLowerCase();
                        const detBase = detLow.split(/[-_]/)[0];
                        const resolvedKey = catalog[detLow] ? detLow : (catalog[detBase] ? detBase : null);
                        if (resolvedKey) {
                            langCode = resolvedKey;
                            autoDetected = {
                                code: resolvedKey,
                                confidence: lidRes.confidence,
                                usedVad: lidRes.usedVad
                            };
                        }
                    }
                }
                if (!langCode) langCode = 'bn';
            }

            // 4. Resolve exact single-language TinyASR model (e.g. bn -> bn.tzf)
            const modelEntry =
                catalog[langCode] ||
                catalog[langCode.split(/[-_]/)[0]] ||
                FALLBACK_TINYASR_MODELS[langCode] ||
                FALLBACK_TINYASR_MODELS.en;

            const langInfo = formatLangDisplay(langCode);
            const modelDest = path.join(CACHE_DIR, modelEntry.file);

            if (!fs.existsSync(modelDest)) {
                notify(`⬇️ <i>Downloading TinyASR ${langInfo.flag} ${langInfo.name} model (~35 MB, one-time)...</i>`);
            }
            const modelPath = await ensureAsset(modelEntry.url, modelEntry.file, true);

            // 5. Transcribe 100% offline using high-accuracy TinyASR (beam=4)
            notify(`⚡ <i>Transcribing offline with TinyASR (${langInfo.flag} ${langInfo.name})...</i>`);
            const res = await runWorkerJob(
                {
                    task: 'transcribe',
                    audioPath,
                    ffmpegPath,
                    pcmInPath: decodedToPcm ? pcmPath : null,
                    wasmPath,
                    vadPath,
                    paraPath,
                    modelPath,
                    langCode: modelEntry.tinyCode || langCode,
                    beam
                },
                150000
            );

            return {
                ...res,
                langInfo,
                autoDetected,
                modelFile: modelEntry.file,
                engineLabel: `TinyASR Offline WASM (${modelEntry.file})`
            };
        } finally {
            if (fs.existsSync(pcmPath)) {
                try { fs.unlinkSync(pcmPath); } catch {}
            }
        }
    });
}

module.exports = {
    CACHE_DIR,
    LANG_META,
    resolveUserLangArg,
    formatLangDisplay,
    transcribeWithTinyAsr
};
