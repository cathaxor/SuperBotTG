const { http, escapeHtml, getFooter, truncate, safeEdit } = require('../core/cmdHelper');

// ==========================================
// ✨ SUPERBOTTG MULTI-MODEL AI STUDIO (/gem, /ai)
// Fast failover routing + 3 always-on models + automatic official free-tier unlock:
//   Optional .env keys (all have NO-CREDIT-CARD free daily tiers!):
//   - GEMINI_API_URL    : Self-hosted local AI node (e.g. Flask main.py)
//   - GEMINI_API_KEY    : Google AI Studio (Gemini 2.5 Flash)
//   - GROQ_API_KEY      : Groq LPU (~1,000 req/day, Llama 3.3 70B)
//   - OPENROUTER_API_KEY: OpenRouter (:free models, 50+ req/day)
//   - MISTRAL_API_KEY   : Mistral Experiment free tier
// ==========================================
const PROMPT_CACHE_TTL = 15 * 60 * 1000;

const MODELS = {
    flash: {
        id: 'flash',
        label: '⚡ Flash AI',
        badge: '⚡ FLASH AI',
        desc: 'Ultra-fast everyday replies (~0.5s)',
        system: 'Be concise, accurate, friendly, and reply in the same language as the user (Bangla or English).'
    },
    deep: {
        id: 'deep',
        label: '🧠 Deep Study',
        badge: '🧠 DEEP STUDY AI',
        desc: 'Detailed step-by-step explanations & research',
        system: 'Give a well-structured, thorough step-by-step explanation with clear bullet points. Match the user language.'
    },
    coder: {
        id: 'coder',
        label: '💻 Coder Pro',
        badge: '💻 CODER PRO AI',
        desc: 'Clean code, debugging & tech architecture',
        system: 'You are an expert senior software engineer. Provide clean, working code and brief, practical explanations.'
    }
};

// --- Official Free-Tier Providers (auto-enabled when API key is present in .env) ---
async function callOfficialGemini(prompt, system) {
    const key = (process.env.GEMINI_API_KEY || '').trim();
    if (!key) return null;
    const model = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
    const res = await http.post(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
        {
            system_instruction: { parts: [{ text: system }] },
            contents: [{ parts: [{ text: prompt }] }]
        },
        { timeout: 25000 }
    );
    const parts = res.data?.candidates?.[0]?.content?.parts || [];
    const text = parts.map(p => p.text || '').join('').trim();
    return text ? { answer: text, engine: `Gemini (${model})` } : null;
}

async function callGroq(prompt, system, modeId) {
    const key = (process.env.GROQ_API_KEY || '').trim();
    if (!key) return null;
    const model = modeId === 'flash' ? 'llama-3.1-8b-instant' : 'llama-3.3-70b-versatile';
    const res = await http.post(
        'https://api.groq.com/openai/v1/chat/completions',
        {
            model,
            messages: [
                { role: 'system', content: system },
                { role: 'user', content: prompt }
            ],
            max_tokens: 1400,
            temperature: modeId === 'coder' ? 0.2 : 0.7
        },
        {
            timeout: 20000,
            headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }
        }
    );
    const text = res.data?.choices?.[0]?.message?.content?.trim();
    return text ? { answer: text, engine: `Groq (${model})` } : null;
}

async function callOpenRouter(prompt, system) {
    const key = (process.env.OPENROUTER_API_KEY || '').trim();
    if (!key) return null;
    const model = (process.env.OPENROUTER_MODEL || 'openrouter/free').trim();
    const res = await http.post(
        'https://openrouter.ai/api/v1/chat/completions',
        {
            model,
            messages: [
                { role: 'system', content: system },
                { role: 'user', content: prompt }
            ]
        },
        {
            timeout: 25000,
            headers: {
                Authorization: `Bearer ${key}`,
                'Content-Type': 'application/json',
                'HTTP-Referer': 'https://cathaxor.com',
                'X-Title': 'SuperBotTG'
            }
        }
    );
    const text = res.data?.choices?.[0]?.message?.content?.trim();
    return text ? { answer: text, engine: 'OpenRouter Free' } : null;
}

