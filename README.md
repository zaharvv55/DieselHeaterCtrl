# Web Bluetooth клиент Meshtastic для управления отопителем (GitHub Pages / Android / Linux)

Этот автономный проект работает **сразу после загрузки на GitHub Pages без сборки** (благодаря встроенному `vendor/meshtastic-webble.js` и `.nojekyll`), а также запускается локально через Vite.

---

## 1. Публикация на GitHub Pages (без сборки, за 1 минуту)

1. Распакуйте архив `heater-meshtastic-webble-project.zip`.
2. Загрузите **все** файлы и папки (`index.html`, `src/main.js`, `vendor/meshtastic-webble.js`, `.nojekyll`, и т.д.) в корень репозитория GitHub.
3. В репозитории откройте **Settings → Pages**:
   - **Source:** `Deploy from a branch`
   - **Branch:** `main`, папка `/ (root)` → **Save**.
4. Через ~30 секунд откройте `https://<ваш-логин>.github.io/<репозиторий>/` в **Google Chrome** на смартфоне Android или на ПК.

---

## 2. Локальный запуск (опционально)

```bash
npm install
npm run dev
```

Откройте `http://localhost:5173` в **Google Chrome**.

---

## 3. Настройка браузера (Android и Linux Chrome)

### На Android:
1. Откройте сайт по **HTTPS** (GitHub Pages уже работает по HTTPS) в **Google Chrome**.
2. Включите **Bluetooth** и **Геолокацию (GPS)** (требование Android для BLE-сканирования).
3. Закройте соединение с нодой в штатном приложении Meshtastic (у ноды только 1 активный BLE-слот).
4. При желании выберите **Меню (⋮) → «Добавить на главный экран»**.

### На Linux Chrome:
1. Откройте `chrome://flags/#enable-experimental-web-platform-features`, переключите в **Enabled** и перезапустите Chrome.
2. Убедитесь, что служба `bluetooth` запущена: `sudo systemctl status bluetooth`.
3. Если Chrome/Chromium установлен через Snap, дайте ему доступ к BlueZ: `sudo snap connect chromium:bluez` (или используйте официальный `.deb`/`.rpm` пакет Chrome).
4. Если стандартная кнопка **«Подключить BLE»** показывает пустой список — нажмите **«Все устройства BLE»** (поиск без фильтра UUID).
