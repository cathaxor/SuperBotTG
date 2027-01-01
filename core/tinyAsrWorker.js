// ==========================================
// 🎙️ TINYASR ISOLATED WASM WORKER (Child Process)
// Runs dkaraush/tinyasr (TelegramMessenger/TinyASR) completely offline inside
// a short-lived Node.js child process so 100% of WASM RAM is returned to the OS
// immediately after transcription finishes!
// ==========================================
const fs = require('fs');
const { execFileSync } = require('child_process');

// --- Audio Decoding Utilities (16kHz Mono Float32 PCM) ---

function mixToMonoAndResample(channels, srcRate, dstRate = 16000) {
    const chCount = channels.length;
    if (!chCount || !channels[0]?.length) return new Float32Array(0);
    const len = channels[0].length;

    let mono;
    if (chCount === 1) {
        mono = channels[0];
    } else {
        mono = new Float32Array(len);
        for (let i = 0; i < len; i++) {
            let sum = 0;
            for (let c = 0; c < chCount; c++) sum += channels[c][i] || 0;
            mono[i] = sum / chCount;
        }
    }

    if (srcRate === dstRate) return mono;

    const ratio = srcRate / dstRate;
    const outLen = Math.max(1, Math.floor(mono.length / ratio));
    const out = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) {
        const pos = i * ratio;
        const idx = Math.floor(pos);
        const frac = pos - idx;
        const s0 = mono[idx] || 0;
        const s1 = mono[Math.min(idx + 1, mono.length - 1)] || 0;
        out[i] = s0 + (s1 - s0) * frac;
    }
    return out;
}

// Pure-JS OGG container packet extractor (for Telegram .oga/.ogg Opus voice notes)
function extractOggOpusPackets(buf) {
    const packets = [];
    let offset = 0;
    let pending = [];

    while (offset + 27 <= buf.length) {
        if (
            buf[offset] !== 0x4f || // O
            buf[offset + 1] !== 0x67 || // g
            buf[offset + 2] !== 0x67 || // g
            buf[offset + 3] !== 0x53 // S
        ) {
            offset++;
            continue;
        }
        const segCount = buf[offset + 26];
        const segTableStart = offset + 27;
        const bodyStart = segTableStart + segCount;
        if (bodyStart > buf.length) break;

        let cursor = bodyStart;
        for (let i = 0; i < segCount; i++) {
            const segLen = buf[segTableStart + i];
            if (cursor + segLen > buf.length) break;
            if (segLen > 0) pending.push(buf.subarray(cursor, cursor + segLen));
            cursor += segLen;
            if (segLen < 255) {
                const pkt = pending.length === 1 ? pending[0] : Buffer.concat(pending);
                pending = [];
                // Skip OpusHead & OpusTags header packets
                const hdr = pkt.length >= 8 ? pkt.subarray(0, 8).toString('ascii') : '';
                if (pkt.length > 0 && hdr !== 'OpusHead' && hdr !== 'OpusTags') {
                    packets.push(new Uint8Array(pkt.buffer, pkt.byteOffset, pkt.byteLength));
                }
            }
        }
        offset = cursor;
    }
    return packets;
}

