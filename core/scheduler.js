const crypto = require('crypto');
const storage = require('./storage');
const botManager = require('./botManager');

const SCHEDULES_FILE = 'schedules.json';
const MAX_SCHEDULES_PER_BOT = 30;
const MIN_INTERVAL_MIN = 5;
const MAX_INTERVAL_MIN = 43200; // 30 days
const TICK_INTERVAL_MS = 20000; // Check due schedules every 20s

const ALLOWED_TIMEZONES = new Set([
    'Asia/Dhaka',
    'UTC',
    'Asia/Kolkata',
    'Asia/Riyadh',
    'Asia/Dubai',
    'Asia/Singapore',
    'Europe/London',
    'America/New_York'
]);

const runningLocks = new Set();
let loopHandle = null;

// ==========================================
// 🕒 ZERO-DEPENDENCY IANA TIMEZONE HELPERS
// ==========================================
function sanitizeTimezone(tz) {
    const clean = String(tz || 'Asia/Dhaka').trim();
    if (ALLOWED_TIMEZONES.has(clean)) return clean;
    try {
        new Intl.DateTimeFormat('en-US', { timeZone: clean });
        return clean;
    } catch {
        return 'Asia/Dhaka';
    }
}

function getZonedParts(date, timeZone) {
    const fmt = new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23'
    });
    const parts = {};
    for (const p of fmt.formatToParts(date)) {
        if (p.type !== 'literal') parts[p.type] = Number(p.value);
    }
    return {
        year: parts.year,
        month: parts.month,
        day: parts.day,
        hour: parts.hour === 24 ? 0 : parts.hour,
        minute: parts.minute,
        second: parts.second
    };
}

function zonedWallTimeToUtcMs(year, month, day, hour, minute, timeZone) {
    let utc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
    // 2 iterations ensure exact result even across DST transitions
    for (let i = 0; i < 2; i++) {
        const shown = getZonedParts(new Date(utc), timeZone);
        const shownAsUtc = Date.UTC(shown.year, shown.month - 1, shown.day, shown.hour, shown.minute, shown.second, 0);
        const targetWall = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
        const diff = shownAsUtc - targetWall;
        if (diff === 0) break;
        utc -= diff;
    }
    return utc;
}

function computeNextRunAt(job, fromMs = Date.now()) {
    if (!job || job.enabled === false) return null;
    const tz = sanitizeTimezone(job.timezone);

    if (job.scheduleType === 'interval') {
        const mins = Math.max(MIN_INTERVAL_MIN, Math.min(MAX_INTERVAL_MIN, Number(job.intervalMinutes) || 60));
        return new Date(fromMs + mins * 60 * 1000).toISOString();
    }

    if (job.scheduleType === 'daily') {
        const m = String(job.dailyTime || '09:00').trim().match(/^(\d{1,2}):(\d{2})$/);
        const hh = m ? Math.min(23, Math.max(0, Number(m[1]))) : 9;
        const mm = m ? Math.min(59, Math.max(0, Number(m[2]))) : 0;

        const nowZoned = getZonedParts(new Date(fromMs), tz);
        let candidate = zonedWallTimeToUtcMs(nowZoned.year, nowZoned.month, nowZoned.day, hh, mm, tz);
        if (candidate <= fromMs + 15000) {
            const tomorrow = new Date(Date.UTC(nowZoned.year, nowZoned.month - 1, nowZoned.day + 1));
            candidate = zonedWallTimeToUtcMs(
                tomorrow.getUTCFullYear(),
                tomorrow.getUTCMonth() + 1,
                tomorrow.getUTCDate(),
                hh,
                mm,
                tz
            );
        }
        return new Date(candidate).toISOString();
    }

    if (job.scheduleType === 'once') {
        const raw = String(job.runAtLocal || job.runAtIso || '').trim();
        if (!raw) return null;
        // Local datetime string "YYYY-MM-DDTHH:MM" interpreted in chosen timezone
        const lm = raw.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
        if (lm && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(raw)) {
            const ms = zonedWallTimeToUtcMs(Number(lm[1]), Number(lm[2]), Number(lm[3]), Number(lm[4]), Number(lm[5]), tz);
            return new Date(ms).toISOString();
        }
        const parsed = Date.parse(raw);
        return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
    }

    return null;
}

// ==========================================
// 📦 PER-BOT ISOLATED SCHEDULE STORAGE
// ==========================================
function getSchedules(botId) {
    const raw = storage.readBotJson(botId, SCHEDULES_FILE, []);
    return Array.isArray(raw) ? raw : [];
}

function saveSchedules(botId, list) {
    storage.writeBotJson(botId, SCHEDULES_FILE, list);
}

