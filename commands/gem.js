const { http, escapeHtml, getFooter, truncate, safeEdit } = require('../core/cmdHelper');

// ==========================================
// ✨ SUPERBOTTG MULTI-MODEL AI STUDIO (/gem, /ai)
// Powered by 3 Free-Tier AI Providers + Smart Failover:
//   1. Groq Cloud LPU     (GROQ_API_KEY)         — GPT-OSS 120B & Qwen 3.8 (~0.45s)
//   2. Cohere Command A+  (COHERE_API_KEY)       — Command A+ 2026 & Command R7B (~1.3s)
//   3. Cloudflare AI Edge (CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID) — Llama 3.3 / Qwen Coder
//   + Silent safety backup (local node / free cloud) if keys are unset or daily quota hits limit.
// ==========================================
const PROMPT_CACHE_TTL = 15 * 60 * 1000;

const MODELS = {
    flash: {
        id: 'flash',
        label: '⚡ Groq Fast',
        badge: '⚡ GROQ FAST AI',
        desc: 'Ultra-fast LPU answers (~0.5s via GPT-OSS 120B)',
        system: 'Be concise, accurate, friendly, and reply in the same language as the user (Bangla or English).'
    },
    deep: {
        id: 'deep',
        label: '🧠 Cohere Pro',
        badge: '🧠 COHERE PRO AI',
        desc: 'Deep reasoning, research & structured explanations',
        system: 'Give a well-structured, clear step-by-step explanation with helpful bullet points. Match the user language.'
    },
    coder: {
        id: 'coder',
        label: '☁️ Edge Coder',
        badge: '☁️ EDGE CODER AI',
        desc: 'Cloudflare Edge & Qwen 3.8 for code & tech help',
        system: 'You are an expert senior software engineer. Provide clean, working code and brief, practical explanations.'
    }
};

function cleanAiText(raw) {
    return String(raw || '')
        .replace(/<think>[\s\S]*?<\/think>/gi, '')
        .trim();
}

// --- 1. Groq Cloud LPU (Live-Verified 2026 Models: ~0.45s–0.75s) ---
async function callGroq(prompt, system, preferredModels) {
    const key = (process.env.GROQ_API_KEY || '').trim();
    if (!key) return null;

    const list = preferredModels || ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b'];
    for (const model of list) {
        try {
            const res = await http.post(
                'https://api.groq.com/openai/v1/chat/completions',
                {
                    model,
                    messages: [
                        { role: 'system', content: system },
                        { role: 'user', content: prompt }
                    ],
                    max_tokens: 2048,
                    temperature: 0.6
                },
                {
                    timeout: 20000,
                    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }
                }
            );
            const text = cleanAiText(res.data?.choices?.[0]?.message?.content);
            if (text) return { answer: text, engine: `Groq (${model.split('/').pop()})` };
        } catch {}
    }
    return null;
}

// --- 2. Cohere v2 Chat API (Live-Verified: command-a-plus-05-2026 ~1.3s) ---
async function callCohere(prompt, system) {
    const key = (process.env.COHERE_API_KEY || '').trim();
    if (!key) return null;

    const models = ['command-a-plus-05-2026', 'command-r7b-12-2024', 'command-a-03-2025'];
    for (const model of models) {
        try {
            const res = await http.post(
                'https://api.cohere.com/v2/chat',
                {
                    model,
                    messages: [
                        { role: 'system', content: system },
                        { role: 'user', content: prompt }
                    ],
                    max_tokens: 2048
                },
                {
                    timeout: 22000,
                    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }
                }
            );
            const blocks = res.data?.message?.content || [];
            const text = cleanAiText(
                blocks
                    .filter(b => b.type === 'text' && b.text)
                    .map(b => b.text)
                    .join('')
            );
            if (text) return { answer: text, engine: `Cohere (${model})` };
        } catch {}
    }
    return null;
}

