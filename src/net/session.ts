/** A LAN session: either the hosting browser or a joined player. */
import type { MessageKey } from "@/i18n";
import { t } from "@/i18n";
import type { ClientLink, Game, HostLink } from "@/game/game";
import type { MatchResult, Team } from "@/game/types";
import { BOMB_TIME, ROUND_TIME } from "@/game/timers";
import { PRIMARY_IDS, SECONDARY_IDS } from "@/game/weapons";
import { NADE_KINDS } from "@/game/nades";
import { Connection, serverUrl } from "./connection";
import {
  PROTOCOL, type LanSettings, type LobbyPlayer, type NetPlayer, type PeerMsg, type PlayerProfile, type ServerMsg, type StartInfo,
} from "./protocol";

export type NetStatus = "lobby" | "playing" | "ended" | "closed";

export interface SessionState {
  role: "host" | "client";
  status: NetStatus;
  myPeer: number;
  hostPresent: boolean;
  players: LobbyPlayer[];
  settings: LanSettings;
  joinAddresses: string[];
  error: MessageKey | null;
  result: MatchResult | null;
  profile: PlayerProfile;
}

const ERRORS: Record<string, MessageKey> = {
  hostTaken: "net.err.hostTaken",
  hostNotLocal: "net.err.hostNotLocal",
  full: "net.err.full",
  version: "net.err.version",
};

export const DEFAULT_LAN_SETTINGS: LanSettings = {
  mapId: "dust", roundsToWin: 5, roundTime: ROUND_TIME.def, bombTime: BOMB_TIME.def, botsPerTeam: 0, playersPerTeam: 8, botLevel: 4, arsenal: "mixed",
};