async function callMistral(prompt, system, modeId) {
    const key = (process.env.MISTRAL_API_KEY || '').trim();
    if (!key) return null;
    const model = modeId === 'coder' ? 'codestral-latest' : 'mistral-small-latest';
    const res = await http.post(
        'https://api.mistral.ai/v1/chat/completions',
        {
            model,
            messages: [
                { role: 'system', content: system },
                { role: 'user', content: prompt }
            ]
        },
        {
            timeout: 25000,
            headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }
        }
    );
    const text = res.data?.choices?.[0]?.message?.content?.trim();
    return text ? { answer: text, engine: `Mistral (${model})` } : null;
}

// --- Always-On Fast Zero-Key Providers (Live-Verified < 2s) ---
async function callLocalAiNode(prompt) {
    const baseUrl = (process.env.GEMINI_API_URL || '').trim();
    if (!baseUrl) return null;
    const sep = baseUrl.includes('?') ? '&' : '?';
    const res = await http.get(`${baseUrl}${sep}prompt=${encodeURIComponent(prompt)}`, { timeout: 18000 });
    const d = res.data;
    const text = String(d?.response || d?.answer || d?.reply || d?.text || d?.result || (typeof d === 'string' ? d : '')).trim();
    if (!text) return null;
    const m = d?.metadata?.model ? `CatHaxor Node (${d.metadata.model})` : 'CatHaxor Local Node';
    return { answer: text, engine: m };
}

async function callPollinationsFast(prompt, system) {
    const full = system ? `${system}\n\nUser: ${prompt}` : prompt;
    const url = `https://text.pollinations.ai/${encodeURIComponent(full.slice(0, 2200))}?model=openai-fast`;
    const res = await http.get(url, { timeout: 20000 });
    const text = typeof res.data === 'string' ? res.data.trim() : '';
    return text && text.length > 1 ? { answer: text, engine: 'Pollinations Fast' } : null;
}

async function callChatGptXry(prompt, system) {
    const full = system ? `[Instruction: ${system}] ${prompt}` : prompt;
    const res = await http.get(`https://chatgptxry.vercel.app/api/ask?prompt=${encodeURIComponent(full.slice(0, 2200))}`, { timeout: 22000 });
    const text = String(res.data?.answer || res.data?.response || '').trim();
    return text ? { answer: text, engine: 'ChatGPT Fast' } : null;
}

async function askMultiModel(prompt, modeId = 'flash') {
    const mode = MODELS[modeId] || MODELS.flash;
    const t0 = Date.now();

    // Smart provider order per model mode for maximum speed & quality!
    const chain = [];
    if (mode.id === 'flash') {
        chain.push(
            () => callLocalAiNode(prompt),
            () => callGroq(prompt, mode.system, 'flash'),
            () => callOfficialGemini(prompt, mode.system),
            () => callPollinationsFast(prompt, ''),
            () => callChatGptXry(prompt, '')
        );
    } else if (mode.id === 'coder') {
        chain.push(
            () => callGroq(prompt, mode.system, 'coder'),
            () => callMistral(prompt, mode.system, 'coder'),
            () => callOfficialGemini(prompt, mode.system),
            () => callOpenRouter(prompt, mode.system),
            () => callChatGptXry(prompt, mode.system),
            () => callPollinationsFast(prompt, mode.system),
            () => callLocalAiNode(`${mode.system}\n\n${prompt}`)
        );
    } else {
        // deep
        chain.push(
            () => callOfficialGemini(prompt, mode.system),
            () => callGroq(prompt, mode.system, 'deep'),
            () => callOpenRouter(prompt, mode.system),
            () => callMistral(prompt, mode.system, 'deep'),
            () => callPollinationsFast(prompt, mode.system),
            () => callChatGptXry(prompt, mode.system),
            () => callLocalAiNode(`${mode.system}\n\n${prompt}`)
        );
    }

    for (const fn of chain) {
        try {
            const res = await fn();
            if (res && res.answer) {
                return {
                    ...res,
                    mode,
                    elapsedSec: ((Date.now() - t0) / 1000).toFixed(2)
                };
            }
        } catch {}
    }

    throw new Error('All AI providers are temporarily busy.');
}

