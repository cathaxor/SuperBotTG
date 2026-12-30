const { http, escapeHtml } = require('./cmdHelper');

// ==========================================
// 🤖 SHARED AI & VISION CLIENT (Groq LPU + Cohere v2 + Cloudflare Workers AI)
// Uses ONLY live-verified 2026 endpoints & models from existing .env keys.
// ==========================================

function cleanAiText(raw) {
    return String(raw || '')
        .replace(/<think>[\s\S]*?<\/think>/gi, '')
        .trim();
}

function markdownToTelegramHtml(text) {
    const codeBlocks = [];
    let safe = String(text || '').replace(/```(\w+)?\n?([\s\S]*?)```/g, (_, lang, code) => {
        const idx = codeBlocks.length;
        codeBlocks.push(`<pre><code>${escapeHtml(String(code || '').trim())}</code></pre>`);
        return `@@CODEBLOCK_${idx}@@`;
    });

    safe = escapeHtml(safe);
    // Clean up LaTeX math wrappers so formulas look crisp in Telegram (no raw \[ or \()
    safe = safe
        .replace(/\\\[([\s\S]*?)\\\]/g, (_, expr) => `\n<code>${expr.trim()}</code>\n`)
        .replace(/\\\(([\s\S]*?)\\\)/g, (_, expr) => `<code>${expr.trim()}</code>`)
        .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1)/($2)')
        .replace(/\\times/g, '×')
        .replace(/\\div/g, '÷')
        .replace(/\\pm/g, '±')
        .replace(/\\cdot/g, '·')
        .replace(/\\leq/g, '≤')
        .replace(/\\geq/g, '≥')
        .replace(/\\neq/g, '≠')
        .replace(/\\sqrt\{([^}]+)\}/g, '√($1)');
    // Headings ### Title -> bold
    safe = safe.replace(/^#{1,4}\s+(.+)$/gm, '<b>$1</b>');
    // Inline code
    safe = safe.replace(/`([^`\n]+)`/g, '<code>$1</code>');
    // Bold **text**
    safe = safe.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
    // Italic *text*
    safe = safe.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?]|$)/g, '$1<i>$2</i>');
    // Bullet points - item -> • item
    safe = safe.replace(/^[\t ]*[-*]\s+/gm, '• ');
    // Restore code blocks
    safe = safe.replace(/@@CODEBLOCK_(\d+)@@/g, (_, i) => codeBlocks[Number(i)] || '');
    return safe.trim();
}

async function callGroqText(prompt, system, opts = {}) {
    const key = (process.env.GROQ_API_KEY || '').trim();
    if (!key) return null;

    const models = opts.models || ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b'];
    for (const model of models) {
        try {
            const res = await http.post(
                'https://api.groq.com/openai/v1/chat/completions',
                {
                    model,
                    messages: [
                        ...(system ? [{ role: 'system', content: system }] : []),
                        { role: 'user', content: prompt }
                    ],
                    max_tokens: opts.maxTokens || 2048,
                    temperature: opts.temperature ?? 0.4
                },
                {
                    timeout: opts.timeout || 22000,
                    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }
                }
            );
            const text = cleanAiText(res.data?.choices?.[0]?.message?.content);
            if (text) return { text, engine: `Groq (${model.split('/').pop()})` };
        } catch {}
    }
    return null;
}

async function callCohereText(prompt, system, opts = {}) {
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
                        ...(system ? [{ role: 'system', content: system }] : []),
                        { role: 'user', content: prompt }
                    ],
                    max_tokens: opts.maxTokens || 2048
                },
                {
                    timeout: opts.timeout || 25000,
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
            if (text) return { text, engine: `Cohere (${model})` };
        } catch {}
    }
    return null;
}

async function callCloudflareText(prompt, system, opts = {}) {
    const token = (process.env.CLOUDFLARE_API_TOKEN || '').trim();
    const accountId = (process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
    if (!token || !accountId) return null;

    const models = ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/meta/llama-3.1-8b-instruct-fast'];
    for (const model of models) {
        try {
            const res = await http.post(
                `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${model}`,
                {
                    messages: [
                        ...(system ? [{ role: 'system', content: system }] : []),
                        { role: 'user', content: prompt }
                    ],
                    max_tokens: opts.maxTokens || 1600
                },
                {
                    timeout: opts.timeout || 25000,
                    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
                }
            );
            const raw = res.data?.result?.response ?? res.data?.result?.choices?.[0]?.message?.content ?? '';
            const text = cleanAiText(raw);
            if (text) return { text, engine: `Cloudflare (${model.split('/').pop()})` };
        } catch {}
    }
    return null;
}

async function callLocalAiFallback(prompt, system) {
    const baseUrl = (process.env.GEMINI_API_URL || '').trim();
    if (!baseUrl) return null;
    try {
        const full = system ? `${system}\n\n${prompt}` : prompt;
        const sep = baseUrl.includes('?') ? '&' : '?';
        const res = await http.get(`${baseUrl}${sep}prompt=${encodeURIComponent(full.slice(0, 3500))}`, { timeout: 20000 });
        const d = res.data;
        const text = cleanAiText(d?.response || d?.answer || d?.reply || d?.text || d?.result || (typeof d === 'string' ? d : ''));
        if (text) return { text, engine: 'CatHaxor Node' };
    } catch {}
    return null;
}

// Unified text AI call with smart failover: Groq LPU -> Cohere v2 -> Cloudflare AI -> Local Node
async function askTextAi(prompt, system = '', opts = {}) {
    const chain = [
        () => callGroqText(prompt, system, opts),
        () => callCohereText(prompt, system, opts),
        () => callCloudflareText(prompt, system, opts),
        () => callLocalAiFallback(prompt, system)
    ];
    for (const fn of chain) {
        const res = await fn();
        if (res?.text) return res;
    }
    throw new Error('NO_AI_PROVIDER_AVAILABLE');
}

// Unified Multimodal Vision AI call (Cloudflare Workers AI: Mistral Small 3.1 24B Vision -> Llama 4 Scout Vision)
async function askVisionAi(imageDataUrl, prompt, opts = {}) {
    const token = (process.env.CLOUDFLARE_API_TOKEN || '').trim();
    const accountId = (process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
    if (!token || !accountId) return null;

    const visionModels = [
        '@cf/mistralai/mistral-small-3.1-24b-instruct',
        '@cf/meta/llama-4-scout-17b-16e-instruct'
    ];

    for (const model of visionModels) {
        try {
            const res = await http.post(
                `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${model}`,
                {
                    messages: [
                        {
                            role: 'user',
                            content: [
                                { type: 'text', text: prompt },
                                { type: 'image_url', image_url: { url: imageDataUrl } }
                            ]
                        }
                    ],
                    max_tokens: opts.maxTokens || 1800,
                    temperature: opts.temperature ?? 0.2
                },
                {
                    timeout: opts.timeout || 35000,
                    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
                }
            );
            const raw = res.data?.result?.choices?.[0]?.message?.content ?? res.data?.result?.response ?? '';
            const text = cleanAiText(raw);
            if (text) {
                const label = model.includes('mistral') ? 'Mistral Vision 24B' : 'Llama-4 Scout Vision';
                return { text, engine: label };
            }
        } catch {}
    }
    return null;
}

module.exports = {
    cleanAiText,
    markdownToTelegramHtml,
    askTextAi,
    askVisionAi
};
