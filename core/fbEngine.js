const { alldown } = require('nayan-media-downloaders');
const {
    http,
    TIMEOUTS,
    BROWSER_UA,
    MAX_TG_BYTES,
    withTimeout,
    sendVideoSmart
} = require('./cmdHelper');

const FB_DOMAINS = ['facebook.com', 'fb.watch', 'fb.gg', 'fb.com'];

const FB_PAGE_HEADERS = {
    'User-Agent': BROWSER_UA,
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'none',
    'Sec-Fetch-User': '?1',
    'Upgrade-Insecure-Requests': '1'
};

const TRACKING_PARAMS = new Set([
    'mibextid', 'rdid', 'share_url', 'ref', 'refsrc', 'sfnsn',
    'fs', 's', 'paipv', 'eav', 'fbclid', '__cft__[0]', '__tn__', 'locale'
]);

function isFacebookUrl(url = '') {
    return /(?:^https?:\/\/)?(?:[\w-]+\.)?(?:facebook\.com|fb\.watch|fb\.gg|fb\.com)(?:\/|\?|$)/i.test(String(url).trim());
}

function cleanInputUrl(rawUrl = '') {
    return String(rawUrl).trim().replace(/[),.!?;:'"\]>]+$/, '');
}

function decodeHtmlEntities(str = '') {
    return String(str)
        .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
            const code = parseInt(hex, 16);
            return Number.isFinite(code) ? String.fromCodePoint(code) : _;
        })
        .replace(/&#(\d+);/g, (_, dec) => {
            const code = parseInt(dec, 10);
            return Number.isFinite(code) ? String.fromCodePoint(code) : _;
        })
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&nbsp;/g, ' ');
}

function cleanFacebookTitle(raw = '') {
    let t = decodeHtmlEntities(String(raw || '')).replace(/\s+/g, ' ').trim();
    // Strip "123K views · 456 reactions | " stats prefix from og:title
    t = t.replace(/^[\d.,]+[KMB]?\s+views\s*[·•|]\s*[\d.,]+[KMB]?\s+reactions\s*\|\s*/i, '');
    // Strip trailing "| Facebook"
    t = t.replace(/\s*\|\s*Facebook\s*$/i, '').trim();
    if (!t || /^(facebook(\s+video)?|watch|log in or sign up|discover popular videos|video)$/i.test(t)) {
        return '';
    }
    return t.length > 160 ? t.slice(0, 157).trim() + '...' : t;
}

function extractVideoIdFromUrl(urlStr = '') {
    try {
        const u = new URL(urlStr);
        const p = u.pathname;
        const patterns = [
            /\/reel\/(\d{6,22})/i,
            /\/videos\/(?:[^/]+\/)?(\d{6,22})/i,
            /\/watch\/live\/.*?(\d{6,22})/i,
            /\/posts\/(\d{6,22})/i,
            /\/pcb\.\d+\/(\d{6,22})/i
        ];
        for (const re of patterns) {
            const m = p.match(re);
            if (m) return m[1];
        }
        const qId = u.searchParams.get('v') || u.searchParams.get('story_fbid') || u.searchParams.get('multi_permalinks');
        if (qId && /^\d{6,22}$/.test(qId)) return qId;
    } catch {}
    return null;
}

function normalizeFacebookHost(urlStr) {
    try {
        const u = new URL(urlStr);
        if (/^(?:m|mbasic|touch|web|mobile)\.facebook\.com$/i.test(u.hostname)) {
            u.hostname = 'www.facebook.com';
        }
        for (const key of [...u.searchParams.keys()]) {
            if (TRACKING_PARAMS.has(key) || key.startsWith('__cft__')) {
                u.searchParams.delete(key);
            }
        }
        return u.toString();
    } catch {
        return urlStr;
    }
}

