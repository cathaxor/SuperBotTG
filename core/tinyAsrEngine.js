const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { fork } = require('child_process');
const { pipeline } = require('stream/promises');
const { http, downloadHttp } = require('./cmdHelper');

// ==========================================
// 🎙️ HYBRID ULTRA MULTI-LANGUAGE AUDIO & SONG TRANSCRIPTION ENGINE
// Combines:
//   1. Ultra Pro (99+ Languages & Songs): Groq `whisper-large-v3` (Full 1.55B)
//      — native M4A/MP4/MP3/OGG/WAV/FLAC/WEBM, hears vocals through song music (~0.8–2s)
//   2. Offline WASM (All 40 official models / 97 lang codes): TelegramMessenger/TinyASR + TinyLID
//      — 100% offline, zero API key, isolated child worker (0 MB idle RAM)
//   3. Edge Backup: Cloudflare Workers AI `@cf/openai/whisper-large-v3-turbo`
// ==========================================

const CACHE_DIR = path.join(__dirname, '../data/tinyasr');
const WORKER_SCRIPT = path.join(__dirname, 'tinyAsrWorker.js');
const HF_ROOT = 'https://huggingface.co/TelegramMessenger/TinyASR/resolve/main';
const HF_BASE = `${HF_ROOT}/models`;
const MODELS_JSON_URL = `${HF_ROOT}/models.json`;
const WASM_URL = 'https://dkaraush.github.io/tinyasr/web/tinyasr.wasm';

const LANG_META = {
    bn: { name: 'বাংলা (Bengali)', flag: '🇧🇩' },
    en: { name: 'English', flag: '🇺🇸' },
    hi: { name: 'हिन्दी (Hindi)', flag: '🇮🇳' },
    ur: { name: 'اردو (Urdu)', flag: '🇵🇰' },
    ar: { name: 'العربية (Arabic)', flag: '🇸🇦' },
    ja: { name: '日本語 (Japanese)', flag: '🇯🇵' },
    ko: { name: '한국어 (Korean)', flag: '🇰🇷' },
    zh: { name: '中文 (Chinese)', flag: '🇨🇳' },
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
    ne: { name: 'नेपाली (Nepali)', flag: '🇳🇵' },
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
    chinese: 'zh', mandarin: 'zh', cn: 'zh',
    spanish: 'es', french: 'fr', german: 'de',
    russian: 'ru', portuguese: 'pt', italian: 'it',
    turkish: 'tr', indonesian: 'id', malay: 'ms',
    persian: 'fa', farsi: 'fa', tamil: 'ta', telugu: 'te',
    punjabi: 'pa', gujarati: 'gu', marathi: 'mr',
    thai: 'th', vietnamese: 'vi', polish: 'pl',
    ukrainian: 'uk', dutch: 'nl', nepali: 'ne',
    swedish: 'sv', greek: 'el', hebrew: 'he', romanian: 'ro'
};

// Built-in fallback model map (auto-expanded to all 40 official models / 97 codes via models.json)
const FALLBACK_TINYASR_MODELS = {
    bn: { file: 'bn.tzf', url: `${HF_BASE}/bn.tzf.gz` },
    en: { file: 'en-ru-uk.tzf', url: `${HF_BASE}/en-ru-uk.tzf.gz` },
    ru: { file: 'en-ru-uk.tzf', url: `${HF_BASE}/en-ru-uk.tzf.gz` },
    uk: { file: 'en-ru-uk.tzf', url: `${HF_BASE}/en-ru-uk.tzf.gz` },
    hi: { file: 'hi-mr-ur.tzf', url: `${HF_BASE}/hi-mr-ur.tzf.gz` },
    ur: { file: 'hi-mr-ur.tzf', url: `${HF_BASE}/hi-mr-ur.tzf.gz` },
    mr: { file: 'hi-mr-ur.tzf', url: `${HF_BASE}/hi-mr-ur.tzf.gz` },
    ar: { file: 'ar.tzf', url: `${HF_BASE}/ar.tzf.gz` },
    es: { file: 'en-es-it-pt.tzf', url: `${HF_BASE}/en-es-it-pt.tzf.gz` },
    it: { file: 'en-es-it-pt.tzf', url: `${HF_BASE}/en-es-it-pt.tzf.gz` },
    pt: { file: 'en-es-it-pt.tzf', url: `${HF_BASE}/en-es-it-pt.tzf.gz` },
    fr: { file: 'fr-de.tzf', url: `${HF_BASE}/fr-de.tzf.gz` },
    de: { file: 'fr-de.tzf', url: `${HF_BASE}/fr-de.tzf.gz` },
    ja: { file: 'ja.tzf', url: `${HF_BASE}/ja.tzf.gz` },
    ko: { file: 'ko.tzf', url: `${HF_BASE}/ko.tzf.gz` },
    zh: { file: 'zh.tzf', url: `${HF_BASE}/zh.tzf.gz` },
    tr: { file: 'tr-az.tzf', url: `${HF_BASE}/tr-az.tzf.gz` },
    id: { file: 'id-ms.tzf', url: `${HF_BASE}/id-ms.tzf.gz` },
    ms: { file: 'id-ms.tzf', url: `${HF_BASE}/id-ms.tzf.gz` },
    fa: { file: 'fa.tzf', url: `${HF_BASE}/fa.tzf.gz` },
    vi: { file: 'vi.tzf', url: `${HF_BASE}/vi.tzf.gz` },
    th: { file: 'th-lo.tzf', url: `${HF_BASE}/th-lo.tzf.gz` }
};