// Pure-JS WAV PCM parser (16-bit PCM / 32-bit float)
function decodeWavBuffer(buf) {
    if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
        throw new Error('Not a valid WAV file');
    }
    let pos = 12;
    let audioFormat = 1;
    let numChannels = 1;
    let sampleRate = 16000;
    let bitsPerSample = 16;
    let dataStart = -1;
    let dataSize = 0;

    while (pos + 8 <= buf.length) {
        const id = buf.toString('ascii', pos, pos + 4);
        const size = buf.readUInt32LE(pos + 4);
        if (id === 'fmt ') {
            audioFormat = buf.readUInt16LE(pos + 8);
            numChannels = buf.readUInt16LE(pos + 10);
            sampleRate = buf.readUInt32LE(pos + 12);
            bitsPerSample = buf.readUInt16LE(pos + 22);
        } else if (id === 'data') {
            dataStart = pos + 8;
            dataSize = Math.min(size, buf.length - dataStart);
            break;
        }
        pos += 8 + size + (size % 2);
    }
    if (dataStart < 0 || dataSize <= 0) throw new Error('WAV data chunk missing');

    const bytesPerSample = bitsPerSample / 8;
    const totalFrames = Math.floor(dataSize / (bytesPerSample * numChannels));
    const channels = Array.from({ length: numChannels }, () => new Float32Array(totalFrames));

    let ptr = dataStart;
    for (let i = 0; i < totalFrames; i++) {
        for (let c = 0; c < numChannels; c++) {
            if (audioFormat === 3 && bitsPerSample === 32) {
                channels[c][i] = buf.readFloatLE(ptr);
            } else if (bitsPerSample === 16) {
                channels[c][i] = buf.readInt16LE(ptr) / 32768;
            } else if (bitsPerSample === 8) {
                channels[c][i] = (buf.readUInt8(ptr) - 128) / 128;
            }
            ptr += bytesPerSample;
        }
    }
    return mixToMonoAndResample(channels, sampleRate, 16000);
}

async function decodeAudioToPcm16k(audioPath) {
    // 1. Fast path: use system ffmpeg if installed (supports OGG, MP3, M4A, WAV, MP4, Video Notes)
    try {
        const pcmBuf = execFileSync(
            'ffmpeg',
            ['-y', '-i', audioPath, '-vn', '-ar', '16000', '-ac', '1', '-f', 'f32le', 'pipe:1'],
            { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024, timeout: 45000 }
        );
        if (pcmBuf && pcmBuf.length >= 1600) {
            return new Float32Array(pcmBuf.buffer, pcmBuf.byteOffset, pcmBuf.byteLength / 4);
        }
    } catch {}

    // 2. Zero-ffmpeg pure JS/WASM decoders
    const buf = fs.readFileSync(audioPath);

    // 2a. WAV
    if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WAVE') {
        return decodeWavBuffer(buf);
    }

    // 2b. OGG Opus (Telegram Voice Notes .oga/.ogg)
    if (buf.length >= 4 && buf.toString('ascii', 0, 4) === 'OggS') {
        const { OpusDecoder } = require('opus-decoder');
        const packets = extractOggOpusPackets(buf);
        if (!packets.length) throw new Error('No Opus audio packets found in OGG stream');

        const decoder = new OpusDecoder({ sampleRate: 16000, channels: 1 });
        await decoder.ready;
        try {
            const chunks = [];
            let totalSamples = 0;
            for (const pkt of packets) {
                try {
                    const decoded = decoder.decodeFrame(pkt);
                    if (decoded?.channelData?.[0]?.length) {
                        const copy = new Float32Array(decoded.channelData[0]);
                        chunks.push(copy);
                        totalSamples += copy.length;
                    }
                } catch {}
            }
            const out = new Float32Array(totalSamples);
            let off = 0;
            for (const c of chunks) {
                out.set(c, off);
                off += c.length;
            }
            if (out.length < 400) throw new Error('Decoded Opus audio is empty');
            return out;
        } finally {
            decoder.free();
        }
    }

    // 2c. MP3 (pure-WASM mpg123-decoder)
    if (
        (buf.length >= 3 && buf.toString('ascii', 0, 3) === 'ID3') ||
        (buf.length >= 2 && buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)
    ) {
        const { MPEGDecoder } = require('mpg123-decoder');
        const decoder = new MPEGDecoder();
        await decoder.ready;
        try {
            const decoded = decoder.decode(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength));
            if (!decoded?.channelData?.length) throw new Error('MP3 decode returned empty audio');
            return mixToMonoAndResample(decoded.channelData, decoded.sampleRate || 44100, 16000);
        } finally {
            decoder.free();
        }
    }

    throw new Error('Unsupported audio format on this server (install ffmpeg for M4A/MP4, or send a Telegram Voice Note / MP3 / WAV).');
}