function getConnectedGroups(botId) {
    const raw = storage.readBotJson(botId, 'groups.json', []);
    if (!Array.isArray(raw)) return [];
    return raw.map(item => {
        if (typeof item === 'object' && item !== null) {
            return { id: String(item.id || ''), title: String(item.title || item.id || 'Group') };
        }
        return { id: String(item), title: `Group ${item}` };
    }).filter(g => g.id);
}

function normalizeButtons(buttons) {
    if (!buttons) return [];
    let arr = [];
    if (typeof buttons === 'string') {
        arr = buttons.split(/\r?\n/).map(line => {
            const parts = line.split('|');
            if (parts.length < 2) return null;
            return { text: parts[0].trim(), url: parts.slice(1).join('|').trim() };
        }).filter(Boolean);
    } else if (Array.isArray(buttons)) {
        arr = buttons;
    }
    return arr
        .filter(b => b && b.text && b.url && /^https?:\/\//i.test(String(b.url).trim()))
        .slice(0, 3)
        .map(b => ({ text: String(b.text).trim().slice(0, 40), url: String(b.url).trim().slice(0, 300) }));
}

function normalizeTargetChat(raw) {
    const clean = String(raw || '').trim();
    if (!clean) return { ok: false, error: 'Target Group/Channel ID or @username is required.' };
    if (/^-?\d{5,20}$/.test(clean)) return { ok: true, target: clean };
    if (/^@[a-zA-Z0-9_]{4,36}$/.test(clean)) return { ok: true, target: clean };
    // Allow t.me/channelname -> @channelname
    const linkMatch = clean.match(/(?:https?:\/\/)?t\.me\/([a-zA-Z0-9_]{4,36})\/?$/i);
    if (linkMatch) return { ok: true, target: `@${linkMatch[1]}` };
    return {
        ok: false,
        error: 'Enter a valid Channel @username (e.g. @mychannel) or numeric Chat/Group ID (e.g. -1001234567890).'
    };
}

function renderScheduleTemplate(html, botId, timezone) {
    const settings = storage.getBotSettings(botId);
    const tz = sanitizeTimezone(timezone);
    const now = new Date();
    const dateStr = now.toLocaleDateString('en-US', { timeZone: tz, year: 'numeric', month: 'short', day: 'numeric' });
    const timeStr = now.toLocaleTimeString('en-US', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: true });
    const dayStr = now.toLocaleDateString('en-US', { timeZone: tz, weekday: 'long' });

    return String(html || '')
        .replace(/\{date\}/gi, dateStr)
        .replace(/\{time\}/gi, timeStr)
        .replace(/\{day\}/gi, dayStr)
        .replace(/\{botName\}/gi, settings.botName || 'SuperBotTG');
}

// ==========================================
// 🛠️ CRUD OPERATIONS
// ==========================================
function createSchedule(botId, payload = {}) {
    const list = getSchedules(botId);
    if (list.length >= MAX_SCHEDULES_PER_BOT) {
        return { ok: false, error: `Maximum ${MAX_SCHEDULES_PER_BOT} scheduled posts allowed per bot.` };
    }

    const title = String(payload.title || '').trim().slice(0, 64);
    if (title.length < 2) return { ok: false, error: 'Please enter a schedule title (at least 2 characters).' };

    const targetCheck = normalizeTargetChat(payload.targetChatId);
    if (!targetCheck.ok) return targetCheck;

    const messageHtml = String(payload.messageHtml || '').trim().slice(0, 3800);
    if (!messageHtml) return { ok: false, error: 'Please enter the message content to post.' };

    const scheduleType = ['daily', 'interval', 'once'].includes(payload.scheduleType) ? payload.scheduleType : 'daily';
    const timezone = sanitizeTimezone(payload.timezone);
    const intervalMinutes = Math.max(MIN_INTERVAL_MIN, Math.min(MAX_INTERVAL_MIN, parseInt(payload.intervalMinutes, 10) || 60));
    const dailyTime = /^\d{1,2}:\d{2}$/.test(String(payload.dailyTime || '').trim())
        ? String(payload.dailyTime).trim().padStart(5, '0')
        : '09:00';
    const runAtLocal = String(payload.runAtLocal || '').trim();
    const photoUrl = payload.photoUrl && /^https?:\/\//i.test(String(payload.photoUrl).trim())
        ? String(payload.photoUrl).trim().slice(0, 500)
        : '';

    const job = {
        id: 'sch_' + crypto.randomBytes(4).toString('hex'),
        title,
        targetChatId: targetCheck.target,
        messageHtml,
        photoUrl,
        buttons: normalizeButtons(payload.buttons),
        scheduleType,
        intervalMinutes,
        dailyTime,
        runAtLocal,
        timezone,
        pinMessage: Boolean(payload.pinMessage),
        disablePreview: payload.disablePreview !== false,
        enabled: payload.enabled !== false,
        nextRunAt: null,
        lastRunAt: null,
        lastStatus: null,
        lastError: '',
        runCount: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
    };

    if (scheduleType === 'once') {
        const nextIso = computeNextRunAt(job);
        if (!nextIso || Date.parse(nextIso) <= Date.now() + 10000) {
            return { ok: false, error: 'For One-Time posts, pick a future date and time.' };
        }
        job.nextRunAt = nextIso;
    } else {
        job.nextRunAt = computeNextRunAt(job);
    }

    list.unshift(job);
    saveSchedules(botId, list);
    return { ok: true, schedule: job };
}