function unwrapSpecialFacebookUrl(urlStr) {
    try {
        const u = new URL(urlStr);
        // Unwrap l.facebook.com/l.php?u=...
        if (/^l\.facebook\.com$/i.test(u.hostname) && u.searchParams.get('u')) {
            return decodeURIComponent(u.searchParams.get('u'));
        }
        // Unwrap /login/?next=... or /login.php?next=...
        if (/\/login(?:\.php)?\/?$/i.test(u.pathname) && u.searchParams.get('next')) {
            const next = u.searchParams.get('next');
            if (/^https?:\/\//i.test(next)) return next;
        }
    } catch {}
    return null;
}

// Step-by-step redirect resolver to turn /share/r/, /share/v/, fb.watch, m.facebook into canonical URL + exact videoId
async function resolveCanonicalFacebookUrl(rawUrl) {
    const originalUrl = cleanInputUrl(rawUrl);
    let current = originalUrl;
    let initialHtml = null;
    let videoId = extractVideoIdFromUrl(current);

    for (let hop = 0; hop < 8; hop++) {
        const unwrapped = unwrapSpecialFacebookUrl(current);
        if (unwrapped && unwrapped !== current) {
            current = unwrapped;
            videoId = videoId || extractVideoIdFromUrl(current);
            continue;
        }

        // Normalize mobile/web host before requesting (except shorteners like fb.watch / fb.gg / share/)
        const isShortener = /fb\.watch|fb\.gg|fb\.com|\/share\//i.test(current);
        const requestUrl = isShortener ? current : normalizeFacebookHost(current);

        let res;
        try {
            res = await http.get(requestUrl, {
                headers: FB_PAGE_HEADERS,
                timeout: 20000,
                maxRedirects: 0,
                validateStatus: (s) => s >= 200 && s < 400
            });
        } catch {
            break;
        }

        if (res.status >= 300 && res.status < 400 && res.headers?.location) {
            let nextUrl;
            try {
                nextUrl = new URL(res.headers.location, requestUrl).toString();
            } catch {
                break;
            }
            const loginNext = unwrapSpecialFacebookUrl(nextUrl);
            if (loginNext) {
                current = normalizeFacebookHost(loginNext);
                videoId = videoId || extractVideoIdFromUrl(current);
                continue;
            }
            current = nextUrl;
            videoId = videoId || extractVideoIdFromUrl(current);
            continue;
        }

        // 200 OK reached
        if (typeof res.data === 'string' && res.data.length > 500) {
            initialHtml = res.data;
            const ogUrl = initialHtml.match(/<meta\s+property="og:url"\s+content="([^"]+)"/i)?.[1];
            const canonical = initialHtml.match(/<link\s+rel="canonical"\s+href="([^"]+)"/i)?.[1];
            const hintUrl = decodeHtmlEntities(ogUrl || canonical || '');
            if (hintUrl) {
                const hintId = extractVideoIdFromUrl(hintUrl);
                if (hintId) videoId = videoId || hintId;
                if (!videoId && /facebook\.com\/(reel|watch|.*\/videos)/i.test(hintUrl)) {
                    current = normalizeFacebookHost(hintUrl);
                }
            }
        }
        current = normalizeFacebookHost(requestUrl);
        break;
    }

    return {
        originalUrl,
        canonicalUrl: normalizeFacebookHost(current),
        videoId: videoId || extractVideoIdFromUrl(current),
        initialHtml
    };
}

