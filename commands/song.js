const fs = require('fs');
const { http, escapeHtml, getFooter, safeEdit, safeDelete, truncate } = require('../core/cmdHelper');
const { downloadYouTubeAudio } = require('../core/ytEngine');

// ==========================================
// 🎵 NAME-TO-SONG DOWNLOADER + LYRICS ENGINE
// Live-Verified Providers:
//  - Search: Piped YT Music -> Piped Videos -> Direct YouTube HTML
//  - Audio:  @distube/ytdl-core v5 (core/ytEngine.js)
//  - Lyrics: LRCLIB API (508ms) -> lyrics.ovh (1450ms)
// ==========================================
const CACHE_TTL_MS = 15 * 60 * 1000;

const formatDur = (sec) => {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    if (!s) return '0:00';
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    return `${m}:${String(r).padStart(2, '0')}`;
};

const formatMb = (bytes) => `${((Number(bytes) || 0) / (1024 * 1024)).toFixed(2)} MB`;

async function searchSongs(query) {
    const clean = String(query || '').trim();
    if (!clean) return [];

    // 1. Primary: Piped YT Music (official audio tracks)
    for (const filter of ['music_songs', 'videos']) {
        try {
            const res = await http.get(
                `https://api.piped.private.coffee/search?q=${encodeURIComponent(clean)}&filter=${filter}`,
                { timeout: 15000 }
            );
            const items = Array.isArray(res.data?.items) ? res.data.items : [];
            const tracks = items
                .filter(it => it && it.url && /watch\?v=([a-zA-Z0-9_-]{11})/.test(it.url) && (!it.duration || it.duration <= 900))
                .slice(0, 5)
                .map(it => {
                    const idMatch = it.url.match(/v=([a-zA-Z0-9_-]{11})/);
                    return {
                        videoId: idMatch[1],
                        title: String(it.title || 'Unknown Title').trim(),
                        artist: String(it.uploaderName || 'YouTube Music').replace(/\s*-\s*Topic$/i, '').trim(),
                        duration: Number(it.duration || 0),
                        thumbnail: it.thumbnail || ''
                    };
                });
            if (tracks.length > 0) return tracks;
        } catch {}
    }

    // 2. Fallback: Direct YouTube HTML ytInitialData parser
    try {
        const res = await http.get(
            `https://www.youtube.com/results?search_query=${encodeURIComponent(clean + ' audio')}`,
            {
                timeout: 15000,
                headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36' }
            }
        );
        const html = String(res.data || '');
        const initMatch = html.match(/var ytInitialData\s*=\s*(\{[\s\S]+?\});<\/script>/);
        if (initMatch) {
            const parsed = JSON.parse(initMatch[1]);
            const sections = parsed?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
            const results = [];
            for (const sec of sections) {
                const items = sec?.itemSectionRenderer?.contents || [];
                for (const item of items) {
                    const v = item?.videoRenderer;
                    if (!v?.videoId) continue;
                    const title = v.title?.runs?.[0]?.text || 'Unknown Title';
                    const artist = v.ownerText?.runs?.[0]?.text || 'YouTube';
                    const durTxt = v.lengthText?.simpleText || '';
                    let duration = 0;
                    const dp = durTxt.split(':').map(Number);
                    if (dp.length === 2) duration = dp[0] * 60 + dp[1];
                    else if (dp.length === 3) duration = dp[0] * 3600 + dp[1] * 60 + dp[2];
                    if (duration > 900) continue;
                    results.push({ videoId: v.videoId, title, artist, duration, thumbnail: '' });
                    if (results.length >= 5) return results;
                }
            }
            if (results.length > 0) return results;
        }
    } catch {}

    return [];
}

