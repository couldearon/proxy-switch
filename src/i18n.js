(function (root) {
  'use strict';

  const ext = typeof browser !== 'undefined' ? browser : chrome;

  function t(key, substitutions, fallback) {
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

    const uiLang = (ext && ext.i18n && ext.i18n.getUILanguage)
      ? ext.i18n.getUILanguage()
      : 'en';
    if (doc.documentElement) {
      doc.documentElement.lang = uiLang.split('-')[0] || 'en';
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

  root.ProxyI18n = { t, applyI18n };
})(typeof globalThis !== 'undefined' ? globalThis : this);
