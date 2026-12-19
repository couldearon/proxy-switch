(function (root) {
  'use strict';

  const DEFAULT_BYPASS_SUFFIXES = ['.local', '.localhost', '.internal', '.lan'];

  function normalizeHostname(raw) {
    if (!raw || typeof raw !== 'string') return '';
    let value = raw.trim().toLowerCase();
    if (!value) return '';

    // Strip brackets around IPv6 addresses
    if (value.startsWith('[') && value.endsWith(']')) {
      value = value.slice(1, -1);
    }

    // Strip trailing dot
    while (value.endsWith('.')) {
      value = value.slice(0, -1);
    }

    return value;
  }

  function normalizeDomainRule(raw) {
    if (!raw || typeof raw !== 'string') return '';
    let value = raw.trim().toLowerCase();
    if (!value || value.startsWith('#')) return '';

    // If user pasted a URL, extract hostname
    if (value.includes('://')) {
      try {
        const parsed = new URL(value);
        value = parsed.hostname;
      } catch {
        return '';
      }
    } else if (value.includes('/')) {
      value = value.split('/')[0];
    }

    // Strip port if not IPv6
    const colonCount = (value.match(/:/g) || []).length;
    if (colonCount === 1 && !value.startsWith('[')) {
      value = value.split(':')[0];
    }

    // Strip leading wildcard "*."
    if (value.startsWith('*.')) {
      value = value.slice(2);
    } else if (value.startsWith('.')) {
      value = value.slice(1);
    }

    value = normalizeHostname(value);
    if (!value || /\s/.test(value)) return '';
    return value;
  }

  function parseDomainList(input) {
    if (!input) return [];
    const items = Array.isArray(input)
      ? input
      : String(input).split(/[\r\n,;]+/);

    const seen = new Set();
    const result = [];
    for (const item of items) {
      const normalized = normalizeDomainRule(item);
      if (normalized && !seen.has(normalized)) {
        seen.add(normalized);
        result.push(normalized);
      }
    }
    return result;
  }

  function isIPv4(host) {
    const parts = host.split('.');
    if (parts.length !== 4) return false;
    for (let i = 0; i < 4; i++) {
      const part = parts[i];
      if (!/^\d{1,3}$/.test(part)) return false;
      const num = Number(part);
      if (num < 0 || num > 255) return false;
    }
    return true;
  }

  function isPrivateIPv4(host) {
    if (!isIPv4(host)) return false;
    const [a, b] = host.split('.').map(Number);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }

  function isLocalHost(rawHost) {
    const host = normalizeHostname(rawHost);
    if (!host) return true;

    if (host === 'localhost' || host === '::1' || host === '0.0.0.0') {
      return true;
    }

    if (isPrivateIPv4(host)) return true;

    // IPv6 loopback / link-local / unique local
    if (host.includes(':')) {
      if (host === '::' || host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd')) {
        return true;
      }
    }

    // Plain single-label hostnames (intranet, router, etc.)
    if (!host.includes('.') && !host.includes(':')) {
      return true;
    }

    for (const suffix of DEFAULT_BYPASS_SUFFIXES) {
      if (host.endsWith(suffix)) return true;
    }

    return false;
  }

  function matchesDomain(rawHost, rules) {
    const host = normalizeHostname(rawHost);
    if (!host || !Array.isArray(rules) || rules.length === 0) return false;

    for (let i = 0; i < rules.length; i++) {
      const rule = rules[i];
      if (!rule) continue;
      if (host === rule || host.endsWith('.' + rule)) {
        return true;
      }
    }
    return false;
  }

  function shouldProxyHost(rawHost, config) {
    const host = normalizeHostname(rawHost);
    if (!host) return false;

    if (isLocalHost(host)) return false;

    const mode = config && config.mode === 'whitelist' ? 'whitelist' : 'all';
    if (mode === 'whitelist') {
      return matchesDomain(host, config.whitelist || []);
    }

    // mode === 'all'
    if (matchesDomain(host, config.bypass || [])) {
      return false;
    }
    return true;
  }

  function normalizeProtocol(raw) {
    const p = String(raw || 'http').trim().toLowerCase();
    if (p === 'socks' || p === 'socks5' || p === 'socks5h') return 'socks5';
    if (p === 'https') return 'https';
    return 'http';
  }

  function parsePort(raw) {
    const port = Number(raw);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
    return port;
  }

  function parseProxyString(raw) {
    if (!raw || typeof raw !== 'string') {
      return { ok: false, errorKey: 'errParseEmpty', error: 'Enter a proxy address' };
    }

    const input = raw.trim();
    if (!input) {
      return { ok: false, errorKey: 'errParseEmpty', error: 'Enter a proxy address' };
    }

    // Format: scheme://[user[:pass]@]host:port
    if (/^[a-z0-9+.-]+:\/\//i.test(input)) {
      try {
        const url = new URL(input);
        const protocol = normalizeProtocol(url.protocol.replace(':', ''));
        const host = normalizeHostname(url.hostname);
        const port = parsePort(url.port);
        if (!host || !port) {
          return { ok: false, errorKey: 'errParseHostPort', error: 'Invalid host or port' };
        }
        return {
          ok: true,
          value: {
            protocol,
            host,
            port,
            username: decodeURIComponent(url.username || ''),
            password: decodeURIComponent(url.password || '')
          }
        };
      } catch {
        return { ok: false, errorKey: 'errParseGeneric', error: 'Could not parse proxy string' };
      }
    }

    // Format: user:pass@host:port
    if (input.includes('@')) {
      const atIndex = input.lastIndexOf('@');
      const authPart = input.slice(0, atIndex);
      const addrPart = input.slice(atIndex + 1);
      const addrMatch = addrPart.match(/^(\[[^\]]+\]|[^:\s]+):(\d+)$/);
      if (!addrMatch) {
        return { ok: false, errorKey: 'errParseUserPassFormat', error: 'Expected format: user:pass@host:port' };
      }
      const host = normalizeHostname(addrMatch[1]);
      const port = parsePort(addrMatch[2]);
      if (!host || !port) {
        return { ok: false, errorKey: 'errParseHostPort', error: 'Invalid host or port' };
      }
      const colonIdx = authPart.indexOf(':');
      const username = colonIdx === -1 ? authPart : authPart.slice(0, colonIdx);
      const password = colonIdx === -1 ? '' : authPart.slice(colonIdx + 1);
      return {
        ok: true,
        value: { protocol: 'http', host, port, username, password }
      };
    }

    // Format: host:port:user:pass
    const parts = input.split(':');
    if (parts.length === 4 && !input.startsWith('[')) {
      const host = normalizeHostname(parts[0]);
      const port = parsePort(parts[1]);
      if (!host || !port) {
        return { ok: false, errorKey: 'errParseHostPort', error: 'Invalid host or port' };
      }
      return {
        ok: true,
        value: {
          protocol: 'http',
          host,
          port,
          username: parts[2],
          password: parts[3]
        }
      };
    }

    // Format: host:port (supports [ipv6]:port)
    const simpleMatch = input.match(/^(\[[^\]]+\]|[^:\s]+):(\d+)$/);
    if (simpleMatch) {
      const host = normalizeHostname(simpleMatch[1]);
      const port = parsePort(simpleMatch[2]);
      if (!host || !port) {
        return { ok: false, errorKey: 'errParseHostPort', error: 'Invalid host or port' };
      }
      return {
        ok: true,
        value: { protocol: 'http', host, port, username: '', password: '' }
      };
    }

    return {
      ok: false,
      errorKey: 'errParseSupported',
      error: 'Supported: host:port, user:pass@host:port, host:port:user:pass, scheme://...'
    };
  }

  function formatProxyEndpoint(profile) {
    if (!profile || !profile.host || !profile.port) return '';
    const host = profile.host.includes(':') && !profile.host.startsWith('[')
      ? `[${profile.host}]`
      : profile.host;
    return `${host}:${profile.port}`;
  }

  function buildPacDirective(profile) {
    const endpoint = formatProxyEndpoint(profile);
    if (!endpoint) return 'DIRECT';
    const proto = normalizeProtocol(profile.protocol);
    if (proto === 'socks5') return `SOCKS5 ${endpoint}; DIRECT`;
    if (proto === 'https') return `HTTPS ${endpoint}; DIRECT`;
    return `PROXY ${endpoint}; DIRECT`;
  }

  function buildPacScript(profile, config) {
    const directive = buildPacDirective(profile);
    const mode = config && config.mode === 'whitelist' ? 'whitelist' : 'all';
    const bypass = JSON.stringify(parseDomainList(config && config.bypass));
    const whitelist = JSON.stringify(parseDomainList(config && config.whitelist));
    const suffixes = JSON.stringify(DEFAULT_BYPASS_SUFFIXES);

    // Keep PAC pure ES5 for maximum compatibility across browser PAC engines.
    return [
      'var MODE = ' + JSON.stringify(mode) + ';',
      'var PROXY_RESULT = ' + JSON.stringify(directive) + ';',
      'var BYPASS = ' + bypass + ';',
      'var WHITELIST = ' + whitelist + ';',
      'var LOCAL_SUFFIXES = ' + suffixes + ';',
      'function isPrivateIPv4(h) {',
      '  var p = h.split(".");',
      '  if (p.length !== 4) return false;',
      '  var a = parseInt(p[0], 10), b = parseInt(p[1], 10);',
      '  var c = parseInt(p[2], 10), d = parseInt(p[3], 10);',
      '  if (isNaN(a) || isNaN(b) || isNaN(c) || isNaN(d)) return false;',
      '  if (p[0] !== String(a) || p[1] !== String(b) || p[2] !== String(c) || p[3] !== String(d)) return false;',
      '  if (a < 0 || a > 255 || b < 0 || b > 255 || c < 0 || c > 255 || d < 0 || d > 255) return false;',
      '  if (a === 10 || a === 127 || a === 0) return true;',
      '  if (a === 169 && b === 254) return true;',
      '  if (a === 172 && b >= 16 && b <= 31) return true;',
      '  if (a === 192 && b === 168) return true;',
      '  if (a === 100 && b >= 64 && b <= 127) return true;',
      '  return false;',
      '}',
      'function isLocal(h) {',
      '  if (!h || h === "localhost" || h === "::1" || h === "0.0.0.0") return true;',
      '  if (isPrivateIPv4(h)) return true;',
      '  if (h.indexOf(":") !== -1) {',
      '    if (h === "::" || h.indexOf("fe80:") === 0 || h.indexOf("fc") === 0 || h.indexOf("fd") === 0) return true;',
      '  } else if (h.indexOf(".") === -1) {',
      '    return true;',
      '  }',
      '  for (var i = 0; i < LOCAL_SUFFIXES.length; i++) {',
      '    var s = LOCAL_SUFFIXES[i];',
      '    if (h.length >= s.length && h.slice(h.length - s.length) === s) return true;',
      '  }',
      '  return false;',
      '}',
      'function matchesList(h, list) {',
      '  for (var i = 0; i < list.length; i++) {',
      '    var r = list[i];',
      '    if (h === r || (h.length > r.length && h.slice(h.length - r.length - 1) === "." + r)) return true;',
      '  }',
      '  return false;',
      '}',
      'function FindProxyForURL(url, host) {',
      '  var h = (host || "").toLowerCase();',
      '  if (h.charAt(0) === "[" && h.charAt(h.length - 1) === "]") h = h.slice(1, -1);',
      '  while (h.length && h.charAt(h.length - 1) === ".") h = h.slice(0, -1);',
      '  if (isLocal(h)) return "DIRECT";',
      '  if (MODE === "whitelist") {',
      '    return matchesList(h, WHITELIST) ? PROXY_RESULT : "DIRECT";',
      '  }',
      '  if (matchesList(h, BYPASS)) return "DIRECT";',
      '  return PROXY_RESULT;',
      '}'
    ].join('\n');
  }

  const ProxyRules = {
    DEFAULT_BYPASS_SUFFIXES,
    normalizeHostname,
    normalizeDomainRule,
    parseDomainList,
    isLocalHost,
    matchesDomain,
    shouldProxyHost,
    normalizeProtocol,
    parsePort,
    parseProxyString,
    formatProxyEndpoint,
    buildPacDirective,
    buildPacScript
  };

  root.ProxyRules = ProxyRules;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ProxyRules;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