// --- TinyASR & TinyLID WASM Helpers ---

function readCString(memory, ptr) {
    if (!ptr) return '';
    const u8 = new Uint8Array(memory.buffer);
    let end = ptr;
    while (end < u8.length && u8[end] !== 0) end++;
    return Buffer.from(u8.subarray(ptr, end)).toString('utf8');
}

function createWasmInstance(wasmPath) {
    const wasmBytes = fs.readFileSync(wasmPath);
    const mod = new WebAssembly.Module(wasmBytes);
    const inst = new WebAssembly.Instance(mod, {
        env: { now: () => performance.now() / 1000 }
    });
    return inst.exports;
}

function runLanguageId(wasmPath, lidModelPath, pcm) {
    if (!lidModelPath || !fs.existsSync(lidModelPath)) return null;
    const x = createWasmInstance(wasmPath);
    const mem = () => new Uint8Array(x.memory.buffer);

    const modelBytes = fs.readFileSync(lidModelPath);
    const mp = x.tinylid_alloc(modelBytes.length);
    mem().set(modelBytes, mp);
    const h = x.tinylid_load(mp, modelBytes.length);
    x.tinylid_dealloc(mp, modelBytes.length);
    if (!h) return null;

    try {
        const n = x.tinylid_num_languages(h);
        const langs = [];
        for (let i = 0; i < n; i++) langs.push(readCString(x.memory, x.tinylid_language(h, i)));

        // Feed up to 20 seconds of speech (max 30s supported by tinylid)
        const slice = pcm.length > 16000 * 20 ? pcm.subarray(0, 16000 * 20) : pcm;
        const ap = x.tinylid_alloc(slice.length * 4);
        new Float32Array(x.memory.buffer, ap, slice.length).set(slice);
        const op = x.tinylid_alloc(n * 4);
        const rc = x.tinylid_predict(h, ap, slice.length, 16000, 0, op);
        const probs = rc === 0 ? new Float32Array(x.memory.buffer, op, n).slice() : null;
        x.tinylid_dealloc(ap, slice.length * 4);
        x.tinylid_dealloc(op, n * 4);
        if (!probs) return null;
        return langs
            .map((code, i) => ({ code, prob: probs[i] || 0 }))
            .sort((a, b) => b.prob - a.prob)
            .slice(0, 5);
    } finally {
        if (typeof x.tinylid_free === 'function') x.tinylid_free(h);
    }
}

