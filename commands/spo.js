const fs = require('fs');
const {
    http,
    TIMEOUTS,
    escapeHtml,
    getFooter,
    formatSize,
    safeEdit,
    safeDelete
} = require('../core/cmdHelper');
const { downloadYouTubeAudio } = require('../core/ytEngine');

async function fetchSpotifyMetadata(spotifyUrl) {
    let title = '';
    let artist = '';

    // 1. Official Spotify oEmbed (always online, zero API key)
    try {
        const oe = await http.get(`https://open.spotify.com/oembed?url=${encodeURIComponent(spotifyUrl)}`, {
            timeout: TIMEOUTS.API
        });
        if (oe.data?.title) title = String(oe.data.title).trim();
    } catch {}

    // 2. Scrape og:title / og:description for exact artist name
    try {
        const page = await http.get(spotifyUrl, { timeout: TIMEOUTS.API });
        const html = String(page.data || '');
        const ogTitle = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
        const ogDesc = html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i);
        if (!title && ogTitle?.[1]) title = ogTitle[1].trim();
        if (ogDesc?.[1]) {
            // Typical format: "Rick Astley · Song · 1987" or "Listen to X on Spotify. Artist · Song · 2024."
            const cleaned = ogDesc[1].replace(/^Listen to .*? on Spotify\.\s*/i, '');
            artist = cleaned.split('·')[0].trim();
        }
    } catch {}

    if (!title) throw new Error('Could not read Spotify track metadata.');
    return { title, artist: artist || 'Spotify Artist' };
}

async function searchYouTubeTrack(query) {
    // 1. Primary: Piped YouTube Music search
    try {
        const r = await http.get(
            `https://api.piped.private.coffee/search?q=${encodeURIComponent(query)}&filter=music_songs`,
            { timeout: TIMEOUTS.API }
        );
        const first = (r.data?.items || []).find(i => i?.url && i.url.includes('/watch?v='));
        if (first?.url) return `https://www.youtube.com${first.url}`;
    } catch {}

    // 2. Fallback: Direct YouTube search HTML scrape for first videoId
    const htmlRes = await http.get(
        `https://www.youtube.com/results?search_query=${encodeURIComponent(query + ' official audio')}`,
        { timeout: TIMEOUTS.API }
    );
    const idMatch = String(htmlRes.data || '').match(/"videoId":"([a-zA-Z0-9_-]{11})"/);
    if (idMatch?.[1]) return `https://www.youtube.com/watch?v=${idMatch[1]}`;

    throw new Error('Matching audio track not found.');
}

module.exports = (bot) => {
    bot.onText(/^\/spo(?:\s+(\S+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const url = match[1];

        if (!url || !/open\.spotify\.com\/track\//i.test(url)) {
            return bot.sendMessage(
                chatId,
                `🎧 <b>SPOTIFY TRACK DOWNLOADER</b>\n› <b>Usage:</b> <code>/spo &lt;spotify_track_url&gt;</code>\n💡 <i>Example:</i> <code>/spo https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT</code>`,
                { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
            );
        }

        const loading = await bot.sendMessage(chatId, '🎵 <i>Fetching Spotify track info...</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        let filePath = null;

        try {
            const meta = await fetchSpotifyMetadata(url);
            await safeEdit(
                bot,
                chatId,
                loading.message_id,
                `🎧 <b>Downloading:</b> ${escapeHtml(meta.title)}\n👤 <i>${escapeHtml(meta.artist)}</i>`
            );

            const ytUrl = await searchYouTubeTrack(`${meta.artist} ${meta.title}`);
            const audio = await downloadYouTubeAudio(ytUrl);
            filePath = audio.filePath;

            await safeEdit(bot, chatId, loading.message_id, `📤 <b>Uploading Track (${formatSize(audio.size)})...</b>`);

            const safeFile = `${meta.artist} - ${meta.title}`.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 54) || 'spotify_track';

            await bot.sendAudio(
                chatId,
                filePath,
                {
                    title: meta.title.slice(0, 64),
                    performer: meta.artist.slice(0, 64),
                    duration: audio.duration || undefined,
                    caption:
                        `🎵 <b>${escapeHtml(meta.title)}</b>\n` +
                        `👤 ${escapeHtml(meta.artist)}\n` +
                        `📦 <code>${formatSize(audio.size)}</code>\n\n` +
                        `<i>${getFooter(bot)}</i>`,
                    parse_mode: 'HTML',
                    reply_to_message_id: msg.message_id
                },
                { filename: `${safeFile}.${audio.ext || 'm4a'}`, contentType: 'audio/mp4' }
            );

            safeDelete(bot, chatId, loading.message_id);
        } catch (err) {
            const reason = err.message === 'FILE_TOO_LARGE'
                ? 'Audio exceeds Telegram 50MB Bot limit.'
                : (err.message || 'Check the Spotify track link and try again.');
            safeEdit(bot, chatId, loading.message_id, `❌ <b>Spotify Download Failed</b>\n<i>${escapeHtml(reason)}</i>`);
        } finally {
            if (filePath && fs.existsSync(filePath)) {
                try { fs.unlinkSync(filePath); } catch {}
            }
        }
    });
};
