// ==========================================
// 🎙️ TINYASR ISOLATED WASM WORKER (Child Process)
// 100% Offline TelegramMessenger/TinyASR + TinyLID + Silero VAD + TinyPar
// Runs inside a short-lived child process so 100% of WASM RAM is returned
// to the OS immediately after transcription finishes!
// ==========================================
const fs = require('fs');
const { execFileSync } = require('child_process');

const MAX_AUDIO_SECONDS = 300; // Cap at 5 min (19.2 MB Float32 PCM) to protect low-RAM hosts

// --- Audio Decoding & Normalization Utilities (16kHz Mono Float32 PCM) ---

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

    if (srcRate === dstRate) {
        const maxLen = dstRate * MAX_AUDIO_SECONDS;
        return mono.length > maxLen ? mono.subarray(0, maxLen) : mono;
    }

    const ratio = srcRate / dstRate;
    const outLen = Math.min(dstRate * MAX_AUDIO_SECONDS, Math.max(1, Math.floor(mono.length / ratio)));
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

// Gentle peak normalization for very quiet voice notes so Silero VAD never drops soft speech
function normalizeQuietPcm(pcm) {
    let maxAbs = 0;
    for (let i = 0; i < pcm.length; i++) {
        const a = Math.abs(pcm[i]);
        if (a > maxAbs) maxAbs = a;
    }
    if (maxAbs > 0.0005 && maxAbs < 0.18) {
        const gain = Math.min(8, 0.72 / maxAbs);
        const boosted = new Float32Array(pcm.length);
        for (let i = 0; i < pcm.length; i++) {
            const v = pcm[i] * gain;
            boosted[i] = v > 1 ? 1 : (v < -1 ? -1 : v);
        }
        return boosted;
    }
    return pcm;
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

// Pure-JS WAV PCM parser (8/16-bit PCM & 32-bit float)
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

function tryFfmpegDecode(ffmpegBin, audioPath) {
    if (!ffmpegBin) return null;
    try {
        const pcmBuf = execFileSync(
            ffmpegBin,
            [
                '-hide_banner', '-loglevel', 'error', '-y',
                '-i', audioPath,
                '-vn',
                '-t', String(MAX_AUDIO_SECONDS),
                '-ar', '16000',
                '-ac', '1',
                '-f', 'f32le',
                'pipe:1'
            ],
            { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 32 * 1024 * 1024, timeout: 45000 }
        );
        if (pcmBuf && pcmBuf.length >= 1600) {
            const aligned = Buffer.from(pcmBuf);
            return new Float32Array(aligned.buffer, aligned.byteOffset, Math.floor(aligned.byteLength / 4));
        }
    } catch {}
    return null;
}

async function decodeAudioToPcm16k(audioPath, ffmpegPath = null) {
    // 1. Universal fast path: cached static ffmpeg or system ffmpeg (supports M4A, MP4, AAC, OGG, MP3, WAV, FLAC, WebM, Video Notes)
    if (ffmpegPath) {
        const pcm = tryFfmpegDecode(ffmpegPath, audioPath);
        if (pcm) return normalizeQuietPcm(pcm);
    }
    const sysPcm = tryFfmpegDecode('ffmpeg', audioPath);
    if (sysPcm) return normalizeQuietPcm(sysPcm);

    // 2. Zero-ffmpeg pure JS/WASM fallback decoders (WAV, OGG Opus, MP3)
    const buf = fs.readFileSync(audioPath);

    // 2a. WAV
    if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WAVE') {
        return normalizeQuietPcm(decodeWavBuffer(buf));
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
            const maxSamples = 16000 * MAX_AUDIO_SECONDS;
            for (const pkt of packets) {
                if (totalSamples >= maxSamples) break;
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
            return normalizeQuietPcm(out);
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
            return normalizeQuietPcm(mixToMonoAndResample(decoded.channelData, decoded.sampleRate || 44100, 16000));
        } finally {
            decoder.free();
        }
    }

    throw new Error('Could not decode this audio format offline. Please try sending a Voice Note, MP3, M4A, MP4 or WAV.');
}

async function loadOrDecodePcm(job) {
    if (job.pcmInPath && fs.existsSync(job.pcmInPath)) {
        const buf = fs.readFileSync(job.pcmInPath);
        if (buf.length >= 1600) {
            return new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.byteLength / 4));
        }
    }
    const pcm = await decodeAudioToPcm16k(job.audioPath, job.ffmpegPath || null);
    if (job.pcmOutPath && pcm.length > 0) {
        try {
            fs.writeFileSync(job.pcmOutPath, Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength));
        } catch {}
    }
    return pcm;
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

