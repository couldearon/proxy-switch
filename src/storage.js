(function (root) {
  'use strict';

  const ext = typeof browser !== 'undefined' ? browser : chrome;

  const DEFAULT_STATE = {
    enabled: false,
    mode: 'all', // 'all' | 'whitelist'
    language: 'auto', // 'auto' | 'en' | 'ru'
    activeProfileId: null,
    profiles: [],
    bypass: [],
    whitelist: []
  };

  function generateId() {
    return 'p_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function sanitizeProfile(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const rules = root.ProxyRules;
    const host = rules.normalizeHostname(raw.host || '');
    const port = rules.parsePort(raw.port);
    if (!host || !port) return null;

    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id : generateId(),
      name: String(raw.name || '').trim() || `${host}:${port}`,
      protocol: rules.normalizeProtocol(raw.protocol),
      host,
      port,
      username: typeof raw.username === 'string' ? raw.username : '',
      password: typeof raw.password === 'string' ? raw.password : ''
    };
  }

  function normalizeState(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const rules = root.ProxyRules;

    const profiles = Array.isArray(src.profiles)
      ? src.profiles.map(sanitizeProfile).filter(Boolean)
      : [];

    let activeProfileId = typeof src.activeProfileId === 'string' ? src.activeProfileId : null;
    if (!profiles.some((p) => p.id === activeProfileId)) {
      activeProfileId = profiles.length > 0 ? profiles[0].id : null;
    }

    const mode = src.mode === 'whitelist' ? 'whitelist' : 'all';
    const language = (src.language === 'en' || src.language === 'ru') ? src.language : 'auto';
    const enabled = Boolean(src.enabled && activeProfileId);

    return {
      enabled,
      mode,
      language,
      activeProfileId,
      profiles,
      bypass: rules.parseDomainList(src.bypass),
      whitelist: rules.parseDomainList(src.whitelist)
    };
  }

  function storageGet(key) {
    return new Promise((resolve, reject) => {
      try {
        const result = ext.storage.local.get(key, (items) => {
          const err = ext.runtime && ext.runtime.lastError;
          if (err) reject(new Error(err.message));
          else resolve(items || {});
        });
        if (result && typeof result.then === 'function') {
          result.then(resolve, reject);
        }
      } catch (err) {
        reject(err);
      }
    });
  }

  function storageSet(obj) {
    return new Promise((resolve, reject) => {
      try {
        const result = ext.storage.local.set(obj, () => {
          const err = ext.runtime && ext.runtime.lastError;
          if (err) reject(new Error(err.message));
          else resolve();
        });
        if (result && typeof result.then === 'function') {
          result.then(resolve, reject);
        }
      } catch (err) {
        reject(err);
      }
    });
  }

  async function loadState() {
    const data = await storageGet('proxyState');
    return normalizeState(data.proxyState);
  }

  async function saveState(nextState) {
    const normalized = normalizeState(nextState);
    await storageSet({ proxyState: normalized });
    return normalized;
  }

  function getActiveProfile(state) {
    if (!state || !state.activeProfileId) return null;
    return state.profiles.find((p) => p.id === state.activeProfileId) || null;
  }

  root.ProxyStorage = {
    DEFAULT_STATE,
    generateId,
    sanitizeProfile,
    normalizeState,
    loadState,
    saveState,
    getActiveProfile
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