async function fetchLyrics(query) {
    const clean = String(query || '').trim();
    if (!clean) return null;

    // 1. Primary: LRCLIB (fast 500ms, global + Hindi/Bangla/English catalog)
    try {
        const res = await http.get(`https://lrclib.net/api/search?q=${encodeURIComponent(clean)}`, { timeout: 15000 });
        if (Array.isArray(res.data) && res.data.length > 0) {
            const hit = res.data.find(x => x.plainLyrics && x.plainLyrics.trim().length > 20) || res.data[0];
            let lyrics = hit?.plainLyrics || '';
            if (!lyrics && hit?.syncedLyrics) {
                lyrics = hit.syncedLyrics.replace(/\[\d{2}:\d{2}\.\d{2,3}\]\s*/g, '').trim();
            }
            if (lyrics && lyrics.trim().length > 10) {
                return {
                    title: hit.trackName || clean,
                    artist: hit.artistName || 'Unknown Artist',
                    album: hit.albumName || '',
                    lyrics: lyrics.trim(),
                    source: 'LRCLIB'
                };
            }
        }
    } catch {}

    // 2. Fallback: lyrics.ovh (if query contains "Artist - Title" or 2+ words)
    try {
        const parts = clean.includes(' - ') ? clean.split(' - ') : clean.includes('-') ? clean.split('-') : null;
        if (parts && parts.length >= 2) {
            const artist = parts[0].trim();
            const title = parts.slice(1).join(' ').trim();
            const res = await http.get(
                `https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`,
                { timeout: 15000 }
            );
            if (res.data?.lyrics && res.data.lyrics.trim().length > 15) {
                return { title, artist, album: '', lyrics: res.data.lyrics.trim(), source: 'Lyrics.ovh' };
            }
        }
    } catch {}

    return null;
}

