const { http, escapeHtml, getFooter, safeEdit, safeDelete, sendPhotoSmart } = require('../core/cmdHelper');

module.exports = (bot) => {
    bot.onText(/^\/country(?:@[a-zA-Z0-9_]+)?(?:\s+(.+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const name = match[1] ? match[1].trim() : '';

        if (!name) {
            return bot.sendMessage(
                chatId,
                `🌍 <b>WORLD COUNTRY INFO</b>\n› <b>Usage:</b> <code>/country &lt;country name&gt;</code>\n› <b>Example:</b> <code>/country Bangladesh</code>`,
                { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
            );
        }

        const wait = await bot.sendMessage(chatId, `🌍 <i>Fetching country info for <code>${escapeHtml(name)}</code>...</i>`, {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });

        try {
            const res = await http.get(`https://api.siputzx.my.id/api/tools/countryInfo?name=${encodeURIComponent(name)}`, { timeout: 20000 });
            const d = res.data?.data;
            if (!d || !d.name) throw new Error('Not found');

            const cont = d.continent ? `${d.continent.emoji || '🌐'} ${d.continent.name || ''}` : 'N/A';
            const areaKm = d.area?.squareKilometers ? `${Number(d.area.squareKilometers).toLocaleString('en-US')} km²` : 'N/A';
            const langs = Array.isArray(d.languages?.native) && d.languages.native.length
                ? d.languages.native.join(', ')
                : 'N/A';
            const coords = d.coordinates ? `${d.coordinates.latitude}, ${d.coordinates.longitude}` : 'N/A';

            const caption =
                `🌍 <b>COUNTRY PROFILE — ${escapeHtml(d.name.toUpperCase())}</b>\n\n` +
                `<blockquote>🏛️ <b>Capital:</b> <code>${escapeHtml(d.capital || 'N/A')}</code>\n` +
                `🗺️ <b>Continent:</b> ${escapeHtml(cont)}\n` +
                `📞 <b>Calling Code:</b> <code>${escapeHtml(d.phoneCode || 'N/A')}</code>\n` +
                `📐 <b>Area:</b> <code>${escapeHtml(areaKm)}</code>\n` +
                `🗣️ <b>Languages:</b> ${escapeHtml(langs)}\n` +
                (d.constitutionalForm ? `⚖️ <b>Gov Form:</b> ${escapeHtml(d.constitutionalForm)}\n` : '') +
                (d.famousFor ? `⭐ <b>Famous For:</b> ${escapeHtml(d.famousFor)}\n` : '') +
                `📍 <b>Coordinates:</b> <code>${escapeHtml(coords)}</code></blockquote>\n\n` +
                `<i>Siputzx Info • ${getFooter(bot)}</i>`;

            const kb = d.googleMapsLink
                ? { inline_keyboard: [[{ text: '📍 Open in Google Maps', url: d.googleMapsLink }]] }
                : undefined;

            if (d.flag) {
                try {
                    await sendPhotoSmart(bot, chatId, d.flag, {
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
            safeEdit(bot, chatId, wait.message_id, `❌ <b>Country not found:</b> <code>${escapeHtml(name)}</code>. Try English country names like <code>Bangladesh</code>, <code>Japan</code>, <code>Saudi Arabia</code>.`);
        }
    });
};