// --- 3. Cloudflare Workers AI (10,000 Free Neurons/day) ---
async function callCloudflareAi(prompt, system, modeId = 'coder') {
    const token = (process.env.CLOUDFLARE_API_TOKEN || '').trim();
    const accountId = (process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
    if (!token || !accountId) return null;

    const models = modeId === 'coder'
        ? ['@cf/qwen/qwen2.5-coder-32b-instruct', '@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/meta/llama-3.1-8b-instruct-fast']
        : ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/meta/llama-3.1-8b-instruct-fast'];

    for (const model of models) {
        try {
            const res = await http.post(
                `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${model}`,
                {
                    messages: [
                        { role: 'system', content: system },
                        { role: 'user', content: prompt }
                    ],
                    max_tokens: 1600
                },
                {
                    timeout: 22000,
                    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
                }
            );
            const raw = res.data?.result?.response ?? res.data?.result?.choices?.[0]?.message?.content ?? '';
            const text = cleanAiText(raw);
            if (text) {
                const shortName = model.split('/').pop();
                return { answer: text, engine: `Cloudflare AI (${shortName})` };
            }
        } catch {}
    }
    return null;
}

// --- Silent Safety Backup (if user leaves keys blank or hits daily free quota) ---
async function callLocalAiNode(prompt) {
    const baseUrl = (process.env.GEMINI_API_URL || '').trim();
    if (!baseUrl) return null;
    const sep = baseUrl.includes('?') ? '&' : '?';
    const res = await http.get(`${baseUrl}${sep}prompt=${encodeURIComponent(prompt)}`, { timeout: 18000 });
    const d = res.data;
    const text = cleanAiText(d?.response || d?.answer || d?.reply || d?.text || d?.result || (typeof d === 'string' ? d : ''));
    if (!text) return null;
    return { answer: text, engine: 'CatHaxor Node' };
}

async function callPollinationsBackup(prompt, system) {
    const full = system ? `${system}\n\nUser: ${prompt}` : prompt;
    const url = `https://text.pollinations.ai/${encodeURIComponent(full.slice(0, 2200))}?model=openai-fast`;
    const res = await http.get(url, { timeout: 20000 });
    const text = typeof res.data === 'string' ? cleanAiText(res.data) : '';
    return text.length > 1 ? { answer: text, engine: 'Cloud Backup AI' } : null;
}

async function callChatGptBackup(prompt, system) {
    const full = system ? `[Instruction: ${system}] ${prompt}` : prompt;
    const res = await http.get(`https://chatgptxry.vercel.app/api/ask?prompt=${encodeURIComponent(full.slice(0, 2200))}`, { timeout: 22000 });
    const text = cleanAiText(res.data?.answer || res.data?.response || '');
    return text ? { answer: text, engine: 'Cloud Backup AI' } : null;
}

async function askMultiModel(prompt, modeId = 'flash') {
    const mode = MODELS[modeId] || MODELS.flash;
    const t0 = Date.now();

    const chain = [];
    if (mode.id === 'flash') {
        chain.push(
            () => callGroq(prompt, mode.system, ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b']),
            () => callCloudflareAi(prompt, mode.system, 'flash'),
            () => callCohere(prompt, mode.system),
            () => callLocalAiNode(prompt),
            () => callPollinationsBackup(prompt, ''),
            () => callChatGptBackup(prompt, '')
        );
    } else if (mode.id === 'deep') {
        chain.push(
            () => callCohere(prompt, mode.system),
            () => callGroq(prompt, mode.system, ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b']),
            () => callCloudflareAi(prompt, mode.system, 'deep'),
            () => callLocalAiNode(`${mode.system}\n\n${prompt}`),
            () => callChatGptBackup(prompt, mode.system),
            () => callPollinationsBackup(prompt, mode.system)
        );
    } else {
        // coder
        chain.push(
            () => callCloudflareAi(prompt, mode.system, 'coder'),
            () => callGroq(prompt, mode.system, ['qwen/qwen3.8-27b', 'openai/gpt-oss-120b']),
            () => callCohere(prompt, mode.system),
            () => callLocalAiNode(`${mode.system}\n\n${prompt}`),
            () => callChatGptBackup(prompt, mode.system),
            () => callPollinationsBackup(prompt, mode.system)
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

// Format Markdown ```code``` blocks, inline `code`, and **bold** cleanly inside Telegram HTML
function formatAiHtml(raw) {
    const parts = String(raw || '').split(/(```[\s\S]*?```)/g);
    return parts.map(seg => {
        if (seg.startsWith('```') && seg.endsWith('```')) {
            const inner = seg.slice(3, -3).replace(/^[a-zA-Z0-9+#.-]+\n/, '');
            return `<pre>${escapeHtml(inner.trim())}</pre>`;
        }
        return escapeHtml(seg)
            .replace(/`([^`\n]+)`/g, '<code>$1</code>')
            .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');
    }).join('');
}

module.exports = (bot) => {
    const userModelPref = new Map();
    const promptCache = new Map();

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
        if (process.env.GROQ_API_KEY) active.push('Groq LPU');
        if (process.env.COHERE_API_KEY) active.push('Cohere A+');
        if (process.env.CLOUDFLARE_API_TOKEN && process.env.CLOUDFLARE_ACCOUNT_ID) active.push('Cloudflare AI');
        if (!active.length) {
            active.push(process.env.GEMINI_API_URL ? 'CatHaxor Node' : 'Fast Cloud AI');
        }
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
                `<i>Choose your favorite AI engine below &amp; ask anything!</i>\n\n` +
                `<blockquote>🎯 <b>Active Mode:</b> <code>${escapeHtml(m.label)}</code>\n` +
                `⚡ <b>Groq Fast:</b> Ultra-fast LPU answers (~0.5s)\n` +
                `🧠 <b>Cohere Pro:</b> Deep reasoning &amp; explanations\n` +
                `☁️ <b>Edge Coder:</b> Coding &amp; tech answers (Cloudflare/Qwen)\n` +
                `🔌 <b>Active Engines:</b> <code>${escapeHtml(getActiveProvidersLabel())}</code></blockquote>\n\n` +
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
                `🔌 <b>Active Engines:</b> <code>${escapeHtml(getActiveProvidersLabel())}</code></blockquote>\n\n` +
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
