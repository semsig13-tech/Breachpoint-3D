# Breachpoint 3D

**Breachpoint** — тактический 3D-шутер с ботами, локальным мультиплеером и несколькими вариантами игры на одном компьютере.

**Breachpoint** is a tactical 3D shooter featuring bots, LAN multiplayer and local split-screen modes.

- **Демо / Play:** https://semsig13-tech.github.io/Breachpoint-3D/
- **Репозиторий / Repository:** https://github.com/semsig13-tech/Breachpoint-3D
- **Портативная версия с загрузкой Node.js при первом запуске / Lightweight portable build:** [release/Breachpoint](release/Breachpoint)
- **Полная автономная версия с Node.js внутри / Full offline portable build:** [release/Breachpoint-Full](release/Breachpoint-Full)

---

## Возможности / Features

### Игровые режимы / Game modes

| Режим | Описание |
|---|---|
| Одиночная игра / Solo vs bots | Прохождение уровней против ботов с ростом сложности. |
| Дуэль / Split-screen duel | Два игрока за одним компьютером, на разных сторонах. |
| Кооператив / Split-screen co-op | Два игрока за одним компьютером против ботов. |
| Локальная сеть / LAN | Несколько компьютеров в одной локальной сети; один игрок создаёт комнату и становится хостом. |

### Лобби локальной сети / LAN lobby

- Хост задаёт длительность раунда, время до взрыва бомбы, число ботов в команде и максимальное количество людей в каждой команде.
- Также доступны выбор карты, раундов до победы, сложности и вооружения ботов.
- Каждый участник выбирает сторону: атакующие или защитники.
- Лобби показывает число занятых и свободных мест для каждой стороны.
- Выбор заполненной команды недоступен. Настройки матча синхронизируются с участниками.
- Хост запускает матч и управляет переходом обратно в лобби.

The host configures round duration, bomb fuse, bots per team and the human player limit per team. Map, rounds to win, bot difficulty and bot arsenal are configurable too. Every player can choose Attackers or Defenders; occupied and free slots are visible in the lobby.

### Другие возможности / Other features

- Несколько карт, оружие и гранаты.
- Настройки графики, звука, языка и чувствительности прицела.
- Переназначение клавиш, сенсорное управление и поддержка геймпадов.
- Одиночная версия игры собирается в один HTML-файл.
- LAN-сервер написан на Node.js без внешних npm-зависимостей.

---

## Запуск игры / How to run

### 1. В браузере / Browser

