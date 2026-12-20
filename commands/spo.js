const { http, escapeHtml, getFooter, safeEdit, safeDelete, sendAudioSmart } = require('../core/cmdHelper');

module.exports = (bot) => {
    bot.onText(/^\/spo(?:\s+(\S+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const url = match[1];

        if (!url || !/^https?:\/\//i.test(url)) {
            return bot.sendMessage(
                chatId,
                `🎧 <b>SPOTIFY TRACK DOWNLOADER</b>\n› <b>Usage:</b> <code>/spo &lt;spotify_track_url&gt;</code>`,
                { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
            );
        }

        const loading = await bot.sendMessage(chatId, '🎵 <i>Downloading Spotify Track...</i>', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            const res = await http.get(`https://spoti-dlx.vercel.app/api/spotmate?url=${encodeURIComponent(url)}`);
            const data = res.data;
            if (data?.status !== 'success' || !data.download_link) throw new Error('Spotify API failed');

            const title = escapeHtml(data.title || 'Spotify Track');
            const artist = escapeHtml(data.artist || 'Unknown');
            const album = escapeHtml(data.album || 'Single');

            await sendAudioSmart(bot, chatId, data.download_link, {
                title: data.title || undefined,
                performer: data.artist || undefined,
                caption: `🎵 <b>${title}</b>\n👤 ${artist}\n💿 ${album}\n\n<i>${getFooter(bot)}</i>`,
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            });
            safeDelete(bot, chatId, loading.message_id);
        } catch {
            safeEdit(bot, chatId, loading.message_id, '❌ <b>Spotify Download Failed</b>\n<i>Check the Spotify track link and try again.</i>');
        }
    });
};