function formatLangDisplay(rawLang = '') {
    const clean = String(rawLang || '').trim();
    if (!clean) return { code: 'auto', name: 'Auto-Detected', flag: '🌐' };
    const low = clean.toLowerCase();
    const mappedCode = LANG_ALIASES[low] || (LANG_META[low] ? low : (LANG_META[low.split(/[-_]/)[0]] ? low.split(/[-_]/)[0] : low));
    const meta = LANG_META[mappedCode];
    if (meta) return { code: mappedCode, name: meta.name, flag: meta.flag };
    const titled = clean.charAt(0).toUpperCase() + clean.slice(1);
    return { code: mappedCode.slice(0, 5), name: titled, flag: '🌐' };
}

function resolveUserLangArg(token) {
    if (!token) return null;
    const low = String(token).trim().toLowerCase();
    if (low === 'auto') return 'auto';
    if (LANG_ALIASES[low]) return LANG_ALIASES[low];
    if (LANG_META[low]) return low;
    if (/^[a-z]{2,3}(?:-[a-z]{2,4})?$/i.test(low)) return low;
    return null;
}

// --- Dynamic 40-Model / 97-Language TinyASR Catalog ---
let cachedCatalogMap = null;

async function getTinyAsrCatalogMap() {
    if (cachedCatalogMap) return cachedCatalogMap;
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
    if (Array.isArray(entries)) {
        // Dedicated single-language models (e.g. bn.tzf) take precedence over shared regional packs
        const sorted = [...entries].sort((a, b) => (b.languages?.length || 99) - (a.languages?.length || 99));
        for (const entry of sorted) {
            if (!entry?.model || !Array.isArray(entry.languages)) continue;
            const file = path.basename(entry.model).replace(/\.gz$/i, '');
            for (const rawCode of entry.languages) {
                const code = String(rawCode).toLowerCase();
                map[code] = { file, url: entry.model, tinyCode: rawCode };
                const base = code.split(/[-_]/)[0];
                if (!map[base] || entry.languages.length === 1) {
                    map[base] = { file, url: entry.model, tinyCode: rawCode };
                }
            }
        }
    }
    cachedCatalogMap = map;
    return map;
}

const activeDownloads = new Map();

async function ensureAsset(url, fileName, isGzipped = false) {
    if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });
    const destPath = path.join(CACHE_DIR, fileName);
    if (fs.existsSync(destPath) && fs.statSync(destPath).size > 4096) {
        return destPath;
    }
    if (activeDownloads.has(fileName)) return activeDownloads.get(fileName);

    const promise = (async () => {
        const tmpPath = `${destPath}.part_${Date.now()}`;
        try {
            const res = await downloadHttp.get(url, {
                responseType: 'stream',
                timeout: 180000,
                maxContentLength: 80 * 1024 * 1024
            });
            const writer = fs.createWriteStream(tmpPath);
            if (isGzipped) await pipeline(res.data, zlib.createGunzip(), writer);
            else await pipeline(res.data, writer);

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
            finish(new Error('Offline TinyASR timed out. Try Ultra Pro mode for long audio/songs.'));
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
            if (!settled) finish(new Error(stderrText.trim() || `TinyASR worker exited (code ${code})`));
        });

        child.send(payload);
    });
}

