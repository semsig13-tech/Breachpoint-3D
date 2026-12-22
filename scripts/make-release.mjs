#!/usr/bin/env node
/**
 * Builds the one-directory release of Breachpoint:
 *
 *   npm run build
 *   node scripts/make-release.mjs            release/Breachpoint/ with portable Node.js inside, plus Breachpoint.zip
 *   node scripts/make-release.mjs --light    the same folder without the Node.js binaries (about 1.5 MB, no zip)
 *
 * Inside the folder:
 *   index.html                 the game; double-click it to play offline
 *   Start-LAN-Windows.bat      LAN server + browser (Windows)
 *   Start-LAN-Linux.sh         LAN server + browser (Linux)
 *   Start-LAN-Mac.command      LAN server + browser (macOS, Intel and Apple Silicon)
 *   server/                    the LAN server (plain Node.js script)
 *   runtime/                   portable Node.js; if it is missing, the launcher downloads it on the first start
 *
 * The bundled binaries come from the per-platform npm packages (node-win-x64, node-linux-x64,
 * node-darwin-x64, node-darwin-arm64); the launchers download the official build from nodejs.org.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const release = path.join(root, "release");
const dir = path.join(release, "Breachpoint");
const light = process.argv.includes("--light");
const cache = path.join(root, "node_modules", ".cache", "breachpoint-runtime");

/** what the launchers download when runtime/ is empty */
const NODE_VERSION = "v20.20.2";
const NODE_DIST = `https://nodejs.org/dist/${NODE_VERSION}`;

// Apple Silicon has no Node.js 20 package on npm; Node 18 runs the server just the same.
const RUNTIMES = [
  { id: "win-x64", pkg: "node-win-x64", version: "20.20.2", bin: "node.exe", dest: "runtime/win-x64/node.exe" },
  { id: "linux-x64", pkg: "node-linux-x64", version: "20.20.2", bin: "node", dest: "runtime/linux-x64/bin/node" },
  { id: "darwin-x64", pkg: "node-darwin-x64", version: "20.20.2", bin: "node", dest: "runtime/darwin-x64/bin/node" },
  { id: "darwin-arm64", pkg: "node-darwin-arm64", version: "18.9.0", bin: "node", dest: "runtime/darwin-arm64/bin/node" },
];

const readme = `BREACHPOINT — PORTABLE RELEASE / ПОРТАТИВНАЯ ВЕРСИЯ
=====================================================

ENGLISH
-------

No game dependencies or package installation are required. The folder contains
the game and launchers that download a portable Node.js runtime into runtime/ on
first LAN start. No system-wide installation is performed; internet is needed
only for that one-time download.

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
  Open index.html directly in a modern browser:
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
  - LIGHT: the first time you run a LAN launcher, the computer needs internet
    access to download its Node.js runtime. The download is stored inside this
    release folder. Later launches use the saved runtime and do not download it
    again unless you delete runtime/ or move only part of the folder.
  - FULL: the required compressed Node.js archive is already in
    runtime/archives/. The launcher extracts the matching runtime into
    runtime/ on first use. Internet is not needed for this step.
  - Neither edition installs Node.js globally, changes system PATH or installs
    npm packages. Keep the whole release folder together; do not run a launcher
    from inside an archive without extracting it first.
  - The first extraction may take a short while. Do not close the console until
    the server has started and printed its local network address.

  - All players must be on the same reachable network.
  - Allow the server through the OS firewall (TCP port 27015).
  - If runtime/ is empty, the launcher downloads a portable Node.js binary there on
    first start. No npm packages or system-wide Node.js installation are required.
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
  runtime/                   Portable Node.js runtime (downloaded on first LAN start)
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
  - LIGHT: при первом запуске LAN-файла компьютеру нужен интернет, чтобы
    скачать Node.js. Файл сохраняется внутри этой папки релиза. При следующих
    запусках используется сохранённая копия; повторная загрузка не нужна,
    пока вы не удалите runtime/ или не перенесёте только часть папки.
  - FULL: нужный сжатый архив Node.js уже находится в runtime/archives/.
    При первом запуске он распакуется в runtime/. Интернет для этого не нужен.
  - Ни одна версия не устанавливает Node.js в систему, не меняет системный
    PATH и не устанавливает npm-пакеты. Храните всю папку релиза целиком:
    сначала распакуйте архив релиза, а затем запускайте файл.
  - Первичная распаковка может занять некоторое время. Не закрывайте консоль,
    пока сервер не запустится и не покажет локальный сетевой адрес.

  - Все игроки должны иметь сетевую доступность до компьютера-хоста.
  - Разрешите серверу работу в брандмауэре (TCP-порт 27015).
  - Если runtime/ пуста, при первом запуске переносимый Node.js автоматически
    загрузится в эту папку. npm-пакеты и системная установка Node.js не нужны.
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
  runtime/                   Переносимый Node.js (загружается при первом запуске LAN)
  Start-LAN-Windows.bat      Запуск LAN-сервера в Windows
  Start-LAN-Linux.sh         Запуск LAN-сервера в Linux
  Start-LAN-Mac.command      Запуск LAN-сервера в macOS
  README.txt                 Эта инструкция
`;

