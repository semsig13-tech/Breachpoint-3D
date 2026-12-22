#!/bin/sh
# Breachpoint LAN server for Linux and macOS
cd "$(dirname "$0")" || exit 1
PORT=27015
NODE_VERSION=v24.23.0
NODE_DIST="https://nodejs.org/dist/$NODE_VERSION"
OS_NAME="$(uname -s)"
MACHINE="$(uname -m)"
case "$OS_NAME" in
  Linux)
    case "$MACHINE" in
      x86_64|amd64) OS=linux-x64 ;;
      aarch64|arm64) OS=linux-arm64 ;;
      *) echo "Unsupported Linux architecture: $MACHINE"; exit 1 ;;
    esac
    EXT=tar.xz
    ;;
  Darwin)
    case "$MACHINE" in
      x86_64) OS=darwin-x64 ;;
      arm64) OS=darwin-arm64 ;;
      *) echo "Unsupported macOS architecture: $MACHINE"; exit 1 ;;
    esac
    EXT=tar.gz
    ;;
  *) echo "Unsupported operating system: $OS_NAME"; exit 1 ;;
esac
NODE="runtime/$OS/bin/node"
NAME="node-$NODE_VERSION-$OS"
if [ ! -s "$NODE" ]; then
  mkdir -p "runtime/$OS"
  ARCHIVE="runtime/archives/$NAME.$EXT"
  if [ ! -s "$ARCHIVE" ]; then
    echo "Downloading portable Node.js for $OS (one-time download) ..."
    if command -v curl >/dev/null 2>&1; then
      curl -fL --retry 3 -o "$ARCHIVE" "$NODE_DIST/$NAME.$EXT"
    else
      wget -O "$ARCHIVE" "$NODE_DIST/$NAME.$EXT"
    fi || exit 1
  else
    echo "Using bundled Node.js archive for $OS ..."
  fi
  tar -xf "$ARCHIVE" -C "runtime/$OS" --strip-components=1 "$NAME/bin/node" || exit 1
fi
chmod +x "$NODE" 2>/dev/null || true
if [ "$OS_NAME" = "Darwin" ] && command -v xattr >/dev/null 2>&1; then
  xattr -dr com.apple.quarantine "runtime/$OS" 2>/dev/null || true
fi
echo "BREACHPOINT LAN SERVER (port $PORT). Keep this window open. Ctrl+C stops it."
if [ "$OS_NAME" = "Darwin" ]; then ( sleep 2; open "http://localhost:$PORT/" ) &
else ( sleep 2; command -v xdg-open >/dev/null 2>&1 && xdg-open "http://localhost:$PORT/" >/dev/null 2>&1 ) & fi
exec "$NODE" server/breachpoint-server.mjs --port "$PORT"
