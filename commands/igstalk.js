const { http, escapeHtml, getFooter, safeEdit, safeDelete, sendPhotoSmart } = require('../core/cmdHelper');

const decodeHtmlEntities = (str = '') =>
    String(str)
        .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
            try { return String.fromCodePoint(parseInt(hex, 16)); } catch { return ''; }
        })
        .replace(/&#(\d+);/g, (_, dec) => {
            try { return String.fromCodePoint(parseInt(dec, 10)); } catch { return ''; }
        })
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#039;|&apos;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>');

module.exports = (bot) => {
    bot.onText(/^\/(igstalk|ig|instagram)(?:@[a-zA-Z0-9_]+)?(?:\s+(.+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const messageId = msg.message_id;
        const rawUser = match[2] ? match[2].trim() : '';

        if (!rawUser) {
            return bot.sendMessage(
                chatId,
                `📸 <b>INSTAGRAM PROFILE LOOKUP</b>\n› <b>Usage:</b> <code>/igstalk &lt;username&gt;</code>\n› <b>Example:</b> <code>/igstalk abdullah_trzz</code>`,
                { parse_mode: 'HTML', reply_to_message_id: messageId }
            );
        }

        const cleanUsername = rawUser.replace(/^@+/, '').split(/\s+/)[0].replace(/[^a-zA-Z0-9._]/g, '');
        if (!cleanUsername) {
            return bot.sendMessage(chatId, '⚠️ <b>Invalid Instagram username.</b>', { parse_mode: 'HTML', reply_to_message_id: messageId });
        }

        const waitMsg = await bot.sendMessage(chatId, `🔍 <i>Fetching Instagram profile @${escapeHtml(cleanUsername)}...</i>`, {
            parse_mode: 'HTML',
            reply_to_message_id: messageId
        });

        try {
            const profileUrl = `https://www.instagram.com/${encodeURIComponent(cleanUsername)}/`;
            const res = await http.get(profileUrl, {
                timeout: 30000,
                headers: {
                    'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
                    'Accept-Language': 'en-US,en;q=0.9'
                }
            });
            const html = String(res.data || '');
            const pickMeta = (prop) => {
                const m = html.match(new RegExp(`<meta[^>]+property=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i')) ||
                          html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+property=["']${prop}["']`, 'i'));
                return m ? decodeHtmlEntities(m[1]) : '';
            };

            const ogTitle = pickMeta('og:title');
            const ogDesc = pickMeta('og:description');
            const ogImage = pickMeta('og:image');

            if (!ogDesc || !/Followers/i.test(ogDesc)) {
                throw new Error('Profile not found or restricted');
            }

            // Parse "684M Followers, 189 Following, 8,686 Posts - ..."
            const statsMatch = ogDesc.match(/([\d.,]+[KMB]?)\s+Followers,\s+([\d.,]+[KMB]?)\s+Following,\s+([\d.,]+[KMB]?)\s+Posts/i);
            const followers = statsMatch ? statsMatch[1] : 'N/A';
            const following = statsMatch ? statsMatch[2] : 'N/A';
            const posts = statsMatch ? statsMatch[3] : 'N/A';

            // Extract display name from "Display Name (@username) • Instagram photos and videos"
            let displayName = cleanUsername;
            const nameMatch = ogTitle.match(/^(.+?)\s*\(@/i);
            if (nameMatch && nameMatch[1].trim()) displayName = nameMatch[1].trim();

            const captionText =
                `📸 <b>INSTAGRAM PROFILE</b>  ·  <code>@${escapeHtml(cleanUsername)}</code>\n\n` +
                `<blockquote>👤 <b>Name:</b> ${escapeHtml(displayName)}\n` +
                `👥 <b>Followers:</b> <code>${escapeHtml(followers)}</code>\n` +
                `🫂 <b>Following:</b> <code>${escapeHtml(following)}</code>\n` +
                `📊 <b>Posts:</b> <code>${escapeHtml(posts)}</code></blockquote>\n\n` +
                `<i>${getFooter(bot)}</i>`;

            const opts = {
                caption: captionText,
                parse_mode: 'HTML',
                reply_to_message_id: messageId,
                reply_markup: { inline_keyboard: [[{ text: '📸 Open on Instagram ↗', url: profileUrl }]] }
            };

            if (ogImage && /^https?:\/\//i.test(ogImage)) {
                try {
                    await sendPhotoSmart(bot, chatId, ogImage, opts);
                    safeDelete(bot, chatId, waitMsg.message_id);
                    return;
                } catch {}
            }

            await safeEdit(bot, chatId, waitMsg.message_id, captionText, { reply_markup: opts.reply_markup });
        } catch {
            safeEdit(bot, chatId, waitMsg.message_id, `❌ <b>Profile Not Found!</b>\n<i>Instagram user <code>@${escapeHtml(cleanUsername)}</code> does not exist or is temporarily rate-limited.</i>`);
        }
    });
};
