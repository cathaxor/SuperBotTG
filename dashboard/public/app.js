(() => {
  const TOKEN_KEY = 'cathaxor_session_token';
  const state = {
    user: null,
    token: null,
    bots: [],
    activeBotId: null,
    activePanel: 'overview',
    eventSource: null,
    consoleMode: 'host', // 'host' (Superadmin full stdout/stderr) | 'bot' (selected bot only)
    consoleStatsTimer: null,
    consoleLines: [],
    cmdHistory: [],
    cmdHistoryIdx: -1,
    marketTab: 'official',
    marketData: { official: [], community: [], botsDirectory: [], requests: [], pendingRequestsCount: 0 },
    cmdFilter: 'all',
    cachedFiles: [],
    paletteItems: [],
    paletteIdx: 0,
    studioFiles: [],
    studioActiveFile: null,
    allowRegistration: true,
    displayActiveBots: 38 + Math.floor(Math.random() * 14) // starts naturally between 38-51
  };

  function getSavedToken() {
    if (state.token) return state.token;
    try {
      const t = window.localStorage.getItem(TOKEN_KEY);
      if (t) { state.token = t; return t; }
    } catch {}
    return null;
  }

  function saveSessionToken(token) {
    state.token = token || null;
    try {
      if (token) window.localStorage.setItem(TOKEN_KEY, token);
      else window.localStorage.removeItem(TOKEN_KEY);
    } catch {}
  }

  const $ = (id) => document.getElementById(id);
  const ic = (name, cls = 'ic-sm') => (window.svgIcon ? window.svgIcon(name, cls) : '');

  function renderIcons(root = document) {
    if (window.hydrateIcons) window.hydrateIcons(root);
  }

  function esc(str = '') {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function formatBytes(b) {
    const n = Number(b) || 0;
    if (!n) return 'N/A';
    if (n < 1024) return `${n} B`;
    if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / 1048576).toFixed(2)} MB`;
  }

  function toast(msg, type = 'ok') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `${ic(type === 'err' ? 'alert-circle' : 'check-circle', 'ic-sm')}<span>${esc(msg)}</span>`;
    $('toastStack').appendChild(el);
    setTimeout(() => el.remove(), 3500);
  }

  function showInlineAlert(boxId, textId, msg, type = 'err') {
    const box = $(boxId);
    const txt = $(textId);
    if (!box || !txt) return;
    if (!msg) {
      box.classList.add('hidden');
      box.classList.remove('ok');
      txt.textContent = '';
      return;
    }
    txt.textContent = msg;
    box.classList.toggle('ok', type === 'ok');
    box.classList.remove('hidden');
    try { box.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch {}
  }

  async function api(url, opts = {}) {
    const token = getSavedToken();
    const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
    if (token && !headers.Authorization) {
      headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetch(url, {
      ...opts,
      headers,
      credentials: 'same-origin',
      body: opts.body && typeof opts.body !== 'string' ? JSON.stringify(opts.body) : opts.body
    });
    const data = await res.json().catch(() => ({ ok: false, error: 'Invalid server response' }));
    if (!res.ok || data.ok === false) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  // ==========================================
  // 🎲 DYNAMIC FLUCTUATING ACTIVE BOTS COUNTER (Login/Landing)
  // ==========================================
  function updatePublicActiveCounter() {
    const delta = Math.floor(Math.random() * 7) - 3;
    let next = state.displayActiveBots + delta;
    if (next < 28) next = 29 + Math.floor(Math.random() * 5);
    if (next > 56) next = 51 - Math.floor(Math.random() * 5);
    state.displayActiveBots = next;

    const isBn = (state.homeLang || 'en') === 'bn';
    const label = isBn ? `${next}টি বট এখন অ্যাক্টিভ` : `${next} Bots Active Now`;
    if ($('publicOnlineCount')) $('publicOnlineCount').textContent = label;
    if ($('mobileOnlineCount')) $('mobileOnlineCount').textContent = label;
  }

  function startPublicCounterLoop() {
    updatePublicActiveCounter();
    setInterval(updatePublicActiveCounter, 4500);
  }

  // ==========================================
  // 🌐 HOMEPAGE EN / বাংলা LANGUAGE SWITCHER (Auth Landing Only)
  // ==========================================
  const HOME_I18N = {
    en: {
      brandTagline: 'SuperBotTG — Next-Gen Telegram Multi-Bot Platform',
      heroEyebrow: 'SuperBotTG v4.6 Pro · Free Multi-Bot Cloud',
      heroHeadline: 'Build, Host &amp; Automate Your <span class="grad-text">Telegram SuperBot</span> in 30 Seconds',
      heroSub: 'Deploy unlimited personal Sub-Bots with just your Telegram User ID and @BotFather Token — zero license keys, zero coding required. Manage 120+ live commands, 17 official marketplace plugins, Multi-Model AI Studio, Islamic suite, auto-downloaders & scheduled channel posts right from one crisp dashboard.',
      metricCmds: 'Live Commands',
      metricPlugins: 'Official Plugins',
      metricAi: 'Groq · Cohere · CF',
      metricBots: 'Sub-Bots Hosted',
      feat1Title: 'Unlimited Personal Sub-Bots',
      feat1Desc: 'Zero license keys. Just paste your Telegram UID + @BotFather token and go live instantly.',
      feat2Title: 'AES-256-GCM Encrypted Vault',
      feat2Desc: 'Every bot token is encrypted immediately and never exposed in plaintext, logs, or ZIP backups.',
      feat3Title: '120+ Commands & 17 Plugins',
      feat3Desc: 'Auto-DL (YT/FB/TikTok/Song), Multi-Photo PDF, File Store Wizard, Group Auto-Mod & Quiz Games.',
      feat4Title: 'Multi-Model AI & Islamic Suite',
      feat4Desc: 'Groq 120B, Cohere A+, Cloudflare AI + AlAdhan Prayer, Qibla Compass, Hijri & Al-Quran Audio.',
      feat5Title: 'Scheduled Auto-Post & Broadcast',
      feat5Desc: 'Automate daily, interval & one-time posts to groups/channels with photos, buttons & auto-pin.',
      feat6Title: 'Live Console & Full Control',
      feat6Desc: 'Pterodactyl-style ANSI console, custom /commands builder, 1-click backups & hot-reload.',
      stepsHeading: 'HOW IT WORKS — 3 SIMPLE STEPS',
      step1Title: 'Create Free Account',
      step1Desc: 'Pick a username & password in 10 seconds.',
      step2Title: 'Add UID & Bot Token',
      step2Desc: 'Encrypted with AES-256-GCM automatically.',
      step3Title: 'Customize & Launch',
      step3Desc: 'Toggle 120+ commands, plugins & branding live.',
      linkOpenSource: 'Open Source on GitHub',
      authSubtitle: 'Access your personal bot control panel',
      mobileEnc: 'AES-256 Protected',
      tabSignIn: 'Sign In',
      tabCreate: 'Create Account',
      lblUsername: 'Username',
      lblPassword: 'Password',
      phLoginUser: 'Enter your username',
      phLoginPass: 'Enter your password',
      btnSignIn: 'Sign In to Dashboard',
      noAccountYet: 'New to CatHaxor Bot Cloud?',
      createFreeNow: 'Create Free Account',
      regPaused: 'Registrations are currently paused by the server administrator.',
      perk1: 'Free Forever',
      perk2: 'Unlimited Sub-Bots',
      perk3: '120+ Commands',
      lblChooseUser: 'Choose Username',
      hintUser: '3–24 chars (a-z, 0-9, _)',
      phRegUser: 'e.g. cathaxor_dev',
      lblChoosePass: 'Choose Password',
      hintMinPass: 'Min 6 characters',
      phRegPass: 'Create a strong password',
      lblConfirmPass: 'Confirm Password',
      phRegConfirm: 'Re-enter your password',
      agreementText: '<strong>Security &amp; Cloud Hosting Agreement:</strong> All Bot Tokens are protected with <b>AES-256-GCM encryption</b> (never exposed in plaintext or leaked). I acknowledge this runs on a <b>self-hosted community cloud server</b>, so brief maintenance or power-related downtime may occasionally occur.',
      btnCreateAccount: 'Create Free Account',
      haveAccount: 'Already have an account?',
      signInNow: 'Sign In',
      footSecured: 'Secured by Cloudflare & AES-256-GCM Encryption'
    },
    bn: {
      brandTagline: 'SuperBotTG — আধুনিক টেলিগ্রাম মাল্টি-বট ক্লাউড প্ল্যাটফর্ম',
      heroEyebrow: 'SuperBotTG v4.6 Pro · ফ্রি মাল্টি-বট ক্লাউড',
      heroHeadline: 'মাত্র ৩০ সেকেন্ডে আপনার নিজস্ব <span class="grad-text">টেলিগ্রাম সুপারবট</span> চালু করুন',
      heroSub: 'কোনো লাইসেন্স কী বা কোডিং ছাড়াই শুধুমাত্র আপনার Telegram User ID এবং @BotFather Token দিয়ে আনলিমিটেড পার্সোনাল সাব-বট হোস্ট করুন। ১২০+ লাইভ কমান্ড, ১৭টি অফিশিয়াল মার্কেটপ্লেস প্লাগইন, মাল্টি-মডেল AI স্টুডিও, ইসলামিক স্যুট, অটো-ডাউনলোডার ও শিডিউলড চ্যানেল পোস্ট—সবকিছু কন্ট্রোল করুন একটি আধুনিক ওয়েব ড্যাশবোর্ড থেকে।',
      metricCmds: 'লাইভ কমান্ড',
      metricPlugins: 'অফিশিয়াল প্লাগইন',
      metricAi: 'Groq · Cohere · CF',
      metricBots: 'ফ্রি সাব-বট হোস্টিং',
      feat1Title: 'আনলিমিটেড পার্সোনাল সাব-বট',
      feat1Desc: 'কোনো লাইসেন্স কী লাগবে না। শুধু Telegram UID ও @BotFather টোকেন দিলেই সাথে সাথে বট চালু হবে।',
      feat2Title: 'AES-256-GCM এনক্রিপ্টেড ভল্ট',
      feat2Desc: 'প্রতিটি বট টোকেন সাথে সাথে এনক্রিপ্ট হয়ে সেভ হয়—কখনো প্লেইনটেক্সটে বা ব্যাকআপে লিক হবে না।',
      feat3Title: '১২০+ কমান্ড ও ১৭টি প্লাগইন',
      feat3Desc: 'অটো ভিডিও/গান ডাউনলোডার, ছবি থেকে PDF, File Store উইজার্ড, গ্রুপ অটো-মড ও কুইজ গেমস।',
      feat4Title: 'মাল্টি-মডেল AI ও ইসলামিক স্যুট',
      feat4Desc: 'Groq 120B, Cohere A+, Cloudflare AI + নামাজের সময়, ক্বিবলা কম্পাস, হিজরি ও কুরআন অডিও।',
      feat5Title: 'শিডিউলড অটো-পোস্ট ও ব্রডকাস্ট',
      feat5Desc: 'গ্রুপ বা চ্যানেলে প্রতিদিন নির্দিষ্ট সময়ে ছবি, বাটন ও অটো-পিনসহ অটোমেটিক পোস্ট পাঠান।',
      feat6Title: 'লাইভ কনসোল ও ফুল কন্ট্রোল',
      feat6Desc: 'Pterodactyl স্টাইলের লাইভ কনসোল, কাস্টম কমান্ড বিল্ডার, ১-ক্লিক ব্যাকআপ ও লাইভ এডিট।',
      stepsHeading: 'কীভাবে শুরু করবেন — মাত্র ৩টি সহজ ধাপ',
      step1Title: 'ফ্রি অ্যাকাউন্ট খুলুন',
      step1Desc: '১০ সেকেন্ডে ইউজারনেম ও পাসওয়ার্ড সেট করুন।',
      step2Title: 'UID ও বট টোকেন দিন',
      step2Desc: 'AES-256-GCM এনক্রিপশনে নিরাপদে যুক্ত হবে।',
      step3Title: 'কাস্টমাইজ ও লাইভ করুন',
      step3Desc: '১২০+ কমান্ড, প্লাগইন ও ব্র্যান্ডিং নিয়ন্ত্রণ করুন।',
      linkOpenSource: 'গিটহাবে ওপেন সোর্স',
      authSubtitle: 'আপনার পার্সোনাল বট কন্ট্রোল প্যানেলে প্রবেশ করুন',
      mobileEnc: 'AES-256 সুরক্ষিত',
      tabSignIn: 'সাইন ইন',
      tabCreate: 'নতুন অ্যাকাউন্ট',
      lblUsername: 'ইউজারনেম',
      lblPassword: 'পাসওয়ার্ড',
      phLoginUser: 'আপনার ইউজারনেম লিখুন',
      phLoginPass: 'আপনার পাসওয়ার্ড লিখুন',
      btnSignIn: 'ড্যাশবোর্ডে লগইন করুন',
      noAccountYet: 'CatHaxor Bot Cloud-এ নতুন?',
      createFreeNow: 'ফ্রি অ্যাকাউন্ট খুলুন',
      regPaused: 'অ্যাডমিন বর্তমানে নতুন রেজিস্ট্রেশন সাময়িকভাবে বন্ধ রেখেছেন।',
      perk1: 'সম্পূর্ণ ফ্রি',
      perk2: 'আনলিমিটেড সাব-বট',
      perk3: '১২০+ কমান্ড',
      lblChooseUser: 'ইউজারনেম নির্বাচন করুন',
      hintUser: '৩–২৪ অক্ষর (a-z, 0-9, _)',
      phRegUser: 'যেমন: cathaxor_dev',
      lblChoosePass: 'পাসওয়ার্ড দিন',
      hintMinPass: 'কমপক্ষে ৬ অক্ষর',
      phRegPass: 'একটি শক্তিশালী পাসওয়ার্ড দিন',
      lblConfirmPass: 'পাসওয়ার্ড নিশ্চিত করুন',
      phRegConfirm: 'পুনরায় পাসওয়ার্ডটি লিখুন',
      agreementText: '<strong>সিকিউরিটি ও ক্লাউড হোস্টিং এগ্রিমেন্ট:</strong> সব বট টোকেন <b>AES-256-GCM এনক্রিপশনে</b> সম্পূর্ণ নিরাপদ থাকবে এবং কখনো লিক হবে না। আমি জানি এটি একটি <b>সেলফ-হোস্টেড কমিউনিটি ক্লাউড সার্ভার</b>, তাই লোডশেডিং বা মেইনটেনেন্সের কারণে মাঝে মধ্যে সাময়িক ডাউনটাইম হতে পারে।',
      btnCreateAccount: 'ফ্রি অ্যাকাউন্ট তৈরি করুন',
      haveAccount: 'আগে থেকেই অ্যাকাউন্ট আছে?',
      signInNow: 'সাইন ইন করুন',
      footSecured: 'Cloudflare ও AES-256-GCM এনক্রিপশন দ্বারা সুরক্ষিত'
    }
  };

  function applyHomeLang(lang) {
    const pick = lang === 'bn' ? 'bn' : 'en';
    state.homeLang = pick;
    document.documentElement.dataset.homeLang = pick;
    try { localStorage.setItem('sb_home_lang', pick); } catch {}
    const dict = HOME_I18N[pick];
    document.querySelectorAll('.lang-btn[data-lang]').forEach(b => b.classList.toggle('active', b.dataset.lang === pick));
    document.querySelectorAll('#authView [data-i18n]').forEach(el => {
      const k = el.dataset.i18n;
      if (dict[k] !== undefined) el.textContent = dict[k];
    });
    document.querySelectorAll('#authView [data-i18n-html]').forEach(el => {
      const k = el.dataset.i18nHtml;
      if (dict[k] !== undefined) el.innerHTML = dict[k];
    });
    document.querySelectorAll('#authView [data-i18n-ph]').forEach(el => {
      const k = el.dataset.i18nPh;
      if (dict[k] !== undefined) el.placeholder = dict[k];
    });
    updatePublicActiveCounter();
  }

  document.querySelectorAll('.lang-btn[data-lang]').forEach(btn => {
    btn.addEventListener('click', () => applyHomeLang(btn.dataset.lang));
  });

  // Live Username & Password-Match hints inside Create Account
  if ($('regUser')) {
    $('regUser').addEventListener('input', () => {
      const v = ($('regUser').value || '').trim();
      const hint = $('regUserHint');
      if (!hint) return;
      const isBn = state.homeLang === 'bn';
      if (!v) {
        hint.textContent = isBn ? '৩–২৪ অক্ষর (a-z, 0-9, _)' : '3–24 chars (a-z, 0-9, _)';
        hint.style.color = '';
      } else if (/^[a-zA-Z0-9_]{3,24}$/.test(v)) {
        hint.textContent = isBn ? '✓ সঠিক ইউজারনেম' : '✓ Looks great';
        hint.style.color = '#059669';
      } else {
        hint.textContent = isBn ? 'শুধু ইংরেজি অক্ষর, সংখ্যা ও _' : 'Use 3–24 letters, digits or _';
        hint.style.color = '#d97706';
      }
    });
  }
  function syncPwMatchHint() {
    const p1 = $('regPass')?.value || '';
    const p2 = $('regPassConfirm')?.value || '';
    const lbl = $('pwMatchLabel');
    if (!lbl) return;
    const isBn = state.homeLang === 'bn';
    if (!p2) { lbl.textContent = ''; lbl.style.color = ''; return; }
    if (p1 === p2) {
      lbl.textContent = isBn ? '✓ পাসওয়ার্ড মিলেছে' : '✓ Passwords match';
      lbl.style.color = '#059669';
    } else {
      lbl.textContent = isBn ? '✕ পাসওয়ার্ড মেলেনি' : '✕ Does not match';
      lbl.style.color = '#dc2626';
    }
  }
  if ($('regPassConfirm')) $('regPassConfirm').addEventListener('input', syncPwMatchHint);
  if ($('regPass')) $('regPass').addEventListener('input', syncPwMatchHint);

  // ==========================================
  // 👁️ PASSWORD VISIBILITY TOGGLES & STRENGTH METER
  // ==========================================
  document.querySelectorAll('[data-toggle-pw]').forEach(btn => {
    btn.addEventListener('click', () => {
      const input = $(btn.dataset.togglePw);
      if (!input) return;
      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      btn.innerHTML = ic(showing ? 'eye' : 'eye-off', 'ic-sm');
      input.focus();
    });
  });

  if ($('regPass')) {
    $('regPass').addEventListener('input', () => {
      const val = $('regPass').value || '';
      const bar = $('pwStrengthBar');
      const lbl = $('pwStrengthLabel');
      if (!val) {
        bar.style.width = '0%';
        lbl.textContent = 'Min 6 characters';
        lbl.style.color = '';
        return;
      }
      let score = 0;
      if (val.length >= 6) score++;
      if (val.length >= 10) score++;
      if (/[A-Z]/.test(val) && /[a-z]/.test(val)) score++;
      if (/\d/.test(val)) score++;
      if (/[^a-zA-Z0-9]/.test(val)) score++;

      if (val.length < 6 || score <= 1) {
        bar.style.width = '28%';
        bar.style.background = '#dc2626';
        lbl.textContent = 'Too short / Weak';
        lbl.style.color = '#dc2626';
      } else if (score <= 3) {
        bar.style.width = '64%';
        bar.style.background = '#d97706';
        lbl.textContent = 'Good password';
        lbl.style.color = '#d97706';
      } else {
        bar.style.width = '100%';
        bar.style.background = '#059669';
        lbl.textContent = 'Strong password';
        lbl.style.color = '#059669';
      }
    });
  }

  // Clear inline auth errors as soon as user starts typing again
  ['loginUser', 'loginPass', 'regUser', 'regPass', 'regPassConfirm', 'regAgree'].forEach(id => {
    const el = $(id);
    if (el) el.addEventListener('input', () => showInlineAlert('authAlert', 'authAlertText', ''));
  });

  // ==========================================
  // 🌐 SITE BOOT & AUTH
  // ==========================================
  async function loadSiteInfo() {
    try {
      const data = await api('/api/site');
      const site = data.site;
      state.allowRegistration = site.allowRegistration !== false;
      const title = site.siteTitle || 'CatHaxor Bot Cloud';
      $('authSiteTitle').textContent = title;
      if ($('authBrandTopTitle')) $('authBrandTopTitle').textContent = title;
      $('navSiteTitle').textContent = title;
      if ($('regPausedNotice')) {
        $('regPausedNotice').classList.toggle('hidden', state.allowRegistration);
      }
      if ($('regSubmitBtn')) {
        $('regSubmitBtn').disabled = !state.allowRegistration;
      }
      if (site.noticeEnabled && site.noticeText) {
        $('globalNoticeText').textContent = site.noticeText;
        $('globalNotice').classList.remove('hidden');
      } else {
        $('globalNotice').classList.add('hidden');
      }
    } catch {}
  }

  async function checkSession() {
    renderIcons();
    let savedLang = 'en';
    try { savedLang = localStorage.getItem('sb_home_lang') || 'en'; } catch {}
    applyHomeLang(savedLang);
    startPublicCounterLoop();
    await loadSiteInfo();
    try {
      const data = await api('/api/auth/me');
      if (data.user) await enterDashboard(data.user);
      else {
        saveSessionToken(null);
        $('authView').classList.remove('hidden');
        $('appView').classList.add('hidden');
      }
    } catch {
      $('authView').classList.remove('hidden');
      $('appView').classList.add('hidden');
    }
  }

  async function enterDashboard(user) {
    state.user = user;
    showInlineAlert('authAlert', 'authAlertText', '');
    $('authView').classList.add('hidden');
    $('appView').classList.remove('hidden');
    $('navUserBadge').textContent = `${user.displayName} • ${user.role.toUpperCase()}`;
    $('adminNavGroup').classList.toggle('hidden', user.role !== 'superadmin');

    try {
      await refreshBots();
    } catch (err) {
      toast(err.message || 'Could not load bots list.', 'err');
    }
    switchPanel('overview');
    if (user.role === 'superadmin') {
      api('/api/marketplace/requests').then(d => {
        const pending = d?.pendingCount || 0;
        if ($('navPendingReqBadge')) {
          $('navPendingReqBadge').textContent = String(pending);
          $('navPendingReqBadge').classList.toggle('hidden', pending <= 0);
        }
      }).catch(() => {});
    }
  }

  function switchAuthTab(tab) {
    document.querySelectorAll('[data-auth-tab]').forEach(b => b.classList.toggle('active', b.dataset.authTab === tab));
    showInlineAlert('authAlert', 'authAlertText', '');
    $('loginForm').classList.toggle('hidden', tab !== 'login');
    $('registerForm').classList.toggle('hidden', tab !== 'register');
  }
  document.querySelectorAll('[data-auth-tab]').forEach(btn => {
    btn.addEventListener('click', () => switchAuthTab(btn.dataset.authTab));
  });
  document.querySelectorAll('[data-jump-auth-tab]').forEach(btn => {
    btn.addEventListener('click', () => switchAuthTab(btn.dataset.jumpAuthTab));
  });

  $('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    showInlineAlert('authAlert', 'authAlertText', '');

    const username = ($('loginUser').value || '').trim();
    const password = $('loginPass').value || '';
    if (!username || !password) {
      showInlineAlert('authAlert', 'authAlertText', 'Please enter both username and password.');
      return;
    }

    const btn = $('loginSubmitBtn');
    btn.disabled = true;
    btn.innerHTML = '<span>Signing In...</span>';
    try {
      const data = await api('/api/auth/login', {
        method: 'POST',
        body: { username, password }
      });
      if (data.token) saveSessionToken(data.token);
      toast('Welcome back!');
      $('loginForm').reset();
      await enterDashboard(data.user);
    } catch (err) {
      showInlineAlert('authAlert', 'authAlertText', err.message);
      toast(err.message, 'err');
    } finally {
      btn.disabled = false;
      const lbl = HOME_I18N[state.homeLang || 'en'].btnSignIn;
      btn.innerHTML = `<span data-i18n="btnSignIn">${lbl}</span>${ic('arrow-right', 'ic-sm')}`;
    }
  });

  $('registerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    showInlineAlert('authAlert', 'authAlertText', '');

    const username = ($('regUser').value || '').trim();
    const password = $('regPass').value || '';
    const confirmPw = $('regPassConfirm').value || '';
    const agreedTerms = $('regAgree').checked;

    if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)) {
      showInlineAlert('authAlert', 'authAlertText', 'Username must be 3–24 characters using only letters, numbers, and underscore (_).');
      $('regUser').focus();
      return;
    }
    if (password.length < 6) {
      showInlineAlert('authAlert', 'authAlertText', 'Password must be at least 6 characters long.');
      $('regPass').focus();
      return;
    }
    if (password !== confirmPw) {
      showInlineAlert('authAlert', 'authAlertText', 'Passwords do not match. Please re-enter carefully.');
      $('regPassConfirm').focus();
      return;
    }
    if (!agreedTerms) {
      showInlineAlert('authAlert', 'authAlertText', 'Please tick the Security & Self-Hosted Agreement checkbox to continue.');
      return;
    }

    const btn = $('regSubmitBtn');
    btn.disabled = true;
    btn.innerHTML = '<span>Creating Account...</span>';
    try {
      const data = await api('/api/auth/register', {
        method: 'POST',
        body: { username, password, agreedTerms }
      });
      if (data.token) saveSessionToken(data.token);
      toast('Account created successfully!');
      $('registerForm').reset();
      if ($('pwStrengthBar')) $('pwStrengthBar').style.width = '0%';
      await enterDashboard(data.user);
    } catch (err) {
      showInlineAlert('authAlert', 'authAlertText', err.message);
      toast(err.message, 'err');
    } finally {
      btn.disabled = !state.allowRegistration;
      const lbl = HOME_I18N[state.homeLang || 'en'].btnCreateAccount;
      btn.innerHTML = `${ic('sparkles', 'ic-sm')}<span data-i18n="btnCreateAccount">${lbl}</span>`;
    }
  });

  $('logoutBtn').addEventListener('click', async () => {
    closeLogStream();
    closeSidebar();
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    saveSessionToken(null);
    state.user = null;
    state.bots = [];
    state.activeBotId = null;
    $('appView').classList.add('hidden');
    $('authView').classList.remove('hidden');
    toast('Signed out.');
  });

  // ==========================================
  // 🔐 ACCOUNT & CHANGE PASSWORD MODAL
  // ==========================================
  function openAccountModal() {
    closeSidebar();
    showInlineAlert('accountModalAlert', 'accountModalAlertText', '');
    $('changePasswordForm').reset();
    $('accountModal').classList.remove('hidden');
  }
  function closeAccountModal() {
    $('accountModal').classList.add('hidden');
  }

  $('openAccountModalBtn').addEventListener('click', openAccountModal);
  if ($('admOpenPasswordBtn')) $('admOpenPasswordBtn').addEventListener('click', openAccountModal);
  $('closeAccountModal').addEventListener('click', closeAccountModal);
  $('accountModal').addEventListener('click', (e) => { if (e.target === $('accountModal')) closeAccountModal(); });

  $('changePasswordForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    showInlineAlert('accountModalAlert', 'accountModalAlertText', '');

    const currentPassword = $('cpCurrentPass').value || '';
    const newUsername = ($('cpNewUser').value || '').trim();
    const newPassword = $('cpNewPass').value || '';
    const confirmPass = $('cpConfirmPass').value || '';

    if (!currentPassword) {
      showInlineAlert('accountModalAlert', 'accountModalAlertText', 'Please enter your current password.');
      return;
    }
    if (!newUsername && !newPassword) {
      showInlineAlert('accountModalAlert', 'accountModalAlertText', 'Enter a new password or new username to update.');
      return;
    }
    if (newPassword && newPassword.length < 6) {
      showInlineAlert('accountModalAlert', 'accountModalAlertText', 'New password must be at least 6 characters long.');
      return;
    }
    if (newPassword && newPassword !== confirmPass) {
      showInlineAlert('accountModalAlert', 'accountModalAlertText', 'New password and confirmation do not match.');
      return;
    }

    const btn = $('cpSubmitBtn');
    btn.disabled = true;
    btn.innerHTML = '<span>Updating...</span>';
    try {
      const data = await api('/api/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newUsername, newPassword }
      });
      if (data.token) saveSessionToken(data.token);
      state.user = data.user;
      $('navUserBadge').textContent = `${data.user.displayName} • ${data.user.role.toUpperCase()}`;
      toast('Account credentials updated successfully!');
      closeAccountModal();
    } catch (err) {
      showInlineAlert('accountModalAlert', 'accountModalAlertText', err.message);
      toast(err.message, 'err');
    } finally {
      btn.disabled = false;
      btn.innerHTML = `${ic('save', 'ic-sm')}<span>Update Credentials</span>`;
    }
  });

  // ==========================================
  // 🤖 BOTS LIST & CUSTOM WORKSPACE SWITCHER
  // ==========================================
  function closeBotDropdown() {
    $('botDropdown')?.classList.remove('open');
    $('botDropdownMenu')?.classList.add('hidden');
    $('botDropdownBtn')?.setAttribute('aria-expanded', 'false');
  }

  function renderBotDropdown() {
    const menu = $('botDropdownMenu');
    if (!menu) return;
    menu.innerHTML = '';

    const active = getActiveBot();
    if (!active) {
      $('botDdDot').className = 'bot-dd-dot stopped';
      $('botDdName').textContent = 'No bots deployed';
      $('botDdSub').textContent = 'Click + New to launch';
      menu.innerHTML = '<div class="muted-sm" style="padding:10px;text-align:center;">No bots yet</div>';
      return;
    }

    $('botDdDot').className = `bot-dd-dot ${active.status || 'stopped'}`;
    $('botDdName').textContent = active.settings?.botName || active.botFirstName || `@${active.botUsername}`;
    $('botDdSub').textContent = `@${active.botUsername}${active.isSubBot ? '' : ' • HOST'}`;

    state.bots.forEach(b => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isSelected = b.id === state.activeBotId;
      btn.className = `bot-dd-item${isSelected ? ' active' : ''}`;
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', String(isSelected));
      const label = b.settings?.botName || b.botFirstName || `@${b.botUsername}`;
      btn.innerHTML = `
        <span class="bot-dd-dot ${esc(b.status || 'stopped')}"></span>
        <span class="bot-dd-text min-w-0">
          <span class="bot-dd-name truncate">${esc(label)}</span>
          <span class="bot-dd-sub truncate">@${esc(b.botUsername)}</span>
        </span>
        ${b.isSubBot ? '' : '<span class="bot-dd-tag">HOST</span>'}
        ${isSelected ? `<span class="bot-dd-check">${ic('check', 'ic-xs')}</span>` : ''}
      `;
      btn.addEventListener('click', () => {
        state.activeBotId = b.id;
        closeBotDropdown();
        renderBotDropdown();
        updateActiveBotUI();
        loadActivePanelData();
      });
      menu.appendChild(btn);
    });
  }

  $('botDropdownBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    const dd = $('botDropdown');
    const menu = $('botDropdownMenu');
    const willOpen = menu.classList.contains('hidden');
    dd.classList.toggle('open', willOpen);
    menu.classList.toggle('hidden', !willOpen);
    $('botDropdownBtn').setAttribute('aria-expanded', String(willOpen));
  });

  document.addEventListener('click', (e) => {
    if (!$('botDropdown')?.contains(e.target)) closeBotDropdown();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeBotDropdown();
  });

  async function refreshBots(preferredId = null) {
    const data = await api('/api/bots');
    state.bots = data.bots || [];

    if (state.bots.length === 0) {
      state.activeBotId = null;
      renderBotDropdown();
      updateActiveBotUI();
      return;
    }

    if (preferredId && state.bots.some(b => b.id === preferredId)) state.activeBotId = preferredId;
    else if (!state.activeBotId || !state.bots.some(b => b.id === state.activeBotId)) state.activeBotId = state.bots[0].id;

    renderBotDropdown();
    updateActiveBotUI();
  }

  function getActiveBot() {
    return state.bots.find(b => b.id === state.activeBotId) || null;
  }

  function setStatusBadge(status, label) {
    const badge = $('botStatusBadge');
    badge.className = `status-pill ${status}`;
    badge.querySelector('.status-text').textContent = label;
  }

  function updateActiveBotUI() {
    const bot = getActiveBot();
    const isAdminTab = state.activePanel === 'admin' || state.activePanel === 'updater';

    if (!bot) {
      $('activeBotSubtitle').textContent = 'Deploy a personal Sub-Bot to begin';
      setStatusBadge('stopped', 'NO BOT');
      if (!isAdminTab) {
        document.querySelectorAll('.panel-section').forEach(s => s.classList.add('hidden'));
        $('emptyBotState').classList.remove('hidden');
      }
      return;
    }

    $('emptyBotState').classList.add('hidden');
    $('activeBotSubtitle').textContent = `@${bot.botUsername} • UID: ${bot.ownerTelegramId}`;
    setStatusBadge(bot.status, bot.status.toUpperCase());

    $('statUsers').textContent = bot.stats.users;
    $('statGroups').textContent = bot.stats.groups;
    $('statCmds').textContent = `${bot.stats.activeCommands}/${bot.stats.totalCommands}`;
    $('statFiles').textContent = bot.stats.files;

    // Sync Executive Overview Hero Banner
    if ($('heroBotName')) $('heroBotName').textContent = bot.settings?.botName || bot.botFirstName || 'SuperBotTG';
    if ($('heroRolePill')) $('heroRolePill').textContent = bot.isSubBot ? 'SUB-BOT' : 'HOST MAIN';
    if ($('heroBotHandle')) $('heroBotHandle').textContent = `@${bot.botUsername}`;
    if ($('heroBotOwner')) $('heroBotOwner').textContent = `UID: ${bot.ownerTelegramId}`;
    if ($('heroTelegramLink')) {
      const hasUser = bot.botUsername && bot.botUsername !== 'pending';
      $('heroTelegramLink').href = hasUser ? `https://t.me/${encodeURIComponent(bot.botUsername)}` : 'https://t.me/';
      $('heroTelegramLink').classList.toggle('hidden', !hasUser);
    }

    $('infoBotUser').textContent = `@${bot.botUsername}`;
    $('infoOwnerUid').textContent = bot.ownerTelegramId;
    $('editOwnerUid').value = bot.ownerTelegramId || '';
    $('editBotToken').value = '';
    $('subBotEditArea').classList.toggle('hidden', !bot.isSubBot);

    if (bot.lastError) {
      $('botErrorBanner').textContent = `Last Error: ${bot.lastError}`;
      $('botErrorBanner').classList.remove('hidden');
    } else {
      $('botErrorBanner').classList.add('hidden');
    }

    $('setBotName').value = bot.settings.botName || '';
    $('setBrandFooter').value = bot.settings.brandFooter || '';
    $('setWelcomeMsg').value = bot.settings.welcomeMessage || '';
    $('setAntiLink').checked = bot.settings.antiLink !== false;
    $('setAutoDl').checked = bot.settings.autoDownloader !== false;

    renderCommandsGrid(bot);
  }

  // ==========================================
  // 🧭 NAVIGATION & MOBILE DRAWER
  // ==========================================
  const PANEL_TITLES = {
    overview: 'Overview & Power',
    console: 'Live Bot Console',
    commands: 'Commands On/Off',
    custom: 'Custom Commands Builder',
    marketplace: 'Plugin & Bot Marketplace',
    branding: 'Branding & Group Settings',
    roles: 'Admins & VIPs',
    broadcast: 'Web Broadcast Engine',
    scheduler: 'Scheduled Auto-Posts',
    filestore: 'TG File Store Manager',
    admin: 'Superadmin Admin Panel',
    studio: 'Web Code Studio (Live Hot-Reload)',
    updater: 'GitHub ZIP Updater'
  };

  function openSidebar() {
    $('sidebar').classList.add('open');
    $('sidebarBackdrop').classList.remove('hidden');
    document.body.classList.add('drawer-open');
  }
  function closeSidebar() {
    $('sidebar').classList.remove('open');
    $('sidebarBackdrop').classList.add('hidden');
    document.body.classList.remove('drawer-open');
  }

  $('openSidebarBtn').addEventListener('click', openSidebar);
  $('closeSidebarBtn').addEventListener('click', closeSidebar);
  $('sidebarBackdrop').addEventListener('click', closeSidebar);
  $('mbMoreBtn').addEventListener('click', openSidebar);

  function switchPanel(panel) {
    state.activePanel = panel;
    $('panelTitle').textContent = PANEL_TITLES[panel] || 'Dashboard';

    document.querySelectorAll('.nav-item, .mb-item[data-panel]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.panel === panel);
    });

    document.querySelectorAll('.panel-section').forEach(sec => sec.classList.add('hidden'));
    closeSidebar();
    if (window.scrollY > 40) window.scrollTo({ top: 0, behavior: 'smooth' });

    const isGlobalTab = panel === 'admin' || panel === 'updater' || panel === 'marketplace' || panel === 'studio';
    const isSuperHostConsole = panel === 'console' && state.user?.role === 'superadmin';
    if (!getActiveBot() && !isGlobalTab && !isSuperHostConsole) {
      $('emptyBotState').classList.remove('hidden');
      closeLogStream();
      return;
    }

    $('emptyBotState').classList.add('hidden');
    const target = $(`panel-${panel}`);
    if (target) target.classList.remove('hidden');

    if (panel === 'console') {
      setupConsolePanel();
      openLogStream();
    } else {
      closeLogStream();
    }

    loadActivePanelData();
  }

  async function loadActivePanelData() {
    const bot = getActiveBot();
    if (state.activePanel === 'custom' && bot) await loadCustomCommands();
    if (state.activePanel === 'roles' && bot) await loadRoles();
    if (state.activePanel === 'scheduler' && bot) await loadSchedules();
    if (state.activePanel === 'filestore' && bot) await loadFileStore();
    if (state.activePanel === 'console' && state.consoleMode === 'bot' && bot) openLogStream();
    if (state.activePanel === 'marketplace') await loadMarketplace();
    if (state.activePanel === 'studio') await loadStudioFiles();
    if (state.activePanel === 'admin') await loadAdminOverview();
  }

  document.querySelectorAll('.nav-item, .mb-item[data-panel]').forEach(btn => {
    btn.addEventListener('click', () => switchPanel(btn.dataset.panel));
  });

  // ==========================================
  // 🚀 CREATE SUB-BOT MODAL
  // ==========================================
  const openModal = () => { closeSidebar(); $('newBotModal').classList.remove('hidden'); };
  const closeModal = () => $('newBotModal').classList.add('hidden');

  $('openNewBotModalBtn').addEventListener('click', openModal);
  $('topNewBotBtn').addEventListener('click', openModal);
  $('emptyCreateBotBtn').addEventListener('click', openModal);
  $('closeNewBotModal').addEventListener('click', closeModal);
  $('newBotModal').addEventListener('click', (e) => { if (e.target === $('newBotModal')) closeModal(); });

  $('createBotForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('nbSubmitBtn');
    btn.disabled = true;
    btn.innerHTML = '<span>Verifying with Telegram...</span>';
    try {
      const data = await api('/api/bots', {
        method: 'POST',
        body: {
          ownerTelegramId: $('nbOwnerUid').value,
          botToken: $('nbToken').value,
          botName: $('nbName').value,
          agreedTerms: $('nbAgree').checked
        }
      });
      toast(`Bot @${data.bot.botUsername} is now ONLINE!`);
      $('createBotForm').reset();
      closeModal();
      await refreshBots(data.bot.id);
      switchPanel('overview');
    } catch (err) {
      toast(err.message, 'err');
    } finally {
      btn.disabled = false;
      btn.innerHTML = `${ic('check-circle', 'ic-sm')}<span>Verify Token &amp; Launch Bot</span>`;
    }
  });

  // ==========================================
  // ⚡ POWER, CREDENTIALS & BACKUP
  // ==========================================
  async function botPower(action) {
    const bot = getActiveBot();
    if (!bot) return;
    try {
      await api(`/api/bots/${bot.id}/${action}`, { method: 'POST' });
      toast(`Bot ${action} completed!`);
      await refreshBots(bot.id);
    } catch (err) { toast(err.message, 'err'); }
  }

  $('btnStartBot').addEventListener('click', () => botPower('start'));
  $('btnStopBot').addEventListener('click', () => botPower('stop'));
  $('btnRestartBot').addEventListener('click', () => botPower('restart'));
  $('btnBackupBot').addEventListener('click', () => {
    const bot = getActiveBot();
    if (!bot) return;
    const tok = getSavedToken();
    const qs = tok ? `?token=${encodeURIComponent(tok)}` : '';
    window.location.href = `/api/bots/${bot.id}/backup${qs}`;
    toast('Downloading isolated bot backup ZIP...');
  });

  $('btnSaveBotCreds').addEventListener('click', async () => {
    const bot = getActiveBot();
    if (!bot) return;
    try {
      await api(`/api/bots/${bot.id}/config`, {
        method: 'PATCH',
        body: { ownerTelegramId: $('editOwnerUid').value, botToken: $('editBotToken').value }
      });
      toast('Credentials updated and encrypted!');
      await refreshBots(bot.id);
    } catch (err) { toast(err.message, 'err'); }
  });

  $('btnDeleteBot').addEventListener('click', async () => {
    const bot = getActiveBot();
    if (!bot || !confirm(`Permanently delete @${bot.botUsername} and wipe all its stored data?`)) return;
    try {
      await api(`/api/bots/${bot.id}`, { method: 'DELETE' });
      toast('Sub-bot deleted permanently.');
      await refreshBots();
      switchPanel('overview');
    } catch (err) { toast(err.message, 'err'); }
  });

  // ==========================================
  // 💻 PTERODACTYL-STYLE LIVE CONSOLE (ANSI + FULL HOST STREAM + COMMANDS)
  // ==========================================
  const ANSI_FG = {
    30: '#475569', 31: '#f87171', 32: '#4ade80', 33: '#facc15',
    34: '#60a5fa', 35: '#e879f9', 36: '#22d3ee', 37: '#e2e8f0',
    90: '#64748b', 91: '#fca5a5', 92: '#86efac', 93: '#fde047',
    94: '#93c5fd', 95: '#f0abfc', 96: '#67e8f9', 97: '#ffffff'
  };
  const ANSI_BG = {
    40: '#0f172a', 41: '#dc2626', 42: '#16a34a', 43: '#ca8a04',
    44: '#2563eb', 45: '#a21caf', 46: '#0891b2', 47: '#cbd5e1'
  };

  function stripAnsi(str = '') {
    return String(str).replace(/\x1b\[[0-9;]*m/g, '');
  }

  function ansiToHtml(input = '') {
    const raw = String(input);
    const regex = /\x1b\[([0-9;]*)m/g;
    let out = '';
    let lastIndex = 0;
    let openSpan = false;
    let cur = { fg: '', bg: '', bold: false, dim: false };

    const applyStyle = () => {
      if (openSpan) { out += '</span>'; openSpan = false; }
      const styles = [];
      if (cur.fg) styles.push(`color:${cur.fg}`);
      if (cur.bg) styles.push(`background:${cur.bg};padding:0 3px;border-radius:3px`);
      if (cur.bold) styles.push('font-weight:700');
      if (cur.dim) styles.push('opacity:0.7');
      if (styles.length) {
        out += `<span style="${styles.join(';')}">`;
        openSpan = true;
      }
    };

    let m;
    while ((m = regex.exec(raw)) !== null) {
      if (m.index > lastIndex) out += esc(raw.slice(lastIndex, m.index));
      const codes = (m[1] || '0').split(';').map(n => parseInt(n, 10));
      for (let i = 0; i < codes.length; i++) {
        const c = codes[i];
        if (c === 0 || Number.isNaN(c)) {
          cur = { fg: '', bg: '', bold: false, dim: false };
        } else if (c === 1) cur.bold = true;
        else if (c === 2) cur.dim = true;
        else if (c === 22) { cur.bold = false; cur.dim = false; }
        else if (c === 39) cur.fg = '';
        else if (c === 49) cur.bg = '';
        else if (ANSI_FG[c]) cur.fg = ANSI_FG[c];
        else if (ANSI_BG[c]) cur.bg = ANSI_BG[c];
        else if (c === 38 && codes[i + 1] === 2 && i + 4 < codes.length) {
          cur.fg = `rgb(${codes[i + 2]},${codes[i + 3]},${codes[i + 4]})`;
          i += 4;
        } else if (c === 48 && codes[i + 1] === 2 && i + 4 < codes.length) {
          cur.bg = `rgb(${codes[i + 2]},${codes[i + 3]},${codes[i + 4]})`;
          i += 4;
        }
      }
      applyStyle();
      lastIndex = regex.lastIndex;
    }
    if (lastIndex < raw.length) out += esc(raw.slice(lastIndex));
    if (openSpan) out += '</span>';
    return out;
  }

  function formatUptime(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    const p = (n) => String(n).padStart(2, '0');
    return d > 0 ? `${d}d ${p(h)}h ${p(m)}m ${p(r)}s` : `${p(h)}h ${p(m)}m ${p(r)}s`;
  }

  function setStreamStatus(connected, label = 'LIVE') {
    const dot = $('consoleStreamDot');
    const badge = $('consoleStreamBadge');
    if (dot) dot.classList.toggle('off', !connected);
    if (badge) {
      badge.className = `status-pill ${connected ? 'running' : 'stopped'}`;
      badge.innerHTML = `<span class="dot"></span><span>${esc(label)}</span>`;
    }
  }

  function setupConsolePanel() {
    const isSuper = state.user?.role === 'superadmin';
    if (!isSuper) state.consoleMode = 'bot';
    if ($('consoleModeTabs')) $('consoleModeTabs').classList.toggle('hidden', !isSuper);
    if ($('consoleCmdWrap')) $('consoleCmdWrap').classList.toggle('hidden', !(isSuper && state.consoleMode === 'host'));

    document.querySelectorAll('[data-console-mode]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.consoleMode === state.consoleMode);
    });

    const bot = getActiveBot();
    if (isSuper && state.consoleMode === 'host') {
      if ($('consoleHeaderTitle')) $('consoleHeaderTitle').textContent = 'Host Server Full Console';
      if ($('termLabelText')) $('termLabelText').textContent = 'container@superbottg — stdout / stderr / web / all bots';
    } else {
      if ($('consoleHeaderTitle')) $('consoleHeaderTitle').textContent = bot ? `@${bot.botUsername} Live Console` : 'Bot Live Console';
      if ($('termLabelText')) $('termLabelText').textContent = bot ? `bot@${bot.botUsername} — live event stream` : 'bot — stream';
    }
  }

  async function pollConsoleStats() {
    const isSuper = state.user?.role === 'superadmin';
    if (isSuper && state.consoleMode === 'host') {
      try {
        const data = await api('/api/admin/console/stats');
        const s = data.stats;
        if ($('pteroUptime')) $('pteroUptime').textContent = formatUptime(s.uptimeSec);
        if ($('pteroCpu')) $('pteroCpu').textContent = `${s.cpuPercent}% (${s.cpuCores}c)`;
        if ($('pteroCpuBar')) $('pteroCpuBar').style.width = `${Math.min(100, s.cpuPercent)}%`;
        const ramPct = s.totalRamMb ? Math.min(100, (s.ramUsedMb / s.totalRamMb) * 100) : 0;
        if ($('pteroRam')) $('pteroRam').textContent = `${s.ramUsedMb} MB / ${s.totalRamMb} MB`;
        if ($('pteroRamBar')) $('pteroRamBar').style.width = `${Math.max(4, ramPct)}%`;
        if ($('pteroNet')) $('pteroNet').textContent = `Bots ${s.onlineBots}/${s.totalBots} • ${s.httpRequests} req`;
      } catch {}
    } else {
      const bot = getActiveBot();
      if (!bot) return;
      const upSec = bot.startedAt ? Math.floor((Date.now() - bot.startedAt) / 1000) : 0;
      if ($('pteroUptime')) $('pteroUptime').textContent = bot.status === 'running' ? formatUptime(upSec) : 'STOPPED';
      if ($('pteroCpu')) $('pteroCpu').textContent = bot.status.toUpperCase();
      if ($('pteroCpuBar')) $('pteroCpuBar').style.width = bot.status === 'running' ? '100%' : '0%';
      if ($('pteroRam')) $('pteroRam').textContent = `${bot.stats.activeCommands}/${bot.stats.totalCommands} cmds`;
      if ($('pteroRamBar')) $('pteroRamBar').style.width = bot.stats.totalCommands ? `${(bot.stats.activeCommands / bot.stats.totalCommands) * 100}%` : '0%';
      if ($('pteroNet')) $('pteroNet').textContent = `${bot.stats.users} users • ${bot.stats.groups} grp`;
    }
  }

  function appendConsoleEntry(entry, isHostRaw) {
    const box = $('consoleOutput');
    if (!box) return;
    const plain = isHostRaw ? stripAnsi(entry.raw || '') : `[${entry.ts}] [${entry.tag}] ${entry.message}`;
    state.consoleLines.push(plain);
    if (state.consoleLines.length > 600) state.consoleLines.shift();

    const filter = ($('consoleFilterInput')?.value || '').trim().toLowerCase();
    const line = document.createElement('div');
    line.dataset.plain = plain.toLowerCase();
    if (filter && !line.dataset.plain.includes(filter)) line.classList.add('hidden');

    if (isHostRaw) {
      line.className = `log-line ${entry.stream === 'stderr' ? 'stream-stderr' : ''}${filter && !line.dataset.plain.includes(filter) ? ' hidden' : ''}`;
      line.innerHTML = ansiToHtml(entry.raw || '');
    } else {
      line.className = `log-line lvl-${entry.level || 'info'}${filter && !line.dataset.plain.includes(filter) ? ' hidden' : ''}`;
      line.innerHTML = `<span class="log-ts">[${esc(entry.ts)}]</span><span class="log-tag">[${esc(entry.tag)}]</span><span>${esc(entry.message)}</span>`;
    }

    box.appendChild(line);
    while (box.children.length > 600) box.removeChild(box.firstChild);
    if ($('autoScrollCheck')?.checked) box.scrollTop = box.scrollHeight;
  }

  function closeLogStream() {
    if (state.eventSource) { state.eventSource.close(); state.eventSource = null; }
    if (state.consoleStatsTimer) { clearInterval(state.consoleStatsTimer); state.consoleStatsTimer = null; }
    setStreamStatus(false, 'OFFLINE');
  }

  function openLogStream() {
    closeLogStream();
    setupConsolePanel();

    const isSuperHost = state.user?.role === 'superadmin' && state.consoleMode === 'host';
    const bot = getActiveBot();
    if (!isSuperHost && !bot) return;

    const box = $('consoleOutput');
    box.innerHTML = '';
    state.consoleLines = [];

    const tok = getSavedToken();
    const qs = tok ? `?token=${encodeURIComponent(tok)}` : '';
    const streamUrl = isSuperHost
      ? `/api/admin/console/stream${qs}`
      : `/api/bots/${bot.id}/logs/stream${qs}`;

    setStreamStatus(true, 'CONNECTING');
    const es = new EventSource(streamUrl);
    state.eventSource = es;

    es.onopen = () => setStreamStatus(true, 'LIVE');
    es.onerror = () => setStreamStatus(false, 'RECONNECTING');

    es.onmessage = (ev) => {
      try {
        const entry = JSON.parse(ev.data);
        appendConsoleEntry(entry, isSuperHost);
      } catch {}
    };

    pollConsoleStats();
    state.consoleStatsTimer = setInterval(pollConsoleStats, 2000);
  }

  // Console mode switch (Host Full Console vs Selected Bot)
  document.querySelectorAll('[data-console-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.consoleMode = btn.dataset.consoleMode;
      openLogStream();
    });
  });

  // Console Power Buttons
  $('conStartBtn').addEventListener('click', () => botPower('start'));
  $('conRestartBtn').addEventListener('click', () => botPower('restart'));
  $('conStopBtn').addEventListener('click', () => botPower('stop'));

  // Console Filter, Copy, Download, Clear
  if ($('consoleFilterInput')) {
    $('consoleFilterInput').addEventListener('input', () => {
      const q = ($('consoleFilterInput').value || '').trim().toLowerCase();
      $('consoleOutput').querySelectorAll('.log-line').forEach(el => {
        el.classList.toggle('hidden', Boolean(q) && !(el.dataset.plain || '').includes(q));
      });
    });
  }

  $('copyConsoleBtn').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(state.consoleLines.join('\n'));
      toast('Console logs copied to clipboard!');
    } catch {
      toast('Could not copy automatically.', 'err');
    }
  });

  $('downloadConsoleBtn').addEventListener('click', () => {
    const blob = new Blob([state.consoleLines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `superbottg-console-${Date.now()}.log`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Downloaded console .log file!');
  });

  $('clearConsoleBtn').addEventListener('click', () => {
    $('consoleOutput').innerHTML = '';
    state.consoleLines = [];
  });

  // Interactive Pterodactyl Command Prompt
  async function runConsoleCommand(cmdText) {
    const clean = String(cmdText || '').trim();
    if (!clean) return;
    state.cmdHistory.unshift(clean);
    if (state.cmdHistory.length > 40) state.cmdHistory.pop();
    state.cmdHistoryIdx = -1;

    try {
      const res = await api('/api/admin/console/command', {
        method: 'POST',
        body: { command: clean }
      });
      if (res.cleared) {
        $('consoleOutput').innerHTML = '';
        state.consoleLines = [];
        toast('Server console buffer cleared.');
      }
    } catch (err) {
      toast(err.message, 'err');
    }
  }

  $('consoleCmdForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const inp = $('consoleCmdInput');
    const cmd = inp.value;
    inp.value = '';
    await runConsoleCommand(cmd);
  });

  $('consoleCmdInput').addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' && state.cmdHistory.length) {
      e.preventDefault();
      state.cmdHistoryIdx = Math.min(state.cmdHistory.length - 1, state.cmdHistoryIdx + 1);
      $('consoleCmdInput').value = state.cmdHistory[state.cmdHistoryIdx] || '';
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      state.cmdHistoryIdx = Math.max(-1, state.cmdHistoryIdx - 1);
      $('consoleCmdInput').value = state.cmdHistoryIdx === -1 ? '' : (state.cmdHistory[state.cmdHistoryIdx] || '');
    }
  });

  document.querySelectorAll('[data-qcmd]').forEach(btn => {
    btn.addEventListener('click', () => runConsoleCommand(btn.dataset.qcmd));
  });

  // ==========================================
  // 🎛️ COMMANDS ON/OFF TOGGLES
  // ==========================================
  function renderCommandsGrid(bot) {
    const q = ($('cmdSearchInput').value || '').toLowerCase();
    const grid = $('commandsGrid');
    grid.innerHTML = '';

    const allCmds = bot.commands || [];
    const enabledCount = allCmds.filter(c => !c.disabled).length;
    const disabledCount = allCmds.length - enabledCount;
    if ($('cmdCountAll')) $('cmdCountAll').textContent = allCmds.length;
    if ($('cmdCountOn')) $('cmdCountOn').textContent = enabledCount;
    if ($('cmdCountOff')) $('cmdCountOff').textContent = disabledCount;

    const list = allCmds.filter(c => {
      if (state.cmdFilter === 'on' && c.disabled) return false;
      if (state.cmdFilter === 'off' && !c.disabled) return false;
      return !q || c.cmd.includes(q) || c.moduleName.includes(q) || (c.aliases || []).some(a => a.includes(q));
    });
    if (list.length === 0) {
      grid.innerHTML = allCmds.length === 0
        ? '<div class="muted-sm">Start the bot to auto-index all live commands.</div>'
        : '<div class="muted-sm">No commands match the current filter/search.</div>';
      return;
    }

    list.forEach(c => {
      const card = document.createElement('div');
      card.className = `cmd-item ${c.disabled ? 'off' : ''}`;
      const locked = c.cmd === 'start' || c.cmd === 'help';
      card.innerHTML = `
        <div class="min-w-0">
          <div class="cmd-name">/${esc(c.cmd)}</div>
          <div class="cmd-mod truncate">${esc(c.moduleName)}.js ${c.aliases.length ? `• /${c.aliases.join(', /')}` : ''}</div>
        </div>
        <input type="checkbox" class="switch" ${c.disabled ? '' : 'checked'} ${locked ? 'disabled title="Core command"' : ''} />
      `;
      const toggle = card.querySelector('input');
      if (!locked) {
        toggle.addEventListener('change', async () => {
          const disabled = new Set(bot.settings.disabledCommands || []);
          if (toggle.checked) disabled.delete(c.cmd);
          else disabled.add(c.cmd);
          try {
            const data = await api(`/api/bots/${bot.id}/settings`, {
              method: 'PATCH',
              body: { disabledCommands: [...disabled] }
            });
            bot.settings = data.settings;
            bot.commands = data.bot.commands;
            bot.stats = data.bot.stats;
            updateActiveBotUI();
            toast(`/${c.cmd} ${toggle.checked ? 'enabled' : 'disabled'}`);
          } catch (err) { toast(err.message, 'err'); }
        });
      }
      grid.appendChild(card);
    });
  }

  $('cmdSearchInput').addEventListener('input', () => {
    const bot = getActiveBot();
    if (bot) renderCommandsGrid(bot);
  });

  document.querySelectorAll('[data-cmd-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-cmd-filter]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.cmdFilter = btn.dataset.cmdFilter || 'all';
      const bot = getActiveBot();
      if (bot) renderCommandsGrid(bot);
    });
  });

  // ==========================================
  // 🧩 CUSTOM COMMANDS BUILDER
  // ==========================================
  async function loadCustomCommands() {
    const bot = getActiveBot();
    if (!bot) return;
    const data = await api(`/api/bots/${bot.id}/custom-commands`);
    const wrap = $('customCmdList');
    wrap.innerHTML = '';
    if (!data.commands.length) {
      wrap.innerHTML = '<div class="muted-sm">No custom commands created yet.</div>';
      return;
    }
    data.commands.forEach(c => {
      const row = document.createElement('div');
      row.className = 'list-card';
      row.innerHTML = `
        <div class="min-w-0">
          <div class="cmd-name">/${esc(c.trigger)}</div>
          <div class="muted-sm">${esc(c.description)}</div>
          <div class="muted-sm mt-8">${esc(c.response.slice(0, 90))}${c.response.length > 90 ? '...' : ''}</div>
        </div>
        <button class="btn btn-danger btn-xs">${ic('trash', 'ic-xs')}<span>Delete</span></button>
      `;
      row.querySelector('button').addEventListener('click', async () => {
        await api(`/api/bots/${bot.id}/custom-commands/${c.trigger}`, { method: 'DELETE' });
        toast(`Deleted /${c.trigger}`);
        loadCustomCommands();
      });
      wrap.appendChild(row);
    });
  }

  $('customCmdForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const bot = getActiveBot();
    if (!bot) return;
    const rawBtn = $('ccButton').value.trim();
    const buttons = [];
    if (rawBtn.includes('|')) {
      const [text, url] = rawBtn.split('|').map(s => s.trim());
      if (text && url) buttons.push({ text, url });
    }
    try {
      await api(`/api/bots/${bot.id}/custom-commands`, {
        method: 'POST',
        body: {
          trigger: $('ccTrigger').value,
          description: $('ccDesc').value,
          response: $('ccResponse').value,
          mediaUrl: $('ccMedia').value,
          buttons
        }
      });
      toast('Custom command saved & live immediately!');
      $('customCmdForm').reset();
      loadCustomCommands();
    } catch (err) { toast(err.message, 'err'); }
  });

  // ==========================================
  // 🎨 BRANDING SETTINGS
  // ==========================================
  $('brandingForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const bot = getActiveBot();
    if (!bot) return;
    try {
      await api(`/api/bots/${bot.id}/settings`, {
        method: 'PATCH',
        body: {
          botName: $('setBotName').value,
          brandFooter: $('setBrandFooter').value,
          welcomeMessage: $('setWelcomeMsg').value,
          antiLink: $('setAntiLink').checked,
          autoDownloader: $('setAutoDl').checked
        }
      });
      toast('Bot branding & settings saved!');
      await refreshBots(bot.id);
    } catch (err) { toast(err.message, 'err'); }
  });

  // ==========================================
  // 👑 ADMINS & VIPS
  // ==========================================
  async function loadRoles() {
    const bot = getActiveBot();
    if (!bot) return;
    const data = await api(`/api/bots/${bot.id}/roles`);
    renderRoleChips('adminsList', data.admins, 'admin');
    renderRoleChips('vipsList', data.vips, 'vip');
  }

  function renderRoleChips(elId, list, role) {
    const el = $(elId);
    el.innerHTML = '';
    if (!list.length) { el.innerHTML = `<div class="muted-sm">No ${role}s added yet.</div>`; return; }
    list.forEach(uid => {
      const chip = document.createElement('span');
      chip.className = 'uid-chip';
      chip.innerHTML = `<span>${uid}</span><button title="Remove">${ic('x', 'ic-xs')}</button>`;
      chip.querySelector('button').addEventListener('click', async () => {
        const bot = getActiveBot();
        await api(`/api/bots/${bot.id}/roles`, { method: 'POST', body: { role, action: 'remove', uid } });
        toast(`Removed ${uid} from ${role}s`);
        loadRoles();
      });
      el.appendChild(chip);
    });
  }

  $('btnAddAdmin').addEventListener('click', async () => {
    const bot = getActiveBot();
    if (!bot) return;
    try {
      await api(`/api/bots/${bot.id}/roles`, { method: 'POST', body: { role: 'admin', action: 'add', uid: $('newAdminUid').value } });
      $('newAdminUid').value = '';
      toast('Admin added!');
      loadRoles();
    } catch (err) { toast(err.message, 'err'); }
  });

  $('btnAddVip').addEventListener('click', async () => {
    const bot = getActiveBot();
    if (!bot) return;
    try {
      await api(`/api/bots/${bot.id}/roles`, { method: 'POST', body: { role: 'vip', action: 'add', uid: $('newVipUid').value } });
      $('newVipUid').value = '';
      toast('VIP added!');
      loadRoles();
    } catch (err) { toast(err.message, 'err'); }
  });

  // ==========================================
  // 📢 WEB BROADCAST
  // ==========================================
  $('broadcastForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const bot = getActiveBot();
    if (!bot) return;
    const btn = $('bcSubmitBtn');
    btn.disabled = true;
    btn.innerHTML = '<span>Sending Broadcast...</span>';
    try {
      const data = await api(`/api/bots/${bot.id}/broadcast`, {
        method: 'POST',
        body: { text: $('bcText').value, photoUrl: $('bcPhoto').value }
      });
      $('bcResult').classList.remove('hidden');
      $('bcResult').innerHTML = `<b>Broadcast Complete:</b> Delivered to <b>${data.success}</b> / ${data.total} targets (Failed: ${data.failed})`;
      toast('Broadcast delivered!');
    } catch (err) { toast(err.message, 'err'); }
    finally {
      btn.disabled = false;
      btn.innerHTML = `${ic('send', 'ic-sm')}<span>Send Broadcast Now</span>`;
    }
  });

  // ==========================================
  // ⏰ SCHEDULED AUTO-POST MANAGER (GROUPS & CHANNELS)
  // ==========================================
  function syncScheduleTypeFields() {
    const t = $('schType')?.value || 'daily';
    $('schDailyWrap')?.classList.toggle('hidden', t !== 'daily');
    $('schIntervalWrap')?.classList.toggle('hidden', t !== 'interval');
    $('schOnceWrap')?.classList.toggle('hidden', t !== 'once');
  }
  if ($('schType')) $('schType').addEventListener('change', syncScheduleTypeFields);

  document.querySelectorAll('[data-int-min]').forEach(btn => {
    btn.addEventListener('click', () => {
      if ($('schInterval')) $('schInterval').value = btn.dataset.intMin;
    });
  });

  if ($('schGroupPick')) {
    $('schGroupPick').addEventListener('change', () => {
      if ($('schGroupPick').value) $('schTarget').value = $('schGroupPick').value;
    });
  }

  function resetScheduleForm() {
    $('scheduleForm')?.reset();
    if ($('schEditId')) $('schEditId').value = '';
    if ($('schFormHeading')) $('schFormHeading').textContent = 'Create Scheduled Auto-Post';
    if ($('schSubmitBtn')) $('schSubmitBtn').innerHTML = `${ic('save', 'ic-sm')}<span>Create Schedule</span>`;
    if ($('schCancelEditBtn')) $('schCancelEditBtn').classList.add('hidden');
    if ($('schDailyTime')) $('schDailyTime').value = '09:00';
    if ($('schInterval')) $('schInterval').value = '360';
    if ($('schNoPreview')) $('schNoPreview').checked = true;
    syncScheduleTypeFields();
  }
  if ($('schCancelEditBtn')) $('schCancelEditBtn').addEventListener('click', resetScheduleForm);

  function formatScheduleRule(job) {
    if (job.scheduleType === 'daily') return `Daily ${job.dailyTime} (${job.timezone})`;
    if (job.scheduleType === 'once') return `Once ${job.runAtLocal || ''} (${job.timezone})`;
    const m = Number(job.intervalMinutes) || 60;
    if (m % 1440 === 0) return `Every ${m / 1440}d`;
    if (m % 60 === 0) return `Every ${m / 60}h`;
    return `Every ${m}m`;
  }

  async function loadSchedules() {
    const bot = getActiveBot();
    if (!bot) return;
    try {
      const data = await api(`/api/bots/${bot.id}/schedules`);
      const list = data.schedules || [];
      const groups = data.connectedGroups || [];

      const gpWrap = $('schGroupPickWrap');
      const gpSel = $('schGroupPick');
      if (gpWrap && gpSel) {
        gpWrap.classList.toggle('hidden', groups.length === 0);
        gpSel.innerHTML = '<option value="">-- Select a connected group --</option>';
        groups.forEach(g => {
          const opt = document.createElement('option');
          opt.value = g.id;
          opt.textContent = `${g.title} (${g.id})`;
          gpSel.appendChild(opt);
        });
      }

      const activeCount = list.filter(s => s.enabled).length;
      if ($('schCountBadge')) $('schCountBadge').textContent = `${activeCount} active / ${list.length}`;

      const wrap = $('schedulesList');
      wrap.innerHTML = '';
      if (!list.length) {
        wrap.innerHTML = '<div class="muted-sm">No scheduled posts yet. Create your first automated group or channel post on the left!</div>';
        return;
      }

      list.forEach(job => {
        const card = document.createElement('div');
        card.className = `sch-card${job.enabled ? '' : ' paused'}`;
        const nextStr = job.enabled && job.nextRunAt
          ? new Date(job.nextRunAt).toLocaleString()
          : 'Paused';
        const plainPreview = String(job.messageHtml || '').replace(/<[^>]+>/g, '').slice(0, 140);

        card.innerHTML = `
          <div class="sch-head">
            <div class="min-w-0">
              <div class="sch-title truncate">${esc(job.title)}</div>
              <div class="sch-meta mt-6">
                <code>${esc(job.targetChatId)}</code>
                <span class="mk-cat featured">${esc(formatScheduleRule(job))}</span>
                ${job.pinMessage ? '<span class="mk-cat">Auto-Pin</span>' : ''}
                ${job.photoUrl ? '<span class="mk-cat">Photo</span>' : ''}
              </div>
            </div>
            <input type="checkbox" class="switch" data-sch-toggle ${job.enabled ? 'checked' : ''} title="Enable / Pause" />
          </div>
          <div class="sch-preview">${esc(plainPreview)}${plainPreview.length >= 140 ? '...' : ''}</div>
          ${job.lastError ? `<div class="sch-err">Last Error: ${esc(job.lastError)}</div>` : ''}
          <div class="sch-foot">
            <span class="mk-stat">Next: <b>${esc(nextStr)}</b> • Sent: <b>${job.runCount || 0}x</b></span>
            <div class="btn-row">
              <button type="button" class="btn btn-success btn-xs" data-sch-send>${ic('send', 'ic-xs')}<span>Send Now</span></button>
              <button type="button" class="btn btn-ghost btn-xs" data-sch-edit>Edit</button>
              <button type="button" class="btn btn-danger btn-xs" data-sch-del>${ic('trash', 'ic-xs')}</button>
            </div>
          </div>
        `;

        card.querySelector('[data-sch-toggle]').addEventListener('change', async (e) => {
          try {
            await api(`/api/bots/${bot.id}/schedules/${encodeURIComponent(job.id)}`, {
              method: 'PATCH',
              body: { enabled: e.target.checked }
            });
            toast(e.target.checked ? `Resumed "${job.title}"` : `Paused "${job.title}"`);
            loadSchedules();
          } catch (err) {
            e.target.checked = !e.target.checked;
            toast(err.message, 'err');
          }
        });

        card.querySelector('[data-sch-send]').addEventListener('click', async (e) => {
          const b = e.currentTarget;
          b.disabled = true;
          try {
            const res = await api(`/api/bots/${bot.id}/schedules/${encodeURIComponent(job.id)}/send-now`, { method: 'POST' });
            toast(res.message || 'Post sent!');
            loadSchedules();
          } catch (err) {
            toast(err.message, 'err');
            loadSchedules();
          } finally { b.disabled = false; }
        });

        card.querySelector('[data-sch-edit]').addEventListener('click', () => {
          $('schEditId').value = job.id;
          $('schTitle').value = job.title || '';
          $('schTarget').value = job.targetChatId || '';
          $('schType').value = job.scheduleType || 'daily';
          $('schTimezone').value = job.timezone || 'Asia/Dhaka';
          $('schDailyTime').value = job.dailyTime || '09:00';
          $('schInterval').value = job.intervalMinutes || 60;
          $('schOnceAt').value = job.runAtLocal || '';
          $('schMessage').value = job.messageHtml || '';
          $('schPhoto').value = job.photoUrl || '';
          $('schButtons').value = (job.buttons || []).map(b => `${b.text} | ${b.url}`).join('\n');
          $('schPin').checked = Boolean(job.pinMessage);
          $('schNoPreview').checked = job.disablePreview !== false;
          syncScheduleTypeFields();
          $('schFormHeading').textContent = `Edit Schedule: ${job.title}`;
          $('schSubmitBtn').innerHTML = `${ic('save', 'ic-sm')}<span>Save Changes</span>`;
          $('schCancelEditBtn').classList.remove('hidden');
          $('schTitle').focus();
        });

        card.querySelector('[data-sch-del]').addEventListener('click', async () => {
          if (!confirm(`Delete scheduled post "${job.title}"?`)) return;
          try {
            await api(`/api/bots/${bot.id}/schedules/${encodeURIComponent(job.id)}`, { method: 'DELETE' });
            toast('Scheduled post deleted.');
            if ($('schEditId').value === job.id) resetScheduleForm();
            loadSchedules();
          } catch (err) { toast(err.message, 'err'); }
        });

        wrap.appendChild(card);
      });
    } catch (err) { toast(err.message, 'err'); }
  }

  if ($('refreshSchedulesBtn')) $('refreshSchedulesBtn').addEventListener('click', loadSchedules);

  if ($('scheduleForm')) {
    $('scheduleForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const bot = getActiveBot();
      if (!bot) return;
      const editId = $('schEditId').value.trim();
      const btn = $('schSubmitBtn');
      btn.disabled = true;
      try {
        const payload = {
          title: $('schTitle').value,
          targetChatId: $('schTarget').value,
          scheduleType: $('schType').value,
          timezone: $('schTimezone').value,
          dailyTime: $('schDailyTime').value,
          intervalMinutes: Number($('schInterval').value) || 60,
          runAtLocal: $('schOnceAt').value,
          messageHtml: $('schMessage').value,
          photoUrl: $('schPhoto').value,
          buttons: $('schButtons').value,
          pinMessage: $('schPin').checked,
          disablePreview: $('schNoPreview').checked
        };
        if (editId) {
          await api(`/api/bots/${bot.id}/schedules/${encodeURIComponent(editId)}`, { method: 'PATCH', body: payload });
          toast('Scheduled post updated!');
        } else {
          await api(`/api/bots/${bot.id}/schedules`, { method: 'POST', body: payload });
          toast('Scheduled post created & active!');
        }
        resetScheduleForm();
        await loadSchedules();
      } catch (err) { toast(err.message, 'err'); }
      finally { btn.disabled = false; }
    });
  }

  // ==========================================
  // 🗄️ FILE STORE MANAGER (With Copy Hash & Share Link + Live Search)
  // ==========================================
  async function loadFileStore() {
    const bot = getActiveBot();
    if (!bot) return;
    const data = await api(`/api/bots/${bot.id}/files`);
    state.cachedFiles = data.files || [];
    renderFileStoreTable();
  }

  function renderFileStoreTable() {
    const bot = getActiveBot();
    const tbody = $('filesTableBody');
    if (!tbody || !bot) return;
    const q = ($('fileSearchInput')?.value || '').trim().toLowerCase();
    const all = state.cachedFiles || [];
    const totalDl = all.reduce((acc, f) => acc + (Number(f.downloads) || 0), 0);
    if ($('fsSummaryBadge')) {
      $('fsSummaryBadge').textContent = `${all.length} files • ${totalDl} downloads`;
    }

    const list = all.filter(f =>
      !q ||
      String(f.hash || '').toLowerCase().includes(q) ||
      String(f.fileName || '').toLowerCase().includes(q) ||
      String(f.fileType || '').toLowerCase().includes(q) ||
      String(f.note || '').toLowerCase().includes(q)
    );

    tbody.innerHTML = '';
    if (!list.length) {
      tbody.innerHTML = all.length === 0
        ? '<tr><td colspan="6" class="muted-sm">No files stored yet. Send <code>/file</code> or <code>/store</code> to your bot in Telegram!</td></tr>'
        : '<tr><td colspan="6" class="muted-sm">No stored files match your search.</td></tr>';
      return;
    }

    const botUser = bot.botUsername && bot.botUsername !== 'pending' ? bot.botUsername : '';
    list.forEach(f => {
      const shareLink = botUser ? `https://t.me/${botUser}?start=file_${f.hash}` : '';
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><code>${esc(f.hash)}</code></td>
        <td>
          <div><b>${esc(f.fileName)}</b></div>
          ${f.note ? `<div class="muted-sm">${esc(f.note)}</div>` : ''}
        </td>
        <td><span class="fs-type-pill">${esc(f.fileType)}</span></td>
        <td>${formatBytes(f.fileSize)}</td>
        <td>${f.downloads || 0}</td>
        <td class="btn-row">
          ${shareLink ? `<button type="button" class="btn btn-primary btn-xs" data-fs-copy-link title="Copy Telegram Share Link">${ic('copy', 'ic-xs')}<span>Link</span></button>` : ''}
          <button type="button" class="btn btn-ghost btn-xs" data-fs-copy-hash title="Copy Hash ID">${ic('copy', 'ic-xs')}<span>Hash</span></button>
          <button type="button" class="btn btn-danger btn-xs" data-fs-del title="Delete">${ic('trash', 'ic-xs')}</button>
        </td>
      `;
      const copyLinkBtn = tr.querySelector('[data-fs-copy-link]');
      if (copyLinkBtn) {
        copyLinkBtn.addEventListener('click', () => {
          navigator.clipboard?.writeText(shareLink).then(() => toast(`Copied Share Link for ${f.hash}`)).catch(() => toast(shareLink));
        });
      }
      tr.querySelector('[data-fs-copy-hash]').addEventListener('click', () => {
        navigator.clipboard?.writeText(f.hash).then(() => toast(`Copied hash ${f.hash}`)).catch(() => toast(f.hash));
      });
      tr.querySelector('[data-fs-del]').addEventListener('click', async () => {
        if (!confirm(`Delete ${f.fileName} (${f.hash})?`)) return;
        await api(`/api/bots/${bot.id}/files/${f.hash}`, { method: 'DELETE' });
        toast(`Deleted ${f.hash}`);
        loadFileStore();
      });
      tbody.appendChild(tr);
    });
  }
  $('refreshFilesBtn').addEventListener('click', loadFileStore);
  if ($('fileSearchInput')) $('fileSearchInput').addEventListener('input', renderFileStoreTable);

  // ==========================================
  // 🛡️ SUPERADMIN PANEL, LIVE TELEMETRY & USER AUDIT
  // ==========================================
  function fmtShortUptime(sec) {
    const s = Math.max(0, Number(sec || 0));
    if (s <= 0) return 'Offline';
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m ${s % 60}s`;
  }

  function fmtShortDate(iso) {
    if (!iso) return 'N/A';
    try {
      return new Date(iso).toLocaleString(undefined, { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    } catch { return String(iso).slice(0, 16); }
  }

  function openInspectAccountModal(acc) {
    if (!$('inspectAccountModal')) return;
    $('inspectAccTitle').textContent = `Account Audit — ${acc.displayName} (@${acc.username})`;
    const bs = acc.botSummary || { totalBots: 0, runningBots: 0, stoppedBots: 0, totalBotUsers: 0, totalRamMb: 0, bots: [] };
    const botsHtml = bs.bots.length
      ? bs.bots.map(b => `
          <div class="list-card">
            <div class="min-w-0">
              <div><b>@${esc(b.botUsername)}</b> <span class="status-pill ${b.status}" style="padding:2px 8px;font-size:.64rem"><span class="dot"></span>${b.status.toUpperCase()}</span></div>
              <div class="muted-sm mt-6">Users: <b>${b.users}</b> · Groups: <b>${b.groups}</b> · Cmds: <b>${b.activeCommands}/${b.totalCommands}</b></div>
            </div>
            <div style="text-align:right">
              <div><span class="load-pill ${b.loadLevel || 'off'}">${esc((b.loadLevel || 'off').toUpperCase())}</span></div>
              <div class="muted-sm mt-6" style="font-family:var(--font-mono)">${b.ramEstMb} MB · ${b.cpuLoadPct}% CPU</div>
            </div>
          </div>
        `).join('')
      : '<div class="muted-sm">No bots deployed by this user yet.</div>';

    $('inspectAccBody').innerHTML = `
      <div class="inspect-grid">
        <div class="inspect-box"><span>Registration IP</span><strong class="ip-tag">${esc(acc.registeredIp || 'N/A')}</strong></div>
        <div class="inspect-box"><span>Last Login IP</span><strong class="ip-tag">${esc(acc.lastLoginIp || 'N/A')}</strong></div>
        <div class="inspect-box"><span>Country (Cloudflare)</span><strong>${esc(acc.registeredCountry || 'N/A')}${acc.lastLoginCountry && acc.lastLoginCountry !== acc.registeredCountry ? ` (Last: ${esc(acc.lastLoginCountry)})` : ''}</strong></div>
        <div class="inspect-box"><span>Device / Browser / OS</span><strong>${esc(acc.lastLoginDevice || acc.registeredDevice || 'N/A')}</strong></div>
        <div class="inspect-box"><span>Registered At</span><strong>${esc(fmtShortDate(acc.createdAt))}</strong></div>
        <div class="inspect-box"><span>Last Login &amp; Count</span><strong>${esc(fmtShortDate(acc.lastLoginAt))} (${acc.loginCount || 0} logins)</strong></div>
        <div class="inspect-box"><span>Account ID &amp; Role</span><strong><code>${esc(acc.id)}</code> · <code>${esc(acc.role)}</code></strong></div>
        <div class="inspect-box"><span>Bots &amp; Total RAM</span><strong>${bs.runningBots}/${bs.totalBots} Running · ${bs.totalBotUsers} users · ${bs.totalRamMb} MB</strong></div>
      </div>
      ${acc.registeredUserAgent ? `<div class="inspect-ua"><b>User-Agent:</b> ${esc(acc.registeredUserAgent)}</div>` : ''}
      <div class="inspect-bots">
        <div class="section-label" style="margin-bottom:2px">BOTS OWNED BY ${esc(acc.displayName.toUpperCase())} (${bs.totalBots})</div>
        ${botsHtml}
      </div>
    `;
    $('inspectAccountModal').classList.remove('hidden');
  }

  if ($('closeInspectAccountModal')) {
    $('closeInspectAccountModal').addEventListener('click', () => $('inspectAccountModal').classList.add('hidden'));
  }
  if ($('inspectAccountModal')) {
    $('inspectAccountModal').addEventListener('click', (e) => {
      if (e.target === $('inspectAccountModal')) $('inspectAccountModal').classList.add('hidden');
    });
  }
  if ($('admRefreshAllBtn')) {
    $('admRefreshAllBtn').addEventListener('click', () => {
      loadAdminOverview();
      toast('Live telemetry refreshed!');
    });
  }

  async function loadAdminOverview() {
    try {
      const data = await api('/api/admin/overview');
      const t = data.telemetry;
      $('admOnlineBots').textContent = `${t.onlineBots} / ${t.totalBots}`;
      if ($('admBotStateSub')) {
        $('admBotStateSub').textContent = `${t.stoppedBots || 0} stopped · ${t.errorBots || 0} error · ${t.totalSubBots || 0} sub-bots`;
      }
      $('admTotalBots').textContent = `${t.totalUsersAllBots ?? 0}`;
      if ($('admTotalUsersSub')) {
        $('admTotalUsersSub').textContent = `${t.totalGroupsAllBots || 0} groups · ${t.totalCommandsExecuted || 0} cmds executed`;
      }
      $('admTotalAccounts').textContent = t.totalAccounts;
      $('admRamNode').textContent = `${t.ramUsedMb} / ${t.totalRamMb} MB`;
      if ($('admCpuSub')) {
        $('admCpuSub').textContent = `CPU: ${t.cpuPercent || 0}% (${t.cpuCores}c) · Heap: ${t.heapUsedMb || 0} MB · ${t.nodeVersion}`;
      }
      if ($('admBotsHealthBadge')) {
        $('admBotsHealthBadge').textContent = `${t.onlineBots} running · ${t.ramUsedMb} MB total`;
      }
      if ($('admAccountsCountBadge')) {
        $('admAccountsCountBadge').textContent = `${data.accounts.length} account${data.accounts.length === 1 ? '' : 's'}`;
      }

      $('admSiteTitle').value = data.site.siteTitle || '';
      $('admAllowReg').checked = data.site.allowRegistration !== false;
      $('admNoticeEnabled').checked = Boolean(data.site.noticeEnabled);
      $('admNoticeText').value = data.site.noticeText || '';

      const bt = $('admBotsTable');
      bt.innerHTML = '';
      data.bots.forEach(b => {
        const res = b.resources || { uptimeSec: 0, ramEstMb: 0, cpuLoadPct: 0, loadLevel: 'off', eventsPerMin: 0, commandsExecuted: 0, messagesHandled: 0 };
        const lvl = res.loadLevel || (b.status === 'running' ? 'low' : 'off');
        const ramBarPct = Math.min(100, Math.round((res.ramEstMb / Math.max(t.ramUsedMb || 100, 1)) * 100));
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <b>@${esc(b.botUsername)}</b>
              <span class="bot-dd-tag">${b.isSubBot ? 'SUB' : 'HOST'}</span>
            </div>
            <div class="muted-sm">${esc(b.id)} · ⏱ ${esc(fmtShortUptime(res.uptimeSec))}</div>
          </td>
          <td><b>${esc(b.ownerUsername)}</b><div class="muted-sm">UID: ${b.ownerTelegramId}</div></td>
          <td>
            <span class="status-pill ${b.status}"><span class="dot"></span>${b.status.toUpperCase()}</span>
            ${b.lastError ? `<div class="muted-sm" style="color:#dc2626;max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(b.lastError)}">${esc(b.lastError)}</div>` : ''}
          </td>
          <td>
            <div><b>${b.stats.users}</b> users · <b>${b.stats.groups}</b> grps</div>
            <div class="muted-sm">${b.stats.files || 0} files · ${b.stats.admins || 0} adm</div>
          </td>
          <td>
            <div><b>${b.stats.activeCommands}/${b.stats.totalCommands}</b> active${b.stats.customCommands ? ` (+${b.stats.customCommands})` : ''}</div>
            <div class="muted-sm">${res.commandsExecuted} runs · ${res.eventsPerMin}/min · ${res.messagesHandled} msgs</div>
          </td>
          <td>
            <div class="res-cell">
              <div class="res-row">
                <span>${res.ramEstMb} MB · ${res.cpuLoadPct}%</span>
                <span class="load-pill ${lvl}">${esc(lvl)}</span>
              </div>
              <div class="res-mini-bar"><div class="res-mini-fill ${lvl}" style="width:${b.status === 'running' ? Math.max(8, ramBarPct) : 0}%"></div></div>
            </div>
          </td>
          <td>
            <div class="btn-row" style="gap:5px;flex-wrap:nowrap">
              <button class="btn btn-success btn-xs" data-act="start" title="Start">${ic('play', 'ic-xs')}</button>
              <button class="btn btn-primary btn-xs" data-act="restart" title="Restart">${ic('rotate', 'ic-xs')}</button>
              <button class="btn btn-warn btn-xs" data-act="stop" title="Stop">${ic('square', 'ic-xs')}</button>
              ${b.isSubBot ? `<button class="btn btn-danger btn-xs" data-act="del" title="Delete">${ic('trash', 'ic-xs')}</button>` : ''}
            </div>
          </td>
        `;
        tr.querySelectorAll('button').forEach(btn => {
          btn.addEventListener('click', async () => {
            const act = btn.dataset.act;
            if (act === 'del') {
              if (!confirm(`Delete @${b.botUsername}?`)) return;
              await api(`/api/bots/${b.id}`, { method: 'DELETE' });
            } else {
              await api(`/api/bots/${b.id}/${act}`, { method: 'POST' });
            }
            toast(`Action ${act} done on @${b.botUsername}`);
            await refreshBots(state.activeBotId);
            loadAdminOverview();
          });
        });
        bt.appendChild(tr);
      });

      const at = $('admAccountsTable');
      at.innerHTML = '';
      data.accounts.forEach(a => {
        const bs = a.botSummary || { totalBots: 0, runningBots: 0, totalBotUsers: 0, totalRamMb: 0 };
        const diffIp = a.lastLoginIp && a.lastLoginIp !== a.registeredIp && a.lastLoginIp !== 'N/A';
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td>
            <b>${esc(a.displayName)}</b>
            <div class="muted-sm"><code>${esc(a.role)}</code> · ${a.agreedTerms ? '<span class="text-green">Agreed</span>' : 'No'}</div>
          </td>
          <td>
            <div class="ip-tag">${esc(a.registeredIp || 'N/A')}</div>
            <div class="muted-sm">${esc(a.registeredCountry || 'N/A')}${diffIp ? ` · Last: ${esc(a.lastLoginIp)}` : ''}</div>
          </td>
          <td>
            <div>${esc(a.lastLoginDevice || a.registeredDevice || 'N/A')}</div>
            <div class="muted-sm">Joined ${esc(fmtShortDate(a.createdAt))} · ${a.loginCount || 0} logins</div>
          </td>
          <td>
            <div><b>${bs.runningBots}/${bs.totalBots}</b> running</div>
            <div class="muted-sm">${bs.totalBotUsers} users · ${bs.totalRamMb} MB</div>
          </td>
          <td>${a.banned ? '<span class="load-pill high">BANNED</span>' : '<span class="load-pill low">ACTIVE</span>'}</td>
          <td>
            <div class="btn-row" style="gap:6px;flex-wrap:nowrap">
              <button class="btn btn-ghost btn-xs" data-acc-act="inspect" title="Inspect full info">${ic('eye', 'ic-xs')}<span>Info</span></button>
              ${a.role !== 'superadmin' ? `<button class="btn ${a.banned ? 'btn-success' : 'btn-danger'} btn-xs" data-acc-act="ban">${a.banned ? 'Unban' : 'Ban'}</button>` : ''}
            </div>
          </td>
        `;
        const inspBtn = tr.querySelector('[data-acc-act="inspect"]');
        if (inspBtn) inspBtn.addEventListener('click', () => openInspectAccountModal(a));
        const banBtn = tr.querySelector('[data-acc-act="ban"]');
        if (banBtn) {
          banBtn.addEventListener('click', async () => {
            await api(`/api/admin/accounts/${a.id}/ban`, { method: 'POST', body: { banned: !a.banned } });
            toast(`Updated ${a.username}`);
            loadAdminOverview();
          });
        }
        at.appendChild(tr);
      });

      await loadAdminRequests();
    } catch (err) { toast(err.message, 'err'); }
  }

  async function loadAdminRequests() {
    const wrap = $('admRequestsList');
    if (!wrap) return;
    try {
      const data = await api('/api/marketplace/requests');
      const list = data.requests || [];
      const pending = data.pendingCount || 0;
      if ($('admPendingReqBadge')) {
        $('admPendingReqBadge').textContent = `${pending} pending`;
      }
      if ($('navPendingReqBadge')) {
        $('navPendingReqBadge').textContent = String(pending);
        $('navPendingReqBadge').classList.toggle('hidden', pending <= 0);
      }
      if ($('mkRequestsCount')) {
        $('mkRequestsCount').textContent = list.length;
      }
      state.marketData.requests = list;
      state.marketData.pendingRequestsCount = pending;
      renderRequestCards(wrap, list, true);
    } catch (err) {
      wrap.innerHTML = `<div class="muted-sm">${esc(err.message)}</div>`;
    }
  }

  if ($('admRefreshReqsBtn')) {
    $('admRefreshReqsBtn').addEventListener('click', loadAdminRequests);
  }

  $('siteNoticeForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/admin/site', {
        method: 'PATCH',
        body: {
          siteTitle: $('admSiteTitle').value,
          allowRegistration: $('admAllowReg').checked,
          noticeEnabled: $('admNoticeEnabled').checked,
          noticeText: $('admNoticeText').value
        }
      });
      toast('Platform settings updated!');
      loadSiteInfo();
    } catch (err) { toast(err.message, 'err'); }
  });

  $('btnCheckUpdate').addEventListener('click', async () => {
    const box = $('updateStatusCard');
    box.classList.remove('hidden');
    box.innerHTML = 'Checking GitHub repository...';
    try {
      const data = await api('/api/admin/update/check');
      const filesHtml = (data.changedFiles || []).length
        ? `<div class="mt-8"><b>Changed Files:</b><br/>${data.changedFiles.map(f => `• <code>${esc(f)}</code>`).join('<br/>')}</div>`
        : '';
      box.innerHTML = `
        <div><b>Local Version:</b> <code>v${esc(data.localVersion)}</code> | <b>Remote Version:</b> <code>v${esc(data.remoteVersion)}</code></div>
        <div class="mt-8">${data.updateAvailable ? '<b style="color:#d97706">New Update Available!</b>' : '<b class="text-green">You are on the latest version.</b>'}</div>
        ${data.news ? `<div class="mt-8">${esc(data.news)}</div>` : ''}
        ${filesHtml}
        <div class="mt-8"><a href="${esc(data.repoUrl)}" target="_blank" style="color:#2563eb;font-weight:600">${esc(data.repoUrl)}</a></div>
      `;
      $('btnApplyUpdate').classList.remove('hidden');
    } catch (err) { box.innerHTML = esc(err.message); }
  });

  $('btnApplyUpdate').addEventListener('click', async () => {
    if (!confirm('Download latest code ZIP from GitHub and restart? (.env and data/ will NOT be touched)')) return;
    const btn = $('btnApplyUpdate');
    btn.disabled = true;
    btn.innerHTML = '<span>Downloading &amp; Extracting ZIP...</span>';
    try {
      const data = await api('/api/admin/update/apply', { method: 'POST' });
      toast(data.message);
      $('updateStatusCard').innerHTML = `Updated <b>${data.updatedCount}</b> code files safely! Server restarting now...`;
    } catch (err) {
      toast(err.message, 'err');
      btn.disabled = false;
      btn.innerHTML = `${ic('download', 'ic-sm')}<span>Download &amp; Apply ZIP Update</span>`;
    }
  });

  // ==========================================
  // 🧩 PLUGIN & BOT MARKETPLACE
  // ==========================================
  async function loadMarketplace() {
    try {
      const bot = getActiveBot();
      const qs = bot ? `?botId=${encodeURIComponent(bot.id)}` : '';
      const data = await api(`/api/marketplace${qs}`);
      state.marketData = {
        official: data.official || [],
        community: data.community || [],
        botsDirectory: data.botsDirectory || [],
        requests: data.requests || [],
        pendingRequestsCount: data.pendingRequestsCount || 0
      };
      $('mkOfficialCount').textContent = state.marketData.official.length;
      $('mkCommunityCount').textContent = state.marketData.community.length;
      $('mkBotsCount').textContent = state.marketData.botsDirectory.length;
      if ($('mkRequestsCount')) $('mkRequestsCount').textContent = state.marketData.requests.length;
      renderMarketplaceGrid();
    } catch (err) { toast(err.message, 'err'); }
  }

  const REQ_STATUS_LABELS = {
    pending: 'Pending',
    in_progress: 'In Progress',
    completed: 'Completed',
    rejected: 'Rejected'
  };

  function openRequestInStudio(reqItem) {
    const slug = (reqItem.commandName || 'customcmd').replace(/[^a-z0-9_]/gi, '').toLowerCase() || 'customcmd';
    const safeTitle = String(reqItem.title || '').replace(/\*\//g, '');
    const safeDesc = String(reqItem.description || '').replace(/\*\//g, '').replace(/\n/g, '\n * ');
    switchPanel('studio');
    state.studioActiveFile = null;
    showInlineAlert('studioAlert', 'studioAlertText', '');
    $('studioFileName').value = slug;
    $('studioDeleteBtn').classList.add('hidden');
    $('studioCodeEditor').value =
`/*
 * Custom Command Request: #${reqItem.id}
 * Title: ${safeTitle}
 * Requested by: ${reqItem.requesterUsername}
 * Requirement: ${safeDesc}
 */
const { escapeHtml, getFooter } = require('../core/cmdHelper');

module.exports = (bot) => {
    bot.onText(/^\\/${slug}(?:\\s+([\\s\\S]+))?$/i, async (msg, match) => {
        const arg = match[1] ? match[1].trim() : '';
        await bot.sendMessage(
            msg.chat.id,
            \`⚡ <b>${esc(reqItem.title).replace(/[`\\$]/g, '')}</b>\\n\${arg ? escapeHtml(arg) : 'Ready!'} \\n\\n<i>\${getFooter(bot)}</i>\`,
            { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
        );
    });
};
`;
    toast(`Loaded starter template for commands/${slug}.js in Code Studio!`);
  }

  function openReplyRequestModal(reqItem) {
    $('rrReqId').value = reqItem.id;
    $('rrIdLabel').textContent = `#${reqItem.id}`;
    $('rrStatus').value = reqItem.status || 'pending';
    $('rrAdminNote').value = reqItem.adminNote || '';
    $('rrSummaryBox').innerHTML = `
      <div><b>${esc(reqItem.title)}</b> <code>/${esc(reqItem.commandName)}</code></div>
      <div class="muted-sm mt-6">From <b>${esc(reqItem.requesterUsername)}</b>${reqItem.contactTelegram ? ` (${esc(reqItem.contactTelegram)})` : ''}${reqItem.targetBotUsername ? ` · @${esc(reqItem.targetBotUsername)}` : ''}</div>
      <div class="muted-sm mt-6">${esc(reqItem.description)}</div>
    `;
    $('replyRequestModal').classList.remove('hidden');
  }

  function renderRequestCards(container, list, isAdminView = false) {
    container.innerHTML = '';
    const isSuper = state.user?.role === 'superadmin';
    if (!list.length) {
      container.innerHTML = isAdminView
        ? '<div class="muted-sm">No custom command requests received yet. When users submit a request, it appears here &amp; on your Admin Telegram ID immediately!</div>'
        : '<div class="card glass muted-sm">No custom command requests yet. Click <b>Request Command</b> above to tell the Admin what command you need!</div>';
      return;
    }

    list.forEach(item => {
      const card = document.createElement('div');
      card.className = `market-card${item.status === 'pending' ? ' featured' : ''}`;
      const st = item.status || 'pending';
      const created = item.createdAt ? new Date(item.createdAt).toLocaleString() : '';
      const contactInfo = item.contactTelegram ? ` · ${esc(item.contactTelegram)}` : '';
      const botInfo = item.targetBotUsername ? ` · @${esc(item.targetBotUsername)}` : '';
      const canCancel = isSuper || (item.requesterAccountId === state.user?.id && st === 'pending');

      card.innerHTML = `
        <div class="mk-head">
          <div class="mk-title-wrap">
            <span class="mk-icon">${ic('inbox', 'ic-md')}</span>
            <div class="min-w-0">
              <div class="mk-title truncate">${esc(item.title)}</div>
              <div class="mk-author"><code>#${esc(item.id)}</code> · by ${esc(item.requesterUsername)}${contactInfo}</div>
            </div>
          </div>
          <span class="req-status ${esc(st)}">${esc(REQ_STATUS_LABELS[st] || st)}</span>
        </div>
        <div class="mk-cmds">
          <code>/${esc(item.commandName)}</code>
          <span class="mk-cat">${esc(item.category)}</span>
          ${item.targetBotUsername ? `<span class="mk-cat">@${esc(item.targetBotUsername)}</span>` : ''}
          ${item.notifiedAdminTelegram ? `<span class="req-tg-badge">${ic('check-circle', 'ic-xs')}<span>Sent to Admin TG</span></span>` : ''}
        </div>
        <div class="mk-desc">${esc(item.description)}</div>
        ${item.referenceUrl ? `<div class="req-meta-row"><a href="${esc(item.referenceUrl)}" target="_blank" rel="noopener" style="color:var(--blue);font-weight:600;word-break:break-all">${esc(item.referenceUrl)}</a></div>` : ''}
        ${item.adminNote ? `<div class="req-admin-note"><strong>Admin Reply</strong>${esc(item.adminNote)}</div>` : ''}
        <div class="mk-foot">
          <span class="mk-stat">${esc(created)}${botInfo && !item.targetBotUsername ? botInfo : ''}</span>
          <div class="btn-row">
            ${isSuper ? `<button type="button" class="btn btn-primary btn-xs" data-req-reply>${ic('messages', 'ic-xs')}<span>Reply / Status</span></button>` : ''}
            ${isSuper ? `<button type="button" class="btn btn-ghost btn-xs" data-req-studio title="Open starter file in Web Code Studio">${ic('code', 'ic-xs')}<span>Code</span></button>` : ''}
            ${canCancel ? `<button type="button" class="btn btn-danger btn-xs" data-req-del title="Delete Request">${ic('trash', 'ic-xs')}</button>` : ''}
          </div>
        </div>
      `;

      const replyBtn = card.querySelector('[data-req-reply]');
      if (replyBtn) replyBtn.addEventListener('click', () => openReplyRequestModal(item));

      const studioBtn = card.querySelector('[data-req-studio]');
      if (studioBtn) studioBtn.addEventListener('click', () => openRequestInStudio(item));

      const delBtn = card.querySelector('[data-req-del]');
      if (delBtn) {
        delBtn.addEventListener('click', async () => {
          if (!confirm(`Delete request #${item.id} ("${item.title}")?`)) return;
          try {
            await api(`/api/marketplace/requests/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
            toast(`Request #${item.id} deleted.`);
            if (state.activePanel === 'admin') await loadAdminRequests();
            if (state.activePanel === 'marketplace') await loadMarketplace();
          } catch (err) { toast(err.message, 'err'); }
        });
      }

      container.appendChild(card);
    });
  }

  function renderMarketplaceGrid() {
    const grid = $('marketGrid');
    if (!grid) return;
    grid.innerHTML = '';

    const q = ($('marketSearchInput')?.value || '').trim().toLowerCase();
    const bot = getActiveBot();
    const isSuper = state.user?.role === 'superadmin';

    if (state.marketTab === 'official') {
      const list = state.marketData.official.filter(p =>
        !q || p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q) || p.category.toLowerCase().includes(q) || p.commands.some(c => c.includes(q))
      );
      if (!list.length) {
        grid.innerHTML = '<div class="card glass muted-sm">No matching official plugins found.</div>';
        return;
      }
      list.forEach(p => {
        const card = document.createElement('div');
        card.className = 'market-card';
        const cmdsHtml = p.commands.map(c => `<code>/${esc(c)}</code>`).join('');
        card.innerHTML = `
          <div class="mk-head">
            <div class="mk-title-wrap">
              <span class="mk-icon">${ic(p.icon || 'zap', 'ic-md')}</span>
              <div class="min-w-0">
                <div class="mk-title truncate">${esc(p.name)}</div>
                <div class="mk-author">${ic('shield-check', 'ic-xs text-green')}<span>${esc(p.author)}</span></div>
              </div>
            </div>
            <span class="mk-cat">${esc(p.category)}</span>
          </div>
          <div class="mk-desc">${esc(p.description)}</div>
          <div class="mk-cmds">${cmdsHtml}</div>
          <div class="mk-foot">
            <span class="mk-stat">${p.installs || 0} installs</span>
            <div class="btn-row">
              ${p.installedOnBot
                ? `<button type="button" class="btn btn-success btn-xs" disabled>${ic('check', 'ic-xs')}<span>Installed</span></button>
                   <button type="button" class="btn btn-ghost btn-xs" data-mk-act="uninstall">Disable</button>`
                : `<button type="button" class="btn btn-primary btn-xs" data-mk-act="install">${ic('download', 'ic-xs')}<span>Install to Bot</span></button>`
              }
            </div>
          </div>
        `;
        const instBtn = card.querySelector('[data-mk-act="install"]');
        if (instBtn) {
          instBtn.addEventListener('click', async () => {
            instBtn.disabled = true;
            try {
              const res = await api(`/api/marketplace/official/${p.id}/install`, {
                method: 'POST',
                body: { botId: bot ? bot.id : '' }
              });
              toast(res.message);
              await refreshBots(state.activeBotId);
              await loadMarketplace();
            } catch (err) { toast(err.message, 'err'); instBtn.disabled = false; }
          });
        }
        const unBtn = card.querySelector('[data-mk-act="uninstall"]');
        if (unBtn) {
          unBtn.addEventListener('click', async () => {
            try {
              const res = await api(`/api/marketplace/official/${p.id}/uninstall`, {
                method: 'POST',
                body: { botId: bot ? bot.id : '' }
              });
              toast(res.message);
              await refreshBots(state.activeBotId);
              await loadMarketplace();
            } catch (err) { toast(err.message, 'err'); }
          });
        }
        grid.appendChild(card);
      });
      return;
    }

    if (state.marketTab === 'community') {
      const list = state.marketData.community.filter(p =>
        !q || p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q) || p.author.toLowerCase().includes(q)
      );
      if (!list.length) {
        grid.innerHTML = '<div class="card glass muted-sm">No community command packs published yet. Click <b>+ Publish Command</b> above to share yours!</div>';
        return;
      }
      list.forEach(p => {
        const card = document.createElement('div');
        card.className = 'market-card';
        const cmdsHtml = (p.commands || []).map(c => `<code>/${esc(c.trigger)}</code>`).join('');
        card.innerHTML = `
          <div class="mk-head">
            <div class="mk-title-wrap">
              <span class="mk-icon">${ic('blocks', 'ic-md')}</span>
              <div class="min-w-0">
                <div class="mk-title truncate">${esc(p.name)}</div>
                <div class="mk-author">${ic('user', 'ic-xs')}<span>by ${esc(p.author)}</span></div>
              </div>
            </div>
            <span class="mk-cat">${esc(p.category)}</span>
          </div>
          <div class="mk-desc">${esc(p.description)}</div>
          <div class="mk-cmds">${cmdsHtml}</div>
          <div class="mk-foot">
            <span class="mk-stat">${p.installs || 0} installs</span>
            <div class="btn-row">
              <button type="button" class="btn ${p.installedOnBot ? 'btn-success' : 'btn-primary'} btn-xs" data-pack-install>
                ${ic(p.installedOnBot ? 'check' : 'download', 'ic-xs')}
                <span>${p.installedOnBot ? 'Re-Install' : 'Install to Bot'}</span>
              </button>
              ${p.canDelete ? `<button type="button" class="btn btn-danger btn-xs" data-pack-del>${ic('trash', 'ic-xs')}</button>` : ''}
            </div>
          </div>
        `;
        card.querySelector('[data-pack-install]').addEventListener('click', async () => {
          if (!bot) return toast('Deploy or select a bot first!', 'err');
          try {
            const res = await api(`/api/marketplace/community/${p.id}/install`, { method: 'POST', body: { botId: bot.id } });
            toast(res.message);
            loadMarketplace();
          } catch (err) { toast(err.message, 'err'); }
        });
        const delBtn = card.querySelector('[data-pack-del]');
        if (delBtn) {
          delBtn.addEventListener('click', async () => {
            if (!confirm(`Delete "${p.name}" from Marketplace?`)) return;
            try {
              await api(`/api/marketplace/community/${p.id}`, { method: 'DELETE' });
              toast('Pack deleted from Marketplace.');
              loadMarketplace();
            } catch (err) { toast(err.message, 'err'); }
          });
        }
        grid.appendChild(card);
      });
      return;
    }

    if (state.marketTab === 'requests') {
      const list = (state.marketData.requests || []).filter(r =>
        !q || r.title.toLowerCase().includes(q) || r.description.toLowerCase().includes(q) || r.commandName.toLowerCase().includes(q) || r.requesterUsername.toLowerCase().includes(q)
      );
      renderRequestCards(grid, list, false);
      return;
    }

    // Tab 3: Community Bot Directory
    const bots = state.marketData.botsDirectory.filter(b =>
      !q || b.displayName.toLowerCase().includes(q) || b.botUsername.toLowerCase().includes(q) || b.tagline.toLowerCase().includes(q) || b.category.toLowerCase().includes(q)
    );
    if (!bots.length) {
      grid.innerHTML = '<div class="card glass muted-sm">No bots listed in the directory yet. Click <b>+ List My Bot</b> above to showcase your live Telegram bot!</div>';
      return;
    }
    bots.forEach(b => {
      const card = document.createElement('div');
      card.className = `market-card${b.featured ? ' featured' : ''}`;
      card.innerHTML = `
        <div class="mk-head">
          <div class="mk-title-wrap">
            <span class="mk-icon">${ic('bot', 'ic-md')}</span>
            <div class="min-w-0">
              <div class="mk-title truncate">${esc(b.displayName)}</div>
              <div class="mk-author"><code>@${esc(b.botUsername)}</code> · by ${esc(b.ownerUsername)}</div>
            </div>
          </div>
          <span class="mk-cat${b.featured ? ' featured' : ''}">${b.featured ? 'Featured' : esc(b.category)}</span>
        </div>
        <div class="mk-desc">${esc(b.tagline)}</div>
        <div class="mk-cmds">
          <span class="status-pill ${esc(b.status)}"><span class="dot"></span>${esc(b.status.toUpperCase())}</span>
          <span class="mk-cat">${b.totalCommands} cmds</span>
        </div>
        <div class="mk-foot">
          <a href="https://t.me/${encodeURIComponent(b.botUsername)}" target="_blank" rel="noopener" class="btn btn-primary btn-xs" style="text-decoration:none">
            <span>Open Bot</span>${ic('external-link', 'ic-xs')}
          </a>
          <div class="btn-row">
            ${isSuper ? `<button type="button" class="btn btn-ghost btn-xs" data-bot-feat title="Toggle Featured">${ic('star', 'ic-xs')}</button>` : ''}
            ${b.canRemove ? `<button type="button" class="btn btn-danger btn-xs" data-bot-rm title="Unlist">${ic('trash', 'ic-xs')}</button>` : ''}
          </div>
        </div>
      `;
      const featBtn = card.querySelector('[data-bot-feat]');
      if (featBtn) {
        featBtn.addEventListener('click', async () => {
          try {
            await api(`/api/marketplace/bots/${b.botId}/feature`, { method: 'POST' });
            toast('Updated featured status!');
            loadMarketplace();
          } catch (err) { toast(err.message, 'err'); }
        });
      }
      const rmBtn = card.querySelector('[data-bot-rm]');
      if (rmBtn) {
        rmBtn.addEventListener('click', async () => {
          if (!confirm(`Remove @${b.botUsername} from Marketplace Directory?`)) return;
          try {
            await api(`/api/marketplace/bots/${b.botId}`, { method: 'DELETE' });
            toast('Bot unlisted from directory.');
            loadMarketplace();
          } catch (err) { toast(err.message, 'err'); }
        });
      }
      grid.appendChild(card);
    });
  }

  document.querySelectorAll('[data-market-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-market-tab]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.marketTab = btn.dataset.marketTab;
      renderMarketplaceGrid();
    });
  });

  if ($('marketSearchInput')) {
    $('marketSearchInput').addEventListener('input', renderMarketplaceGrid);
  }

  // Publish Command Pack Modal
  const openPublishModal = () => { $('publishPackForm').reset(); $('publishPackModal').classList.remove('hidden'); };
  const closePublishModal = () => $('publishPackModal').classList.add('hidden');
  $('openPublishPackBtn').addEventListener('click', openPublishModal);
  $('closePublishPackModal').addEventListener('click', closePublishModal);
  $('publishPackModal').addEventListener('click', (e) => { if (e.target === $('publishPackModal')) closePublishModal(); });

  $('publishPackForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('ppSubmitBtn');
    btn.disabled = true;
    try {
      await api('/api/marketplace/community', {
        method: 'POST',
        body: {
          name: $('ppName').value,
          trigger: $('ppTrigger').value,
          category: $('ppCategory').value,
          description: $('ppDesc').value,
          response: $('ppResponse').value,
          buttonText: $('ppBtnText').value,
          buttonUrl: $('ppBtnUrl').value
        }
      });
      toast('Command Pack published to Marketplace!');
      closePublishModal();
      state.marketTab = 'community';
      document.querySelectorAll('[data-market-tab]').forEach(b => b.classList.toggle('active', b.dataset.marketTab === 'community'));
      await loadMarketplace();
    } catch (err) { toast(err.message, 'err'); }
    finally { btn.disabled = false; }
  });

  // List My Bot in Directory Modal
  const openListBotModal = () => {
    if (!state.bots.length) {
      toast('Launch your Sub-Bot first — then list it in the Marketplace!');
      openModal();
      return;
    }
    const sel = $('lbBotSelect');
    sel.innerHTML = '';
    state.bots.forEach(b => {
      const opt = document.createElement('option');
      opt.value = b.id;
      opt.textContent = `${b.settings?.botName || b.botFirstName} (@${b.botUsername})`;
      sel.appendChild(opt);
    });
    if (state.activeBotId) sel.value = state.activeBotId;
    $('lbTagline').value = '';
    $('listBotModal').classList.remove('hidden');
  };
  const closeListBotModal = () => $('listBotModal').classList.add('hidden');
  $('openListBotBtn').addEventListener('click', openListBotModal);
  $('closeListBotModal').addEventListener('click', closeListBotModal);
  $('listBotModal').addEventListener('click', (e) => { if (e.target === $('listBotModal')) closeListBotModal(); });

  $('listBotForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('lbSubmitBtn');
    btn.disabled = true;
    try {
      await api('/api/marketplace/bots', {
        method: 'POST',
        body: {
          botId: $('lbBotSelect').value,
          category: $('lbCategory').value,
          tagline: $('lbTagline').value
        }
      });
      toast('Your bot is now live in the Marketplace Bot Directory!');
      closeListBotModal();
      state.marketTab = 'bots';
      document.querySelectorAll('[data-market-tab]').forEach(b => b.classList.toggle('active', b.dataset.marketTab === 'bots'));
      await loadMarketplace();
    } catch (err) { toast(err.message, 'err'); }
    finally { btn.disabled = false; }
  });

  // Custom Command Request Modal (User -> Admin Telegram ID + Inbox)
  const openRequestCmdModal = () => {
    $('requestCmdForm').reset();
    $('requestCmdModal').classList.remove('hidden');
    $('rcTitle').focus();
  };
  const closeRequestCmdModal = () => $('requestCmdModal').classList.add('hidden');
  $('openRequestCmdBtn').addEventListener('click', openRequestCmdModal);
  $('closeRequestCmdModal').addEventListener('click', closeRequestCmdModal);
  $('requestCmdModal').addEventListener('click', (e) => { if (e.target === $('requestCmdModal')) closeRequestCmdModal(); });

  $('requestCmdForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('rcSubmitBtn');
    btn.disabled = true;
    try {
      const bot = getActiveBot();
      const res = await api('/api/marketplace/requests', {
        method: 'POST',
        body: {
          title: $('rcTitle').value,
          commandName: $('rcCommand').value,
          category: $('rcCategory').value,
          description: $('rcDescription').value,
          contactTelegram: $('rcContact').value,
          referenceUrl: $('rcRefUrl').value,
          botId: bot ? bot.id : ''
        }
      });
      toast(res.message || 'Custom command request sent to Admin!');
      closeRequestCmdModal();
      state.marketTab = 'requests';
      document.querySelectorAll('[data-market-tab]').forEach(b => b.classList.toggle('active', b.dataset.marketTab === 'requests'));
      await loadMarketplace();
    } catch (err) { toast(err.message, 'err'); }
    finally { btn.disabled = false; }
  });

  // Superadmin Reply / Update Request Modal
  const closeReplyRequestModal = () => $('replyRequestModal').classList.add('hidden');
  $('closeReplyRequestModal').addEventListener('click', closeReplyRequestModal);
  $('replyRequestModal').addEventListener('click', (e) => { if (e.target === $('replyRequestModal')) closeReplyRequestModal(); });

  $('replyRequestForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const reqId = $('rrReqId').value;
    const btn = $('rrSubmitBtn');
    btn.disabled = true;
    try {
      const res = await api(`/api/marketplace/requests/${encodeURIComponent(reqId)}`, {
        method: 'PATCH',
        body: {
          status: $('rrStatus').value,
          adminNote: $('rrAdminNote').value
        }
      });
      toast(res.message || 'Request updated!');
      closeReplyRequestModal();
      if (state.activePanel === 'admin') await loadAdminRequests();
      if (state.activePanel === 'marketplace') await loadMarketplace();
    } catch (err) { toast(err.message, 'err'); }
    finally { btn.disabled = false; }
  });

  // ==========================================
  // 💻 WEB CODE STUDIO (SUPERADMIN LIVE EDITOR)
  // ==========================================
  const STUDIO_TEMPLATE = `const { escapeHtml, getFooter } = require('../core/cmdHelper');

module.exports = (bot) => {
    bot.onText(/^\\/mycmd(?:\\s+([\\s\\S]+))?$/i, (msg, match) => {
        const arg = match[1] ? match[1].trim() : 'World';
        bot.sendMessage(
            msg.chat.id,
            \`⚡ <b>Hello, \${escapeHtml(arg)}!</b>\\n<i>\${getFooter(bot)}</i>\`,
            { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
        );
    });
};
`;

  async function loadStudioFiles() {
    try {
      const data = await api('/api/studio/files');
      state.studioFiles = data.files || [];
      renderStudioFileList();
    } catch (err) { toast(err.message, 'err'); }
  }

  function renderStudioFileList() {
    const wrap = $('studioFilesList');
    if (!wrap) return;
    wrap.innerHTML = '';
    const q = ($('studioSearchInput')?.value || '').trim().toLowerCase();
    const list = state.studioFiles.filter(f => !q || f.file.toLowerCase().includes(q));
    list.forEach(f => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `studio-file-btn${state.studioActiveFile === f.name ? ' active' : ''}${f.status === 'error' ? ' err' : ''}`;
      btn.innerHTML = `
        <span class="inline-tag min-w-0">
          <span class="studio-file-dot ${esc(f.status)}"></span>
          <span class="truncate">${esc(f.file)}</span>
        </span>
        <span class="muted-sm" style="font-size:0.68rem">${formatBytes(f.size)}</span>
      `;
      btn.addEventListener('click', () => openStudioFile(f));
      wrap.appendChild(btn);
    });
  }

  async function openStudioFile(fileInfo) {
    showInlineAlert('studioAlert', 'studioAlertText', '');
    try {
      const data = await api(`/api/studio/files/${encodeURIComponent(fileInfo.name)}`);
      state.studioActiveFile = fileInfo.name;
      $('studioFileName').value = fileInfo.name;
      $('studioCodeEditor').value = data.code || '';
      $('studioDeleteBtn').classList.toggle('hidden', Boolean(fileInfo.protected));
      if (fileInfo.error) showInlineAlert('studioAlert', 'studioAlertText', fileInfo.error);
      renderStudioFileList();
    } catch (err) { toast(err.message, 'err'); }
  }

  if ($('studioSearchInput')) {
    $('studioSearchInput').addEventListener('input', renderStudioFileList);
  }

  $('studioNewFileBtn').addEventListener('click', () => {
    state.studioActiveFile = null;
    showInlineAlert('studioAlert', 'studioAlertText', '');
    $('studioFileName').value = '';
    $('studioCodeEditor').value = STUDIO_TEMPLATE;
    $('studioDeleteBtn').classList.add('hidden');
    renderStudioFileList();
    $('studioFileName').focus();
  });

  // Tab-key indentation inside Code Studio editor
  $('studioCodeEditor').addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.target;
      const start = el.selectionStart;
      el.value = el.value.slice(0, start) + '    ' + el.value.slice(el.selectionEnd);
      el.selectionStart = el.selectionEnd = start + 4;
    }
  });

  $('studioSaveBtn').addEventListener('click', async () => {
    showInlineAlert('studioAlert', 'studioAlertText', '');
    const name = ($('studioFileName').value || '').replace(/\.js$/, '').trim();
    const code = $('studioCodeEditor').value;
    if (!name) return showInlineAlert('studioAlert', 'studioAlertText', 'Please enter a filename (e.g. mycmd).');
    const btn = $('studioSaveBtn');
    btn.disabled = true;
    try {
      const res = await api('/api/studio/files', { method: 'POST', body: { name, code } });
      state.studioActiveFile = res.name;
      showInlineAlert('studioAlert', 'studioAlertText', res.message, 'ok');
      toast(res.message);
      await loadStudioFiles();
      await refreshBots(state.activeBotId);
    } catch (err) {
      showInlineAlert('studioAlert', 'studioAlertText', err.message, 'err');
      toast(err.message, 'err');
      await loadStudioFiles();
    } finally { btn.disabled = false; }
  });

  $('studioDeleteBtn').addEventListener('click', async () => {
    const name = state.studioActiveFile;
    if (!name || !confirm(`Permanently delete commands/${name}.js and unload it live?`)) return;
    try {
      const res = await api(`/api/studio/files/${encodeURIComponent(name)}`, { method: 'DELETE' });
      toast(res.message);
      state.studioActiveFile = null;
      $('studioFileName').value = '';
      $('studioCodeEditor').value = '';
      $('studioDeleteBtn').classList.add('hidden');
      await loadStudioFiles();
      await refreshBots(state.activeBotId);
    } catch (err) { toast(err.message, 'err'); }
  });

  // ==========================================
  // 🎨 v4.2 THEME ACCENT SWITCHER, HERO NAV & CTRL+K COMMAND PALETTE
  // ==========================================
  const ACCENT_KEY = 'cathaxor_ui_accent';
  function applyAccent(accent) {
    const valid = ['royal', 'ocean', 'indigo'].includes(accent) ? accent : 'royal';
    if (valid === 'royal') document.documentElement.removeAttribute('data-accent');
    else document.documentElement.setAttribute('data-accent', valid);
    document.querySelectorAll('[data-accent-pick]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.accentPick === valid);
    });
    try { window.localStorage.setItem(ACCENT_KEY, valid); } catch {}
  }
  try { applyAccent(window.localStorage.getItem(ACCENT_KEY) || 'royal'); } catch {}
  document.querySelectorAll('[data-accent-pick]').forEach(btn => {
    btn.addEventListener('click', () => applyAccent(btn.dataset.accentPick));
  });

  // Hero Quick Navigation Buttons
  document.querySelectorAll('[data-quick-nav]').forEach(btn => {
    btn.addEventListener('click', () => switchPanel(btn.dataset.quickNav));
  });

  // Global Quick Command Palette (Ctrl+K)
  function buildPaletteItems() {
    const isSuper = state.user?.role === 'superadmin';
    const items = [
      { group: 'Navigate', label: 'Overview & Power', sub: 'Workspace stats & power controls', icon: 'layout-dashboard', run: () => switchPanel('overview') },
      { group: 'Navigate', label: 'Live Console', sub: 'Real-time Pterodactyl terminal & telemetry', icon: 'terminal', run: () => switchPanel('console') },
      { group: 'Navigate', label: 'Plugin & Bot Marketplace', sub: 'Official plugins, community packs & bot directory', icon: 'store', run: () => switchPanel('marketplace') },
      { group: 'Navigate', label: 'Commands On/Off', sub: 'Enable or disable any of 110+ commands', icon: 'sliders', run: () => switchPanel('commands') },
      { group: 'Navigate', label: 'Custom Commands Builder', sub: 'Create custom /triggers with variables & buttons', icon: 'blocks', run: () => switchPanel('custom') },
      { group: 'Navigate', label: 'TG File Store Manager', sub: 'Manage hashes & copy Telegram share links', icon: 'hard-drive', run: () => switchPanel('filestore') },
      { group: 'Navigate', label: 'Branding & Group Settings', sub: 'Bot name, footer, welcome & anti-link', icon: 'palette', run: () => switchPanel('branding') },
      { group: 'Navigate', label: 'Admins & VIPs', sub: 'Manage bot permissions', icon: 'shield', run: () => switchPanel('roles') },
      { group: 'Navigate', label: 'Web Broadcast Engine', sub: 'Send announcements to users & groups', icon: 'radio', run: () => switchPanel('broadcast') },
      { group: 'Navigate', label: 'Scheduled Auto-Posts', sub: 'Automate daily, interval & one-time channel/group posts', icon: 'clock', run: () => switchPanel('scheduler') }
    ];
    if (isSuper) {
      items.push(
        { group: 'Host Superadmin', label: 'Superadmin Panel & Request Inbox', sub: 'All bots, accounts & user command requests', icon: 'shield-alert', run: () => switchPanel('admin') },
        { group: 'Host Superadmin', label: 'Web Code Studio (IDE)', sub: 'Edit & live hot-reload commands/*.js', icon: 'code', run: () => switchPanel('studio') },
        { group: 'Host Superadmin', label: 'GitHub ZIP Updater', sub: 'Check & apply repository updates', icon: 'cloud-download', run: () => switchPanel('updater') }
      );
    }
    state.bots.forEach(b => {
      items.push({
        group: 'Switch Bot',
        label: `${b.settings?.botName || b.botFirstName} (@${b.botUsername})`,
        sub: `${b.status.toUpperCase()} • ${b.stats.activeCommands} cmds`,
        icon: 'bot',
        run: () => {
          state.activeBotId = b.id;
          renderBotDropdown();
          updateActiveBotUI();
          loadActivePanelData();
          toast(`Switched to @${b.botUsername}`);
        }
      });
    });
    items.push(
      { group: 'Quick Actions', label: 'Launch New Sub-Bot', sub: 'Deploy a personal bot with UID + Token', icon: 'rocket', run: () => openModal() },
      { group: 'Quick Actions', label: 'Request Custom Command', sub: 'Send a custom feature request directly to Admin', icon: 'send', run: () => { switchPanel('marketplace'); openRequestCmdModal(); } },
      { group: 'Quick Actions', label: 'Change Account Password', sub: 'Update your login credentials', icon: 'key-round', run: () => $('openAccountModalBtn').click() }
    );
    return items;
  }

  function renderPaletteList() {
    const wrap = $('cmdPaletteList');
    if (!wrap) return;
    const q = ($('cmdPaletteInput')?.value || '').trim().toLowerCase();
    const filtered = buildPaletteItems().filter(it =>
      !q || it.label.toLowerCase().includes(q) || it.sub.toLowerCase().includes(q) || it.group.toLowerCase().includes(q)
    );
    state.paletteItems = filtered;
    if (state.paletteIdx >= filtered.length) state.paletteIdx = 0;

    wrap.innerHTML = '';
    if (!filtered.length) {
      wrap.innerHTML = '<div class="muted-sm" style="padding:18px;text-align:center">No matching commands, pages, or bots.</div>';
      return;
    }

    let lastGroup = '';
    filtered.forEach((it, idx) => {
      if (it.group !== lastGroup) {
        lastGroup = it.group;
        const g = document.createElement('div');
        g.className = 'palette-group';
        g.textContent = it.group;
        wrap.appendChild(g);
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `palette-item${idx === state.paletteIdx ? ' active' : ''}`;
      btn.innerHTML = `
        <span class="palette-item-left">
          ${ic(it.icon || 'zap', 'ic-sm text-cyan')}
          <span class="min-w-0">
            <div class="truncate">${esc(it.label)}</div>
            <div class="palette-item-sub truncate">${esc(it.sub)}</div>
          </span>
        </span>
        ${ic('chevron-right', 'ic-xs')}
      `;
      btn.addEventListener('click', () => {
        closeCmdPalette();
        it.run();
      });
      wrap.appendChild(btn);
    });
  }

  function openCmdPalette() {
    if (!state.user) return;
    state.paletteIdx = 0;
    $('cmdPaletteInput').value = '';
    $('cmdPaletteModal').classList.remove('hidden');
    renderPaletteList();
    setTimeout(() => $('cmdPaletteInput').focus(), 20);
  }
  function closeCmdPalette() {
    $('cmdPaletteModal')?.classList.add('hidden');
  }

  if ($('openCmdPaletteBtn')) $('openCmdPaletteBtn').addEventListener('click', openCmdPalette);
  if ($('closeCmdPalette')) $('closeCmdPalette').addEventListener('click', closeCmdPalette);
  if ($('cmdPaletteModal')) {
    $('cmdPaletteModal').addEventListener('click', (e) => { if (e.target === $('cmdPaletteModal')) closeCmdPalette(); });
  }
  if ($('cmdPaletteInput')) {
    $('cmdPaletteInput').addEventListener('input', () => { state.paletteIdx = 0; renderPaletteList(); });
    $('cmdPaletteInput').addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (state.paletteItems.length) {
          state.paletteIdx = (state.paletteIdx + 1) % state.paletteItems.length;
          renderPaletteList();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (state.paletteItems.length) {
          state.paletteIdx = (state.paletteIdx - 1 + state.paletteItems.length) % state.paletteItems.length;
          renderPaletteList();
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const chosen = state.paletteItems[state.paletteIdx];
        if (chosen) { closeCmdPalette(); chosen.run(); }
      } else if (e.key === 'Escape') {
        closeCmdPalette();
      }
    });
  }

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if ($('cmdPaletteModal')?.classList.contains('hidden')) openCmdPalette();
      else closeCmdPalette();
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', checkSession);
  } else {
    checkSession();
  }
})();
