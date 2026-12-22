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

WHICH EDITION SHOULD YOU USE?
  - GitHub Pages: quickest way to try the browser game. Good for solo and
    same-computer modes; it cannot host a LAN room because Pages uses HTTPS.
  - release/Breachpoint (LIGHT): choose this for a smaller download when the
    host computer can access the internet once. The launcher obtains the
    matching portable Node.js runtime on the first LAN start and keeps it in
    runtime/ for later launches.
  - release/Breachpoint-Full (FULL): choose this for offline workplaces,
    isolated networks, USB distribution or computers without internet. It
    includes compressed official Node.js archives for all six supported
    desktop platform/architecture combinations. Only the matching archive is
    unpacked locally when that computer first hosts a LAN room.
  Both folders contain the same game and LAN features. FULL is larger because
  it carries runtimes for Windows, Linux and macOS, including architectures
  you may not use. You do not need to copy both editions to a player computer.

WHAT WORKS WITHOUT A LAN SERVER?
  Open index.html in a modern browser:
  - Solo vs bots, including the level progression.
  - Two-player split-screen duel or co-op on the same computer.
  - Game settings and supported input devices.
  A LAN server is needed only when players use separate computers. The browser
  must be opened from the host's local HTTP address for that multiplayer mode.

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
FIRST LAN START AND PORTABLE NODE.JS
  - This FULL edition includes the required compressed Node.js archives for
    all six supported desktop combinations in runtime/archives/. The launcher
    extracts only the matching runtime into runtime/ on first use. Internet is
    not needed for this step. After extraction, later launches reuse it.
  - Neither edition installs Node.js globally, changes system PATH or installs
    npm packages. Keep the whole release folder together; do not run a launcher
    from inside an archive without extracting it first.
  - The first extraction may take a short while. Do not close the console until
    the server has started and printed its local network address.

  - All players must be on the same reachable network.
  - Allow the server through the OS firewall (TCP port 27015).
  - The matching Node.js archive is already included in this full edition and is extracted locally on first LAN start; internet is not required.
  - Keep the host computer and server running for the whole match.
  - Stop the server with Ctrl+C in its console.
  - To use another port, edit PORT in the launcher scripts consistently.

TROUBLESHOOTING
  - The browser says the page cannot be reached: check that the server console
    is still open and that the launcher did not report a runtime/download error.
  - Other players cannot connect: verify they are on the same LAN, use the
    host's LAN IPv4 address (not localhost), and allow inbound TCP port 27015
    in the host firewall. Guest Wi-Fi and some mesh/router settings isolate
    clients from one another; disable client/AP isolation or use another LAN.
  - The host can open localhost but other computers cannot: this is usually a
    firewall, router isolation or wrong-IP issue, not a game account issue.
  - The team is full: choose the other side or ask the host to increase the
    human player limit for that team in the lobby.
  - To stop hosting, press Ctrl+C in the server console. Do not close the
    browser tab to stop the server.
  - If a runtime file was deleted or the release folder was partially copied,
    restore the complete release folder. LIGHT needs internet to download the
    runtime again; FULL needs its runtime/archives/ folder.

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

КАКУЮ ВЕРСИЮ ВЫБРАТЬ?
  - GitHub Pages: самый быстрый способ попробовать игру в браузере. Подходит
    для одиночной игры и режимов на одном компьютере. Создать LAN-комнату
    непосредственно с Pages нельзя: сайт работает по HTTPS.
  - release/Breachpoint (LIGHT, облегчённая): выбирайте, если нужен небольшой
    размер загрузки и у компьютера-хоста будет интернет при первом запуске
    LAN-сервера. Переносимый Node.js загрузится один раз и останется в runtime/.
  - release/Breachpoint-Full (FULL, полная): выбирайте для закрытых сетей,
    автономных компьютеров, переноса на USB-накопителе и случаев, когда
    интернет на хосте недоступен. В комплекте есть сжатые официальные архивы
    Node.js для шести комбинаций ОС и архитектуры. При первом запуске LAN
    распакуется только архив, соответствующий компьютеру.
  В обеих папках одна и та же игра и одинаковые сетевые функции. FULL больше,
  потому что содержит Node.js для Windows, Linux и macOS, в том числе для
  архитектур, которые могут вам не понадобиться. На компьютер обычного игрока
  не обязательно копировать обе версии.

ЧТО РАБОТАЕТ БЕЗ LAN-СЕРВЕРА?
  Откройте index.html в современном браузере:
  - одиночная игра против ботов и прохождение уровней;
  - дуэль или кооператив для двух игроков за одним компьютером;
  - настройки игры и поддерживаемые устройства ввода.
  LAN-сервер нужен только для игры с разных компьютеров. В этом случае
  браузер необходимо открывать по локальному HTTP-адресу компьютера-хоста.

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
ПЕРВЫЙ ЗАПУСК LAN И ПЕРЕНОСИМЫЙ NODE.JS
  - Эта FULL-версия содержит сжатые архивы Node.js для всех шести
    поддерживаемых комбинаций настольных ОС и архитектур в runtime/archives/.
    При первом запуске распакуется только подходящий архив. Интернет для этого
    не нужен; при следующих запусках используется уже распакованная копия.
  - Ни одна версия не устанавливает Node.js в систему, не меняет системный
    PATH и не устанавливает npm-пакеты. Храните всю папку релиза целиком:
    сначала распакуйте архив релиза, а затем запускайте файл.
  - Первичная распаковка может занять некоторое время. Не закрывайте консоль,
    пока сервер не запустится и не покажет локальный сетевой адрес.

  - Все игроки должны иметь сетевую доступность до компьютера-хоста.
  - Разрешите серверу работу в брандмауэре (TCP-порт 27015).
  - Полная версия уже содержит архив Node.js для нужной платформы. При первом запуске
    LAN-сервера он распакуется локально; интернет и системная установка не нужны.
  - Компьютер-хост и окно сервера должны оставаться включёнными до конца матча.
  - Для остановки сервера нажмите Ctrl+C в его окне.
  - Для смены порта измените PORT в файлах запуска согласованно.

РЕШЕНИЕ ЧАСТЫХ ПРОБЛЕМ
  - Страница не открывается: проверьте, что окно сервера не закрыто и
    программа запуска не сообщила об ошибке Node.js или загрузки.
  - Другие игроки не подключаются: проверьте, что все находятся в одной LAN,
    используйте LAN IPv4-адрес хоста (не localhost) и разрешите входящий
    TCP-порт 27015 в брандмауэре компьютера-хоста. Гостевая Wi-Fi-сеть и
    некоторые настройки роутеров изолируют устройства друг от друга:
    отключите AP/client isolation или используйте другую сеть.
  - У хоста открывается localhost, но другие компьютеры не подключаются:
    обычно причина в брандмауэре, изоляции клиентов роутером или неверном IP.
  - Команда заполнена: выберите другую сторону или попросите хоста увеличить
    лимит игроков-людей для этой команды в настройках лобби.
  - Чтобы завершить раздачу комнаты, нажмите Ctrl+C в окне сервера. Закрытие
    вкладки браузера само по себе сервер не останавливает.
  - Если файл Node.js удалён или папка скопирована не полностью, восстановите
    весь каталог релиза. Для повторной загрузки в LIGHT нужен интернет;
    для FULL необходима папка runtime/archives/.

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


FULL OFFLINE EDITION / ПОЛНАЯ АВТОНОМНАЯ ВЕРСИЯ
All six desktop runtime archives are included in runtime/archives/.
Все шесть архивов Node.js для настольных платформ находятся в runtime/archives/.