const launcherWin = (port) => [
  "@echo off",
  "chcp 65001 >nul",
  "title Breachpoint LAN server",
  "cd /d \"%~dp0\"",
  `set PORT=${port}`,
  "set \"NODE=runtime\\win-x64\\node.exe\"",
  `set "URL=${NODE_DIST}/win-x64/node.exe"`,
  "if exist \"%NODE%\" goto run",
  "echo.",
  "echo  First start: downloading portable Node.js (about 70 MB) into this folder.",
  "echo  It happens only once, nothing is installed in Windows.",
  "echo.",
  "if not exist \"runtime\\win-x64\" mkdir \"runtime\\win-x64\"",
  "curl.exe -fL -o \"%NODE%.part\" \"%URL%\"",
  "if errorlevel 1 powershell -NoProfile -Command \"(New-Object Net.WebClient).DownloadFile('%URL%', '%CD%\\%NODE%.part')\"",
  "if errorlevel 1 goto failed",
  "move /y \"%NODE%.part\" \"%NODE%\" >nul",
  "if exist \"%NODE%\" goto run",
  ":failed",
  "if exist \"%NODE%.part\" del \"%NODE%.part\"",
  "echo.",
  "echo  Download failed. Connect this computer to the internet and start this file again.",
  "pause",
  "exit /b 1",
  ":run",
  "echo.",
  "echo  BREACHPOINT LAN SERVER  (port %PORT%)",
  "echo  Keep this window open while others play. Ctrl+C stops the server.",
  "echo.",
  "start \"\" cmd /c \"timeout /t 2 /nobreak >nul & start http://localhost:%PORT%/\"",
  "\"%NODE%\" \"server\\breachpoint-server.mjs\" --port %PORT%",
  "echo.",
  "echo Server stopped.",
  "pause",
  "",
].join("\r\n");

/** shell snippet: put portable Node.js into runtime/$OS if it is not there */
const ensureNode = `if [ ! -s "$NODE" ]; then
  echo "First start: downloading portable Node.js (about 45 MB) into this folder. It happens only once."
  NAME=node-${NODE_VERSION}-$OS
  mkdir -p "runtime/$OS"
  if command -v curl >/dev/null 2>&1; then
    curl -fL -o runtime/node.tgz "${NODE_DIST}/$NAME.tar.gz"
  else
    wget -O runtime/node.tgz "${NODE_DIST}/$NAME.tar.gz"
  fi && tar -xzf runtime/node.tgz -C "runtime/$OS" --strip-components=1 "$NAME/bin/node"
  rm -f runtime/node.tgz
  if [ ! -s "$NODE" ]; then
    echo "Download failed. Connect this computer to the internet and start this file again."
    exit 1
  fi
fi
chmod +x "$NODE" 2>/dev/null`;

const launcherLinux = (port) => `#!/bin/sh
# Breachpoint LAN server for Linux (x86_64)
cd "$(dirname "$0")" || exit 1
PORT=${port}
case "$(uname -m)" in
  x86_64|amd64) OS=linux-x64 ;;
  *) echo "This launcher supports Linux x86_64. Use Node.js 18+ with: node server/breachpoint-server.mjs"; exit 1 ;;
esac
NODE=runtime/$OS/bin/node
${ensureNode}
echo "BREACHPOINT LAN SERVER (port $PORT). Keep this window open. Ctrl+C stops the server."
( sleep 2; command -v xdg-open >/dev/null 2>&1 && xdg-open "http://localhost:$PORT/" >/dev/null 2>&1 ) &
exec "$NODE" server/breachpoint-server.mjs --port "$PORT"
`;

