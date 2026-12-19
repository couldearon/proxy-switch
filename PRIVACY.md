# Privacy Policy — Proxy Switch

*Русская версия: [PRIVACY.ru.md](PRIVACY.ru.md)*

Last updated: December 19, 2026

**Proxy Switch** does not collect, sell, track, or transmit any user data to the developer or third parties.

## Data stored locally
The following data is saved strictly inside your browser's local extension storage (`storage.local`):
- Proxy profiles you add (name, protocol, host, port, and optional username/password).
- Routing mode (`All traffic` or `Selected domains only`).
- Your bypass list and selected domains list.
- Enabled/disabled state and active profile ID.

> **Security note:** Proxy credentials (username and password) are stored locally in plain text inside `storage.local` because browser extensions need direct access to them when authenticating requests. Do not install untrusted extensions and keep your browser profile protected.

## Network activity
- Traffic is routed only through the proxy server you explicitly configure.
- No analytics, telemetry, ads, or external API calls exist in the extension.

## Permissions explained
- **`proxy`** — Routes browser requests through your configured proxy (via `proxy.onRequest` in Firefox or a local PAC script via `proxy.settings` in Chrome).
- **`storage`** — Saves your profiles, routing mode, and domain lists locally.
- **`webRequest` / `webRequestBlocking` (Firefox) / `webRequestAuthProvider` (Chrome)** — Supplies your proxy credentials when a proxy requests authentication (`407 Proxy Authentication Required`).
- **`activeTab`** — Reads the current tab's hostname only when you open the popup, to power the quick "Bypass / Proxy this site" button.
- **`<all_urls>`** — Required so proxy routing and proxy authentication can work across websites you visit.

## Contact
If you have questions, open an issue in the project's GitHub repository.