function updateSchedule(botId, schId, patch = {}) {
    const list = getSchedules(botId);
    const idx = list.findIndex(s => s.id === schId);
    if (idx === -1) return { ok: false, error: 'Scheduled post not found.' };

    const cur = { ...list[idx] };

    if (patch.title !== undefined) {
        const title = String(patch.title || '').trim().slice(0, 64);
        if (title.length < 2) return { ok: false, error: 'Title must be at least 2 characters.' };
        cur.title = title;
    }
    if (patch.targetChatId !== undefined) {
        const check = normalizeTargetChat(patch.targetChatId);
        if (!check.ok) return check;
        cur.targetChatId = check.target;
    }
    if (patch.messageHtml !== undefined) {
        const msg = String(patch.messageHtml || '').trim().slice(0, 3800);
        if (!msg) return { ok: false, error: 'Message content cannot be empty.' };
        cur.messageHtml = msg;
    }
    if (patch.photoUrl !== undefined) {
        const raw = String(patch.photoUrl || '').trim();
        cur.photoUrl = raw && /^https?:\/\//i.test(raw) ? raw.slice(0, 500) : '';
    }
    if (patch.buttons !== undefined) {
        cur.buttons = normalizeButtons(patch.buttons);
    }
    if (patch.scheduleType !== undefined && ['daily', 'interval', 'once'].includes(patch.scheduleType)) {
        cur.scheduleType = patch.scheduleType;
    }
    if (patch.intervalMinutes !== undefined) {
        cur.intervalMinutes = Math.max(MIN_INTERVAL_MIN, Math.min(MAX_INTERVAL_MIN, parseInt(patch.intervalMinutes, 10) || 60));
    }
    if (patch.dailyTime !== undefined && /^\d{1,2}:\d{2}$/.test(String(patch.dailyTime).trim())) {
        cur.dailyTime = String(patch.dailyTime).trim().padStart(5, '0');
    }
    if (patch.runAtLocal !== undefined) {
        cur.runAtLocal = String(patch.runAtLocal || '').trim();
    }
    if (patch.timezone !== undefined) {
        cur.timezone = sanitizeTimezone(patch.timezone);
    }
    if (patch.pinMessage !== undefined) cur.pinMessage = Boolean(patch.pinMessage);
    if (patch.disablePreview !== undefined) cur.disablePreview = Boolean(patch.disablePreview);
    if (patch.enabled !== undefined) cur.enabled = Boolean(patch.enabled);

    cur.updatedAt = new Date().toISOString();
    cur.nextRunAt = cur.enabled ? computeNextRunAt(cur) : null;

    if (cur.enabled && cur.scheduleType === 'once' && (!cur.nextRunAt || Date.parse(cur.nextRunAt) <= Date.now() + 5000)) {
        return { ok: false, error: 'One-Time schedule date/time must be in the future before enabling.' };
    }

    list[idx] = cur;
    saveSchedules(botId, list);
    return { ok: true, schedule: cur };
}

function deleteSchedule(botId, schId) {
    const list = getSchedules(botId);
    const next = list.filter(s => s.id !== schId);
    if (next.length === list.length) return { ok: false, error: 'Scheduled post not found.' };
    saveSchedules(botId, next);
    return { ok: true };
}

