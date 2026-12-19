# Proxy Switch

*English version: [README.md](README.md) · Политика конфиденциальности: [PRIVACY.ru.md](PRIVACY.ru.md) · Лицензия: [MIT](LICENSE)*

Лёгкое расширение без фреймворков и сторонних зависимостей для подключения к своему HTTP/HTTPS/SOCKS5 прокси в один клик. Поддерживает **Firefox** (MV3) и **Chrome / Chromium** (MV3). Интерфейс по умолчанию на английском с полной локализацией на русский (`_locales/en`, `_locales/ru`).

## Возможности
- Подключение и отключение в 1 клик из попапа.
- Несколько профилей прокси (HTTP, HTTPS, SOCKS5).
- Быстрая вставка строки прокси (`host:port`, `user:pass@host:port`, `host:port:user:pass`, `socks5://user:pass@host:1080`).
- Два режима маршрутизации:
  - **Весь трафик** (с пользовательским списком исключений).
  - **Только выбранные домены**.
- Автоматический обход локальных адресов (`localhost`, `127.0.0.1`, `::1`, `10.*`, `172.16–31.*`, `192.168.*`, `169.254.*`, `*.local`).
- Быстрая кнопка добавления/исключения текущего сайта прямо из попапа.
- DNS через прокси для SOCKS5 в Firefox (`proxyDNS: true`).
- Без чтения `storage` на каждый запрос (в Firefox состояние держится в памяти, в Chrome используется нативный PAC-скрипт).

## Сборка

```powershell
.\build.ps1
```

Создаёт:
- `dist\firefox` и архив `dist\proxy-switch-firefox.zip`
- `dist\chrome` и архив `dist\proxy-switch-chrome.zip`

Сборка одной цели:

```powershell
.\build.ps1 -Target firefox
.\build.ps1 -Target chrome
```

## Установка

### Firefox
- После публикации — из Firefox Add-ons (AMO). Для локальной проверки:
  1. Открой `about:debugging#/runtime/this-firefox`.
  2. Нажми **Загрузить временное дополнение…**
  3. Выбери `dist\firefox\manifest.json`.
  4. При нажатии **Подключить** разреши доступ к сайтам, если браузер спросит.

### Chrome / Edge / Brave
- После публикации — из Chrome Web Store. Для локальной проверки:
  1. Открой `chrome://extensions`.
  2. Включи **Режим разработчика**.
  3. Нажми **Загрузить распакованное расширение**.
  4. Выбери папку `dist\chrome`.

## Ограничения и безопасность
- В **Chrome / Chromium** стандартный `chrome.proxy` API не поддерживает логин/пароль для **SOCKS5**. Для прокси с авторизацией в Chrome используйте HTTP/HTTPS, либо запускайте SOCKS5 с паролем в Firefox.
- Расширение проксирует **только трафик браузера**, остальные программы на ПК идут напрямую.
- Логин и пароль прокси сохраняются локально в `storage.local` в открытом виде (см. [PRIVACY.ru.md](PRIVACY.ru.md)).
- Скорость соединения и обход блокировок зависят от самого прокси-сервера, а не от расширения.

## Структура
- `manifest.firefox.json` — манифест MV3 для Firefox (`proxy.onRequest`, `data_collection_permissions: none`).
- `manifest.chrome.json` — манифест MV3 для Chrome (`service_worker`, `proxy.settings` + `webRequestAuthProvider`).
- `_locales/en`, `_locales/ru` — файлы локализации.
- `src/i18n.js` — лёгкий помощник `i18n`.
- `src/rules.js` — нормализация доменов, парсинг прокси-строк, проверка локальных адресов, генератор PAC-скрипта.
- `src/storage.js` — обёртка над `storage.local` и валидация состояния.
- `src/background.js` — переключение прокси, авторизация, обновление бейджа.
- `src/popup/` — компактный попап.
- `src/options/` — страница профилей и списков доменов.