let queueTail = Promise.resolve();
function enqueueJob(fn) {
    const next = queueTail.then(fn, fn);
    queueTail = next.catch(() => {});
    return next;
}

// --- Clean Song / Segment Line Formatter (filters Whisper silence hallucinations) ---
function formatWhisperSegments(rawText, segments, isSong = false) {
    if (!Array.isArray(segments) || segments.length === 0) {
        return String(rawText || '').trim();
    }
    const cleanLines = [];
    let prevNorm = '';
    let repeatCount = 0;

    for (const seg of segments) {
        // Drop pure silence/music segments with very high no_speech_prob
        if (typeof seg.no_speech_prob === 'number' && seg.no_speech_prob > 0.92) continue;
        const line = String(seg.text || '').replace(/\s+/g, ' ').trim();
        if (!line) continue;
        const norm = line.toLowerCase();
        // Suppress Whisper's infamous infinite-repeat loop during instrumentals
        if (norm === prevNorm) {
            repeatCount++;
            if (repeatCount >= 2) continue;
        } else {
            repeatCount = 0;
            prevNorm = norm;
        }
        cleanLines.push(line);
    }

    if (!cleanLines.length) return String(rawText || '').trim();
    return isSong ? cleanLines.join('\n') : cleanLines.join(' ');
}

function guessMimeAndFilename(audioPath) {
    const ext = path.extname(audioPath).replace(/^\./, '').toLowerCase() || 'ogg';
    // Groq Whisper accepts .ogg/.mp3/.m4a/.mp4/.wav/.flac/.webm (rename Telegram .oga -> .ogg!)
    const normExt = ext === 'oga' ? 'ogg' : ext;
    const mimeMap = {
        ogg: 'audio/ogg',
        opus: 'audio/ogg',
        mp3: 'audio/mpeg',
        m4a: 'audio/mp4',
        mp4: 'video/mp4',
        wav: 'audio/wav',
        flac: 'audio/flac',
        webm: 'audio/webm',
        aac: 'audio/aac'
    };
    return {
        filename: `audio.${normExt}`,
        mime: mimeMap[normExt] || 'audio/mpeg'
    };
}

// ==========================================
// 🚀 ENGINE 1: GROQ WHISPER LARGE V3 (99+ Languages & Songs, Full 1.55B)
// ==========================================
async function transcribeViaGroqWhisper(audioPath, { lang = 'auto', isSong = false } = {}) {
    const key = (process.env.GROQ_API_KEY || '').trim();
    if (!key) return null;

    const stat = fs.statSync(audioPath);
    if (stat.size > 24.5 * 1024 * 1024) {
        throw new Error('FILE_TOO_LARGE_FOR_WHISPER');
    }

    const buf = fs.readFileSync(audioPath);
    const { filename, mime } = guessMimeAndFilename(audioPath);
    const t0 = Date.now();

    const fd = new FormData();
    fd.append('file', new Blob([buf], { type: mime }), filename);
    // Use FULL whisper-large-v3 (NOT turbo!) for superior 99-language detection (especially Bengali/Hindi/Urdu/Songs!)
    fd.append('model', 'whisper-large-v3');
    fd.append('response_format', 'verbose_json');
    fd.append('temperature', '0');
    if (lang && lang !== 'auto') {
        fd.append('language', String(lang).split(/[-_]/)[0].toLowerCase());
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 90000);
    try {
        const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
            method: 'POST',
            headers: { Authorization: `Bearer ${key}` },
            body: fd,
            signal: controller.signal
        });
        if (!res.ok) {
            const errTxt = await res.text().catch(() => '');
            throw new Error(`Groq Whisper HTTP ${res.status}: ${errTxt.slice(0, 140)}`);
        }
        const data = await res.json();
        const inferenceMs = Date.now() - t0;
        const durationSec = Number(data.duration || 0);
        const langInfo = formatLangDisplay(lang && lang !== 'auto' ? lang : (data.language || 'auto'));
        const text = formatWhisperSegments(data.text, data.segments, isSong);

        return {
            text,
            langInfo,
            autoDetected: (!lang || lang === 'auto') ? { code: langInfo.code, name: data.language || langInfo.name } : null,
            durationSec,
            inferenceMs,
            rtf: durationSec > 0 ? Number(((inferenceMs / 1000) / durationSec).toFixed(3)) : 0,
            engineMode: 'pro',
            engineLabel: 'Whisper Large v3 (99+ Lang Pro)'
        };
    } finally {
        clearTimeout(timer);
    }
}

