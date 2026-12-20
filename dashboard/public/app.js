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

    const label = `${next} Bots Active Now`;
    if ($('publicOnlineCount')) $('publicOnlineCount').textContent = label;
    if ($('mobileOnlineCount')) $('mobileOnlineCount').textContent = label;
  }

  function startPublicCounterLoop() {
    updatePublicActiveCounter();
    setInterval(updatePublicActiveCounter, 4500);
  }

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
      $('authSiteTitle').textContent = site.siteTitle || 'SuperBotTG Cloud';
      $('navSiteTitle').textContent = site.siteTitle || 'SuperBotTG';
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
  }

  document.querySelectorAll('[data-auth-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-auth-tab]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const tab = btn.dataset.authTab;
      showInlineAlert('authAlert', 'authAlertText', '');
      $('loginForm').classList.toggle('hidden', tab !== 'login');
      $('registerForm').classList.toggle('hidden', tab !== 'register');
    });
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
      btn.innerHTML = `<span>Sign In to Dashboard</span>${ic('arrow-right', 'ic-sm')}`;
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
      btn.innerHTML = `${ic('sparkles', 'ic-sm')}<span>Create Free Account</span>`;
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
    branding: 'Branding & Group Settings',
    roles: 'Admins & VIPs',
    broadcast: 'Web Broadcast Engine',
    filestore: 'TG File Store Manager',
    admin: 'Superadmin Admin Panel',
    updater: 'GitHub ZIP Updater'
  };

  function openSidebar() {
    $('sidebar').classList.add('open');
    $('sidebarBackdrop').classList.remove('hidden');
  }
  function closeSidebar() {
    $('sidebar').classList.remove('open');
    $('sidebarBackdrop').classList.add('hidden');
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

    const isAdminTab = panel === 'admin' || panel === 'updater';
    const isSuperHostConsole = panel === 'console' && state.user?.role === 'superadmin';
    if (!getActiveBot() && !isAdminTab && !isSuperHostConsole) {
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
    if (state.activePanel === 'filestore' && bot) await loadFileStore();
    if (state.activePanel === 'console' && state.consoleMode === 'bot' && bot) openLogStream();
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

    const list = (bot.commands || []).filter(c => c.cmd.includes(q) || c.moduleName.includes(q));
    if (list.length === 0) {
      grid.innerHTML = '<div class="muted-sm">Start the bot to auto-index all live commands.</div>';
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
  // 🗄️ FILE STORE MANAGER
  // ==========================================
  async function loadFileStore() {
    const bot = getActiveBot();
    if (!bot) return;
    const data = await api(`/api/bots/${bot.id}/files`);
    const tbody = $('filesTableBody');
    tbody.innerHTML = '';
    if (!data.files.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="muted-sm">No files stored yet. Reply to any file with /store in Telegram.</td></tr>';
      return;
    }
    data.files.forEach(f => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><code>${esc(f.hash)}</code></td>
        <td>${esc(f.fileName)}</td>
        <td>${esc(f.fileType)}</td>
        <td>${formatBytes(f.fileSize)}</td>
        <td>${f.downloads || 0}</td>
        <td><button class="btn btn-danger btn-xs">${ic('trash', 'ic-xs')}<span>Delete</span></button></td>
      `;
      tr.querySelector('button').addEventListener('click', async () => {
        await api(`/api/bots/${bot.id}/files/${f.hash}`, { method: 'DELETE' });
        toast(`Deleted ${f.hash}`);
        loadFileStore();
      });
      tbody.appendChild(tr);
    });
  }
  $('refreshFilesBtn').addEventListener('click', loadFileStore);

  // ==========================================
  // 🛡️ SUPERADMIN PANEL & UPDATER
  // ==========================================
  async function loadAdminOverview() {
    try {
      const data = await api('/api/admin/overview');
      const t = data.telemetry;
      $('admOnlineBots').textContent = `${t.onlineBots} / ${t.totalBots}`;
      $('admTotalBots').textContent = t.totalBots;
      $('admTotalAccounts').textContent = t.totalAccounts;
      $('admRamNode').textContent = `${t.ramUsedMb} MB • ${t.nodeVersion}`;

      $('admSiteTitle').value = data.site.siteTitle || '';
      $('admAllowReg').checked = data.site.allowRegistration !== false;
      $('admNoticeEnabled').checked = Boolean(data.site.noticeEnabled);
      $('admNoticeText').value = data.site.noticeText || '';

      const bt = $('admBotsTable');
      bt.innerHTML = '';
      data.bots.forEach(b => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><b>@${esc(b.botUsername)}</b><div class="muted-sm">${esc(b.id)}</div></td>
          <td>${esc(b.ownerUsername)}<div class="muted-sm">UID: ${b.ownerTelegramId}</div></td>
          <td><span class="status-pill ${b.status}"><span class="dot"></span>${b.status.toUpperCase()}</span></td>
          <td>${b.stats.users}</td>
          <td><span class="inline-tag text-green">${ic('shield-check', 'ic-xs')}<span>Encrypted</span></span></td>
          <td class="btn-row">
            <button class="btn btn-success btn-xs" data-act="start" title="Start">${ic('play', 'ic-xs')}</button>
            <button class="btn btn-warn btn-xs" data-act="stop" title="Stop">${ic('square', 'ic-xs')}</button>
            ${b.isSubBot ? `<button class="btn btn-danger btn-xs" data-act="del" title="Delete">${ic('trash', 'ic-xs')}</button>` : ''}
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
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><b>${esc(a.displayName)}</b></td>
          <td><code>${esc(a.role)}</code></td>
          <td>${a.agreedTerms ? '<span class="text-green">Agreed</span>' : 'No'}</td>
          <td>${a.banned ? '<span style="color:#dc2626;font-weight:600">Banned</span>' : '<span class="text-green" style="font-weight:600">Active</span>'}</td>
          <td>${a.role !== 'superadmin' ? `<button class="btn ${a.banned ? 'btn-success' : 'btn-danger'} btn-xs">${a.banned ? 'Unban' : 'Ban'}</button>` : '—'}</td>
        `;
        const b = tr.querySelector('button');
        if (b) {
          b.addEventListener('click', async () => {
            await api(`/api/admin/accounts/${a.id}/ban`, { method: 'POST', body: { banned: !a.banned } });
            toast(`Updated ${a.username}`);
            loadAdminOverview();
          });
        }
        at.appendChild(tr);
      });
    } catch (err) { toast(err.message, 'err'); }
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

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', checkSession);
  } else {
    checkSession();
  }
})();