function runTinyAsr(wasmPath, vadPath, paraPath, modelPath, langCode, pcm, beam = 1) {
    const t0 = Date.now();
    const x = createWasmInstance(wasmPath);
    const mem = () => new Uint8Array(x.memory.buffer);
    const put = (b) => {
        const p = x.tinyasr_alloc(b.length);
        mem().set(b, p);
        return [p, b.length];
    };
    const cstr = (s) => put(Buffer.from(String(s || '') + '\0', 'utf8'));
    const free = ([p, n]) => x.tinyasr_dealloc(p, n);

    const modelBytes = fs.readFileSync(modelPath);
    const vadBytes = fs.readFileSync(vadPath);

    const a = put(modelBytes);
    const v = put(vadBytes);
    const errP = x.tinyasr_alloc(256);
    mem()[errP] = 0;

    const modelHandle = x.tinyasr_load(a[0], a[1], v[0], v[1], errP, 256);
    free(a);
    free(v);
    const loadErr = readCString(x.memory, errP);
    x.tinyasr_dealloc(errP, 256);
    if (!modelHandle) throw new Error(loadErr || 'Failed to load TinyASR model');

    if (paraPath && fs.existsSync(paraPath) && typeof x.tinyasr_set_para === 'function') {
        const paraBytes = fs.readFileSync(paraPath);
        const pb = put(paraBytes);
        const pe = x.tinyasr_alloc(256);
        mem()[pe] = 0;
        x.tinyasr_set_para(modelHandle, pb[0], pb[1], pe, 256);
        free(pb);
        x.tinyasr_dealloc(pe, 256);
    }

    const loadMs = Date.now() - t0;
    const tRec = Date.now();

    const l = cstr(langCode);
    const e2 = x.tinyasr_alloc(512);
    mem()[e2] = 0;
    const fh = x.tinyasr_file_new(modelHandle, l[0], beam, e2, 512);
    free(l);
    const initErr = readCString(x.memory, e2);
    x.tinyasr_dealloc(e2, 512);
    if (!fh) {
        if (typeof x.tinyasr_free === 'function') x.tinyasr_free(modelHandle);
        throw new Error(initErr || `Could not start TinyASR for language "${langCode}"`);
    }

    const words = [];
    const drain = () => {
        for (let r; (r = x.tinyasr_file_next(fh));) {
            try {
                const parsed = JSON.parse(readCString(x.memory, r));
                if (Array.isArray(parsed)) words.push(...parsed);
            } catch {}
        }
    };

    try {
        for (let off = 0; off < pcm.length; off += 80000) {
            const ch = pcm.subarray(off, Math.min(off + 80000, pcm.length));
            const p = x.tinyasr_alloc(ch.length * 4);
            new Float32Array(x.memory.buffer, p, ch.length).set(ch);
            x.tinyasr_file_push(fh, p, ch.length);
            x.tinyasr_dealloc(p, ch.length * 4);
            drain();
        }
        x.tinyasr_file_finish(fh);
        drain();

        const detectedLang = readCString(x.memory, x.tinyasr_file_lang(fh)) || langCode;
        const inferenceMs = Date.now() - tRec;

        // Format paragraphs nicely if tinypar inserted paragraph breaks
        const parts = [];
        for (let i = 0; i < words.length; i++) {
            const w = words[i];
            const txt = String(w.text || w.word || '').trim();
            if (!txt) continue;
            if (i > 0 && w.para) parts.push('\n\n' + txt);
            else if (i > 0 && !w.join) parts.push(' ' + txt);
            else parts.push(txt);
        }
        const text = parts.join('').replace(/[ \t]+\n/g, '\n').trim();

        return {
            text,
            language: detectedLang,
            wordCount: words.length,
            loadMs,
            inferenceMs
        };
    } finally {
        x.tinyasr_file_free(fh);
        if (typeof x.tinyasr_free === 'function') x.tinyasr_free(modelHandle);
    }
}

// --- Child Process IPC Entry Point ---
process.on('message', async (job) => {
    try {
        if (job.task === 'detect') {
            const pcm = await decodeAudioToPcm16k(job.audioPath);
            const durationSec = Number((pcm.length / 16000).toFixed(2));
            if (durationSec < 0.25) throw new Error('Audio is too short to transcribe.');
            const ranked = runLanguageId(job.wasmPath, job.lidModelPath, pcm) || [];
            process.send({ ok: true, durationSec, ranked });
            process.exit(0);
            return;
        }

        if (job.task === 'transcribe') {
            const pcm = await decodeAudioToPcm16k(job.audioPath);
            const durationSec = Number((pcm.length / 16000).toFixed(2));
            if (durationSec < 0.25) throw new Error('Audio is too short to transcribe.');
            const result = runTinyAsr(
                job.wasmPath,
                job.vadPath,
                job.paraPath,
                job.modelPath,
                job.langCode,
                pcm,
                job.beam || 1
            );
            const rtf = durationSec > 0 ? Number(((result.inferenceMs / 1000) / durationSec).toFixed(3)) : 0;
            process.send({
                ok: true,
                ...result,
                durationSec,
                rtf
            });
            process.exit(0);
        }
    } catch (err) {
        process.send({ ok: false, error: err?.message || String(err) });
        process.exit(1);
    }
});
