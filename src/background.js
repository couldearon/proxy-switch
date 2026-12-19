(function () {
  'use strict';

  // In Chrome MV3 service worker, load shared modules via importScripts.
  // In Firefox MV3, background.scripts loads them before this file.
  if (typeof globalThis.ProxyRules === 'undefined' && typeof importScripts === 'function') {
    importScripts('i18n.js', 'rules.js', 'storage.js');
  }

  const ext = typeof browser !== 'undefined' ? browser : chrome;
  const rules = globalThis.ProxyRules;
  const storage = globalThis.ProxyStorage;
  const t = globalThis.ProxyI18n
    ? globalThis.ProxyI18n.t
    : (key, _sub, fallback) => (fallback !== undefined ? fallback : key);

  const isFirefoxProxyApi = Boolean(ext.proxy && typeof ext.proxy.onRequest === 'object');
  const isChromeProxyApi = !isFirefoxProxyApi && Boolean(ext.proxy && ext.proxy.settings);

  let currentState = storage.normalizeState(storage.DEFAULT_STATE);
  let lastError = '';
  let stateReady = false;
  let loadPromise = null;

  // Track proxy auth attempts per requestId to avoid infinite retry loops on wrong credentials.
  const authAttempts = new Map();

  function encodeBasicAuth(username, password) {
    const raw = `${username || ''}:${password || ''}`;
    if (typeof TextEncoder === 'function') {
      const bytes = new TextEncoder().encode(raw);
      let binary = '';
      for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      return btoa(binary);
    }
    return btoa(unescape(encodeURIComponent(raw)));
  }

  function setBadge(text, color) {
    if (!ext.action || !ext.action.setBadgeText) return;
    try {
      ext.action.setBadgeText({ text });
      if (text && ext.action.setBadgeBackgroundColor) {
        ext.action.setBadgeBackgroundColor({ color });
      }
      if (text && ext.action.setBadgeTextColor) {
        ext.action.setBadgeTextColor({ color: '#ffffff' });
      }
    } catch {
      // Ignore badge API differences on older browsers.
    }
  }

  function updateBadgeAndTitle() {
    const profile = storage.getActiveProfile(currentState);
    if (lastError) {
      setBadge('!', '#c94040');
      if (ext.action && ext.action.setTitle) {
        ext.action.setTitle({
          title: t('badgeTitleError', [lastError], `Proxy Switch — error: ${lastError}`)
        });
      }
      return;
    }

    if (currentState.enabled && profile) {
      setBadge('ON', '#22a559');
      if (ext.action && ext.action.setTitle) {
        const modeLabel = currentState.mode === 'whitelist'
          ? t('modeLabelList', undefined, 'list')
          : t('modeLabelAll', undefined, 'all traffic');
        ext.action.setTitle({
          title: t(
            'badgeTitleOn',
            [profile.name, profile.protocol.toUpperCase(), modeLabel],
            `Proxy Switch — ${profile.name} (${profile.protocol.toUpperCase()}, ${modeLabel})`
          )
        });
      }
    } else {
      setBadge('', '#4b5563');
      if (ext.action && ext.action.setTitle) {
        ext.action.setTitle({
          title: t('badgeTitleOff', undefined, 'Proxy Switch — off')
        });
      }
    }
  }

  function clearChromeProxy() {
    return new Promise((resolve) => {
      if (!isChromeProxyApi) {
        resolve();
        return;
      }
      ext.proxy.settings.clear({ scope: 'regular' }, () => {
        const err = ext.runtime && ext.runtime.lastError;
        if (err) {
          lastError = err.message;
        }
        resolve();
      });
    });
  }

  function applyChromeProxy() {
    return new Promise((resolve) => {
      if (!isChromeProxyApi) {
        resolve();
        return;
      }

      const profile = storage.getActiveProfile(currentState);
      if (!currentState.enabled || !profile) {
        clearChromeProxy().then(resolve);
        return;
      }

      const pacData = rules.buildPacScript(profile, currentState);
      ext.proxy.settings.set(
        {
          value: {
            mode: 'pac_script',
            pacScript: { data: pacData }
          },
          scope: 'regular'
        },
        () => {
          const err = ext.runtime && ext.runtime.lastError;
          if (err) {
            lastError = err.message;
          }
          resolve();
        }
      );
    });
  }

  async function applyState(nextState) {
    currentState = storage.normalizeState(nextState);
    if (globalThis.ProxyI18n && typeof globalThis.ProxyI18n.init === 'function') {
      await globalThis.ProxyI18n.init(currentState.language);
    }
    lastError = '';
    if (isChromeProxyApi) {
      await applyChromeProxy();
    }
    updateBadgeAndTitle();
  }

  async function reloadFromStorage() {
    try {
      const loaded = await storage.loadState();
      await applyState(loaded);
      stateReady = true;
    } catch (err) {
      lastError = err && err.message ? err.message : String(err);
      updateBadgeAndTitle();
    }
  }

  function ensureStateLoaded() {
    if (stateReady) return Promise.resolve();
    if (!loadPromise) {
      loadPromise = reloadFromStorage().finally(() => {
        loadPromise = null;
      });
    }
    return loadPromise;
  }

  function resolveFirefoxProxy(url) {
    if (!currentState.enabled) {
      return { type: 'direct' };
    }

    const profile = storage.getActiveProfile(currentState);
    if (!profile) {
      return { type: 'direct' };
    }

    let hostname = '';
    try {
      hostname = new URL(url).hostname;
    } catch {
      return { type: 'direct' };
    }

    if (!rules.shouldProxyHost(hostname, currentState)) {
      return { type: 'direct' };
    }

    const hasAuth = Boolean(profile.username || profile.password);

    if (profile.protocol === 'socks5') {
      const info = {
        type: 'socks',
        host: profile.host,
        port: profile.port,
        proxyDNS: true
      };
      if (hasAuth) {
        info.username = profile.username || '';
        info.password = profile.password || '';
      }
      return info;
    }

    const info = {
      type: profile.protocol === 'https' ? 'https' : 'http',
      host: profile.host,
      port: profile.port
    };
    if (hasAuth) {
      info.proxyAuthorizationHeader = 'Basic ' + encodeBasicAuth(profile.username, profile.password);
    }
    return info;
  }

  // Firefox fast per-request routing (no storage reads per request when warm;
  // awaits initial storage load if MV3 event page just woke up).
  function handleFirefoxProxyRequest(requestInfo) {
    if (!stateReady) {
      return ensureStateLoaded().then(() => resolveFirefoxProxy(requestInfo.url));
    }
    return resolveFirefoxProxy(requestInfo.url);
  }

  function getAuthCredentialsForRequest(details) {
    if (!details || !details.isProxy || !currentState.enabled) return null;
    const profile = storage.getActiveProfile(currentState);
    if (!profile || (!profile.username && !profile.password)) return null;

    const reqId = details.requestId;
    if (reqId) {
      const count = authAttempts.get(reqId) || 0;
      if (count >= 2) {
        return null;
      }
      authAttempts.set(reqId, count + 1);
    }

    return {
      username: profile.username,
      password: profile.password
    };
  }

  function clearAuthAttempt(details) {
    if (details && details.requestId && authAttempts.has(details.requestId)) {
      authAttempts.delete(details.requestId);
    }
  }

  // Register listeners synchronously at top-level so MV3 service worker wakes cleanly.
  if (isFirefoxProxyApi) {
    ext.proxy.onRequest.addListener(handleFirefoxProxyRequest, { urls: ['<all_urls>'] });
    if (ext.proxy.onError) {
      ext.proxy.onError.addListener((err) => {
        lastError = err && err.message ? err.message : t('errProxyGeneric', undefined, 'Proxy error');
        updateBadgeAndTitle();
      });
    }
  }

  if (ext.webRequest && ext.webRequest.onAuthRequired) {
    if (isFirefoxProxyApi) {
      ext.webRequest.onAuthRequired.addListener(
        (details) => {
          if (!stateReady) {
            return ensureStateLoaded().then(() => {
              const authCredentials = getAuthCredentialsForRequest(details);
              return authCredentials ? { authCredentials } : {};
            });
          }
          const authCredentials = getAuthCredentialsForRequest(details);
          return authCredentials ? { authCredentials } : {};
        },
        { urls: ['<all_urls>'] },
        ['blocking']
      );
    } else {
      ext.webRequest.onAuthRequired.addListener(
        (details, callback) => {
          const respond = () => {
            const authCredentials = getAuthCredentialsForRequest(details);
            if (authCredentials) {
              callback({ authCredentials });
            } else {
              callback({});
            }
          };
          if (!stateReady) {
            ensureStateLoaded().then(respond);
          } else {
            respond();
          }
        },
        { urls: ['<all_urls>'] },
        ['asyncBlocking']
      );
    }

    if (ext.webRequest.onCompleted) {
      ext.webRequest.onCompleted.addListener(clearAuthAttempt, { urls: ['<all_urls>'] });
    }
    if (ext.webRequest.onErrorOccurred) {
      ext.webRequest.onErrorOccurred.addListener(clearAuthAttempt, { urls: ['<all_urls>'] });
    }
  }

  if (ext.storage && ext.storage.onChanged) {
    ext.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local' || !changes.proxyState) return;
      stateReady = true;
      applyState(changes.proxyState.newValue);
    });
  }

  if (ext.runtime && ext.runtime.onMessage) {
    ext.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!message || typeof message !== 'object') return false;

      if (message.type === 'getStatus') {
        const respond = () => sendResponse({
          ok: true,
          state: currentState,
          error: lastError,
          browser: isFirefoxProxyApi ? 'firefox' : 'chrome'
        });
        if (!stateReady) {
          ensureStateLoaded().then(respond);
          return true;
        }
        respond();
        return false;
      }

      if (message.type === 'syncState') {
        reloadFromStorage().then(() => {
          sendResponse({
            ok: !lastError,
            state: currentState,
            error: lastError
          });
        });
        return true;
      }

      return false;
    });
  }

  if (ext.runtime && ext.runtime.onInstalled) {
    ext.runtime.onInstalled.addListener(() => {
      reloadFromStorage();
    });
  }

  if (ext.runtime && ext.runtime.onStartup) {
    ext.runtime.onStartup.addListener(() => {
      reloadFromStorage();
    });
  }

  ensureStateLoaded();
})();
