(function (root) {
  'use strict';

  const ext = typeof browser !== 'undefined' ? browser : chrome;
  const SUPPORTED_LANGS = ['en', 'ru'];

  let activeLang = detectBrowserLang();
  let overrideMessages = null;
  const dictCache = new Map();

  function detectBrowserLang() {
    try {
      const raw = (ext && ext.i18n && typeof ext.i18n.getUILanguage === 'function')
        ? ext.i18n.getUILanguage()
        : 'en';
      const short = String(raw || 'en').toLowerCase().split('-')[0];
      return SUPPORTED_LANGS.includes(short) ? short : 'en';
    } catch {
      return 'en';
    }
  }

  function resolveLang(preferred) {
    if (preferred === 'en' || preferred === 'ru') return preferred;
    return detectBrowserLang();
  }

  function formatMessage(entry, substitutions) {
    if (!entry || typeof entry.message !== 'string') return '';
    let msg = entry.message;
    if (substitutions !== undefined && entry.placeholders) {
      const list = Array.isArray(substitutions) ? substitutions : [substitutions];
      for (const [name, def] of Object.entries(entry.placeholders)) {
        if (!def || typeof def.content !== 'string') continue;
        const match = def.content.match(/^\$(\d+)$/);
        if (!match) continue;
        const idx = Number(match[1]) - 1;
        const value = list[idx] !== undefined ? String(list[idx]) : '';
        msg = msg.replace(new RegExp(`\\$${name}\\$`, 'gi'), value);
      }
    }
    return msg;
  }

  async function loadDict(lang) {
    if (dictCache.has(lang)) return dictCache.get(lang);
    if (typeof fetch !== 'function' || !ext || !ext.runtime || !ext.runtime.getURL) {
      return null;
    }
    try {
      const url = ext.runtime.getURL(`_locales/${lang}/messages.json`);
      const res = await fetch(url);
      if (!res || !res.ok) return null;
      const data = await res.json();
      dictCache.set(lang, data);
      return data;
    } catch {
      return null;
    }
  }

  async function init(preferredLang) {
    const target = resolveLang(preferredLang);
    activeLang = target;
    if (preferredLang === 'en' || preferredLang === 'ru') {
      const dict = await loadDict(target);
      overrideMessages = dict || null;
    } else {
      overrideMessages = null;
    }
    return activeLang;
  }

  function getLang() {
    return activeLang;
  }

  function getNextLang() {
    return activeLang === 'ru' ? 'en' : 'ru';
  }

  function t(key, substitutions, fallback) {
    if (overrideMessages && overrideMessages[key]) {
      const formatted = formatMessage(overrideMessages[key], substitutions);
      if (formatted) return formatted;
    }
    try {
      if (ext && ext.i18n && typeof ext.i18n.getMessage === 'function') {
        const msg = ext.i18n.getMessage(key, substitutions);
        if (msg) return msg;
      }
    } catch {
      // Fallback below
    }
    return fallback !== undefined ? fallback : key;
  }

  function applyI18n(doc) {
    if (!doc || typeof doc.querySelectorAll !== 'function') return;

    if (doc.documentElement) {
      doc.documentElement.lang = activeLang;
    }

    doc.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      const translated = t(key, undefined, el.textContent);
      el.textContent = translated;
    });

    doc.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.getAttribute('data-i18n-placeholder');
      const translated = t(key, undefined, el.getAttribute('placeholder') || '');
      el.setAttribute('placeholder', translated);
    });

    doc.querySelectorAll('[data-i18n-aria-label]').forEach((el) => {
      const key = el.getAttribute('data-i18n-aria-label');
      const translated = t(key, undefined, el.getAttribute('aria-label') || '');
      el.setAttribute('aria-label', translated);
    });
  }

  root.ProxyI18n = { init, getLang, getNextLang, t, applyI18n };
})(typeof globalThis !== 'undefined' ? globalThis : this);
