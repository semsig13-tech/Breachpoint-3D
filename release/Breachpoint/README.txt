BREACHPOINT — one-folder release
=================================

Nothing has to be installed.

PLAY OFFLINE (solo vs bots, split-screen duel, co-op)
  Double-click index.html. It opens in your browser.

PLAY OVER THE LOCAL NETWORK (Wi-Fi / LAN, PvP)
  Only one computer runs the server; the others just open a web address.

  Host computer:
    Windows: double-click Start-LAN-Windows.bat
    Linux:   sh Start-LAN-Linux.sh
    macOS:   double-click Start-LAN-Mac.command (first start: right-click > Open).
             If macOS refuses, open Terminal, type "bash " with a space, drag the
             file into the window and press Enter.
    The server needs Node.js. If the runtime folder does not contain it yet, the
    first start downloads a portable copy (45-70 MB) from nodejs.org into this
    folder. The internet is needed only for that; nothing is installed.
    A console window stays open while the server runs. The browser opens
    http://localhost:27015 by itself. In the game choose
    Local Network > Host > Connect as host > Start match.

  Other computers on the same network:
    open  http://<IP-of-the-host>:27015  in a browser,
    then  Local Network > Connect.
    The host's IP is shown in the server window ("Friends: http://...").

  Firewall: allow the program when Windows or macOS asks, otherwise friends
  cannot connect. Use Ctrl+C in the server window to stop the server.

  Other port: edit PORT in the launcher file.

CONTROLS
  WASD move, mouse aim, LMB fire, RMB scope, R reload, Ctrl or C crouch,
  Space jump, hold E plant/defuse, F pick up, 1/2/3 weapons, Q last weapon,
  mouse wheel: next weapon or grenade,
  B shop (1-7 weapons, 8 flashbang, 9 smoke, 0 frag, - incendiary),
  hold Tab rating table, Esc pause.
  Grenades: 4 frag, 5 flashbang, 6 smoke, 7 incendiary (or the wheel) take it into
  the hand, LMB throws. G throws the selected grenade without switching to it.
  Keys can be changed on the "Key bindings" tab; the shop digits are fixed.

MATCH TIMERS
  Round time (0:30-5:00) and bomb timer (10-90 s) are set in the menu, panel
  "Match", and for network games by the host in the lobby.

CONTENTS
  index.html            the game (single file, works without a server)
  server/               LAN server (breachpoint-server.mjs)
  runtime/              portable Node.js (may appear after the first LAN start)

-----------------------------------------------------------
КРАТКО ПО-РУССКИ
-----------------------------------------------------------
Установка не нужна.

ОФЛАЙН: дважды щёлкните index.html — откроется игра в браузере.

ПО ЛОКАЛЬНОЙ СЕТИ (Wi-Fi / LAN):
  На компьютере-хосте запустите сервер:
    Windows: Start-LAN-Windows.bat (двойной щелчок)
    Linux:   sh Start-LAN-Linux.sh
    macOS:   Start-LAN-Mac.command (при первом запуске: правый клик > «Открыть»).
             Если macOS не открывает файл: в Терминале наберите "bash " с пробелом,
             перетащите файл в окно и нажмите Enter.
  Серверу нужен Node.js. Если в папке runtime его ещё нет, при первом запуске
  переносимая копия (45–70 МБ) сама скачается с nodejs.org в эту же папку.
  Интернет нужен только для этого, в систему ничего не устанавливается.
  Откроется браузер с игрой (адрес http://localhost:27015).
  В игре: «Локальная сеть» > «Создать» > «Подключиться как хост» > «Начать матч».
  Остальные компьютеры в той же сети открывают http://<IP-хоста>:27015
  и выбирают «Локальная сеть» > «Подключиться». IP хоста написан в окне сервера.
  Разрешите программе доступ в брандмауэре, иначе к хосту не подключиться.
  Остановка сервера — Ctrl+C в окне сервера.

ГРАНАТЫ
  Купить: магазин (B), затем 8 — световая, 9 — дымовая, 0 — осколочная,
  «-» — зажигательная.
  Взять в руку: 4 — осколочная, 5 — световая, 6 — дымовая, 7 — зажигательная,
  либо колесом мыши. Бросок — левая кнопка мыши.
  G — быстрый бросок выбранной гранаты, не убирая оружие.
  Клавиши выбора меняются на вкладке «Привязка клавиш», клавиши магазина — нет.

ТАЙМЕРЫ
  Длительность раунда (0:30–5:00) и время до взрыва бомбы (10–90 с) задаются
  в меню на панели «Матч», а в игре по сети — хостом в лобби.