// ==========================================
// ☁️ ENGINE 2: CLOUDFLARE WORKERS AI WHISPER BACKUP (M4A/MP4/MP3/OGG)
// ==========================================
async function transcribeViaCloudflareWhisper(audioPath, { lang = 'auto', isSong = false } = {}) {
    const token = (process.env.CLOUDFLARE_API_TOKEN || '').trim();
    const accountId = (process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
    if (!token || !accountId) return null;

    const stat = fs.statSync(audioPath);
    if (stat.size > 15 * 1024 * 1024) return null;

    const buf = fs.readFileSync(audioPath);
    const t0 = Date.now();
    const body = { audio: buf.toString('base64') };
    if (lang && lang !== 'auto') {
        body.language = String(lang).split(/[-_]/)[0].toLowerCase();
    }

    const res = await http.post(
        `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/@cf/openai/whisper-large-v3-turbo`,
        body,
        {
            timeout: 60000,
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
        }
    );
    const result = res.data?.result;
    if (!result?.text) return null;

    const inferenceMs = Date.now() - t0;
    const info = result.transcription_info || {};
    const durationSec = Number(info.duration || 0);
    const detCode = lang && lang !== 'auto' ? lang : (info.language || 'auto');
    const langInfo = formatLangDisplay(detCode);
    const text = formatWhisperSegments(result.text, result.segments, isSong);

    return {
        text,
        langInfo,
        autoDetected: (!lang || lang === 'auto') ? {
            code: langInfo.code,
            confidence: info.language_probability ? Math.round(info.language_probability * 100) : null
        } : null,
        durationSec,
        inferenceMs,
        rtf: durationSec > 0 ? Number(((inferenceMs / 1000) / durationSec).toFixed(3)) : 0,
        engineMode: 'pro',
        engineLabel: 'Cloudflare Edge Whisper v3'
    };
}

// ==========================================
// ⚡ ENGINE 3: TELEGRAM TINYASR OFFLINE WASM (40 Models / 97 Languages)
// ==========================================
async function transcribeWithTinyAsr(audioPath, { lang = 'auto', onStatus = null } = {}) {
    return enqueueJob(async () => {
        const notify = (msg) => {
            if (typeof onStatus === 'function') {
                try { onStatus(msg); } catch {}
            }
        };

        const catalog = await getTinyAsrCatalogMap();

        const needCore =
            !fs.existsSync(path.join(CACHE_DIR, 'tinyasr.wasm')) ||
            !fs.existsSync(path.join(CACHE_DIR, 'silero_vad.onnx'));
        if (needCore) notify('⬇️ <i>Downloading TinyASR WASM runtime (~3.6 MB, one-time)...</i>');

        const [wasmPath, vadPath, paraPath] = await Promise.all([
            ensureAsset(WASM_URL, 'tinyasr.wasm', false),
            ensureAsset(`${HF_BASE}/silero_vad.onnx.gz`, 'silero_vad.onnx', true),
            ensureAsset(`${HF_BASE}/tinypar.tpar.gz`, 'tinypar.tpar', true).catch(() => null)
        ]);

        let langCode = lang && lang !== 'auto' ? String(lang).toLowerCase() : null;
        let autoDetected = null;

        if (!langCode) {
            notify('🔎 <i>Detecting spoken language offline (TinyLID 78 langs)...</i>');
            const lidModelPath = await ensureAsset(`${HF_BASE}/tinylid.bin.gz`, 'tinylid.bin', true).catch(() => null);
            if (lidModelPath) {
                try {
                    const lidRes = await runWorkerJob({ task: 'detect', audioPath, wasmPath, lidModelPath }, 45000);
                    const top = (lidRes.ranked || []).find(r => catalog[String(r.code).toLowerCase()] && r.prob >= 0.15);
                    if (top) {
                        langCode = String(top.code).toLowerCase();
                        autoDetected = { code: langCode, confidence: Math.round(top.prob * 100) };
                    }
                } catch {}
            }
            if (!langCode) langCode = 'bn';
        }

        const modelEntry = catalog[langCode] || catalog[langCode.split(/[-_]/)[0]] || catalog.en || FALLBACK_TINYASR_MODELS.bn;
        const langInfo = formatLangDisplay(langCode);
        const modelDest = path.join(CACHE_DIR, modelEntry.file);

        if (!fs.existsSync(modelDest)) {
            notify(`⬇️ <i>Downloading TinyASR ${langInfo.flag} ${langInfo.name} offline model (~32 MB, one-time)...</i>`);
        }
        const modelPath = await ensureAsset(modelEntry.url, modelEntry.file, true);

        notify(`⚡ <i>Transcribing offline with TinyASR (${langInfo.flag} ${langInfo.name})...</i>`);
        const res = await runWorkerJob(
            {
                task: 'transcribe',
                audioPath,
                wasmPath,
                vadPath,
                paraPath,
                modelPath,
                langCode: modelEntry.tinyCode || langCode,
                beam: 1
            },
            150000
        );

        return {
            ...res,
            langInfo,
            autoDetected,
            modelFile: modelEntry.file,
            engineMode: 'offline',
            engineLabel: `Telegram TinyASR WASM (${modelEntry.file})`
        };
    });
}

// ==========================================
// 🧠 UNIFIED SMART ROUTER (Ultra Pro 99+ Lang <-> TinyASR Offline WASM)
// ==========================================
async function transcribeSmart(audioPath, { lang = 'auto', mode = 'auto', isSong = false, onStatus = null } = {}) {
    const notify = (msg) => {
        if (typeof onStatus === 'function') {
            try { onStatus(msg); } catch {}
        }
    };

    const ext = path.extname(audioPath).replace(/^\./, '').toLowerCase();
    const isContainerNeedingPro = /^(m4a|mp4|aac|webm|flac|mkv|mov)$/i.test(ext);

    // Explicit Offline TinyASR requested (only for OGG/MP3/WAV or if ffmpeg is installed)
    if (mode === 'offline') {
        try {
            return await transcribeWithTinyAsr(audioPath, { lang, onStatus });
        } catch (err) {
            // If format unsupported offline (e.g. M4A without ffmpeg), seamlessly escalate to Ultra Pro!
            if (/Unsupported audio format/i.test(err?.message || '')) {
                notify('🚀 <i>M4A/MP4 audio detected — switching to Ultra Pro 99-Lang Engine...</i>');
                const pro = await transcribeViaGroqWhisper(audioPath, { lang, isSong }).catch(() => null)
                    || await transcribeViaCloudflareWhisper(audioPath, { lang, isSong }).catch(() => null);
                if (pro) return pro;
            }
            throw err;
        }
    }

    // Default Smart / Pro Mode: Ultra Pro Whisper Large v3 (99+ languages, songs & ALL formats!) -> TinyASR Offline -> Cloudflare Edge
    const preferPro = mode === 'pro' || isSong || isContainerNeedingPro || Boolean((process.env.GROQ_API_KEY || '').trim());

    if (preferPro) {
        notify(isSong
            ? '🎵 <i>Analyzing song vocals &amp; detecting language (99+ Languages Pro)...</i>'
            : '🚀 <i>Detecting language &amp; transcribing (99+ Languages Pro)...</i>');
        try {
            const groq = await transcribeViaGroqWhisper(audioPath, { lang, isSong });
            if (groq) return groq;
        } catch {}

        // If Groq unavailable/quota hit: try Offline TinyASR first for OGG/MP3/WAV, else Cloudflare Edge Whisper
        if (!isContainerNeedingPro) {
            try {
                return await transcribeWithTinyAsr(audioPath, { lang, onStatus });
            } catch {}
        }

        try {
            notify('☁️ <i>Transcribing via Cloudflare Edge Whisper backup...</i>');
            const cf = await transcribeViaCloudflareWhisper(audioPath, { lang, isSong });
            if (cf) return cf;
        } catch {}
    }

    // Final guaranteed offline TinyASR WASM path (works with zero API keys!)
    return await transcribeWithTinyAsr(audioPath, { lang, onStatus });
}

module.exports = {
    CACHE_DIR,
    LANG_META,
    resolveUserLangArg,
    formatLangDisplay,
    transcribeWithTinyAsr,
    transcribeViaGroqWhisper,
    transcribeViaCloudflareWhisper,
    transcribeSmart
};
