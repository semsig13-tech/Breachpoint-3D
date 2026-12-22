#!/bin/bash
# Breachpoint LAN server for macOS (Intel and Apple Silicon)
cd "$(dirname "$0")" || exit 1
PORT=27015
case "$(uname -m)" in
  arm64) OS=darwin-arm64 ;;
  x86_64) OS=darwin-x64 ;;
  *) echo "Unsupported Mac"; read -n 1 -s -r -p "Press a key..."; exit 1 ;;
esac
# files from the internet are quarantined by macOS; this lets the bundled Node run
xattr -dr com.apple.quarantine . 2>/dev/null
NODE=runtime/$OS/bin/node
if [ ! -s "$NODE" ]; then
  echo "First start: downloading portable Node.js (about 45 MB) into this folder. It happens only once."
  NAME=node-v20.20.2-$OS
  mkdir -p "runtime/$OS"
  if command -v curl >/dev/null 2>&1; then
    curl -fL -o runtime/node.tgz "https://nodejs.org/dist/v20.20.2/$NAME.tar.gz"
  else
    wget -O runtime/node.tgz "https://nodejs.org/dist/v20.20.2/$NAME.tar.gz"
  fi && tar -xzf runtime/node.tgz -C "runtime/$OS" --strip-components=1 "$NAME/bin/node"
  rm -f runtime/node.tgz
  if [ ! -s "$NODE" ]; then
    echo "Download failed. Connect this computer to the internet and start this file again."
    exit 1
  fi
fi
chmod +x "$NODE" 2>/dev/null
echo "BREACHPOINT LAN SERVER (port $PORT). Keep this window open. Ctrl+C stops the server."
( sleep 2; open "http://localhost:$PORT/" ) &
exec "$NODE" server/breachpoint-server.mjs --port "$PORT"
