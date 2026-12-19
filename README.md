# Proxy Switch

*Русская версия: [README.ru.md](README.ru.md) · Privacy Policy: [PRIVACY.md](PRIVACY.md) · License: [MIT](LICENSE)*

Lightweight, zero-dependency browser extension to connect to your HTTP/HTTPS/SOCKS5 proxy in one click. Supports **Firefox** (MV3) and **Chrome / Chromium** (MV3). English UI by default with Russian localization (`_locales/en`, `_locales/ru`).

## Features
- One-click connect/disconnect from the popup.
- Multiple proxy profiles (HTTP, HTTPS, SOCKS5).
- Quick paste parser (`host:port`, `user:pass@host:port`, `host:port:user:pass`, `socks5://user:pass@host:1080`).
- Two routing modes:
  - **All traffic** (with custom bypass list).
  - **Selected domains only** (whitelist).
- Automatic bypass for local/private addresses (`localhost`, `127.0.0.1`, `::1`, `10.*`, `172.16–31.*`, `192.168.*`, `169.254.*`, `*.local`).
- Quick button in the popup to add or bypass the current site.
- Remote DNS for SOCKS5 in Firefox (`proxyDNS: true`).
- Fast routing with no `storage` reads per request (in-memory state in Firefox; native ES5 PAC script in Chrome).

## Quick Install (from Releases)

### Chrome / Edge / Brave
1. Download `proxy-switch-chrome.zip` from **Releases** and unzip it to any folder.
2. Open `chrome://extensions` (or `edge://extensions`).
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the unzipped folder.
5. Click the extension icon → **Add proxy** → paste your proxy → **Save** → **Connect**.

### Firefox
1. Download `proxy-switch-firefox.zip` from **Releases** and unzip it.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on…** and pick `manifest.json` inside the unzipped folder.
4. Click the extension icon → **Add proxy** → paste your proxy → **Save** → **Connect** (allow site access if prompted).
*(Temporary add-ons in regular Firefox reset after restarting the browser until published on AMO.)*

## Build from Source

```powershell
.\build.ps1
```

Outputs:
- `dist\firefox` and `dist\proxy-switch-firefox.zip`
- `dist\chrome` and `dist\proxy-switch-chrome.zip`

Build a single target:

```powershell
.\build.ps1 -Target firefox
.\build.ps1 -Target chrome
```

## Install

### Firefox
- Install from Firefox Add-ons (AMO) once published, or for local testing:
  1. Open `about:debugging#/runtime/this-firefox`.
  2. Click **Load Temporary Add-on…**
  3. Select `dist\firefox\manifest.json`.
  4. When clicking **Connect**, allow site access if prompted.

### Chrome / Edge / Brave
- Install from Chrome Web Store once published, or load unpacked:
  1. Open `chrome://extensions`.
  2. Enable **Developer mode**.
  3. Click **Load unpacked**.
  4. Select the `dist\chrome` folder.

## Limitations & Security Notes
- **Chrome / Chromium** does not support SOCKS5 username/password authentication in the standard `chrome.proxy` API. Use HTTP/HTTPS proxies with auth in Chrome, or use SOCKS5 with auth in Firefox.
- Proxy Switch routes **browser traffic only** — other desktop apps are not affected.
- Proxy credentials are stored locally in `storage.local` in plain text (see [PRIVACY.md](PRIVACY.md)).
- Connection speed and unblocking depend on your proxy server, not on the extension.

## Structure
- `manifest.firefox.json` — Firefox MV3 manifest (`proxy.onRequest`, `data_collection_permissions: none`).
- `manifest.chrome.json` — Chrome MV3 manifest (`service_worker`, `proxy.settings` + `webRequestAuthProvider`).
- `_locales/en`, `_locales/ru` — Localization strings.
- `src/i18n.js` — Lightweight `i18n` helper.
- `src/rules.js` — Domain normalization, proxy string parser, local address checks, ES5 PAC generator.
- `src/storage.js` — `storage.local` wrapper and state validation.
- `src/background.js` — Proxy switching, authentication handling, badge status.
- `src/popup/` — Compact one-click popup.
- `src/options/` — Proxy profiles and domain lists settings page.
