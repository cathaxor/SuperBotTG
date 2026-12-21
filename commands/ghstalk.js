const { http, escapeHtml, getFooter, safeEdit, safeDelete, sendPhotoSmart } = require('../core/cmdHelper');

module.exports = (bot) => {
    // ==========================================
    // 💻 GITHUB PROFILE STALKER (/ghstalk, /github)
    // ==========================================
    bot.onText(/^\/(ghstalk|github)(?:@[a-zA-Z0-9_]+)?(?:\s+(.+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const raw = match[2] ? match[2].trim().replace(/^@+/, '').split(/\s+/)[0] : '';
        if (!raw) {
            return bot.sendMessage(
                chatId,
                `💻 <b>GITHUB PROFILE LOOKUP</b>\n› <b>Usage:</b> <code>/ghstalk &lt;username&gt;</code>\n› <b>Example:</b> <code>/ghstalk CATHAXOR</code>`,
                { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
            );
        }

        const user = raw.replace(/[^a-zA-Z0-9-]/g, '');
        if (!user) return bot.sendMessage(chatId, '⚠️ <b>Invalid GitHub username.</b>', { parse_mode: 'HTML', reply_to_message_id: msg.message_id });

        const wait = await bot.sendMessage(chatId, `🔍 <i>Inspecting GitHub profile <code>@${escapeHtml(user)}</code>...</i>`, {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            let d = null;
            try {
                const res = await http.get(`https://api.siputzx.my.id/api/stalk/github?user=${encodeURIComponent(user)}`, { timeout: 20000 });
                if (res.data?.status && res.data?.data?.username) d = res.data.data;
            } catch {}

            if (!d) {
                const gh = await http.get(`https://api.github.com/users/${encodeURIComponent(user)}`, { timeout: 15000 });
                if (gh.data?.login) {
                    d = {
                        username: gh.data.login,
                        nickname: gh.data.name,
                        bio: gh.data.bio,
                        profile_pic: gh.data.avatar_url,
                        url: gh.data.html_url,
                        location: gh.data.location,
                        blog: gh.data.blog,
                        company: gh.data.company,
                        public_repo: gh.data.public_repos,
                        public_gists: gh.data.public_gists,
                        followers: gh.data.followers,
                        following: gh.data.following,
                        created_at: gh.data.created_at
                    };
                }
            }
            if (!d) throw new Error('User not found');

            const joined = d.created_at ? String(d.created_at).slice(0, 10) : 'N/A';
            const caption =
                `💻 <b>GITHUB PROFILE</b>  ·  <code>@${escapeHtml(d.username)}</code>\n\n` +
                `<blockquote>👤 <b>Name:</b> ${escapeHtml(d.nickname || d.username)}\n` +
                (d.bio ? `📝 <b>Bio:</b> <i>${escapeHtml(d.bio)}</i>\n` : '') +
                `📦 <b>Public Repos:</b> <code>${d.public_repo ?? 0}</code>  |  📄 <b>Gists:</b> <code>${d.public_gists ?? 0}</code>\n` +
                `👥 <b>Followers:</b> <code>${d.followers ?? 0}</code>  |  🫂 <b>Following:</b> <code>${d.following ?? 0}</code>\n` +
                (d.location ? `📍 <b>Location:</b> ${escapeHtml(d.location)}\n` : '') +
                (d.company ? `🏢 <b>Company:</b> ${escapeHtml(d.company)}\n` : '') +
                (d.blog ? `🌐 <b>Website:</b> ${escapeHtml(d.blog)}\n` : '') +
                `📅 <b>Joined:</b> <code>${escapeHtml(joined)}</code></blockquote>\n\n` +
                `<i>Siputzx Recon • ${getFooter(bot)}</i>`;

            const kb = { inline_keyboard: [[{ text: '🔗 Open GitHub Profile', url: d.url || `https://github.com/${user}` }]] };
            if (d.profile_pic) {
                try {
                    await sendPhotoSmart(bot, chatId, d.profile_pic, {
                        caption,
                        parse_mode: 'HTML',
                        reply_to_message_id: msg.message_id,
                        reply_markup: kb
                    });
                    return safeDelete(bot, chatId, wait.message_id);
                } catch {}
            }
            await safeEdit(bot, chatId, wait.message_id, caption, { reply_markup: kb });
        } catch {
            safeEdit(bot, chatId, wait.message_id, `❌ <b>GitHub user not found:</b> <code>@${escapeHtml(user)}</code>`);
        }
    });

    // ==========================================
    // 🌐 SUBDOMAIN RECON SCANNER (/subdomains, /subscan)
    // ==========================================
    bot.onText(/^\/(subdomains|subscan)(?:@[a-zA-Z0-9_]+)?(?:\s+(.+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const raw = match[2] ? match[2].trim().split(/\s+/)[0] : '';
        if (!raw) {
            return bot.sendMessage(
                chatId,
                `🌐 <b>SUBDOMAIN RECON SCANNER</b>\n› <b>Usage:</b> <code>/subdomains &lt;domain&gt;</code>\n› <b>Example:</b> <code>/subdomains cathaxor.com</code>`,
                { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
            );
        }

        const domain = raw.replace(/^https?:\/\//i, '').split('/')[0].toLowerCase().replace(/[^a-z0-9.-]/g, '');
        if (!domain || !domain.includes('.')) {
            return bot.sendMessage(chatId, '⚠️ <b>Invalid domain name.</b> Example: <code>/subdomains cathaxor.com</code>', {
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            });
        }

        const wait = await bot.sendMessage(chatId, `🌐 <i>Scanning certificate logs &amp; subdomains for <code>${escapeHtml(domain)}</code> (up to 30s)...</i>`, {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            const res = await http.get(`https://api.siputzx.my.id/api/tools/subdomains?domain=${encodeURIComponent(domain)}`, { timeout: 45000 });
            const rawList = Array.isArray(res.data?.data) ? res.data.data : [];
            const unique = new Set();
            for (const entry of rawList) {
                for (const line of String(entry || '').split(/\r?\n/)) {
                    const clean = line.trim().toLowerCase();
                    if (clean && clean.includes('.')) unique.add(clean);
                }
            }
            const sorted = [...unique].sort();
            if (!sorted.length) {
                return safeEdit(bot, chatId, wait.message_id, `ℹ️ No public subdomains found for <code>${escapeHtml(domain)}</code>.`);
            }

            const shown = sorted.slice(0, 40);
            const more = sorted.length > 40 ? `\n<i>...and ${sorted.length - 40} more subdomains</i>` : '';
            const out =
                `🌐 <b>SUBDOMAIN SCAN — ${escapeHtml(domain.toUpperCase())}</b>\n` +
                `Found <b>${sorted.length}</b> unique host(s):\n\n` +
                `<blockquote>${shown.map(s => `• <code>${escapeHtml(s)}</code>`).join('\n')}${more}</blockquote>\n\n` +
                `<i>Siputzx Recon • ${getFooter(bot)}</i>`;

            await safeEdit(bot, chatId, wait.message_id, out);
        } catch {
            safeEdit(bot, chatId, wait.message_id, `❌ <b>Subdomain scan timed out or failed</b> for <code>${escapeHtml(domain)}</code>.`);
        }
    });
};