// ==========================================
// 🚀 EXECUTE & DELIVER SCHEDULED POST
// ==========================================
async function executeSchedule(botId, schId, isManualTest = false) {
    const lockKey = `${botId}:${schId}`;
    if (runningLocks.has(lockKey)) return { ok: false, error: 'This post is already sending.' };

    const list = getSchedules(botId);
    const idx = list.findIndex(s => s.id === schId);
    if (idx === -1) return { ok: false, error: 'Scheduled post not found.' };

    const rt = botManager.getRuntime(botId);
    if (!rt || !rt.bot || rt.status !== 'running') {
        return { ok: false, error: 'Bot is not running. Start the bot first.' };
    }

    const job = list[idx];
    runningLocks.add(lockKey);

    // Advance nextRunAt BEFORE sending if automatic trigger (prevents infinite retry loop on crash)
    if (!isManualTest) {
        if (job.scheduleType === 'once') {
            job.enabled = false;
            job.nextRunAt = null;
        } else {
            job.nextRunAt = computeNextRunAt(job, Date.now());
        }
        list[idx] = job;
        saveSchedules(botId, list);
    }

    try {
        const rendered = renderScheduleTemplate(job.messageHtml, botId, job.timezone);
        const opts = {
            parse_mode: 'HTML',
            disable_web_page_preview: job.disablePreview !== false
        };

        if (Array.isArray(job.buttons) && job.buttons.length > 0) {
            opts.reply_markup = {
                inline_keyboard: job.buttons.map(b => [{ text: b.text, url: b.url }])
            };
        }

        let sentMsg;
        if (job.photoUrl) {
            sentMsg = await rt.bot.sendPhoto(job.targetChatId, job.photoUrl, {
                ...opts,
                caption: rendered.slice(0, 1024)
            });
        } else {
            sentMsg = await rt.bot.sendMessage(job.targetChatId, rendered, opts);
        }

        if (job.pinMessage && sentMsg?.message_id) {
            await rt.bot.pinChatMessage(job.targetChatId, sentMsg.message_id, { disable_notification: true }).catch(() => {});
        }

        // Persist fresh stats
        const latestList = getSchedules(botId);
        const latestIdx = latestList.findIndex(s => s.id === schId);
        if (latestIdx !== -1) {
            latestList[latestIdx].lastRunAt = new Date().toISOString();
            latestList[latestIdx].lastStatus = 'ok';
            latestList[latestIdx].lastError = '';
            latestList[latestIdx].runCount = (latestList[latestIdx].runCount || 0) + 1;
            saveSchedules(botId, latestList);
        }

        botManager.pushBotLog(
            botId,
            'ok',
            isManualTest ? 'SCHED-TEST' : 'SCHED',
            `Posted "${job.title}" → ${job.targetChatId}`,
            botId === 'main'
        );

        return { ok: true, message: `Posted "${job.title}" to ${job.targetChatId}!`, messageId: sentMsg?.message_id };
    } catch (err) {
        const errMsg = err?.response?.body?.description || err?.message || String(err);
        const latestList = getSchedules(botId);
        const latestIdx = latestList.findIndex(s => s.id === schId);
        if (latestIdx !== -1) {
            latestList[latestIdx].lastRunAt = new Date().toISOString();
            latestList[latestIdx].lastStatus = 'error';
            latestList[latestIdx].lastError = errMsg.slice(0, 220);
            saveSchedules(botId, latestList);
        }

        botManager.pushBotLog(botId, 'err', 'SCHED', `Failed "${job.title}" → ${job.targetChatId}: ${errMsg}`, botId === 'main');
        return { ok: false, error: `Telegram rejected post: ${errMsg}. Make sure the bot is Admin in ${job.targetChatId}!` };
    } finally {
        runningLocks.delete(lockKey);
    }
}

// ==========================================
// ⏱️ GLOBAL BACKGROUND SCHEDULER LOOP
// ==========================================
async function runTick() {
    const bots = botManager.getAllBotsSummary();
    const now = Date.now();

    for (const b of bots) {
        if (b.status !== 'running') continue;
        const list = getSchedules(b.id);
        for (const job of list) {
            if (!job.enabled || !job.nextRunAt) continue;
            const dueMs = Date.parse(job.nextRunAt);
            if (!Number.isNaN(dueMs) && now >= dueMs) {
                executeSchedule(b.id, job.id, false).catch(() => {});
            }
        }
    }
}

function startSchedulerLoop() {
    if (loopHandle) return;
    loopHandle = setInterval(() => {
        runTick().catch(() => {});
    }, TICK_INTERVAL_MS);
    if (typeof loopHandle.unref === 'function') loopHandle.unref();
}

function stopSchedulerLoop() {
    if (loopHandle) {
        clearInterval(loopHandle);
        loopHandle = null;
    }
}

module.exports = {
    ALLOWED_TIMEZONES: [...ALLOWED_TIMEZONES],
    computeNextRunAt,
    getSchedules,
    getConnectedGroups,
    createSchedule,
    updateSchedule,
    deleteSchedule,
    executeSchedule,
    startSchedulerLoop,
    stopSchedulerLoop,
    runTick
};
