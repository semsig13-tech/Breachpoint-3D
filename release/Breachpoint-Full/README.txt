BREACHPOINT — PORTABLE RELEASE / ПОРТАТИВНАЯ ВЕРСИЯ
=====================================================

ENGLISH
-------

No game dependencies, package installation or first-run internet download are required.
This FULL edition includes official portable Node.js archives for Windows x64/ARM64,
Linux x64/ARM64 and macOS Intel/Apple Silicon. The matching runtime is extracted
locally on first LAN start; nothing is installed system-wide.

PLAY OFFLINE
  Open index.html in a modern browser. No server or internet connection is
  required. Available modes:
  - Solo vs bots: campaign with increasingly difficult levels.
  - Split-screen duel: two local players on one computer, on opposite teams.
  - Split-screen co-op: two local players cooperate against bots.
  - Graphics, sound, language, aim sensitivity and key-binding settings.

PLAY A PRIVATE MATCH OVER WI-FI / LAN
  1. On the host computer, run the launcher for your operating system:
       Windows: Start-LAN-Windows.bat
       Linux:   Start-LAN-Linux.sh
       macOS:   Start-LAN-Mac.command
  2. Keep the server console open. Your browser opens http://localhost:27015.
  3. Choose Local Network > Host > Connect as host.
  4. Other players on the same network open the address shown in the server
     console, for example http://192.168.1.10:27015.
  5. They choose Local Network > Connect and enter the host address and port.
  6. In the lobby, everyone chooses Attackers or Defenders. The lobby shows
     occupied and free human slots for each team.
  7. The host configures the match and presses Start match.

HOST MATCH SETTINGS
  The host can configure the map, rounds to win, round duration, bomb fuse,
  bots per team, maximum human players per team, bot difficulty and bot arsenal.
  Settings are synchronized to all players in the lobby. A full team cannot
  be selected.

NETWORK REQUIREMENTS
  - All players must be on the same reachable network.
  - Allow the server through the OS firewall (TCP port 27015).
  - If runtime/ is empty, the launcher downloads a portable Node.js binary there on
    first start. No npm packages or system-wide Node.js installation are required.
  - Keep the host computer and server running for the whole match.
  - Stop the server with Ctrl+C in its console.
  - To use another port, edit PORT in the launcher scripts consistently.

GITHUB PAGES / BROWSER TEST
  The Pages build is useful for browser testing and offline modes. GitHub Pages
  uses HTTPS; browsers block the game's ws:// LAN connection from an HTTPS page.
  For an actual LAN room, open the HTTP address served by the host's local server.

CONTROLS
  WASD move, mouse aim, LMB fire, RMB scope, R reload, Ctrl or C crouch,
  Space jump, hold E plant/defuse, F pick up, 1/2/3 weapons, Q last weapon,
  mouse wheel: weapon or grenade, B shop, hold Tab scoreboard, Esc pause.
  Grenades: 4 frag, 5 flashbang, 6 smoke, 7 incendiary; LMB throws.
  G throws the selected grenade. Key bindings can be changed in Settings.
  Touch controls and gamepad input are supported.

CONTENTS
  index.html                 Single-file browser game (offline modes)
  server/                    Dependency-free LAN relay and HTTP server
  runtime/                   Bundled Node.js archives; extracted locally on first LAN start
  Start-LAN-Windows.bat      Windows LAN launcher
  Start-LAN-Linux.sh         Linux LAN launcher
  Start-LAN-Mac.command      macOS LAN launcher
  README.txt                 This guide

РУССКИЙ
-------

Установка игры и npm-пакетов не требуется. В папке находится игра и переносимая
среда Node.js для создания сетевой комнаты.

ОФЛАЙН-ЗАПУСК
  Откройте index.html в современном браузере. Сервер и интернет не нужны.
  Доступны режимы:
  - Одиночная игра против ботов с прохождением уровней.
  - Дуэль на одном компьютере: два игрока на одной клавиатуре, разные команды.
  - Кооператив на одном компьютере: два игрока против ботов.
  - Настройки графики, звука, языка, чувствительности прицела и клавиш.

