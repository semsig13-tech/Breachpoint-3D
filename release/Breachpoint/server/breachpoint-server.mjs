#!/usr/bin/env node
/**
 * Breachpoint LAN server. No dependencies, only Node.js 18+.
 *
 *   node breachpoint-server.mjs [--ip 192.168.0.10] [--port 27015] [--max 16] [--allow-remote-host]
 *
 * Serves the game over HTTP and relays WebSocket messages between the host
 * player's browser (which runs the match) and everyone who joins.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_IP = "0.0.0.0";
const DEFAULT_PORT = 27015;
const EMBEDDED_GAME = null;
const PROTOCOL = 2;
const MAX_MESSAGE = 1 << 20;
const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

const args = process.argv.slice(2);
const option = (names, fallback) => {
  for (let i = 0; i < args.length; i++) {
    for (const n of names) {
      if (args[i] === n) return args[i + 1];
      if (args[i].startsWith(`${n}=`)) return args[i].slice(n.length + 1);
    }
  }
  return fallback;
};
if (args.includes("--help") || args.includes("-h")) {
  console.log("Usage: node breachpoint-server.mjs [--ip ADDRESS] [--port PORT] [--max PLAYERS] [--allow-remote-host]");
  process.exit(0);
}
const ip = option(["--ip", "--host"], process.env.BP_IP || DEFAULT_IP);
const port = Number(option(["--port", "-p"], process.env.BP_PORT || DEFAULT_PORT));
const maxPlayers = Number(option(["--max"], 16));
const allowRemoteHost = args.includes("--allow-remote-host");
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`Invalid port: ${port}`);
  process.exit(1);
}

const here = path.dirname(fileURLToPath(import.meta.url));
function gamePage() {
  if (EMBEDDED_GAME) return EMBEDDED_GAME;
  // project: the build in dist/; release folder: index.html next to server/
  for (const rel of ["../dist/index.html", "../index.html", "index.html", "dist/index.html"]) {
    const file = path.join(here, rel);
    if (!fs.existsSync(file)) continue;
    const page = fs.readFileSync(file, "utf8");
    // the project's own index.html is only a template for the build, not the game
    if (!page.includes('src="/src/main.tsx"')) return page;
  }
  return null;
}

const interfaces = () => Object.values(os.networkInterfaces()).flat().filter(Boolean);
const lanAddresses = () => interfaces().filter((i) => (i.family === "IPv4" || i.family === 4) && !i.internal).map((i) => i.address);
const joinAddresses = () => (ip === "0.0.0.0" || ip === "::" ? lanAddresses() : [ip]).map((a) => `${a}:${port}`);
const isThisMachine = (address = "") => {
  const a = address.replace(/^::ffff:/, "");
  return a === "127.0.0.1" || a === "::1" || interfaces().some((i) => i.address === a);
};

// ───────────────────────── minimal WebSocket (RFC 6455) ─────────────────────────

function frame(opcode, payload) {
  const n = payload.length;
  let header;
  if (n < 126) header = Buffer.from([0x80 | opcode, n]);
  else if (n < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(n, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(n), 2);
  }
  return Buffer.concat([header, payload]);
}

const textFrame = (message) => frame(0x1, Buffer.from(JSON.stringify(message)));

class Peer {
  constructor(socket, address) {
    this.socket = socket;
    this.address = address;
    this.buffer = Buffer.alloc(0);
    this.parts = [];
    this.role = null;
    this.id = -1;
    this.alive = true;
    this.gone = false;
    socket.on("data", (chunk) => this.read(chunk));
    socket.on("error", () => this.drop());
    socket.on("close", () => this.drop());
  }

  write(data) {
    if (!this.gone) this.socket.write(data);
  }

  send(message) {
    this.write(textFrame(message));
  }

  drop() {
    if (this.gone) return;
    this.gone = true;
    this.socket.destroy();
    disconnected(this);
  }

  read(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (!this.gone && this.buffer.length >= 2) {
      const [b0, b1] = this.buffer;
      let length = b1 & 0x7f;
      let offset = 2;
      if (length === 126) {
        if (this.buffer.length < 4) return;
        length = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (length === 127) {
        if (this.buffer.length < 10) return;
        length = Number(this.buffer.readBigUInt64BE(2));
        offset = 10;
      }
      // clients must mask; refuse oversized messages
      if (!(b1 & 0x80) || length > MAX_MESSAGE) return this.drop();
      if (this.buffer.length < offset + 4 + length) return;
      const mask = this.buffer.subarray(offset, offset + 4);
      const payload = Buffer.from(this.buffer.subarray(offset + 4, offset + 4 + length));
      for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
      this.buffer = this.buffer.subarray(offset + 4 + length);

      const opcode = b0 & 0x0f;
      if (opcode === 0x8) {
        this.write(frame(0x8, Buffer.alloc(0)));
        return this.drop();
      }
      if (opcode === 0x9) this.write(frame(0xa, payload));
      else if (opcode === 0xa) this.alive = true;
      else {
        this.parts.push(payload);
        if (this.parts.reduce((s, p) => s + p.length, 0) > MAX_MESSAGE) return this.drop();
        if (b0 & 0x80) {
          const text = Buffer.concat(this.parts).toString("utf8");
          this.parts = [];
          let message;
          try {
            message = JSON.parse(text);
          } catch {
            return this.drop();
          }
          handle(this, message);
        }
      }
    }
  }
}

// ───────────────────────────── relay ─────────────────────────────

let hostPeer = null;
const clients = new Map();
const peers = new Set();
let nextId = 1;

function refuse(peer, code) {
  peer.send({ type: "error", code });
  peer.write(frame(0x8, Buffer.alloc(0)));
  setTimeout(() => peer.drop(), 100);
}

function handle(peer, message) {
  if (!message || typeof message !== "object") return;
  if (!peer.role) {
    if (message.type !== "hello") return peer.drop();
    if (message.version !== PROTOCOL) return refuse(peer, "version");
    if (message.role === "host") {
      if (hostPeer) return refuse(peer, "hostTaken");
      if (!allowRemoteHost && !isThisMachine(peer.address)) return refuse(peer, "hostNotLocal");
      hostPeer = peer;
      peer.role = "host";
      peer.id = 0;
      peer.send({ type: "welcome", role: "host", id: 0, addresses: joinAddresses(), hasHost: true, peers: [...clients.keys()] });
      for (const [id, c] of clients) {
        c.send({ type: "hostJoined" });
        peer.send({ type: "join", id });
      }
      console.log(`Host connected from ${peer.address}`);
    } else {
      if (clients.size >= maxPlayers - 1) return refuse(peer, "full");
      peer.role = "client";
      peer.id = nextId++;
      clients.set(peer.id, peer);
      peer.send({ type: "welcome", role: "client", id: peer.id, addresses: joinAddresses(), hasHost: !!hostPeer, peers: [] });
      hostPeer?.send({ type: "join", id: peer.id });
      console.log(`Player ${peer.id} connected from ${peer.address}`);
    }
    return;
  }
  if (message.type !== "relay") return;
  if (peer.role === "host") {
    const data = textFrame({ type: "relay", from: 0, data: message.data });
    // slow connections may skip snapshots rather than fall behind
    const snapshot = message.data?.k === "snap";
    const targets = message.to === "*" ? [...clients.values()] : [clients.get(message.to)].filter(Boolean);
    for (const c of targets) if (!snapshot || c.socket.writableLength < 512 * 1024) c.write(data);
  } else hostPeer?.send({ type: "relay", from: peer.id, data: message.data });
}

function disconnected(peer) {
  peers.delete(peer);
  if (peer === hostPeer) {
    hostPeer = null;
    for (const c of clients.values()) c.send({ type: "hostLeft" });
    console.log("Host disconnected");
  } else if (peer.role === "client" && clients.delete(peer.id)) {
    hostPeer?.send({ type: "leave", id: peer.id });
    console.log(`Player ${peer.id} disconnected`);
  }
}

setInterval(() => {
  for (const p of peers) {
    if (!p.alive) p.drop();
    else {
      p.alive = false;
      p.write(frame(0x9, Buffer.alloc(0)));
    }
  }
}, 10000);

// ───────────────────────────── HTTP ─────────────────────────────

const server = http.createServer((req, res) => {
  const url = (req.url || "/").split("?")[0];
  if (url === "/" || url === "/index.html") {
    const page = gamePage();
    if (!page) {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Game page not found. Run `npm run build`, or download the server from the game's Local Network screen.");
      return;
    }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(page);
  } else if (url === "/info") {
    res.writeHead(200, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" });
    res.end(JSON.stringify({ name: "breachpoint", protocol: PROTOCOL, players: clients.size + (hostPeer ? 1 : 0), addresses: joinAddresses() }));
  } else {
    res.writeHead(404);
    res.end("Not found");
  }
});

server.on("upgrade", (req, socket) => {
  const key = req.headers["sec-websocket-key"];
  if (!key || !(req.url || "").startsWith("/ws")) return socket.destroy();
  const accept = crypto.createHash("sha1").update(key + GUID).digest("base64");
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  socket.setNoDelay(true);
  peers.add(new Peer(socket, req.socket.remoteAddress));
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") console.error(`Port ${port} is already in use. Choose another with --port.`);
  else if (err.code === "EADDRNOTAVAIL") console.error(`${ip} is not an address of this computer. Available: ${lanAddresses().join(", ") || "none"}`);
  else console.error(err.message);
  process.exit(1);
});

server.listen(port, ip, () => {
  const local = ip === "0.0.0.0" || ip === "::" ? "localhost" : ip;
  console.log("\n  BREACHPOINT LAN SERVER");
  console.log(`  Listening on ${ip}:${port}`);
  console.log(`  Host: open   http://${local}:${port}   then Local Network > Host`);
  const list = joinAddresses();
  if (list.length) for (const a of list) console.log(`  Friends:     http://${a}`);
  else console.log("  No LAN address found. Connect this computer to a network.");
  if (!gamePage()) console.log("  Warning: game page missing (run `npm run build`).");
  console.log("  Allow Node.js through the firewall if asked. Ctrl+C stops the server.\n");
});