// Format Markdown ```code``` blocks cleanly inside Telegram HTML
function formatAiHtml(raw) {
    const parts = String(raw || '').split(/(```[\s\S]*?```)/g);
    return parts.map(seg => {
        if (seg.startsWith('```') && seg.endsWith('```')) {
            const inner = seg.slice(3, -3).replace(/^[a-zA-Z0-9+#.-]+\n/, '');
            return `<pre>${escapeHtml(inner.trim())}</pre>`;
        }
        // Preserve inline `code` and **bold** safely after escaping HTML
        return escapeHtml(seg)
            .replace(/`([^`\n]+)`/g, '<code>$1</code>')
            .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');
    }).join('');
}

module.exports = (bot) => {
    const userModelPref = new Map(); // userId -> 'flash' | 'deep' | 'coder'
    const promptCache = new Map();   // key -> { prompt, createdAt }

    const pruneCache = () => {
        const now = Date.now();
        for (const [k, v] of promptCache.entries()) {
            if (now - v.createdAt > PROMPT_CACHE_TTL) promptCache.delete(k);
        }
    };

    const getUserMode = (userId) => userModelPref.get(Number(userId)) || 'flash';

    const buildModelPickerKb = (activeId, cacheKey = null) => {
        const row1 = Object.values(MODELS).map(m => ({
            text: `${m.id === activeId ? '• ' : ''}${m.label}`,
            callback_data: cacheKey ? `gm_run_${m.id}_${cacheKey}` : `gm_set_${m.id}`
        }));
        const kb = [row1];
        if (cacheKey) {
            kb.push([{ text: '🔄 Regenerate', callback_data: `gm_run_${activeId}_${cacheKey}` }]);
        }
        return { inline_keyboard: kb };
    };

    const getActiveProvidersLabel = () => {
        const active = [];
        if (process.env.GEMINI_API_KEY) active.push('Gemini Official');
        if (process.env.GROQ_API_KEY) active.push('Groq LPU');
        if (process.env.OPENROUTER_API_KEY) active.push('OpenRouter');
        if (process.env.MISTRAL_API_KEY) active.push('Mistral');
        if (process.env.GEMINI_API_URL) active.push('CatHaxor Node');
        if (!active.length) active.push('Fast Cloud AI');
        return active.join(' · ');
    };

    const runAndReply = async (chatId, userId, prompt, modeId, editMsgId = null, replyToMsgId = null) => {
        const mode = MODELS[modeId] || MODELS.flash;
        let waitId = editMsgId;

        if (waitId) {
            await safeEdit(bot, chatId, waitId, `✨ <b>${escapeHtml(mode.badge)}</b> is thinking...`);
        } else {
            const m = await bot.sendMessage(
                chatId,
                `✨ <b>${escapeHtml(mode.badge)}</b> is thinking...`,
                { parse_mode: 'HTML', reply_to_message_id: replyToMsgId || undefined }
            );
            waitId = m?.message_id;
        }

        try {
            bot.sendChatAction(chatId, 'typing').catch(() => {});
            const res = await askMultiModel(prompt, mode.id);

            pruneCache();
            const key = 'g' + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5);
            promptCache.set(key, { prompt, createdAt: Date.now() });

            const formatted = formatAiHtml(truncate(res.answer, 3400));
            const out =
                `${mode.badge}  ·  <code>${res.elapsedSec}s</code>\n\n` +
                `<blockquote>${formatted}</blockquote>\n\n` +
                `<i>Engine: ${escapeHtml(res.engine)} • ${getFooter(bot)}</i>`;

            await safeEdit(bot, chatId, waitId, out, {
                reply_markup: buildModelPickerKb(mode.id, key)
            });
        } catch {
            safeEdit(bot, chatId, waitId, '❌ <b>AI Temporarily Busy!</b>\n<i>Please try again in a few seconds or switch models below.</i>', {
                reply_markup: buildModelPickerKb(mode.id, null)
            });
        }
    };

    // ==========================================
    // ✨ COMMAND: /gem [question], /ai [question]
    // ==========================================
    bot.onText(/^\/(gem|ai)(?:@[a-zA-Z0-9_]+)?(?:\s+([\s\S]+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const userId = msg.from.id;
        const rawPrompt = match[2] ? match[2].trim() : (msg.reply_to_message?.text || '');
        const activeMode = getUserMode(userId);

        if (!rawPrompt) {
            const m = MODELS[activeMode];
            const text =
                `✨ <b>SUPERBOT MULTI-MODEL AI</b>\n` +
                `<i>Choose your favorite AI mode below &amp; ask anything!</i>\n\n` +
                `<blockquote>🎯 <b>Active Mode:</b> <code>${escapeHtml(m.label)}</code>\n` +
                `⚡ <b>Flash AI:</b> Ultra-fast everyday answers (~0.5s)\n` +
                `🧠 <b>Deep Study:</b> Detailed step-by-step explanations\n` +
                `💻 <b>Coder Pro:</b> Clean code, debugging &amp; scripts\n` +
                `🔌 <b>Engines:</b> <code>${escapeHtml(getActiveProvidersLabel())}</code></blockquote>\n\n` +
                `📌 <b>Usage:</b> <code>/gem &lt;your question&gt;</code> or reply to any text with <code>/gem</code>\n` +
                `<i>${getFooter(bot)}</i>`;

            return bot.sendMessage(chatId, text, {
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id,
                reply_markup: buildModelPickerKb(activeMode, null)
            });
        }

        await runAndReply(chatId, userId, rawPrompt, activeMode, null, msg.message_id);
    });

    // ==========================================
    // 🔘 MODEL SWITCHER & REGENERATE CALLBACKS
    // ==========================================
    bot.on('callback_query', async (query) => {
        const data = query.data || '';
        if (!data.startsWith('gm_') || !query.message) return;

        const chatId = query.message.chat.id;
        const msgId = query.message.message_id;
        const userId = query.from.id;

        if (data.startsWith('gm_set_')) {
            const modeId = data.replace('gm_set_', '');
            if (!MODELS[modeId]) return;
            userModelPref.set(Number(userId), modeId);
            await bot.answerCallbackQuery(query.id, { text: `Switched to ${MODELS[modeId].label}!` }).catch(() => {});
            const m = MODELS[modeId];
            const text =
                `✨ <b>SUPERBOT MULTI-MODEL AI</b>\n` +
                `<i>Mode updated! Send <code>/gem &lt;question&gt;</code> now.</i>\n\n` +
                `<blockquote>🎯 <b>Active Mode:</b> <code>${escapeHtml(m.label)}</code>\n` +
                `📝 <i>${escapeHtml(m.desc)}</i>\n` +
                `🔌 <b>Engines:</b> <code>${escapeHtml(getActiveProvidersLabel())}</code></blockquote>\n\n` +
                `<i>${getFooter(bot)}</i>`;
            return safeEdit(bot, chatId, msgId, text, { reply_markup: buildModelPickerKb(modeId, null) });
        }

        if (data.startsWith('gm_run_')) {
            const parts = data.replace('gm_run_', '').split('_');
            const modeId = parts[0];
            const key = parts[1];
            const cached = promptCache.get(key);
            if (!cached || !MODELS[modeId]) {
                return bot.answerCallbackQuery(query.id, { text: 'Prompt expired — ask again with /gem!', show_alert: true }).catch(() => {});
            }
            userModelPref.set(Number(userId), modeId);
            await bot.answerCallbackQuery(query.id, { text: `Generating with ${MODELS[modeId].label}...` }).catch(() => {});
            return runAndReply(chatId, userId, cached.prompt, modeId, msgId);
        }
    });
};