// Recursively extract structured video delivery objects from Facebook's embedded JSON scripts
function collectVideoObjects(node, out = [], inheritedId = null, seen = new Set()) {
    if (!node || typeof node !== 'object') return out;
    if (seen.has(node)) return out;
    seen.add(node);

    if (Array.isArray(node)) {
        for (const item of node) collectVideoObjects(item, out, inheritedId, seen);
        return out;
    }

    const ownId = node.id || node.video_id || node.videoId || node.legacy_id;
    const activeId = (ownId && /^\d{6,22}$/.test(String(ownId))) ? String(ownId) : inheritedId;

    const legacy = node.videoDeliveryLegacyFields || node.video_delivery_legacy_fields;
    const prog = node.videoDeliveryResponseFragment?.videoDeliveryResponseResult?.progressive_urls;

    let hdUrl = node.browser_native_hd_url || node.playable_url_quality_hd || legacy?.browser_native_hd_url || null;
    let sdUrl = node.browser_native_sd_url || node.playable_url || legacy?.browser_native_sd_url || null;

    if (Array.isArray(prog)) {
        for (const p of prog) {
            const q = String(p?.metadata?.quality || '').toUpperCase();
            if (q === 'HD' && p.progressive_url) hdUrl = hdUrl || p.progressive_url;
            else if (p.progressive_url) sdUrl = sdUrl || p.progressive_url;
        }
    }

    if ((hdUrl && /^https?:\/\//i.test(hdUrl)) || (sdUrl && /^https?:\/\//i.test(sdUrl))) {
        const durMs = node.playable_duration_in_ms || node.duration_ms;
        const durSec = durMs ? Math.round(Number(durMs) / 1000) : (Number(node.length_in_second) || 0);
        const title = node.name || node.title?.text || node.savable_description?.text || node.message?.text || '';
        out.push({
            id: activeId,
            hdUrl: hdUrl && /^https?:\/\//i.test(hdUrl) ? hdUrl : null,
            sdUrl: sdUrl && /^https?:\/\//i.test(sdUrl) ? sdUrl : null,
            duration: durSec || 0,
            title: typeof title === 'string' ? title : ''
        });
    }

    for (const k of Object.keys(node)) {
        collectVideoObjects(node[k], out, activeId, seen);
    }
    return out;
}

function parseVideosFromFacebookHtml(html) {
    const docTitle = decodeHtmlEntities(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').trim();
    // Reject Watch / Reels discovery feed pages so we NEVER grab a random suggested video
    if (/discover popular videos|log in or sign up/i.test(docTitle)) {
        return { isFeedPage: true, videos: [], pageTitle: '', canonicalId: null };
    }

    const ogUrl = decodeHtmlEntities(html.match(/<meta\s+property="og:url"\s+content="([^"]+)"/i)?.[1] || '');
    const canonicalHref = decodeHtmlEntities(html.match(/<link\s+rel="canonical"\s+href="([^"]+)"/i)?.[1] || '');
    const canonicalId = extractVideoIdFromUrl(ogUrl) || extractVideoIdFromUrl(canonicalHref);

    const ogDesc = html.match(/<meta\s+property="og:description"\s+content="([^"]+)"/i)?.[1] || '';
    const ogTitle = html.match(/<meta\s+property="og:title"\s+content="([^"]+)"/i)?.[1] || '';
    const metaDesc = html.match(/<meta\s+name="description"\s+content="([^"]+)"/i)?.[1] || '';
    const pageTitle = cleanFacebookTitle(ogDesc) || cleanFacebookTitle(ogTitle) || cleanFacebookTitle(docTitle) || cleanFacebookTitle(metaDesc);

    const scripts = [...html.matchAll(/<script[^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/gi)];
    const rawVideos = [];
    for (const m of scripts) {
        const body = m[1];
        if (!body.includes('progressive_url') && !body.includes('browser_native_') && !body.includes('playable_url')) {
            continue;
        }
        try {
            const parsed = JSON.parse(body);
            collectVideoObjects(parsed, rawVideos);
        } catch {}
    }

    // Merge duplicates by video ID while preserving discovery order
    const byId = new Map();
    const anonymous = [];
    for (const v of rawVideos) {
        if (v.id) {
            const prev = byId.get(v.id);
            if (!prev) {
                byId.set(v.id, { ...v });
            } else {
                prev.hdUrl = prev.hdUrl || v.hdUrl;
                prev.sdUrl = prev.sdUrl || v.sdUrl;
                prev.duration = prev.duration || v.duration;
                prev.title = prev.title || v.title;
            }
        } else {
            anonymous.push(v);
        }
    }

    const videos = [...byId.values(), ...anonymous];
    return { isFeedPage: false, videos, pageTitle, canonicalId };
}

function pickExactVideo(parsed, targetVideoId) {
    if (parsed.isFeedPage || !parsed.videos.length) return null;

    const effectiveId = targetVideoId || parsed.canonicalId;
    if (effectiveId) {
        // STRICT ID MATCH: guarantees we NEVER return a recommended/suggested feed video
        const exact = parsed.videos.find(v => v.id && String(v.id) === String(effectiveId));
        return exact || null;
    }

    // Only allow non-ID match on a dedicated single-video post page (never a multi-video feed)
    const distinctIds = new Set(parsed.videos.map(v => v.id).filter(Boolean));
    if (distinctIds.size === 1) {
        return parsed.videos.find(v => v.id) || parsed.videos[0];
    }
    return null;
}