module.exports = (bot) => {
    // Short-lived in-memory cache mapping token -> { tracks, query, createdAt }
    const searchCache = new Map();
    const pruneCache = () => {
        const now = Date.now();
        for (const [k, v] of searchCache.entries()) {
            if (now - v.createdAt > CACHE_TTL_MS) searchCache.delete(k);
        }
    };

    const deliverTrackAudio = async (chatId, track, statusMsgId = null, replyToMsgId = null) => {
        const ytUrl = `https://www.youtube.com/watch?v=${track.videoId}`;
        const label = `${track.title} — ${track.artist}`;
        let waitId = statusMsgId;

        if (waitId) {
            await safeEdit(bot, chatId, waitId, `⏳ <b>Downloading Audio...</b>\n<blockquote>🎵 <b>${escapeHtml(track.title)}</b>\n🎤 <i>${escapeHtml(track.artist)}</i></blockquote>`);
        } else {
            const m = await bot.sendMessage(
                chatId,
                `⏳ <b>Downloading Audio...</b>\n<blockquote>🎵 <b>${escapeHtml(track.title)}</b>\n🎤 <i>${escapeHtml(track.artist)}</i></blockquote>`,
                { parse_mode: 'HTML', reply_to_message_id: replyToMsgId || undefined }
            );
            waitId = m?.message_id;
        }

        let filePath = null;
        try {
            bot.sendChatAction(chatId, 'upload_audio').catch(() => {});
            const dl = await downloadYouTubeAudio(ytUrl);
            filePath = dl.filePath;

            const lyrKey = 'l' + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5);
            searchCache.set(lyrKey, { query: `${track.artist} ${track.title}`.slice(0, 90), createdAt: Date.now() });

            const caption =
                `🎵 <b>${escapeHtml(track.title || dl.title)}</b>\n` +
                `<blockquote>🎤 <b>Artist:</b> ${escapeHtml(track.artist || dl.author)}\n` +
                `⏱️ <b>Duration:</b> <code>${formatDur(track.duration || dl.duration)}</code>  ·  📦 <code>${formatMb(dl.size)}</code>\n` +
                `🎧 <b>Bitrate:</b> <code>${dl.bitrate || 128} kbps</code></blockquote>\n` +
                `<i>${getFooter(bot)}</i>`;

            const safeFile = `${(track.title || 'song').replace(/[^a-zA-Z0-9 _-]/g, '').slice(0, 48).trim() || 'song'}.${dl.ext || 'm4a'}`;

            await bot.sendAudio(
                chatId,
                fs.createReadStream(filePath),
                {
                    caption,
                    parse_mode: 'HTML',
                    title: track.title || dl.title,
                    performer: track.artist || dl.author,
                    duration: track.duration || dl.duration || undefined,
                    reply_to_message_id: replyToMsgId || undefined,
                    reply_markup: {
                        inline_keyboard: [[
                            { text: '📜 Get Lyrics', callback_data: `sng_lyr_${lyrKey}` },
                            { text: '▶️ YouTube', url: ytUrl }
                        ]]
                    }
                },
                { filename: safeFile, contentType: 'audio/mp4' }
            );

            if (waitId) safeDelete(bot, chatId, waitId);
        } catch (err) {
            const msgErr = err?.message === 'FILE_TOO_LARGE'
                ? '⚠️ <b>Track exceeds Telegram 49MB limit!</b> Try a shorter version.'
                : `❌ <b>Download Failed</b> for <i>${escapeHtml(label)}</i>.\n<i>Try another result from the search list.</i>`;
            if (waitId) safeEdit(bot, chatId, waitId, msgErr);
            else bot.sendMessage(chatId, msgErr, { parse_mode: 'HTML' }).catch(() => {});
        } finally {
            if (filePath) {
                try { if (fs.existsSync(filePath)) fs.unlinkSync(filePath); } catch {}
            }
        }
    };

    const sendLyricsResult = async (chatId, query, statusMsgId = null, replyToMsgId = null) => {
        let waitId = statusMsgId;
        if (!waitId) {
            const m = await bot.sendMessage(
                chatId,
                `📜 <i>Searching lyrics for "${escapeHtml(query)}"...</i>`,
                { parse_mode: 'HTML', reply_to_message_id: replyToMsgId || undefined }
            );
            waitId = m?.message_id;
        } else {
            await safeEdit(bot, chatId, waitId, `📜 <i>Searching lyrics for "${escapeHtml(query)}"...</i>`);
        }

        const data = await fetchLyrics(query);
        if (!data) {
            return safeEdit(
                bot,
                chatId,
                waitId,
                `❌ <b>Lyrics Not Found</b> for <code>${escapeHtml(query)}</code>.\n<i>Tip: Include both artist and song title (e.g. <code>/lyrics Alan Walker Faded</code>).</i>`
            );
        }

        const dlKey = 'd' + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5);
        searchCache.set(dlKey, { query: `${data.artist} ${data.title}`.slice(0, 90), createdAt: Date.now() });

        const text =
            `📜 <b>${escapeHtml(data.title)}</b>\n` +
            `🎤 <i>${escapeHtml(data.artist)}${data.album ? ` · ${escapeHtml(data.album)}` : ''}</i>\n\n` +
            `<blockquote>${escapeHtml(truncate(data.lyrics, 3300))}</blockquote>\n\n` +
            `<i>Source: ${data.source} • ${getFooter(bot)}</i>`;

        await safeEdit(bot, chatId, waitId, text, {
            reply_markup: {
                inline_keyboard: [[
                    { text: '🎵 Download This Song', callback_data: `sng_find_${dlKey}` }
                ]]
            }
        });
    };

    // ==========================================
    // 🎵 COMMAND: /song <name>, /music <name>
    // ==========================================
    bot.onText(/^\/(song|music)(?:@[a-zA-Z0-9_]+)?(?:\s+([\s\S]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const query = match[2] ? match[2].trim() : '';

        if (!query) {
            return bot.sendMessage(
                chatId,
                `🎵 <b>SMART SONG DOWNLOADER</b>\n\n` +
                `<blockquote>Search any song by name — no URL needed!\n\n` +
                `<b>Usage:</b> <code>/song &lt;song or artist name&gt;</code>\n` +
                `<b>Examples:</b>\n` +
                `• <code>/song Alan Walker Faded</code>\n` +
                `• <code>/song Kesariya Arijit Singh</code>\n` +
                `• <code>/lyrics Faded</code></blockquote>`,
                { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
            );
        }

        const waitMsg = await bot.sendMessage(
            chatId,
            `🔎 <i>Searching music for "<b>${escapeHtml(query.slice(0, 60))}</b>"...</i>`,
            { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
        );

        const tracks = await searchSongs(query);
        if (!tracks.length) {
            return safeEdit(
                bot,
                chatId,
                waitMsg.message_id,
                `❌ <b>No songs found</b> for <code>${escapeHtml(query)}</code>.\n<i>Try spelling the song or artist name clearly.</i>`
            );
        }

        pruneCache();
        const sid = 's' + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5);
        searchCache.set(sid, { tracks, query, createdAt: Date.now() });

        const listLines = tracks.map((t, i) =>
            `<b>${i + 1}.</b> ${escapeHtml(truncate(t.title, 48))}\n   🎤 <i>${escapeHtml(truncate(t.artist, 32))}</i> · ⏱️ <code>${formatDur(t.duration)}</code>`
        ).join('\n');

        const text =
            `🎵 <b>MUSIC RESULTS</b>  ·  <code>${escapeHtml(truncate(query, 30))}</code>\n` +
            `<i>Tap any track below to download HD audio instantly:</i>\n\n` +
            `<blockquote>${listLines}</blockquote>\n\n` +
            `<i>${getFooter(bot)}</i>`;

        const kb = tracks.map((t, i) => [{
            text: `🎵 ${i + 1}. ${t.title.slice(0, 32)}${t.title.length > 32 ? '..' : ''} (${formatDur(t.duration)})`,
            callback_data: `sng_dl_${sid}_${i}`
        }]);
        kb.push([
            { text: '📜 Get Lyrics', callback_data: `sng_lyr_${sid}` },
            { text: '✖️ Close', callback_data: 'sng_close' }
        ]);

        await safeEdit(bot, chatId, waitMsg.message_id, text, { reply_markup: { inline_keyboard: kb } });
    });

    // ==========================================
    // 📜 COMMAND: /lyrics <song name>
    // ==========================================
    bot.onText(/^\/lyrics(?:@[a-zA-Z0-9_]+)?(?:\s+([\s\S]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const query = match[1] ? match[1].trim() : '';

        if (!query) {
            return bot.sendMessage(
                chatId,
                `📜 <b>SONG LYRICS FINDER</b>\n› <b>Usage:</b> <code>/lyrics &lt;song name&gt;</code>\n› <b>Example:</b> <code>/lyrics Alan Walker Faded</code>`,
                { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
            );
        }

        await sendLyricsResult(chatId, query, null, msg.message_id);
    });

    // ==========================================
    // 🔘 INLINE BUTTON CALLBACKS
    // ==========================================
    bot.on('callback_query', async (query) => {
        const data = query.data || '';
        if (!data.startsWith('sng_') || !query.message) return;

        const chatId = query.message.chat.id;
        const msgId = query.message.message_id;

        if (data === 'sng_close') {
            await bot.answerCallbackQuery(query.id, { text: 'Closed' }).catch(() => {});
            return safeDelete(bot, chatId, msgId);
        }

        if (data.startsWith('sng_dl_')) {
            const parts = data.replace('sng_dl_', '').split('_');
            const sid = parts[0];
            const idx = parseInt(parts[1], 10);
            const entry = searchCache.get(sid);
            const track = entry?.tracks?.[idx];
            if (!track) {
                return bot.answerCallbackQuery(query.id, { text: 'Search expired — run /song again!', show_alert: true }).catch(() => {});
            }
            await bot.answerCallbackQuery(query.id, { text: `🎵 Downloading #${idx + 1}...` }).catch(() => {});
            return deliverTrackAudio(chatId, track, msgId);
        }

        if (data.startsWith('sng_lyr_')) {
            const key = data.replace('sng_lyr_', '');
            const entry = searchCache.get(key);
            if (!entry?.query) {
                return bot.answerCallbackQuery(query.id, { text: 'Expired — type /lyrics <song name>', show_alert: true }).catch(() => {});
            }
            await bot.answerCallbackQuery(query.id, { text: '📜 Fetching lyrics...' }).catch(() => {});
            return sendLyricsResult(chatId, entry.query, null, msgId);
        }

        if (data.startsWith('sng_find_')) {
            const key = data.replace('sng_find_', '');
            const entry = searchCache.get(key);
            if (!entry?.query) {
                return bot.answerCallbackQuery(query.id, { text: 'Expired — run /song <name>', show_alert: true }).catch(() => {});
            }
            await bot.answerCallbackQuery(query.id, { text: '🎵 Finding audio...' }).catch(() => {});
            const tracks = await searchSongs(entry.query);
            if (!tracks.length) {
                return bot.sendMessage(chatId, `❌ Could not find audio for <code>${escapeHtml(entry.query)}</code>.`, { parse_mode: 'HTML' });
            }
            return deliverTrackAudio(chatId, tracks[0], null, msgId);
        }
    });
};
