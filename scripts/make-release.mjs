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

const readme = `BREACHPOINT — one-folder release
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
fs.rmSync(release, { recursive: true, force: true });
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