const launcherMac = (port) => `#!/bin/bash
# Breachpoint LAN server for macOS (Intel and Apple Silicon)
cd "$(dirname "$0")" || exit 1
PORT=${port}
case "$(uname -m)" in
  arm64) OS=darwin-arm64 ;;
  x86_64) OS=darwin-x64 ;;
  *) echo "Unsupported Mac"; read -n 1 -s -r -p "Press a key..."; exit 1 ;;
esac
# files from the internet are quarantined by macOS; this lets the bundled Node run
xattr -dr com.apple.quarantine . 2>/dev/null
NODE=runtime/$OS/bin/node
${ensureNode}
echo "BREACHPOINT LAN SERVER (port $PORT). Keep this window open. Ctrl+C stops the server."
( sleep 2; open "http://localhost:$PORT/" ) &
exec "$NODE" server/breachpoint-server.mjs --port "$PORT"
`;

function fetchRuntime(rt) {
  fs.mkdirSync(cache, { recursive: true });
  const tgz = path.join(cache, `${rt.pkg}-${rt.version}.tgz`);
  if (!fs.existsSync(tgz)) {
    const name = execFileSync("npm", ["pack", `${rt.pkg}@${rt.version}`, "--pack-destination", cache, "--silent"], { cwd: cache, encoding: "utf8" }).trim();
    fs.renameSync(path.join(cache, name), tgz);
  }
  const unpacked = path.join(cache, `${rt.pkg}-${rt.version}`);
  if (!fs.existsSync(unpacked)) {
    fs.mkdirSync(unpacked, { recursive: true });
    execFileSync("tar", ["-xzf", tgz, "-C", unpacked]);
  }
  const bin = path.join(unpacked, "package", "bin", rt.bin);
  if (!fs.existsSync(bin)) throw new Error(`${rt.pkg}: binary not found at ${bin}`);
  return { bin, license: path.join(unpacked, "package", "LICENSE") };
}

// ───────────────────────────── assemble ─────────────────────────────

const page = path.join(root, "dist", "index.html");
if (!fs.existsSync(page)) {
  console.error("dist/index.html is missing. Run `npm run build` first.");
  process.exit(1);
}
fs.mkdirSync(release, { recursive: true });
fs.rmSync(dir, { recursive: true, force: true });
fs.rmSync(path.join(release, "Breachpoint.zip"), { force: true });
fs.mkdirSync(path.join(dir, "server"), { recursive: true });
fs.copyFileSync(page, path.join(dir, "index.html"));
fs.copyFileSync(path.join(root, "server", "breachpoint-server.mjs"), path.join(dir, "server", "breachpoint-server.mjs"));

const port = 27015;
fs.writeFileSync(path.join(dir, "Start-LAN-Windows.bat"), launcherWin(port));
fs.writeFileSync(path.join(dir, "Start-LAN-Linux.sh"), launcherLinux(port));
fs.writeFileSync(path.join(dir, "Start-LAN-Mac.command"), launcherMac(port));
fs.writeFileSync(path.join(dir, "README.txt"), readme);

let licenseCopied = false;
for (const rt of light ? [] : RUNTIMES) {
  process.stdout.write(`runtime ${rt.id} (${rt.pkg}@${rt.version}) ... `);
  const { bin, license } = fetchRuntime(rt);
  const dest = path.join(dir, rt.dest);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(bin, dest);
  if (!rt.dest.endsWith(".exe")) fs.chmodSync(dest, 0o755);
  if (!licenseCopied && fs.existsSync(license)) {
    fs.copyFileSync(license, path.join(dir, "runtime", "NODE-LICENSE.txt"));
    licenseCopied = true;
  }
  console.log("ok");
}
for (const f of ["Start-LAN-Linux.sh", "Start-LAN-Mac.command"]) fs.chmodSync(path.join(dir, f), 0o755);

// ───────────────────────────── zip ─────────────────────────────

if (light) {
  console.log("release/Breachpoint/ written without Node.js binaries: the launchers download them on the first start.");
} else {
  const zipPath = path.join(release, "Breachpoint.zip");
  execFileSync("zip", ["-r", "-q", "-9", zipPath, "Breachpoint"], { cwd: release, stdio: "inherit" });
  const mb = (p) => (fs.statSync(p).size / 1048576).toFixed(1);
  console.log(`\nrelease/Breachpoint/        folder (${mb(zipPath)} MB zipped)`);
  console.log(`release/Breachpoint.zip     the same, zipped`);
}