// Official TinyLID + Silero VAD spoken language identification (skips silence/music/noise!)
function runLanguageId(wasmPath, lidModelPath, vadPath, pcm, candidatesCsv = '') {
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
        // Attach Silero VAD so TinyLID listens ONLY to speech (ignores silence, noise & music intros!)
        let vadAttached = false;
        if (vadPath && fs.existsSync(vadPath) && typeof x.tinylid_set_vad === 'function') {
            const vadBytes = fs.readFileSync(vadPath);
            const vp = x.tinylid_alloc(vadBytes.length);
            mem().set(vadBytes, vp);
            const rcVad = x.tinylid_set_vad(h, vp, vadBytes.length);
            x.tinylid_dealloc(vp, vadBytes.length);
            vadAttached = rcVad === 0;
        }

        // 1. Primary: Official `tinylid_detect` on up to first 60s (extracts up to 30s of pure speech via Silero VAD)
        if (vadAttached && typeof x.tinylid_detect === 'function') {
            const slice60 = pcm.length > 16000 * 60 ? pcm.subarray(0, 16000 * 60) : pcm;
            const ap = x.tinylid_alloc(slice60.length * 4);
            new Float32Array(x.memory.buffer, ap, slice60.length).set(slice60);

            const candBuf = Buffer.from(String(candidatesCsv || '') + '\0', 'utf8');
            const cp = x.tinylid_alloc(candBuf.length);
            mem().set(candBuf, cp);

            const langOutPtr = x.tinylid_alloc(32);
            mem()[langOutPtr] = 0;
            const probOutPtr = x.tinylid_alloc(4);
            new Float32Array(x.memory.buffer, probOutPtr, 1)[0] = 0;

            const rc = x.tinylid_detect(h, ap, slice60.length, cp, langOutPtr, 32, probOutPtr);
            const detectedCode = rc === 1 ? readCString(x.memory, langOutPtr).trim() : '';
            const detectedProb = rc === 1 ? new Float32Array(x.memory.buffer, probOutPtr, 1)[0] : 0;

            x.tinylid_dealloc(ap, slice60.length * 4);
            x.tinylid_dealloc(cp, candBuf.length);
            x.tinylid_dealloc(langOutPtr, 32);
            x.tinylid_dealloc(probOutPtr, 4);

            if (detectedCode && detectedCode !== 'nospeech' && detectedCode !== 'other') {
                return {
                    detectedCode,
                    confidence: Math.round((detectedProb || 0) * 100),
                    usedVad: true,
                    ranked: [{ code: detectedCode, prob: detectedProb || 0 }]
                };
            }
        }

        // 2. Fallback: direct `tinylid_predict` + `tinylid_restrict` on first 25s (if VAD filtered heavy music)
        const n = x.tinylid_num_languages(h);
        const langs = [];
        for (let i = 0; i < n; i++) langs.push(readCString(x.memory, x.tinylid_language(h, i)));

        const slice25 = pcm.length > 16000 * 25 ? pcm.subarray(0, 16000 * 25) : pcm;
        const ap = x.tinylid_alloc(slice25.length * 4);
        new Float32Array(x.memory.buffer, ap, slice25.length).set(slice25);
        const op = x.tinylid_alloc(n * 4);

        const rc = x.tinylid_predict(h, ap, slice25.length, 16000, 0, op);
        if (rc === 0 && candidatesCsv && typeof x.tinylid_restrict === 'function') {
            const candBuf = Buffer.from(String(candidatesCsv) + '\0', 'utf8');
            const cp = x.tinylid_alloc(candBuf.length);
            mem().set(candBuf, cp);
            x.tinylid_restrict(h, op, cp, op);
            x.tinylid_dealloc(cp, candBuf.length);
        }

        const probs = rc === 0 ? new Float32Array(x.memory.buffer, op, n).slice() : null;
        x.tinylid_dealloc(ap, slice25.length * 4);
        x.tinylid_dealloc(op, n * 4);
        if (!probs) return null;

        const ranked = langs
            .map((code, i) => ({ code, prob: probs[i] || 0 }))
            .filter(r => r.code && r.code !== 'nospeech' && r.code !== 'other')
            .sort((a, b) => b.prob - a.prob)
            .slice(0, 5);

        const top = ranked[0];
        return top ? {
            detectedCode: top.code,
            confidence: Math.round((top.prob || 0) * 100),
            usedVad: false,
            ranked
        } : null;
    } finally {
        if (typeof x.tinylid_free === 'function') x.tinylid_free(h);
    }
}

function runTinyAsr(wasmPath, vadPath, paraPath, modelPath, langCode, pcm, beam = 4) {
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

        // Exact official TinyASR word + tinypar paragraph assembly
        const parts = [];
        for (let i = 0; i < words.length; i++) {
            const w = words[i];
            const raw = String(w.text ?? w.word ?? '');
            if (raw === '\n' || raw === '\n\n') {
                parts.push(raw);
                continue;
            }
            const txt = raw.trim();
            if (!txt) continue;
            const prev = parts.length ? parts[parts.length - 1] : '';
            const afterBreak = !prev || prev.endsWith('\n');
            if (!afterBreak && w.para) parts.push('\n\n' + txt);
            else if (!afterBreak && !w.join) parts.push(' ' + txt);
            else parts.push(txt);
        }
        const text = parts.join('').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

        return {
            text,
            language: detectedLang,
            wordCount: words.filter(w => {
                const t = String(w.text ?? w.word ?? '').trim();
                return t.length > 0;
            }).length,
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
            const pcm = await loadOrDecodePcm(job);
            const durationSec = Number((pcm.length / 16000).toFixed(2));
            if (durationSec < 0.25) throw new Error('Audio is too short to transcribe.');
            const lid = runLanguageId(
                job.wasmPath,
                job.lidModelPath,
                job.vadPath,
                pcm,
                job.candidatesCsv || ''
            );
            process.send({
                ok: true,
                durationSec,
                detectedCode: lid?.detectedCode || null,
                confidence: lid?.confidence ?? null,
                usedVad: Boolean(lid?.usedVad),
                ranked: lid?.ranked || []
            });
            process.exit(0);
            return;
        }

        if (job.task === 'transcribe') {
            const pcm = await loadOrDecodePcm(job);
            const durationSec = Number((pcm.length / 16000).toFixed(2));
            if (durationSec < 0.25) throw new Error('Audio is too short to transcribe.');
            const result = runTinyAsr(
                job.wasmPath,
                job.vadPath,
                job.paraPath,
                job.modelPath,
                job.langCode,
                pcm,
                job.beam ?? 4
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