function cleanProfile(p: PlayerProfile, fallback: string): PlayerProfile {
  const name = String(p?.name ?? "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 16) || fallback;
  const primary = p?.loadout?.primary && PRIMARY_IDS.includes(p.loadout.primary) ? p.loadout.primary : null;
  const secondary = p?.loadout && SECONDARY_IDS.includes(p.loadout.secondary) ? p.loadout.secondary : "p9";
  const nades = Object.fromEntries(
    NADE_KINDS.map((k) => [k, Math.max(0, Math.min(2, Math.floor(Number(p?.loadout?.nades?.[k] ?? (k === "frag" ? 1 : 0)))))]),
  );
  return { name, team: p?.team === "defenders" ? "defenders" : "attackers", loadout: { primary, secondary, nades } };
}

export class NetSession {
  state: SessionState;
  private listeners = new Set<() => void>();
  private conn: Connection | null = null;
  private profiles = new Map<number, PlayerProfile>();
  private pings = new Map<number, number>();
  private pingTimer = 0;
  private welcomed: (() => void) | null = null;

  constructor(private game: Game, role: "host" | "client", profile: PlayerProfile, settings: LanSettings = DEFAULT_LAN_SETTINGS) {
    this.state = {
      role, status: "lobby", myPeer: role === "host" ? 0 : -1, hostPresent: role === "host", players: [], settings: { ...settings },
      joinAddresses: [], error: null, result: null, profile: cleanProfile(profile, t("name.player", { n: 1 })),
    };
  }

  subscribe = (f: () => void) => {
    this.listeners.add(f);
    return () => this.listeners.delete(f);
  };

  getState = () => this.state;

  private set(patch: Partial<SessionState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((f) => f());
  }

  async connect(address: string, port: number) {
    this.conn = await Connection.open(serverUrl(address, port));
    this.conn.onMessage = this.onServer;
    this.conn.onClose = this.onClosed;
    const welcome = new Promise<void>((resolve, reject) => {
      this.welcomed = resolve;
      window.setTimeout(() => reject(new Error("no welcome")), 5000);
    });
    this.conn.send({ type: "hello", role: this.state.role, version: PROTOCOL });
    await welcome;
  }

  // ───────────────────────── server messages ─────────────────────────

  private onServer = (m: ServerMsg) => {
    const host = this.state.role === "host";
    switch (m.type) {
      case "welcome":
        this.set({ myPeer: m.id, hostPresent: m.hasHost, joinAddresses: m.addresses });
        if (host) {
          this.profiles.set(0, this.state.profile);
          this.pushLobby();
          this.pingTimer = window.setInterval(() => this.broadcast({ k: "ping", t: performance.now() }), 1000);
        } else this.sendProfile();
        this.welcomed?.();
        break;
      case "error":
        this.set({ error: ERRORS[m.code] ?? "net.err.closed", status: "closed" });
        this.conn?.close();
        this.welcomed?.();
        break;
      case "join":
        if (!host) break;
        if (this.profiles.size >= this.state.settings.playersPerTeam * 2) {
          this.sendTo(m.id, { k: "reject", reason: "teamsFull" });
          break;
        }
        this.profiles.set(m.id, { name: t("name.player", { n: m.id + 1 }), team: this.smallerTeam(), loadout: { primary: "kestrel", secondary: "p9" } });
        this.pushLobby();
        break;
      case "leave":
        if (!host) break;
        this.profiles.delete(m.id);
        this.pings.delete(m.id);
        if (this.state.status === "playing" || this.state.status === "ended") {
          this.game.removePlayer(m.id);
          this.broadcast({ k: "roster", roster: this.game.roster() });
        }
        this.pushLobby();
        break;
      case "hostJoined":
        this.set({ hostPresent: true });
        this.sendProfile();
        break;
      case "hostLeft":
        this.fail("net.err.hostLeft");
        break;
      case "relay":
        if (host) this.fromPlayer(m.from, m.data);
        else this.fromHost(m.data);
        break;
    }
  };

  private onClosed = () => {
    if (this.state.status !== "closed") this.fail("net.err.closed");
  };

  private fail(error: MessageKey) {
    window.clearInterval(this.pingTimer);
    this.conn?.close();
    this.conn = null;
    if (this.game.role !== "offline") this.game.startDemo();
    this.set({ error, status: "closed", result: null });
  }

  leave() {
    window.clearInterval(this.pingTimer);
    this.conn?.close();
    this.conn = null;
    if (this.game.role !== "offline") this.game.startDemo();
    this.set({ status: "closed", error: null, result: null });
  }

  private broadcast(data: PeerMsg) {
    this.conn?.send({ type: "relay", to: "*", data });
  }

  private sendTo(peer: number, data: PeerMsg) {
    this.conn?.send({ type: "relay", to: peer, data });
  }

  private sendHost(data: PeerMsg) {
    this.conn?.send({ type: "relay", data });
  }

  private sendProfile() {
    this.sendHost({ k: "profile", profile: this.state.profile, version: PROTOCOL });
  }

  setProfile(patch: Partial<PlayerProfile>) {
    const profile = { ...this.state.profile, ...patch };
    this.set({ profile });
    if (this.state.role === "host") {
      this.profiles.set(0, profile);
      this.pushLobby();
    } else this.sendProfile();
  }

  // ───────────────────────────── host ─────────────────────────────

  private smallerTeam(): Team {
    const all = [...this.profiles.values()];
    const atk = all.filter((p) => p.team === "attackers").length;
    const def = all.length - atk;
    return atk <= def ? "attackers" : "defenders";
  }

  private pushLobby() {
    const players = [...this.profiles].sort((a, b) => a[0] - b[0]).map(([peer, p]) => ({ peer, name: p.name, team: p.team, host: peer === 0 }));
    this.set({ players });
    this.broadcast({ k: "lobby", players, settings: this.state.settings, playing: this.state.status === "playing" || this.state.status === "ended" });
  }

  private startInfo(peer: number): StartInfo {
    return {
      you: this.game.actorIdFor(peer), peer, level: this.state.settings.botLevel, settings: this.state.settings,
      roster: this.game.roster(), loadout: this.game.loadoutOf(peer),
    };
  }

  updateSettings(patch: Partial<LanSettings>) {
    if (this.state.role !== "host" || this.state.status !== "lobby") return;
    const occupied = Math.max(
      [...this.profiles.values()].filter((p) => p.team === "attackers").length,
      [...this.profiles.values()].filter((p) => p.team === "defenders").length,
    );
    const settings = { ...this.state.settings, ...patch };
    settings.playersPerTeam = Math.max(occupied, Math.min(8, Math.round(Number(settings.playersPerTeam) || occupied || 1)));
    settings.botsPerTeam = Math.max(0, Math.min(8, Math.round(Number(settings.botsPerTeam) || 0)));
    this.set({ settings });
    this.pushLobby();
  }

  private hostLink: HostLink = {
    publish: (s) => this.broadcast({ k: "snap", s }),
    matchEnded: (result) => {
      this.set({ status: "ended", result });
      this.broadcast({ k: "end", result });
    },
    ping: (peer) => this.pings.get(peer) ?? 20,
  };

  /** host: start (or restart) a match with everyone in the lobby */
  start() {
    if (this.state.role !== "host") return;
    const me: NetPlayer = { peer: 0, ...this.state.profile };
    const others: NetPlayer[] = [...this.profiles].filter(([peer]) => peer !== 0).map(([peer, p]) => ({ peer, ...p }));
    this.set({ status: "playing", result: null });
    this.game.startHost(this.state.settings, me, others, this.hostLink);
    for (const p of others) this.sendTo(p.peer, { k: "start", info: this.startInfo(p.peer) });
    this.pushLobby();
  }

  backToLobby() {
    if (this.state.role !== "host") return;
    this.game.startDemo();
    this.set({ status: "lobby", result: null });
    this.broadcast({ k: "toLobby" });
    this.pushLobby();
  }

  private fromPlayer(peer: number, d: PeerMsg) {
    switch (d.k) {
      case "profile": {
        const profile = cleanProfile(d.profile, t("name.player", { n: peer + 1 }));
        const previous = this.profiles.get(peer);
        if (previous && profile.team !== previous.team) {
          const occupied = [...this.profiles].filter(([id, p]) => id !== peer && p.team === profile.team).length;
          if (occupied >= this.state.settings.playersPerTeam) profile.team = previous.team;
        }
        const taken = [...this.profiles].some(([id, p]) => id !== peer && p.name === profile.name);
        if (taken) profile.name = `${profile.name.slice(0, 13)} (${peer + 1})`;
        this.profiles.set(peer, profile);
        const playing = this.state.status === "playing" || this.state.status === "ended";
        if (playing && this.game.actorIdFor(peer) < 0) {
          // late joiner drops straight into the running match
          this.game.addPlayer({ peer, ...profile });
          this.broadcast({ k: "roster", roster: this.game.roster() });
          this.sendTo(peer, { k: "start", info: this.startInfo(peer) });
        }
        this.pushLobby();
        break;
      }
      case "in":
        this.game.remoteInput(peer, d.i);
        break;
      case "buy":
        this.game.remoteBuy(peer, d.w);
        break;
      case "pong": {
        const rtt = performance.now() - d.t;
        this.pings.set(peer, Math.round((this.pings.get(peer) ?? rtt) * 0.7 + rtt * 0.3));
        break;
      }
    }
  }

  // ───────────────────────────── client ─────────────────────────────

  private clientLink: ClientLink = {
    input: (i) => this.sendHost({ k: "in", i }),
    buy: (w) => this.sendHost({ k: "buy", w }),
  };

  private fromHost(d: PeerMsg) {
    switch (d.k) {
      case "lobby":
        this.set({ players: d.players, settings: d.settings, hostPresent: true });
        if (!d.playing && this.state.status !== "lobby") {
          this.game.startDemo();
          this.set({ status: "lobby", result: null });
        }
        break;
      case "start":
        this.game.startClient(d.info, this.clientLink);
        this.set({ status: "playing", result: null });
        break;
      case "roster":
        this.game.syncRoster(d.roster);
        break;
      case "snap":
        this.game.applySnapshot(d.s);
        break;
      case "ping":
        this.sendHost({ k: "pong", t: d.t });
        break;
      case "end":
        this.game.endClientMatch();
        this.set({ status: "ended", result: { ...d.result, role: "client", humanWon: d.result.winner === this.game.myTeam } });
        break;
      case "toLobby":
        this.game.startDemo();
        this.set({ status: "lobby", result: null });
        break;
      case "reject":
        this.fail("net.err.teamsFull");
        break;
    }
  }
}
