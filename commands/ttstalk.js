const { http, escapeHtml, getFooter, safeEdit, safeDelete, sendPhotoSmart } = require('../core/cmdHelper');

module.exports = (bot) => {
    bot.onText(/^\/(ttstalk|tiktok)(?:@[a-zA-Z0-9_]+)?(?:\s+(.+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const messageId = msg.message_id;
        const rawUser = match[2] ? match[2].trim() : '';

        if (!rawUser) {
            return bot.sendMessage(
                chatId,
                `🎵 <b>TIKTOK PROFILE LOOKUP</b>\n› <b>Usage:</b> <code>/ttstalk &lt;username&gt;</code>\n› <b>Example:</b> <code>/ttstalk tiktok</code>`,
                { parse_mode: 'HTML', reply_to_message_id: messageId }
            );
        }

        const cleanUsername = rawUser.replace(/^@+/, '').split(/\s+/)[0];
        const waitMsg = await bot.sendMessage(chatId, `🔍 <i>Looking up TikTok @${escapeHtml(cleanUsername)}...</i>`, {
            parse_mode: 'HTML',
            reply_to_message_id: messageId
        });

        try {
            const res = await http.get(
                `https://api.siputzx.my.id/api/stalk/tiktok?username=${encodeURIComponent(cleanUsername)}`,
                { timeout: 60000 }
            );
            const d = res.data?.data;
            if (!res.data?.status || !d?.found || !d?.user) {
                throw new Error('User not found');
            }

            const u = d.user;
            const s = d.stats || {};
            const fmtNum = (n) => Number(n || 0).toLocaleString('en-US');
            const profileUrl = d.url || `https://www.tiktok.com/@${cleanUsername}`;

            const captionText =
                `🎵 <b>TIKTOK PROFILE</b>  ·  <code>@${escapeHtml(d.handle || cleanUsername)}</code>\n\n` +
                `<blockquote>👤 <b>Name:</b> ${escapeHtml(u.nickname || cleanUsername)}${u.verified ? ' ✅' : ''}\n` +
                `🆔 <b>UID:</b> <code>${escapeHtml(u.id || 'N/A')}</code>\n` +
                `👥 <b>Followers:</b> <code>${fmtNum(s.followers)}</code>  ·  <b>Following:</b> <code>${fmtNum(s.following)}</code>\n` +
                `❤️ <b>Likes:</b> <code>${fmtNum(s.likes)}</code>  ·  🎬 <b>Videos:</b> <code>${fmtNum(s.videos)}</code>\n` +
                `🔐 <b>Private:</b> ${u.privateAccount ? '🔒 Yes' : '🔓 No'}` +
                (u.signature ? `\n📝 <b>Bio:</b> <i>${escapeHtml(u.signature.slice(0, 220))}</i>` : '') +
                `</blockquote>\n\n<i>${getFooter(bot)}</i>`;

            const opts = {
                caption: captionText,
                parse_mode: 'HTML',
                reply_to_message_id: messageId,
                reply_markup: { inline_keyboard: [[{ text: '🎵 Open on TikTok ↗', url: profileUrl }]] }
            };

            if (u.avatar) {
                try {
                    await sendPhotoSmart(bot, chatId, u.avatar, opts);
                    safeDelete(bot, chatId, waitMsg.message_id);
                    return;
                } catch {}
            }

            await safeEdit(bot, chatId, waitMsg.message_id, captionText, {
                reply_markup: opts.reply_markup
            });
        } catch {
            safeEdit(bot, chatId, waitMsg.message_id, `❌ <b>Profile Not Found!</b>\n<i>Could not fetch TikTok user <code>@${escapeHtml(cleanUsername)}</code>.</i>`);
        }
    });
};
