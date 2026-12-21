const scheduler = require('../core/scheduler');
const { escapeHtml, getFooter } = require('../core/cmdHelper');

const formatRule = (job) => {
    if (job.scheduleType === 'daily') return `Daily ${job.dailyTime} (${job.timezone})`;
    if (job.scheduleType === 'once') return `Once ${job.runAtLocal || ''} (${job.timezone})`;
    const m = Number(job.intervalMinutes) || 60;
    if (m % 1440 === 0) return `Every ${m / 1440}d`;
    if (m % 60 === 0) return `Every ${m / 60}h`;
    return `Every ${m}m`;
};

const formatNextRun = (job) => {
    if (!job.enabled || !job.nextRunAt) return 'Paused';
    try {
        return new Date(job.nextRunAt).toLocaleString('en-US', {
            timeZone: job.timezone || 'Asia/Dhaka',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true
        });
    } catch {
        return job.nextRunAt;
    }
};

module.exports = (bot) => {
    const botId = bot.botId || 'main';

    const buildListView = () => {
        const list = scheduler.getSchedules(botId);
        if (!list.length) {
            return {
                text:
                    `⏰ <b>SCHEDULED AUTO-POSTS</b>\n\n` +
                    `<blockquote>No scheduled posts configured for this bot yet.\n\n` +
                    `Open <b>Web Dashboard → Scheduled Posts</b> to create recurring daily, interval, or one-time posts with photos &amp; inline buttons!\n\n` +
                    `💡 Tip: Use <code>/chatid</code> inside any group (or reply to a forwarded channel post) to copy its exact Chat ID.</blockquote>\n\n` +
                    `<i>${getFooter(bot)}</i>`,
                reply_markup: { inline_keyboard: [[{ text: '🔄 Refresh', callback_data: 'sch_list' }]] }
            };
        }

        const activeCount = list.filter(j => j.enabled).length;
        const lines = list.slice(0, 10).map((j, i) => {
            const st = j.enabled ? '🟢' : '⏸️';
            return (
                `${i + 1}. ${st} <b>${escapeHtml(j.title)}</b>\n` +
                `   🎯 <code>${escapeHtml(j.targetChatId)}</code> · ⏱️ ${escapeHtml(formatRule(j))}\n` +
                `   📅 Next: <code>${escapeHtml(formatNextRun(j))}</code> · Sent: <code>${j.runCount || 0}x</code>`
            );
        }).join('\n\n');

        const text =
            `⏰ <b>SCHEDULED AUTO-POSTS</b>  ·  <code>${activeCount}/${list.length} Active</code>\n` +
            `<i>Tap a schedule below to Send Now, Pause/Resume, or Delete:</i>\n\n` +
            `<blockquote>${lines}</blockquote>\n\n` +
            `<i>${getFooter(bot)}</i>`;

        const kb = [];
        const shown = list.slice(0, 8);
        for (let i = 0; i < shown.length; i += 2) {
            const row = [];
            for (const j of shown.slice(i, i + 2)) {
                const icon = j.enabled ? '🟢' : '⏸️';
                const lbl = j.title.length > 15 ? j.title.slice(0, 13) + '..' : j.title;
                row.push({ text: `${icon} ${lbl}`, callback_data: `sch_view_${j.id}` });
            }
            kb.push(row);
        }
        kb.push([{ text: '🔄 Refresh List', callback_data: 'sch_list' }]);
        return { text, reply_markup: { inline_keyboard: kb } };
    };

    const buildDetailView = (schId) => {
        const job = scheduler.getSchedules(botId).find(j => j.id === schId);
        if (!job) return null;

        const text =
            `⏰ <b>SCHEDULE DETAILS</b>  ·  <code>${escapeHtml(job.id)}</code>\n\n` +
            `<blockquote>📌 <b>Title:</b> ${escapeHtml(job.title)}\n` +
            `🎯 <b>Target:</b> <code>${escapeHtml(job.targetChatId)}</code>\n` +
            `⏱️ <b>Schedule:</b> <code>${escapeHtml(formatRule(job))}</code>\n` +
            `🚦 <b>Status:</b> ${job.enabled ? '🟢 ACTIVE' : '⏸️ PAUSED'}\n` +
            `📅 <b>Next Run:</b> <code>${escapeHtml(formatNextRun(job))}</code>\n` +
            `📊 <b>Sent Count:</b> <code>${job.runCount || 0}</code>` +
            (job.lastError ? `\n⚠️ <b>Last Error:</b> <i>${escapeHtml(job.lastError.slice(0, 120))}</i>` : '') +
            `</blockquote>\n\n` +
            `<i>${getFooter(bot)}</i>`;

        return {
            text,
            reply_markup: {
                inline_keyboard: [
                    [
                        { text: '▶️ Send Now (Test)', callback_data: `sch_send_${job.id}` },
                        { text: job.enabled ? '⏸️ Pause' : '▶️ Resume', callback_data: `sch_tog_${job.id}` }
                    ],
                    [
                        { text: '🗑️ Delete', callback_data: `sch_del_${job.id}` },
                        { text: '◀️ Back to List', callback_data: 'sch_list' }
                    ]
                ]
            }
        };
    };

    // ==========================================
    // ⏰ /schedules & /autopost (Admin / Owner Only)
    // ==========================================
    bot.onText(/^\/(schedules|autopost)(?:@[a-zA-Z0-9_]+)?$/i, (msg) => {
        const chatId = msg.chat.id;
        if (typeof bot.isAdmin === 'function' && !bot.isAdmin(msg.from.id)) {
            return bot.sendMessage(chatId, '⛔ <b>Access Denied:</b> Only Bot Owner/Admins can manage Scheduled Auto-Posts.', {
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            });
        }
        const view = buildListView();
        bot.sendMessage(chatId, view.text, {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id,
            reply_markup: view.reply_markup
        });
    });

    // ==========================================
    // 🆔 /chatid (Quick Chat / Channel ID Helper for Scheduled Posts)
    // ==========================================
    bot.onText(/^\/chatid(?:@[a-zA-Z0-9_]+)?$/i, (msg) => {
        const fwdChat = msg.reply_to_message?.forward_from_chat;
        let text =
            `🆔 <b>CHAT ID HELPER (FOR AUTO-POST)</b>\n\n` +
            `<blockquote>💬 <b>Current Chat ID:</b> <code>${msg.chat.id}</code>\n` +
            `📂 <b>Type:</b> <code>${escapeHtml(msg.chat.type)}</code>` +
            (msg.chat.title ? `\n🏷️ <b>Title:</b> ${escapeHtml(msg.chat.title)}` : '') +
            (msg.chat.username ? `\n🔖 <b>Username:</b> <code>@${escapeHtml(msg.chat.username)}</code>` : '') +
            `</blockquote>`;

        if (fwdChat) {
            text +=
                `\n\n<blockquote>📢 <b>Forwarded Channel/Group ID:</b> <code>${fwdChat.id}</code>\n` +
                `🏷️ <b>Title:</b> ${escapeHtml(fwdChat.title || 'Unknown')}` +
                (fwdChat.username ? `\n🔖 <b>Username:</b> <code>@${escapeHtml(fwdChat.username)}</code>` : '') +
                `</blockquote>`;
        } else {
            text += `\n\n💡 <i>Tip: Forward any post from your Channel to this bot and reply with <code>/chatid</code> to get its <code>-100...</code> ID!</i>`;
        }

        bot.sendMessage(msg.chat.id, text, {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });
    });

    // ==========================================
    // 🔘 INLINE CALLBACK CONTROLS
    // ==========================================
    bot.on('callback_query', async (query) => {
        const data = query.data || '';
        if (!data.startsWith('sch_') || !query.message) return;

        if (typeof bot.isAdmin === 'function' && !bot.isAdmin(query.from.id)) {
            return bot.answerCallbackQuery(query.id, { text: '⛔ Bot Admin/Owner only!', show_alert: true }).catch(() => {});
        }

        const chatId = query.message.chat.id;
        const msgId = query.message.message_id;

        if (data === 'sch_list') {
            await bot.answerCallbackQuery(query.id, { text: '🔄 Updated!' }).catch(() => {});
            const view = buildListView();
            return bot.editMessageText(view.text, {
                chat_id: chatId,
                message_id: msgId,
                parse_mode: 'HTML',
                reply_markup: view.reply_markup
            }).catch(() => {});
        }

        if (data.startsWith('sch_view_')) {
            const id = data.replace('sch_view_', '');
            const view = buildDetailView(id);
            if (!view) return bot.answerCallbackQuery(query.id, { text: 'Schedule no longer exists.', show_alert: true }).catch(() => {});
            await bot.answerCallbackQuery(query.id).catch(() => {});
            return bot.editMessageText(view.text, {
                chat_id: chatId,
                message_id: msgId,
                parse_mode: 'HTML',
                reply_markup: view.reply_markup
            }).catch(() => {});
        }

        if (data.startsWith('sch_tog_')) {
            const id = data.replace('sch_tog_', '');
            const cur = scheduler.getSchedules(botId).find(j => j.id === id);
            if (!cur) return bot.answerCallbackQuery(query.id, { text: 'Not found.', show_alert: true }).catch(() => {});
            const res = scheduler.updateSchedule(botId, id, { enabled: !cur.enabled });
            if (!res.ok) return bot.answerCallbackQuery(query.id, { text: res.error, show_alert: true }).catch(() => {});
            await bot.answerCallbackQuery(query.id, { text: res.schedule.enabled ? '▶️ Resumed!' : '⏸️ Paused!' }).catch(() => {});
            const view = buildDetailView(id);
            if (view) {
                return bot.editMessageText(view.text, {
                    chat_id: chatId,
                    message_id: msgId,
                    parse_mode: 'HTML',
                    reply_markup: view.reply_markup
                }).catch(() => {});
            }
            return;
        }

        if (data.startsWith('sch_send_')) {
            const id = data.replace('sch_send_', '');
            await bot.answerCallbackQuery(query.id, { text: '🚀 Sending post now...' }).catch(() => {});
            const res = await scheduler.executeSchedule(botId, id, true);
            await bot.sendMessage(
                chatId,
                res.ok ? `✅ <b>${escapeHtml(res.message)}</b>` : `❌ <b>${escapeHtml(res.error)}</b>`,
                { parse_mode: 'HTML' }
            );
            const view = buildDetailView(id);
            if (view) {
                bot.editMessageText(view.text, {
                    chat_id: chatId,
                    message_id: msgId,
                    parse_mode: 'HTML',
                    reply_markup: view.reply_markup
                }).catch(() => {});
            }
            return;
        }

        if (data.startsWith('sch_del_')) {
            const id = data.replace('sch_del_', '');
            scheduler.deleteSchedule(botId, id);
            await bot.answerCallbackQuery(query.id, { text: '🗑️ Deleted schedule!' }).catch(() => {});
            const view = buildListView();
            return bot.editMessageText(view.text, {
                chat_id: chatId,
                message_id: msgId,
                parse_mode: 'HTML',
                reply_markup: view.reply_markup
            }).catch(() => {});
        }
    });
};
