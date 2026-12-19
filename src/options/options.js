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
    envBadge: document.getElementById('envBadge'),
    toast: document.getElementById('toast'),
    newProfileBtn: document.getElementById('newProfileBtn'),
    profileList: document.getElementById('profileList'),
    profileForm: document.getElementById('profileForm'),
    quickInput: document.getElementById('quickInput'),
    parseBtn: document.getElementById('parseBtn'),
    pName: document.getElementById('pName'),
    pProtocol: document.getElementById('pProtocol'),
    pHost: document.getElementById('pHost'),
    pPort: document.getElementById('pPort'),
    pUser: document.getElementById('pUser'),
    pPass: document.getElementById('pPass'),
    togglePassBtn: document.getElementById('togglePassBtn'),
    socksNote: document.getElementById('socksNote'),
    saveProfileBtn: document.getElementById('saveProfileBtn'),
    cancelEditBtn: document.getElementById('cancelEditBtn'),
    bypassList: document.getElementById('bypassList'),
    whitelistList: document.getElementById('whitelistList'),
    saveRulesBtn: document.getElementById('saveRulesBtn')
  };

  let state = storage.normalizeState(storage.DEFAULT_STATE);
  let editingId = null;
  let toastTimer = null;

  els.envBadge.textContent = isFirefox ? 'Firefox MV3' : 'Chrome MV3';

  function showToast(text, isError) {
    if (toastTimer) clearTimeout(toastTimer);
    els.toast.textContent = text;
    els.toast.classList.toggle('error', Boolean(isError));
    els.toast.classList.remove('hidden');
    toastTimer = setTimeout(() => {
      els.toast.classList.add('hidden');
    }, 3000);
  }

  function syncBackground() {
    return new Promise((resolve) => {
      try {
        const result = ext.runtime.sendMessage({ type: 'syncState' }, (res) => resolve(res || null));
        if (result && typeof result.then === 'function') {
          result.then((r) => resolve(r || null), () => resolve(null));
        }
      } catch {
        resolve(null);
      }
    });
  }

  function updateSocksNote() {
    const isSocks = els.pProtocol.value === 'socks5';
    const hasAuth = Boolean(els.pUser.value.trim() || els.pPass.value);
    els.socksNote.classList.toggle('hidden', !(isSocks && hasAuth));
  }

  function clearForm() {
    editingId = null;
    els.quickInput.value = '';
    els.pName.value = '';
    els.pProtocol.value = 'http';
    els.pHost.value = '';
    els.pPort.value = '';
    els.pUser.value = '';
    els.pPass.value = '';
    els.pPass.type = 'password';
    els.togglePassBtn.textContent = t('btnShow', undefined, 'Show');
    els.saveProfileBtn.textContent = t('btnSaveProfile', undefined, 'Save profile');
    els.cancelEditBtn.classList.add('hidden');
    updateSocksNote();
  }

  function startEdit(profile) {
    editingId = profile.id;
    els.pName.value = profile.name;
    els.pProtocol.value = profile.protocol;
    els.pHost.value = profile.host;
    els.pPort.value = String(profile.port);
    els.pUser.value = profile.username || '';
    els.pPass.value = profile.password || '';
    els.saveProfileBtn.textContent = t('btnUpdateProfile', undefined, 'Update profile');
    els.cancelEditBtn.classList.remove('hidden');
    updateSocksNote();
    els.pName.focus();
  }

  function renderProfiles() {
    els.profileList.innerHTML = '';

    if (state.profiles.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'profile-empty';
      empty.textContent = t('profilesEmpty');
      els.profileList.appendChild(empty);
      return;
    }

    for (const p of state.profiles) {
      const item = document.createElement('div');
      const isActive = p.id === state.activeProfileId;
      item.className = 'profile-item' + (isActive ? ' active' : '');

      const info = document.createElement('div');
      info.className = 'profile-info';

      const nameRow = document.createElement('div');
      nameRow.className = 'profile-name';
      nameRow.textContent = p.name;

      const protoTag = document.createElement('span');
      protoTag.className = 'profile-tag';
      protoTag.textContent = p.protocol;
      nameRow.appendChild(protoTag);

      if (isActive) {
        const activeTag = document.createElement('span');
        activeTag.className = 'profile-tag active';
        activeTag.textContent = t('tagActive', undefined, 'Active');
        nameRow.appendChild(activeTag);
      }

      const meta = document.createElement('div');
      meta.className = 'profile-meta';
      const authSuffix = p.username ? ' • auth' : '';
      meta.textContent = `${rules.formatProxyEndpoint(p)}${authSuffix}`;

      info.appendChild(nameRow);
      info.appendChild(meta);

      const actions = document.createElement('div');
      actions.className = 'profile-actions';

      if (!isActive) {
        const useBtn = document.createElement('button');
        useBtn.className = 'btn btn-sm';
        useBtn.type = 'button';
        useBtn.textContent = t('btnUse', undefined, 'Select');
        useBtn.addEventListener('click', async () => {
          state = await storage.saveState({ ...state, activeProfileId: p.id });
          await syncBackground();
          renderProfiles();
          showToast(t('toastActiveProfile', [p.name]));
        });
        actions.appendChild(useBtn);
      }

      const editBtn = document.createElement('button');
      editBtn.className = 'btn btn-sm';
      editBtn.type = 'button';
      editBtn.textContent = t('btnEdit', undefined, 'Edit');
      editBtn.addEventListener('click', () => startEdit(p));
      actions.appendChild(editBtn);

      const delBtn = document.createElement('button');
      delBtn.className = 'btn btn-sm btn-danger';
      delBtn.type = 'button';
      delBtn.textContent = t('btnDelete', undefined, 'Delete');
      delBtn.addEventListener('click', async () => {
        const nextProfiles = state.profiles.filter((x) => x.id !== p.id);
        state = await storage.saveState({ ...state, profiles: nextProfiles });
        await syncBackground();
        if (editingId === p.id) clearForm();
        renderProfiles();
        showToast(t('toastDeleted', [p.name]));
      });
      actions.appendChild(delBtn);

      item.appendChild(info);
      item.appendChild(actions);
      els.profileList.appendChild(item);
    }
  }

  function renderRules() {
    const modeRadio = document.querySelector(`input[name="mode"][value="${state.mode}"]`);
    if (modeRadio) modeRadio.checked = true;
    els.bypassList.value = state.bypass.join('\n');
    els.whitelistList.value = state.whitelist.join('\n');
  }

  els.parseBtn.addEventListener('click', () => {
    const parsed = rules.parseProxyString(els.quickInput.value);
    if (!parsed.ok) {
      const msg = parsed.errorKey ? t(parsed.errorKey, undefined, parsed.error) : parsed.error;
      showToast(msg, true);
      return;
    }
    const v = parsed.value;
    els.pProtocol.value = v.protocol;
    els.pHost.value = v.host;
    els.pPort.value = String(v.port);
    els.pUser.value = v.username;
    els.pPass.value = v.password;
    if (!els.pName.value.trim()) {
      els.pName.value = `${v.host}:${v.port}`;
    }
    updateSocksNote();
    showToast(t('toastParsed'));
  });

  els.pProtocol.addEventListener('change', updateSocksNote);
  els.pUser.addEventListener('input', updateSocksNote);
  els.pPass.addEventListener('input', updateSocksNote);

  els.togglePassBtn.addEventListener('click', () => {
    const hidden = els.pPass.type === 'password';
    els.pPass.type = hidden ? 'text' : 'password';
    els.togglePassBtn.textContent = hidden
      ? t('btnHide', undefined, 'Hide')
      : t('btnShow', undefined, 'Show');
  });

  els.newProfileBtn.addEventListener('click', () => {
    clearForm();
    els.quickInput.focus();
  });

  els.cancelEditBtn.addEventListener('click', clearForm);

  els.profileForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const profile = storage.sanitizeProfile({
      id: editingId || storage.generateId(),
      name: els.pName.value,
      protocol: els.pProtocol.value,
      host: els.pHost.value,
      port: els.pPort.value,
      username: els.pUser.value,
      password: els.pPass.value
    });

    if (!profile) {
      showToast(t('toastInvalidHostPort'), true);
      return;
    }

    let nextProfiles;
    if (editingId) {
      nextProfiles = state.profiles.map((p) => (p.id === editingId ? profile : p));
    } else {
      nextProfiles = [...state.profiles, profile];
    }

    const activeProfileId = editingId ? state.activeProfileId : profile.id;
    state = await storage.saveState({
      ...state,
      profiles: nextProfiles,
      activeProfileId
    });
    await syncBackground();

    const wasEdit = Boolean(editingId);
    clearForm();
    renderProfiles();
    showToast(wasEdit ? t('toastProfileUpdated') : t('toastProfileAdded'));
  });

  els.saveRulesBtn.addEventListener('click', async () => {
    const checked = document.querySelector('input[name="mode"]:checked');
    const mode = checked && checked.value === 'whitelist' ? 'whitelist' : 'all';
    const bypass = rules.parseDomainList(els.bypassList.value);
    const whitelist = rules.parseDomainList(els.whitelistList.value);

    state = await storage.saveState({
      ...state,
      mode,
      bypass,
      whitelist
    });
    await syncBackground();
    renderRules();
    showToast(t('toastRulesSaved'));
  });

  function updateLangButton() {
    if (!els.langBtn) return;
    const lang = i18n.getLang();
    els.langBtn.textContent = lang.toUpperCase();
    els.langBtn.title = lang === 'ru' ? 'Переключить на English' : 'Switch to Русский';
  }

  function updateFormLabels() {
    els.togglePassBtn.textContent = els.pPass.type === 'password'
      ? t('btnShow', undefined, 'Show')
      : t('btnHide', undefined, 'Hide');
    els.saveProfileBtn.textContent = editingId
      ? t('btnUpdateProfile', undefined, 'Update profile')
      : t('btnSaveProfile', undefined, 'Save profile');
  }

  if (els.langBtn) {
    els.langBtn.addEventListener('click', async () => {
      const nextLang = i18n.getNextLang();
      await i18n.init(nextLang);
      i18n.applyI18n(document);
      updateLangButton();
      updateFormLabels();
      state = await storage.saveState({ ...state, language: nextLang });
      await syncBackground();
      renderProfiles();
    });
  }

  async function init() {
    state = await storage.loadState();
    await i18n.init(state.language);
    i18n.applyI18n(document);
    updateLangButton();
    updateFormLabels();
    renderProfiles();
    renderRules();
    updateSocksNote();
  }

  init();
})();