СОЗДАНИЕ КОМНАТЫ ПО ЛОКАЛЬНОЙ СЕТИ (WI-FI / LAN)
  1. На компьютере-хосте запустите файл для своей ОС:
       Windows: Start-LAN-Windows.bat
       Linux:   Start-LAN-Linux.sh
       macOS:   Start-LAN-Mac.command
  2. Не закрывайте окно сервера. В браузере откроется http://localhost:27015.
  3. В игре выберите «Локальная сеть» → «Создать» → «Подключиться как хост».
  4. Остальные игроки в той же сети открывают адрес из окна сервера,
     например http://192.168.1.10:27015.
  5. Они выбирают «Локальная сеть» → «Подключиться» и вводят адрес и порт хоста.
  6. В лобби каждый выбирает сторону: «Атакующие» или «Защитники».
     Для каждой команды отображается количество занятых и свободных мест.
  7. Хост настраивает матч и нажимает «Начать матч».

НАСТРОЙКИ ХОСТА
  Хост выбирает карту, количество раундов до победы, длительность раунда,
  время до взрыва бомбы, количество ботов в каждой команде, максимальное число
  игроков-людей в команде, сложность ботов и их вооружение.
  Настройки синхронизируются со всеми участниками лобби. Заполненную команду
  выбрать нельзя.

УСЛОВИЯ СЕТЕВОЙ ИГРЫ
  - Все игроки должны иметь сетевую доступность до компьютера-хоста.
  - Разрешите серверу работу в брандмауэре (TCP-порт 27015).
  - Полная версия уже содержит архив Node.js для нужной платформы. При первом запуске
    LAN-сервера он распакуется локально; интернет и системная установка не нужны.
  - Компьютер-хост и окно сервера должны оставаться включёнными до конца матча.
  - Для остановки сервера нажмите Ctrl+C в его окне.
  - Для смены порта измените PORT в файлах запуска согласованно.

GITHUB PAGES И ПРОВЕРКА В БРАУЗЕРЕ
  Версия на GitHub Pages подходит для проверки игры в браузере и офлайн-режимов.
  GitHub Pages работает по HTTPS, а браузеры блокируют LAN-подключение ws://
  с HTTPS-страницы. Для настоящей сетевой комнаты открывайте HTTP-адрес,
  который раздаёт локальный сервер Breachpoint на компьютере-хосте.

УПРАВЛЕНИЕ
  WASD — движение, мышь — прицеливание, ЛКМ — огонь, ПКМ — оптика, R — перезарядка,
  Ctrl или C — присесть, Space — прыжок, удерживать E — заложить/обезвредить,
  F — подобрать, 1/2/3 — оружие, Q — предыдущее оружие, колесо мыши — смена оружия
  или гранаты, B — магазин, удерживать Tab — таблица счёта, Esc — пауза.
  Гранаты: 4 — осколочная, 5 — световая, 6 — дымовая, 7 — зажигательная; ЛКМ — бросок.
  G — быстрый бросок выбранной гранаты. Клавиши настраиваются в меню.
  Поддерживаются сенсорное управление и геймпады.

СОДЕРЖИМОЕ ПАПКИ
  index.html                 Игра в одном HTML-файле (офлайн-режимы)
  server/                    LAN-сервер без внешних npm-зависимостей
  runtime/                   Архивы Node.js уже включены; распаковка при первом запуске LAN
  Start-LAN-Windows.bat      Запуск LAN-сервера в Windows
  Start-LAN-Linux.sh         Запуск LAN-сервера в Linux
  Start-LAN-Mac.command      Запуск LAN-сервера в macOS
  README.txt                 Эта инструкция


FULL OFFLINE EDITION / ПОЛНАЯ АВТОНОМНАЯ ВЕРСИЯ
All six desktop runtime archives are included in runtime/archives/.
Все шесть архивов Node.js для настольных платформ находятся в runtime/archives/.
