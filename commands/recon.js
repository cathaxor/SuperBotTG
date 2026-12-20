const { http, escapeHtml, getFooter, safeEdit } = require('../core/cmdHelper');

module.exports = (bot) => {
    bot.onText(/^\/site(?:\s+(\S+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const raw = match[1] ? match[1].trim().toLowerCase() : '';

        if (!raw) {
            return bot.sendMessage(chatId, '🕵️ <b>WEBSITE RECON SCANNER</b>\n› <b>Usage:</b> <code>/site example.com</code>', {
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            });
        }

        const domain = raw.replace(/^https?:\/\//, '').split('/')[0];
        const requestUrl = raw.startsWith('http') ? raw : `https://${domain}`;

        const loading = await bot.sendMessage(chatId, `🔍 <b>Scanning Target:</b> <code>${escapeHtml(domain)}</code>\n<i>Please wait...</i>`, {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            const startTime = Date.now();
            const ipRes = await http.get(`http://ip-api.com/json/${encodeURIComponent(domain)}?fields=status,message,country,countryCode,city,timezone,isp,query`, { timeout: 60000 });
            const geo = ipRes.data;

            if (!geo || geo.status === 'fail') {
                return safeEdit(bot, chatId, loading.message_id, `❌ <b>Target Not Found:</b> Could not resolve <code>${escapeHtml(domain)}</code>.`);
            }

            let headers = {};
            let statusCode = 'N/A';
            try {
                const headRes = await http.head(requestUrl, { timeout: 25000, validateStatus: () => true });
                headers = headRes.headers || {};
                statusCode = headRes.status;
            } catch {
                statusCode = 'Timeout/Blocked';
            }

            const latency = Date.now() - startTime;
            const report =
                `🕵️ <b>WEBSITE RECONNAISSANCE</b>\n` +
                `━━━━━━━━━━━━━━━━━━\n` +
                `🔗 <b>Target:</b> <code>${escapeHtml(domain)}</code>\n` +
                `⏱️ <b>Latency:</b> <code>${latency}ms</code> | 📡 <b>HTTP:</b> <code>${statusCode}</code>\n\n` +
                `🌍 <b>GEO-LOCATION</b>\n` +
                `├ <b>IP:</b> <code>${escapeHtml(geo.query)}</code>\n` +
                `├ <b>Location:</b> ${escapeHtml(geo.city)}, ${escapeHtml(geo.country)} (${escapeHtml(geo.countryCode)})\n` +
                `├ <b>ISP:</b> ${escapeHtml(geo.isp)}\n` +
                `└ <b>Timezone:</b> <code>${escapeHtml(geo.timezone)}</code>\n\n` +
                `⚙️ <b>SERVER &amp; SECURITY HEADERS</b>\n` +
                `├ <b>Server:</b> <code>${escapeHtml(headers.server || 'Hidden')}</code>\n` +
                `├ <b>HSTS:</b> ${headers['strict-transport-security'] ? '✅ Yes' : '❌ No'}\n` +
                `├ <b>X-Frame-Options:</b> ${headers['x-frame-options'] ? '✅ Yes' : '❌ No'}\n` +
                `└ <b>CSP:</b> ${headers['content-security-policy'] ? '✅ Yes' : '❌ No'}\n\n` +
                `<i>${getFooter(bot)}</i>`;

            safeEdit(bot, chatId, loading.message_id, report);
        } catch {
            safeEdit(bot, chatId, loading.message_id, '❌ <b>Scan Failed.</b> An internal error occurred.');
        }
    });
};
