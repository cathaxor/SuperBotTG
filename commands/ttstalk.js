const { http, BROWSER_UA, escapeHtml, getFooter, safeEdit, safeDelete, sendPhotoSmart } = require('../core/cmdHelper');

async function fetchTikTokProfile(username) {
    const clean = String(username || '').replace(/^@+/, '').replace(/[^a-zA-Z0-9._]/g, '');
    if (!clean) throw new Error('Invalid username');

    const profileUrl = `https://www.tiktok.com/@${encodeURIComponent(clean)}`;

    // 1. Primary: Direct TikTok Web Rehydration JSON (~500ms, zero third-party API dependency)
    try {
        const res = await http.get(profileUrl, {
            timeout: 20000,
            headers: {
                'User-Agent': BROWSER_UA,
                'Accept-Language': 'en-US,en;q=0.9',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
            }
        });
        const html = String(res.data || '');
        const match = html.match(/<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/);
        if (match) {
            const parsed = JSON.parse(match[1]);
            const detail = parsed?.__DEFAULT_SCOPE__?.['webapp.user-detail'];
            const info = detail?.userInfo;
            if (info?.user?.id) {
                const u = info.user;
                const s = info.stats || {};
                return {
                    handle: u.uniqueId || clean,
                    url: profileUrl,
                    user: {
                        id: u.id,
                        nickname: u.nickname || clean,
                        verified: Boolean(u.verified),
                        privateAccount: Boolean(u.privateAccount),
                        signature: u.signature || '',
                        avatar: u.avatarLarger || u.avatarMedium || u.avatarThumb || ''
                    },
                    stats: {
                        followers: Number(s.followerCount || 0),
                        following: Number(s.followingCount || 0),
                        likes: Number(s.heartCount ?? s.heart ?? 0),
                        videos: Number(s.videoCount || 0)
                    }
                };
            }
        }
    } catch {}

    throw new Error('User not found');
}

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

        const cleanUsername = rawUser.replace(/^@+/, '').split(/\s+/)[0].replace(/[^a-zA-Z0-9._]/g, '');
        if (!cleanUsername) {
            return bot.sendMessage(chatId, '⚠️ <b>Invalid TikTok username.</b>', { parse_mode: 'HTML', reply_to_message_id: messageId });
        }

        const waitMsg = await bot.sendMessage(chatId, `🔍 <i>Looking up TikTok @${escapeHtml(cleanUsername)}...</i>`, {
            parse_mode: 'HTML',
            reply_to_message_id: messageId
        });

        try {
            const d = await fetchTikTokProfile(cleanUsername);
            const u = d.user;
            const s = d.stats;
            const fmtNum = (n) => Number(n || 0).toLocaleString('en-US');

            const captionText =
                `🎵 <b>TIKTOK PROFILE</b>  ·  <code>@${escapeHtml(d.handle)}</code>\n\n` +
                `<blockquote>👤 <b>Name:</b> ${escapeHtml(u.nickname)}${u.verified ? ' ✅' : ''}\n` +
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
                reply_markup: { inline_keyboard: [[{ text: '🎵 Open on TikTok ↗', url: d.url }]] }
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

module.exports.fetchTikTokProfile = fetchTikTokProfile;
