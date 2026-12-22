#!/usr/bin/env node
/**
 * Creates the full offline portable edition and refreshes launchers in both editions.
 * Runtime archives are stored compressed so every committed file stays below GitHub's
 * 100 MB per-file limit. The matching runtime is extracted locally on first LAN start.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const release = path.join(root, "release");
const lightDir = path.join(release, "Breachpoint");
const fullDir = path.join(release, "Breachpoint-Full");
const version = "v24.23.0";
const dist = "https://nodejs.org/dist/" + version;
const cache = path.join(root, "node_modules", ".cache", "breachpoint-runtime-archives");

const platforms = [
  { id: "win-x64", archive: "node-" + version + "-win-x64.zip", prefix: "node-" + version + "-win-x64" },
  { id: "win-arm64", archive: "node-" + version + "-win-arm64.zip", prefix: "node-" + version + "-win-arm64" },
  { id: "linux-x64", archive: "node-" + version + "-linux-x64.tar.xz", prefix: "node-" + version + "-linux-x64" },
  { id: "linux-arm64", archive: "node-" + version + "-linux-arm64.tar.xz", prefix: "node-" + version + "-linux-arm64" },
  { id: "darwin-x64", archive: "node-" + version + "-darwin-x64.tar.gz", prefix: "node-" + version + "-darwin-x64" },
  { id: "darwin-arm64", archive: "node-" + version + "-darwin-arm64.tar.gz", prefix: "node-" + version + "-darwin-arm64" },
];

function writeLaunchers(dir) {
  const win = [
    "@echo off",
    "chcp 65001 >nul",
    "title Breachpoint LAN server",
    "cd /d \"%~dp0\"",
    "set PORT=27015",
    "set NODE_VERSION=" + version,
    "set ARCH=win-x64",
    "if /i \"%PROCESSOR_ARCHITECTURE%\"==\"ARM64\" set ARCH=win-arm64",
    "set NODE=runtime\\%ARCH%\\node.exe",
    "if not exist \"%NODE%\" (",
    "  if not exist \"runtime\\%ARCH%\" mkdir \"runtime\\%ARCH%\"",
    "  if exist \"runtime\\archives\\node-%NODE_VERSION%-%ARCH%.zip\" (",
    "    tar -xf \"runtime\\archives\\node-%NODE_VERSION%-%ARCH%.zip\" -C \"runtime\\%ARCH%\" --strip-components=1 \"node-%NODE_VERSION%-%ARCH%/node.exe\"",
    "  ) else (",
    "    echo Downloading portable Node.js for %ARCH% ...",
    "    curl.exe -fL -o \"%NODE%\" \"https://nodejs.org/dist/%NODE_VERSION%/%ARCH%/node.exe\"",
    "  )",
    ")",
    "if not exist \"%NODE%\" goto failed",
    "echo BREACHPOINT LAN SERVER (port %PORT%). Keep this window open.",
    "start \"\" cmd /c \"timeout /t 2 /nobreak >nul ^& start http://localhost:%PORT%/\"",
    "\"%NODE%\" server\\breachpoint-server.mjs --port %PORT%",
    "echo Server stopped.",
    "pause",
    "exit /b 0",
    ":failed",
    "echo Could not prepare portable Node.js. Check the runtime archive or internet connection.",
    "pause",
    "exit /b 1",
    ""
  ].join("\r\n");

  const shell = [
    "#!/bin/sh",
    "# Breachpoint LAN server for Linux and macOS",
    "cd \"$(dirname \"$0\")\" || exit 1",
    "PORT=27015",
    "NODE_VERSION=" + version,
    "NODE_DIST=\"https://nodejs.org/dist/$NODE_VERSION\"",
    "OS_NAME=\"$(uname -s)\"",
    "MACHINE=\"$(uname -m)\"",
    "case \"$OS_NAME\" in",
    "  Linux)",
    "    case \"$MACHINE\" in",
    "      x86_64|amd64) OS=linux-x64 ;;",
    "      aarch64|arm64) OS=linux-arm64 ;;",
    "      *) echo \"Unsupported Linux architecture: $MACHINE\"; exit 1 ;;",
    "    esac",
    "    EXT=tar.xz",
    "    ;;",
    "  Darwin)",
    "    case \"$MACHINE\" in",
    "      x86_64) OS=darwin-x64 ;;",
    "      arm64) OS=darwin-arm64 ;;",
    "      *) echo \"Unsupported macOS architecture: $MACHINE\"; exit 1 ;;",
    "    esac",
    "    EXT=tar.gz",
    "    ;;",
    "  *) echo \"Unsupported operating system: $OS_NAME\"; exit 1 ;;",
    "esac",
    "NODE=\"runtime/$OS/bin/node\"",
    "NAME=\"node-$NODE_VERSION-$OS\"",
    "if [ ! -s \"$NODE\" ]; then",
    "  mkdir -p \"runtime/$OS\"",
    "  ARCHIVE=\"runtime/archives/$NAME.$EXT\"",
    "  if [ ! -s \"$ARCHIVE\" ]; then",
    "    echo \"Downloading portable Node.js for $OS (one-time download) ...\"",
    "    if command -v curl >/dev/null 2>&1; then",
    "      curl -fL --retry 3 -o \"$ARCHIVE\" \"$NODE_DIST/$NAME.$EXT\"",
    "    else",
    "      wget -O \"$ARCHIVE\" \"$NODE_DIST/$NAME.$EXT\"",
    "    fi || exit 1",
    "  else",
    "    echo \"Using bundled Node.js archive for $OS ...\"",
    "  fi",
    "  tar -xf \"$ARCHIVE\" -C \"runtime/$OS\" --strip-components=1 \"$NAME/bin/node\" || exit 1",
    "fi",
    "chmod +x \"$NODE\" 2>/dev/null || true",
    "if [ \"$OS_NAME\" = \"Darwin\" ] && command -v xattr >/dev/null 2>&1; then",
    "  xattr -dr com.apple.quarantine \"runtime/$OS\" 2>/dev/null || true",
    "fi",
    "echo \"BREACHPOINT LAN SERVER (port $PORT). Keep this window open. Ctrl+C stops it.\"",
    "if [ \"$OS_NAME\" = \"Darwin\" ]; then ( sleep 2; open \"http://localhost:$PORT/\" ) &",
    "else ( sleep 2; command -v xdg-open >/dev/null 2>&1 && xdg-open \"http://localhost:$PORT/\" >/dev/null 2>&1 ) & fi",
    "exec \"$NODE\" server/breachpoint-server.mjs --port \"$PORT\"",
    ""
  ].join("\n");

  fs.writeFileSync(path.join(dir, "Start-LAN-Windows.bat"), win);
  fs.writeFileSync(path.join(dir, "Start-LAN-Linux.sh"), shell);
  fs.writeFileSync(path.join(dir, "Start-LAN-Mac.command"), shell);
  fs.chmodSync(path.join(dir, "Start-LAN-Linux.sh"), 0o755);
  fs.chmodSync(path.join(dir, "Start-LAN-Mac.command"), 0o755);
}

if (!fs.existsSync(path.join(lightDir, "index.html"))) {
  throw new Error("release/Breachpoint is missing. Run scripts/make-release.mjs --light first.");
}

fs.rmSync(fullDir, { recursive: true, force: true });
fs.cpSync(lightDir, fullDir, { recursive: true });
writeLaunchers(lightDir);
writeLaunchers(fullDir);

const archiveDir = path.join(fullDir, "runtime", "archives");
fs.mkdirSync(archiveDir, { recursive: true });
fs.mkdirSync(cache, { recursive: true });

for (const platform of platforms) {
  const cached = path.join(cache, platform.archive);
  if (!fs.existsSync(cached)) {
    console.log("Downloading " + platform.archive);
    execFileSync("curl", ["-fL", "--retry", "3", "-o", cached, dist + "/" + platform.archive], { stdio: "inherit" });
  }
  fs.copyFileSync(cached, path.join(archiveDir, platform.archive));
}

const licenseArchive = path.join(archiveDir, "node-" + version + "-linux-x64.tar.xz");
const license = execFileSync("tar", ["-xOf", licenseArchive, "node-" + version + "-linux-x64/LICENSE"]);
fs.writeFileSync(path.join(fullDir, "runtime", "NODE-LICENSE.txt"), license);
fs.writeFileSync(path.join(fullDir, "runtime", "PLATFORMS.txt"), [
  "Bundled official Node.js " + version + " archives from nodejs.org.",
  "Archives are extracted automatically when the LAN launcher is first run.",
  "",
  "Windows x64: runtime/archives/node-" + version + "-win-x64.zip",
  "Windows ARM64: runtime/archives/node-" + version + "-win-arm64.zip",
  "Linux x64: runtime/archives/node-" + version + "-linux-x64.tar.xz",
  "Linux ARM64: runtime/archives/node-" + version + "-linux-arm64.tar.xz",
  "macOS Intel x64: runtime/archives/node-" + version + "-darwin-x64.tar.gz",
  "macOS Apple Silicon ARM64: runtime/archives/node-" + version + "-darwin-arm64.tar.gz",
  ""
].join("\n"));

const readmePath = path.join(fullDir, "README.txt");
let releaseReadme = fs.readFileSync(readmePath, "utf8");
releaseReadme = releaseReadme.replace(
  "No game dependencies or package installation are required. The folder contains\nthe game and launchers that download a portable Node.js runtime into runtime/ on\nfirst LAN start. No system-wide installation is performed; internet is needed\nonly for that one-time download.",
  "No game dependencies, package installation or first-run internet download are required.\nThis FULL edition includes official portable Node.js archives for Windows x64/ARM64,\nLinux x64/ARM64 and macOS Intel/Apple Silicon. The matching runtime is extracted\nlocally on first LAN start; nothing is installed system-wide."
);
releaseReadme = releaseReadme.replace(
  "The matching Node.js archive is already included in this full edition and is extracted locally on first LAN start; internet is not required.",
  "The full edition already includes the portable Node.js archive for the current OS.\nIt is extracted locally on first LAN start; internet and system-wide installation are not required."
);
releaseReadme = releaseReadme.replace(
  "Если runtime/ пуста, при первом запуске переносимый Node.js автоматически\n    загрузится в эту папку. npm-пакеты и системная установка Node.js не нужны.",
  "Полная версия уже содержит архив Node.js для нужной платформы. При первом запуске\n    LAN-сервера он распакуется локально; интернет и системная установка не нужны."
);
releaseReadme = releaseReadme.replace("runtime/                   Portable Node.js runtime (downloaded on first LAN start)", "runtime/                   Bundled Node.js archives; extracted locally on first LAN start");
releaseReadme = releaseReadme.replace("runtime/                   Переносимый Node.js (загружается при первом запуске LAN)", "runtime/                   Архивы Node.js уже включены; распаковка при первом запуске LAN");
releaseReadme += "\n\nFULL OFFLINE EDITION / ПОЛНАЯ АВТОНОМНАЯ ВЕРСИЯ\n";
releaseReadme += "All six desktop runtime archives are included in runtime/archives/.\n";
releaseReadme += "Все шесть архивов Node.js для настольных платформ находятся в runtime/archives/.\n";
fs.writeFileSync(readmePath, releaseReadme);

console.log("Created release/Breachpoint-Full with six pre-downloaded portable Node.js archives.");
