const os = require('os');

const MAX_LINES = 600;
const logBuffer = [];
const sseClients = new Set();

let initialized = false;
let stdoutPartial = '';
let stderrPartial = '';
let totalHttpRequests = 0;

// CPU usage delta tracker for accurate live % (just like Pterodactyl Panel)
let lastCpuUsage = process.cpuUsage();
let lastCpuTime = Date.now();
let latestCpuPercent = 0;

function sampleCpuPercent() {
    const now = Date.now();
    const elapsedMs = Math.max(now - lastCpuTime, 1);
    const diff = process.cpuUsage(lastCpuUsage);
    lastCpuUsage = process.cpuUsage();
    lastCpuTime = now;
    const totalCpuMs = (diff.user + diff.system) / 1000;
    const pct = (totalCpuMs / elapsedMs) * 100;
    latestCpuPercent = Number(Math.min(pct, os.cpus().length * 100).toFixed(1));
    return latestCpuPercent;
}

// Keep sampling CPU lightly every 2s so telemetry is always fresh
const cpuTimer = setInterval(sampleCpuPercent, 2000);
if (typeof cpuTimer.unref === 'function') cpuTimer.unref();

function pushRawLine(rawText, stream = 'stdout') {
    const cleanLine = String(rawText || '').replace(/\r$/, '');
    if (!cleanLine.trim()) return;

    const entry = {
        id: Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        ts: new Date().toLocaleTimeString('en-US', { hour12: false }),
        stream,
        raw: cleanLine.slice(0, 1200)
    };

    logBuffer.push(entry);
    if (logBuffer.length > MAX_LINES) logBuffer.shift();

    if (sseClients.size > 0) {
        const payload = `data: ${JSON.stringify(entry)}\n\n`;
        for (const res of sseClients) {
            try {
                res.write(payload);
            } catch {
                sseClients.delete(res);
            }
        }
    }
}

function initConsoleCapture() {
    if (initialized) return;
    initialized = true;

    const origStdoutWrite = process.stdout.write.bind(process.stdout);
    const origStderrWrite = process.stderr.write.bind(process.stderr);

    process.stdout.write = (chunk, encoding, cb) => {
        try {
            const text = Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk || '');
            stdoutPartial += text;
            const parts = stdoutPartial.split('\n');
            stdoutPartial = parts.pop() || '';
            for (const line of parts) pushRawLine(line, 'stdout');
        } catch {}
        return origStdoutWrite(chunk, encoding, cb);
    };

    process.stderr.write = (chunk, encoding, cb) => {
        try {
            const text = Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk || '');
            stderrPartial += text;
            const parts = stderrPartial.split('\n');
            stderrPartial = parts.pop() || '';
            for (const line of parts) pushRawLine(line, 'stderr');
        } catch {}
        return origStderrWrite(chunk, encoding, cb);
    };
}

function addSseClient(res) {
    // Replay full buffered history immediately (just like Pterodactyl opening console)
    for (const entry of logBuffer) {
        try {
            res.write(`data: ${JSON.stringify(entry)}\n\n`);
        } catch {
            return;
        }
    }
    sseClients.add(res);
}

function removeSseClient(res) {
    sseClients.delete(res);
}

function clearBuffer() {
    logBuffer.length = 0;
}

function recordHttpRequest() {
    totalHttpRequests++;
}

function getLiveStats(extra = {}) {
    const mem = process.memoryUsage();
    const totalMemMb = Number((os.totalmem() / 1024 / 1024).toFixed(0));
    const rssMb = Number((mem.rss / 1024 / 1024).toFixed(1));
    const heapUsedMb = Number((mem.heapUsed / 1024 / 1024).toFixed(1));

    return {
        status: 'running',
        uptimeSec: Math.floor(process.uptime()),
        cpuPercent: latestCpuPercent,
        cpuCores: os.cpus().length,
        loadAvg1m: Number((os.loadavg()[0] || 0).toFixed(2)),
        ramUsedMb: rssMb,
        heapUsedMb,
        totalRamMb: totalMemMb,
        nodeVersion: process.version,
        platform: `${os.platform()}/${os.arch()}`,
        pid: process.pid,
        httpRequests: totalHttpRequests,
        sseListeners: sseClients.size,
        bufferedLines: logBuffer.length,
        ...extra
    };
}

module.exports = {
    initConsoleCapture,
    addSseClient,
    removeSseClient,
    clearBuffer,
    recordHttpRequest,
    getLiveStats,
    pushRawLine
};
