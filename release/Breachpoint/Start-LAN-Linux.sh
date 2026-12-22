#!/bin/sh
# Breachpoint LAN server for Linux (x86_64)
cd "$(dirname "$0")" || exit 1
PORT=27015
case "$(uname -m)" in
  x86_64|amd64) OS=linux-x64 ;;
  *) echo "This launcher supports Linux x86_64. Use Node.js 18+ with: node server/breachpoint-server.mjs"; exit 1 ;;
esac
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
( sleep 2; command -v xdg-open >/dev/null 2>&1 && xdg-open "http://localhost:$PORT/" >/dev/null 2>&1 ) &
exec "$NODE" server/breachpoint-server.mjs --port "$PORT"