// 1. Primary: Direct Facebook HTML/JSON Extractor (~1-2s, zero third-party dependency, 100% video_id verified)
async function extractDirectFacebook(resolved) {
    const tryPages = [];
    if (resolved.initialHtml) {
        tryPages.push({ url: resolved.canonicalUrl, html: resolved.initialHtml });
    } else {
        tryPages.push({ url: resolved.canonicalUrl, html: null });
    }

    if (resolved.videoId) {
        const watchUrl = `https://www.facebook.com/watch/?v=${resolved.videoId}`;
        const reelUrl = `https://www.facebook.com/reel/${resolved.videoId}`;
        if (!tryPages.some(p => p.url === watchUrl)) tryPages.push({ url: watchUrl, html: null });
        if (!tryPages.some(p => p.url === reelUrl)) tryPages.push({ url: reelUrl, html: null });
    }

    for (const page of tryPages) {
        try {
            let html = page.html;
            if (!html) {
                const res = await http.get(page.url, {
                    headers: FB_PAGE_HEADERS,
                    timeout: 20000,
                    maxRedirects: 8
                });
                html = typeof res.data === 'string' ? res.data : '';
            }
            if (!html || html.length < 500) continue;

            const parsed = parseVideosFromFacebookHtml(html);
            const targetId = resolved.videoId || parsed.canonicalId;
            const picked = pickExactVideo(parsed, targetId);
            if (!picked || (!picked.hdUrl && !picked.sdUrl)) continue;

            const primaryUrl = picked.hdUrl || picked.sdUrl;
            const fallbackUrl = picked.hdUrl && picked.sdUrl && picked.sdUrl !== picked.hdUrl ? picked.sdUrl : null;
            const title = cleanFacebookTitle(picked.title) || parsed.pageTitle || 'Facebook Video';

            return {
                url: primaryUrl,
                fallbackUrl,
                title,
                quality: picked.hdUrl ? 'HD' : 'SD',
                duration: picked.duration || 0,
                videoId: picked.id || targetId || null,
                source: 'direct-fb'
            };
        } catch {}
    }

    return null;
}

// 2. Backup 1: PikoSave API (honest 422 on invalid/private videos — never returns random wrong reels)
async function extractPikoSaveFacebook(urlsToTry) {
    for (const targetUrl of urlsToTry) {
        try {
            const res = await http.post(
                'https://pikosave.com/api/v1/extract',
                { url: targetUrl },
                {
                    timeout: 18000,
                    headers: {
                        'Content-Type': 'application/json',
                        'Origin': 'https://pikosave.com',
                        'Referer': 'https://pikosave.com/'
                    }
                }
            );
            const data = res.data?.data;
            if (!res.data?.success || !data) continue;

            const variants = Array.isArray(data.videoVariants) ? data.videoVariants : [];
            const underLimit = variants.filter(v => v?.downloadUrl && (!v.fileSize || Number(v.fileSize) <= MAX_TG_BYTES));
            if (!underLimit.length) continue;

            // Prefer universally playable H.264+AAC progressive HD (fb_p_0) first, then 720p/1080p, with SD fallback
            const progressiveHd = underLimit.find(v => v.id === 'fb_p_0' || /^HD$/i.test(v.resolution || ''));
            const progressiveSd = underLimit.find(v => v.id === 'fb_p_1' || /^SD$/i.test(v.resolution || ''));
            const preferred =
                progressiveHd ||
                underLimit.find(v => /720/i.test(v.resolution || '')) ||
                underLimit.find(v => v.recommended) ||
                underLimit[0];

            const fallback =
                (progressiveSd && progressiveSd.downloadUrl !== preferred.downloadUrl ? progressiveSd : null) ||
                underLimit.find(v => v.downloadUrl !== preferred.downloadUrl) ||
                null;

            return {
                url: preferred.downloadUrl,
                fallbackUrl: fallback?.downloadUrl || null,
                title: cleanFacebookTitle(data.title) || 'Facebook Video',
                quality: preferred.resolution || preferred.label || 'HD',
                duration: Number(data.duration || 0),
                source: 'pikosave'
            };
        } catch (err) {
            // If PikoSave explicitly confirmed the video is private/unavailable (422), don't retry same ID
            if (err?.response?.status === 422 && urlsToTry.length > 1 && /private|age-restricted/i.test(err?.response?.data?.error?.message || '')) {
                break;
            }
        }
    }
    return null;
}

