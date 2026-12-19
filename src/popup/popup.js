(function () {
  'use strict';

  const ext = typeof browser !== 'undefined' ? browser : chrome;
  const rules = globalThis.ProxyRules;
  const storage = globalThis.ProxyStorage;
  const i18n = globalThis.ProxyI18n;
  const t = i18n.t;
  const isFirefox = Boolean(ext.proxy && typeof ext.proxy.onRequest === 'object');

  i18n.applyI18n(document);

  const els = {
    langBtn: document.getElementById('langBtn'),
    statusBadge: document.getElementById('statusBadge'),
    statusText: document.getElementById('statusText'),
    toggleBtn: document.getElementById('toggleBtn'),
    warningBox: document.getElementById('warningBox'),
    profileSelect: document.getElementById('profileSelect'),
    modeAll: document.getElementById('modeAll'),
    modeWhitelist: document.getElementById('modeWhitelist'),
    siteRuleBtn: document.getElementById('siteRuleBtn'),
    ruleSummary: document.getElementById('ruleSummary'),
    optionsBtn: document.getElementById('optionsBtn')
  };

  let state = storage.normalizeState(storage.DEFAULT_STATE);
  let lastError = '';
  let currentHost = '';
  let hostPermissionGranted = !isFirefox;

  function hasHostPermission() {
    if (!ext.permissions || !ext.permissions.contains) {
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      let settled = false;
      const done = (val) => {
        if (!settled) {
          settled = true;
          resolve(Boolean(val));
        }
      };
      try {
        const result = ext.permissions.contains({ origins: ['<all_urls>'] }, done);
        if (result && typeof result.then === 'function') {
          result.then(done, () => done(false));
        }
      } catch {
        done(false);
      }
    });
  }

  function requestHostPermission() {
    if (!ext.permissions || !ext.permissions.request) {
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      let settled = false;
      const done = (val) => {
        if (!settled) {
          settled = true;
          resolve(Boolean(val));
        }
      };
      try {
        const result = ext.permissions.request({ origins: ['<all_urls>'] }, done);
        if (result && typeof result.then === 'function') {
          result.then(done, () => done(false));
        }
      } catch {
        done(false);
      }
    });
  }

  function sendMessage(msg) {
    return new Promise((resolve) => {
      try {
        const result = ext.runtime.sendMessage(msg, (response) => {
          resolve(response || null);
        });
        if (result && typeof result.then === 'function') {
          result.then((r) => resolve(r || null), () => resolve(null));
        }
      } catch {
        resolve(null);
      }
    });
  }

  function queryActiveTab() {
    return new Promise((resolve) => {
      if (!ext.tabs || !ext.tabs.query) {
        resolve(null);
        return;
      }
      try {
        const result = ext.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          resolve(tabs && tabs[0] ? tabs[0] : null);
        });
        if (result && typeof result.then === 'function') {
          result.then((tabs) => resolve(tabs && tabs[0] ? tabs[0] : null), () => resolve(null));
        }
      } catch {
        resolve(null);
      }
    });
  }

  function openOptions() {
    if (ext.runtime.openOptionsPage) {
      ext.runtime.openOptionsPage();
    } else if (ext.tabs && ext.tabs.create) {
      ext.tabs.create({ url: ext.runtime.getURL('src/options/options.html') });
    }
    window.close();
  }

  function render() {
    const hasProfiles = state.profiles.length > 0;
    const activeProfile = storage.getActiveProfile(state);

    if (els.langBtn) {
      const lang = i18n.getLang();
      els.langBtn.textContent = lang.toUpperCase();
      els.langBtn.title = lang === 'ru' ? 'Переключить на English' : 'Switch to Русский';
    }

    // Status
    els.statusBadge.classList.remove('on', 'error');
    if (lastError) {
      els.statusBadge.classList.add('error');
      els.statusText.textContent = t('statusError', undefined, 'Error');
    } else if (state.enabled && activeProfile) {
      els.statusBadge.classList.add('on');
      els.statusText.textContent = t('statusOn', undefined, 'Connected');
    } else {
      els.statusText.textContent = t('statusOff', undefined, 'Off');
    }

    // Main toggle button
    els.toggleBtn.classList.toggle('active', Boolean(state.enabled && activeProfile));
    if (!hasProfiles) {
      els.toggleBtn.textContent = t('btnAddProxy', undefined, 'Add proxy');
    } else if (state.enabled && activeProfile) {
      els.toggleBtn.textContent = t('btnDisconnect', undefined, 'Disconnect');
    } else {
      els.toggleBtn.textContent = t('btnConnect', undefined, 'Connect');
    }

    // Warnings
    const warnings = [];
    if (lastError) {
      warnings.push(lastError);
    }
    if (isFirefox && !hostPermissionGranted && hasProfiles) {
      warnings.push(
        state.enabled
          ? t('warnFirefoxHostPermOn')
          : t('warnFirefoxHostPermOff')
      );
    }
    if (!isFirefox && activeProfile && activeProfile.protocol === 'socks5' && (activeProfile.username || activeProfile.password)) {
      warnings.push(t('warnChromeSocksAuth'));
    }
    if (state.enabled && state.mode === 'whitelist' && state.whitelist.length === 0) {
      warnings.push(t('warnEmptyWhitelist'));
    }
    if (warnings.length > 0) {
      els.warningBox.textContent = warnings.join(' ');
      els.warningBox.classList.remove('hidden');
    } else {
      els.warningBox.classList.add('hidden');
    }

    // Profile dropdown
    els.profileSelect.innerHTML = '';
    if (!hasProfiles) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = t('noProfiles', undefined, 'No profiles');
      els.profileSelect.appendChild(opt);
      els.profileSelect.disabled = true;
    } else {
      els.profileSelect.disabled = false;
      for (const p of state.profiles) {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = `${p.name} (${p.protocol.toUpperCase()})`;
        if (p.id === state.activeProfileId) opt.selected = true;
        els.profileSelect.appendChild(opt);
      }
    }

    // Routing mode
    els.modeAll.classList.toggle('active', state.mode === 'all');
    els.modeWhitelist.classList.toggle('active', state.mode === 'whitelist');

    // Quick site button
    if (currentHost && !rules.isLocalHost(currentHost)) {
      const list = state.mode === 'whitelist' ? state.whitelist : state.bypass;
      const inList = rules.matchesDomain(currentHost, list);
      if (state.mode === 'whitelist') {
        els.siteRuleBtn.textContent = inList
          ? t('siteRemoveFromList', [currentHost])
          : t('siteProxy', [currentHost]);
      } else {
        els.siteRuleBtn.textContent = inList
          ? t('siteRemoveFromBypass', [currentHost])
          : t('siteBypass', [currentHost]);
      }
      els.siteRuleBtn.title = els.siteRuleBtn.textContent;
      els.siteRuleBtn.classList.remove('hidden');
    } else {
      els.siteRuleBtn.classList.add('hidden');
    }

    // Footer summary
    if (state.mode === 'whitelist') {
      els.ruleSummary.textContent = t('summaryDomains', [String(state.whitelist.length)]);
    } else {
      const count = state.bypass.length;
      els.ruleSummary.textContent = count > 0
        ? t('summaryBypass', [String(count)])
        : t('summaryNoBypass');
    }
  }

  async function commitState(patch) {
    state = await storage.saveState({ ...state, ...patch });
    const res = await sendMessage({ type: 'syncState' });
    lastError = res && res.error ? res.error : '';
    render();
  }

  els.toggleBtn.addEventListener('click', async () => {
    if (state.profiles.length === 0) {
      openOptions();
      return;
    }
    if (!state.enabled && isFirefox && !hostPermissionGranted) {
      // Must be called synchronously in the click handler before any other await
      // so Firefox preserves the user gesture for permissions.request.
      const granted = await requestHostPermission();
      hostPermissionGranted = granted;
      if (!granted) {
        lastError = t('errHostPermDenied');
        render();
        return;
      }
      lastError = '';
    }
    await commitState({ enabled: !state.enabled });
  });

  els.profileSelect.addEventListener('change', async () => {
    const id = els.profileSelect.value;
    if (!id) return;
    await commitState({ activeProfileId: id });
  });

  els.modeAll.addEventListener('click', async () => {
    if (state.mode === 'all') return;
    await commitState({ mode: 'all' });
  });

  els.modeWhitelist.addEventListener('click', async () => {
    if (state.mode === 'whitelist') return;
    await commitState({ mode: 'whitelist' });
  });

  els.siteRuleBtn.addEventListener('click', async () => {
    if (!currentHost) return;
    const key = state.mode === 'whitelist' ? 'whitelist' : 'bypass';
    const current = state[key] || [];
    const normalized = rules.normalizeDomainRule(currentHost);
    if (!normalized) return;

    const exists = current.includes(normalized);
    const nextList = exists
      ? current.filter((d) => d !== normalized)
      : [...current, normalized];

    await commitState({ [key]: nextList });
  });

  els.optionsBtn.addEventListener('click', openOptions);

  if (els.langBtn) {
    els.langBtn.addEventListener('click', async () => {
      const nextLang = i18n.getNextLang();
      await i18n.init(nextLang);
      i18n.applyI18n(document);
      await commitState({ language: nextLang });
    });
  }

  async function init() {
    const [loadedState, status, permGranted, tab] = await Promise.all([
      storage.loadState(),
      sendMessage({ type: 'getStatus' }),
      hasHostPermission(),
      queryActiveTab()
    ]);

    state = loadedState;
    await i18n.init(state.language);
    i18n.applyI18n(document);
    hostPermissionGranted = permGranted;
    if (status && status.error) lastError = status.error;

    if (tab && tab.url && /^https?:\/\//i.test(tab.url)) {
      try {
        currentHost = rules.normalizeHostname(new URL(tab.url).hostname);
      } catch {
        currentHost = '';
      }
    }

    render();
  }

  init();
})();