Откройте [GitHub Pages](https://semsig13-tech.github.io/Breachpoint-3D/) или файл `release/Breachpoint/index.html` в современном браузере с поддержкой WebGL 2.

Open the Pages demo or `release/Breachpoint/index.html` in a modern browser with WebGL 2 support.

Браузерная версия подходит для одиночной игры и режимов на одном компьютере. Для реального LAN-мультиплеера используйте локальный сервер из следующего раздела.

The browser demo is suitable for solo and local split-screen play. Use the portable LAN server below for actual LAN multiplayer.

### 2. Выбор переносимой сборки / Choose a portable edition

| Сборка | Для чего подходит | Интернет при первом LAN-запуске |
|---|---|---|
| `release/Breachpoint` | Меньше размер загрузки; если интернет доступен при первом запуске сервера. Node.js автоматически скачивается один раз. | Да, только один раз |
| `release/Breachpoint-Full` | Полностью автономный запуск, перенос на флешке, закрытая сеть или компьютер без интернета. Все Node.js уже включены. | Нет |

Обе сборки не требуют установки Node.js, npm-пакетов или прав администратора. Для большинства пользователей с доступом к интернету подойдёт облегчённая версия. Полную версию выбирайте, если нужно заранее подготовить комплект и запускать LAN-сервер без доступа к интернету.

The lightweight edition is smaller and downloads Node.js once on first LAN start. The full edition includes all supported runtimes and is intended for offline deployment, USB transfer or networks without internet access.

Choose `release/Breachpoint` for a smaller download with a one-time Node.js download on first LAN start, or `release/Breachpoint-Full` for an offline-ready folder with all supported Node.js runtimes already bundled. Neither edition installs Node.js or npm packages system-wide.

1. Скачайте нужную папку сборки или архив репозитория и распакуйте его.
2. На компьютере-хосте запустите соответствующий файл:
   - Windows: `Start-LAN-Windows.bat`
   - Linux: `Start-LAN-Linux.sh`
   - macOS: `Start-LAN-Mac.command`
3. Оставьте окно сервера открытым. Браузер хоста откроет `http://localhost:27015`.
4. В игре выберите **Локальная сеть → Создать → Подключиться как хост**.
5. Разрешите входящие подключения в брандмауэре, если система запросит разрешение.

1. Download and extract the repository or release archive.
2. Run the matching launcher on the host computer.
3. Keep the server console open; the host browser opens at `http://localhost:27015`.
4. Choose **Local Network → Host → Connect as host**.
5. Allow incoming connections through the firewall when prompted.

### 3. Создание комнаты и подключение игроков / Create and join a LAN room

**Хост / Host**
- Запустите LAN-сервер одним из файлов выше.
- В меню игры откройте «Локальная сеть», выберите вкладку создания комнаты и подключитесь как хост.
- Адрес для подключения других игроков отображается в окне сервера и в лобби.
- В лобби задайте параметры матча и нажмите «Начать матч».

**Участники / Players**
- Подключитесь к той же Wi-Fi/LAN-сети.
- Откройте в браузере адрес хоста, например `http://192.168.1.10:27015`.
- Выберите «Локальная сеть → Подключиться», введите IP-адрес хоста и порт `27015`.
- В лобби выберите команду. Рядом с каждой стороной отображаются занятые и свободные места.

**Параметры хоста / Host settings**
- Длительность раунда / Round duration.
- Время до взрыва бомбы / Bomb fuse.
- Количество ботов в каждой команде / Bots per team.
- Максимум людей в каждой команде / Human players per team.
- Карта, раунды до победы, сложность и вооружение ботов / Map, rounds to win, bot difficulty and arsenal.

**Важно / Important:** GitHub Pages публикуется по HTTPS. Браузеры блокируют небезопасное подключение WebSocket `ws://` со страницы HTTPS. Поэтому Pages можно использовать для проверки браузерной версии, но для сетевой комнаты нужно открывать игру по HTTP-адресу локального LAN-сервера.

GitHub Pages is served over HTTPS. Browsers block the game's insecure `ws://` WebSocket connection from an HTTPS page. Use Pages to test the browser build; use the host's local HTTP server for LAN rooms.

---

## Управление / Controls

| Действие / Action | Клавиши / Keys |
|---|---|
| Движение / Move | WASD |
| Прицеливание / Aim | Mouse |
| Огонь / Fire | ЛКМ / LMB |
| Прицел / Scope | ПКМ / RMB |
| Перезарядка / Reload | R |
| Присесть / Crouch | Ctrl или C |
| Прыжок / Jump | Space |
| Заложить или обезвредить / Plant or defuse | Удерживать E / Hold E |
| Подобрать оружие / Pick up | F |
| Смена оружия / Weapons | 1, 2, 3, Q, колесо мыши / mouse wheel |
| Магазин / Shop | B |
| Таблица счёта / Scoreboard | Удерживать Tab / Hold Tab |
| Пауза / Pause | Esc |

Клавиши можно переназначить в настройках. Поддерживаются сенсорные устройства и геймпады.

Key bindings can be customized in Settings. Touch controls and gamepads are supported.

---

## Сборка из исходников / Build from source

Требуется Node.js 20 или новее и npm. Это нужно только разработчикам; для запуска портативной версии установка не требуется.

Node.js 20+ and npm are required for development only.

```bash
npm ci
npm run dev       # локальная разработка / development server
npm run build     # production build in dist/
npm run preview   # preview production build
node scripts/make-release.mjs
```

Команда `make-release` обновляет `release/Breachpoint` и создаёт `release/Breachpoint.zip`. Существующие другие файлы в каталоге `release` не удаляются.

The release script refreshes `release/Breachpoint` and creates `release/Breachpoint.zip`. Other files in the `release` directory are preserved.

## GitHub Pages deployment

GitHub Actions builds the Vite app and deploys `dist/` to GitHub Pages. Pushes to `main` and `feature/**` trigger the workflow; it can also be started manually from the Actions tab. The workflow refreshes and commits the portable `release/` output.

В настройках репозитория GitHub Pages должен быть выбран источник **GitHub Actions**.

In repository Settings → Pages, select **GitHub Actions** as the build and deployment source.

## Технологии / Stack

- React 19, TypeScript, Vite 7
- Three.js
- WebSocket LAN relay and HTTP static server (Node.js built-ins only)
- Tailwind CSS 4