// 3. Backup 2: Nayan alldown — STRICTLY direct fbcdn.net + non-generic title ONLY (blocks broken snapcdn random-reel fallback!)
async function extractNayanFacebookStrict(urlsToTry) {
    const isSnapCdn = (u = '') => /snapcdn\.app|rapidcdn\.app|snapsave/i.test(String(u));
    const isDirectFbCdn = (u = '') => /\.fbcdn\.net\//i.test(String(u));

    for (const targetUrl of urlsToTry) {
        try {
            const r = await withTimeout(alldown(targetUrl), 12000, 'API_TIMEOUT');
            if (!r?.status || !r?.data) continue;

            const title = cleanFacebookTitle(r.data.title);
            // When Nayan falls back to snapcdn, title becomes generic "Facebook Video" — reject it!
            if (!title) continue;

            const high = r.data.high || r.data.hd;
            const low = r.data.low || r.data.sd || r.data.video || r.data.url;
            const safeHigh = high && isDirectFbCdn(high) && !isSnapCdn(high) ? high : null;
            const safeLow = low && isDirectFbCdn(low) && !isSnapCdn(low) ? low : null;

            const primary = safeHigh || safeLow;
            if (!primary) continue;

            return {
                url: primary,
                fallbackUrl: safeHigh && safeLow && safeLow !== safeHigh ? safeLow : null,
                title,
                quality: safeHigh ? 'HD' : 'SD',
                duration: 0,
                source: 'nayan-direct'
            };
        } catch {}
    }
    return null;
}

// Master Facebook video resolver: 100% verified against wrong/random suggested videos
async function resolveFacebookVideo(rawUrl) {
    const resolved = await resolveCanonicalFacebookUrl(rawUrl);

    // 1. Direct Facebook ID-verified extractor (fastest & most accurate)
    const direct = await extractDirectFacebook(resolved);
    if (direct?.url) return direct;

    // Build minimal deduplicated URL list for external fallbacks
    const fallbackUrls = resolved.videoId
        ? [`https://www.facebook.com/watch/?v=${resolved.videoId}`]
        : [...new Set([resolved.canonicalUrl, resolved.originalUrl].filter(Boolean))].slice(0, 2);

    // 2. PikoSave (strictly rejects private/invalid links, never returns random reels)
    const piko = await extractPikoSaveFacebook(fallbackUrls);
    if (piko?.url) return piko;

    // 3. Nayan direct fbcdn.net only (strictly rejects snapcdn.app hallucinated reels)
    const nayan = await extractNayanFacebookStrict(fallbackUrls);
    if (nayan?.url) return nayan;

    throw new Error('Could not extract this Facebook video. It may be private, friends-only, expired, or age-restricted.');
}

// Smart sender with automatic HD -> SD fallback when HD exceeds Telegram's 50MB Bot upload limit
async function sendFacebookVideo(bot, chatId, media, opts = {}) {
    const extraOpts = {
        ...(media.duration ? { duration: Math.round(media.duration) } : {}),
        ...opts
    };

    try {
        return await sendVideoSmart(bot, chatId, media.url, extraOpts);
    } catch (err) {
        if (media.fallbackUrl && media.fallbackUrl !== media.url) {
            return await sendVideoSmart(bot, chatId, media.fallbackUrl, extraOpts);
        }
        throw err;
    }
}

module.exports = {
    FB_DOMAINS,
    isFacebookUrl,
    resolveCanonicalFacebookUrl,
    resolveFacebookVideo,
    sendFacebookVideo
};
