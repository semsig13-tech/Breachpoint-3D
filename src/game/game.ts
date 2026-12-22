/**
 * Presentation and input: renders the simulation, plays its effects and drives the
 * cameras and HUD. The same code shows offline matches, hosts LAN matches, and
 * mirrors a remote host as a LAN client (with movement prediction).
 */
import * as THREE from "three";
import { getLang, t, tm, type Msg, type MessageKey } from "@/i18n";
import type { LanSettings, NetPlayer, RosterEntry, StartInfo } from "@/net/protocol";
import { directionFrom, emptyCommand, type Actor, type ActorHost, type Command } from "./actor";
import { AudioEngine, type Listener, type SoundName } from "./audio";
import { Ballistics, type BallisticsHost } from "./ballistics";
import type { Surface } from "./collision";
import { timeOfDayFor } from "./difficulty";
import { Effects } from "./effects";
import { InputManager } from "./input";
import { heldBinding, hitBinding, keyLabel, type ActionId } from "./bindings";
import { siteAt } from "./map";
import { angleDiff, clamp, damp, DEG, dist2D, lerp, pick, rand, smooth, yawTo } from "./math";
import { gunMaterial, mergeParts, SoldierModel, weaponModel } from "./models";
import {
  applyActorState, applyRemoteWeapons, EDGE, edgeBits, encodeSnapshot, HELD, heldBits, makeWeapon,
  type ActorState, type InputMsg, type Snapshot,
} from "./netstate";
import { Radar, type RadarDot } from "./radar";
import { GameRenderer, type ViewDesc } from "./renderer";
import { loadProgress, saveProgress } from "./settings";
import { DEFUSE_TIME, PLANT_TIME, Simulation, type FxEvent } from "./sim";
import {
  otherTeam, type KillFeedEntry, type Loadout, type MatchConfig, type MatchResult, type NadeKind, type NetRole, type PlayerHud, type Popup,
  type Rect, type ScoreRow, type Settings, type Slot, type Team, type WeaponId, type HudSnapshot,
} from "./types";
import { BOMB_TIME, ROUND_TIME } from "./timers";
import { ViewModel } from "./viewmodel";
import { BUY_ITEMS, WEAPONS } from "./weapons";
import { BUY_ALL, isNade, NADE_ACTION, NADE_CODE, NADE_KINDS, withNade } from "./nades";
import { World } from "./world";

const INTRO_FLIGHT = 3.6;
const HFOV = 100 * DEG;
const INTERP_DELAY = 0.1;
/** sounds a LAN client plays itself the moment it acts, so it skips the host's copy */
const PREDICTED_SOUNDS = new Set<SoundName>(["pistol", "heavy", "smg", "rifle", "sniper", "knife", "reload", "dry", "switch", "zoom", "step", "jump", "land"]);

export type GameEvent =
  | { type: "matchEnd"; result: MatchResult }
  | { type: "pause" }
  | { type: "resume" }
  | { type: "lockFailed" };

export interface HostLink {
  publish(snapshot: Snapshot): void;
  matchEnded(result: MatchResult): void;
  ping(peer: number): number;
}

export interface ClientLink {
  input(msg: InputMsg): void;
  buy(weapon: string): void;
}

interface HumanView {
  actor: Actor;
  camera: THREE.PerspectiveCamera;
  vm: ViewModel;
  rect: Rect;
  radar: HTMLCanvasElement | null;
  bob: number;
  bobAmp: number;
  roll: number;
  landKick: number;
  shake: number;
  smoothY: number;
  hurt: number;
  hurtRoll: number;
  hitMarker: number;
  hitKill: boolean;
  hitHead: boolean;
  damage: { x: number; z: number; t: number }[];
  popups: Popup[];
  spectate: Actor | null;
  nextSpectate: boolean;
  intro: number;
  buyOpen: boolean;
  buyIndex: number;
  lookDX: number;
  lookDY: number;
  keyHeld: number;
  assist: boolean;
  shots: number;
  melees: number;
  throws: number;
  shadowTimer: number;
  inShadow: boolean;
}

interface Sample {
  t: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  crouch: number;
}

interface RemoteInput {
  msg: InputMsg;
  edges: number;
  sw: Slot | NadeKind | null;
  at: number;
  seq: number;
  seqAt: number;
}

const demoConfig = (): MatchConfig => ({
  mode: "demo", mapId: "dust", p1Team: "attackers", enemyBots: 5, allyBots: 5, startLevel: 7, roundsToWin: 99, botArsenal: "mixed",
  roundTime: ROUND_TIME.def, bombTime: BOMB_TIME.def,
  loadouts: [{ primary: "kestrel", secondary: "p9" }, { primary: "sentinel", secondary: "p9" }], split: "vertical",
});

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();

export class Game {
  readonly gfx: GameRenderer;
  readonly world: World;
  readonly effects: Effects;
  readonly audio = new AudioEngine();
  readonly input: InputManager;
  readonly sim = new Simulation();
  private radar: Radar;

  role: NetRole = "offline";
  config: MatchConfig = demoConfig();
  settings: Settings;
  private models = new Map<number, SoldierModel>();
  private dropMeshes = new Map<number, THREE.Mesh>();
  private nadeMeshes = new Map<number, THREE.Mesh>();
  private views: HumanView[] = [];
  private humanCmds: Command[] = [];
  private killFeed: KillFeedEntry[] = [];
  private bombBlink = 0;
  private bombMesh = new THREE.Group();
  private bombLed!: THREE.Mesh;
  private levelStartScores: number[] = [];
  private uid = 1;
  paused = false;
  touchMode = false;

  private demoCamera = new THREE.PerspectiveCamera(58, 1, 0.1, 600);
  private demo = { mode: 0, t: 0, target: null as Actor | null, angle: 0, center: new THREE.Vector3() };

  onHud: ((s: HudSnapshot | null) => void) | null = null;
  onEvent: ((e: GameEvent) => void) | null = null;

  private raf = 0;
  private last = performance.now();
  private hudTimer = 0;
  private resizeObserver: ResizeObserver;

  // LAN host
  private hostLink: HostLink | null = null;
  private remote = new Map<number, RemoteInput>();
  private remoteLoadouts = new Map<number, Loadout>();
  private outbox: FxEvent[] = [];
  private snapTimer = 0;
  private ticker: { worker: Worker; url: string } | null = null;

  // LAN client
  private clientLink: ClientLink | null = null;
  private ownPeer = 0;
  private ownId = -1;
  private samples = new Map<number, Sample[]>();
  private clockOffset: number | null = null;
  private history: { t: number; x: number; y: number; z: number }[] = [];
  private sentAt = new Map<number, number>();
  private seq = 0;
  private pendingEdges = 0;
  private pendingSwitch: Slot | NadeKind | null = null;
  private sendTimer = 0;
  private lastShot = 0;
  private lastSwitch = 0;
  private predictShots = new Ballistics();
  private clientNades: Snapshot["nades"] = [];
  private pings: Record<number, number> = {};
  private predictor: ActorHost;
  private predictorShots: BallisticsHost;

  constructor(container: HTMLElement, settings: Settings) {
    this.settings = settings;
    this.gfx = new GameRenderer(container, settings.quality);
    this.world = new World(this.gfx.renderer, settings.quality);
    this.effects = new Effects(this.world.scene);
    this.radar = new Radar(this.sim.colliders, this.sim.map);
    this.world.setMap(this.sim.map);
    this.input = new InputManager(this.gfx.canvas);
    this.input.wantFullscreen = settings.fullscreen;
    this.input.onLockLost = () => this.requestPause();
    this.input.onEscape = () => this.requestPause();
    this.input.onLockFailed = () => this.onEvent?.({ type: "lockFailed" });
    this.buildBombMesh();
    this.audio.setVolume(settings.volume);
    this.audio.announcer = settings.announcer;

    this.predictor = {
      collision: this.sim.collision,
      fireBullet: (a, origin, dir, weapon) => {
        this.muzzleFx(a);
        this.predictShots.spawn(a, origin, dir, weapon);
      },
      melee: () => this.audio.play("knife", 0.7),
      throwGrenade: () => this.audio.play("switch", 0.8),
      sound: (name, _pos, volume = 1) => this.audio.play(name, volume * (name === "step" ? 0.45 : 0.8), 0, rand(0.96, 1.04)),
      noise: () => {},
      landed: (_a, speed) => {
        this.audio.play("land", clamp(speed / 10, 0.25, 1));
        const v = this.views[0];
        if (v) v.landKick = clamp(speed * 0.022, 0, 0.24);
      },
    };
    const sim = this.sim;
    this.predictorShots = {
      get actors() {
        return sim.actors;
      },
      collision: sim.collision,
      hitPose: (a) => ({ x: a.pos.x, y: a.pos.y, z: a.pos.z, crouch: a.crouchAmount }),
      hitActor: () => {},
      bulletImpact: (_o, x, y, z, nx, ny, nz, s) => this.impactFx(x, y, z, nx, ny, nz, s),
      bulletTracer: (o, from, to, first) => this.tracerFx(o.id, from, to, first),
      explodeGrenade: () => {},
      bounceSound: () => {},
    };

    this.resizeObserver = new ResizeObserver(() => this.gfx.resize());
    this.resizeObserver.observe(container);
    document.addEventListener("visibilitychange", this.onVisibility);
    this.startDemo();
    this.raf = requestAnimationFrame(this.frame);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.resizeObserver.disconnect();
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.onHud = null;
    this.onEvent = null;
    this.teardown();
    this.input.dispose();
    this.effects.dispose();
    this.world.dispose();
    this.gfx.dispose();
    this.audio.dispose();
  }

  private onVisibility = () => {
    if (document.hidden) this.requestPause();
  };

  private buildBombMesh() {
    const geo = mergeParts([
      { g: new THREE.BoxGeometry(0.4, 0.11, 0.27), c: 0x4a4f34, p: [0, 0.055, 0] },
      { g: new THREE.BoxGeometry(0.13, 0.03, 0.17), c: 0x17191b, p: [-0.09, 0.125, 0] },
      { g: new THREE.BoxGeometry(0.1, 0.035, 0.07), c: 0x0f2a18, p: [0.08, 0.128, -0.05] },
      { g: new THREE.CylinderGeometry(0.035, 0.035, 0.22, 10).rotateZ(Math.PI / 2), c: 0xb8862c, p: [0.02, 0.13, 0.07] },
      { g: new THREE.TorusGeometry(0.07, 0.008, 6, 14, Math.PI), c: 0xa82c20, p: [0.05, 0.11, 0.02] },
    ]);
    const body = new THREE.Mesh(geo, gunMaterial);
    body.castShadow = true;
    this.bombLed = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.3, 0.1) }));
    this.bombLed.position.set(0.14, 0.14, 0.05);
    this.bombMesh.add(body, this.bombLed);
    this.bombMesh.visible = false;
    this.world.scene.add(this.bombMesh);
  }

  // ───────────────────────────── setup ─────────────────────────────

  private teardown() {
    this.stopTicker();
    for (const m of this.models.values()) {
      this.world.scene.remove(m.root);
      m.dispose();
    }
    this.models.clear();
    for (const m of [...this.dropMeshes.values(), ...this.nadeMeshes.values()]) this.world.scene.remove(m);
    this.dropMeshes.clear();
    this.nadeMeshes.clear();
    this.views.forEach((v) => v.vm.dispose());
    this.views = [];
    this.humanCmds = [];
    this.killFeed = [];
    this.outbox = [];
    this.remote.clear();
    this.remoteLoadouts.clear();
    this.samples.clear();
    this.history = [];
    this.sentAt.clear();
    this.clientNades = [];
    this.pings = {};
    this.clockOffset = null;
    this.hostLink = null;
    this.clientLink = null;
    this.ownId = -1;
    this.effects.clear();
    this.predictShots.clear();
    this.sim.commandFor = () => null;
    this.sim.onRoundStart = () => {};
    this.sim.onMatchEnd = () => {};
    this.sim.rewindFor = () => 0;
  }

  private actorById(id: number) {
    return this.sim.actors.find((a) => a.id === id) ?? null;
  }

  private viewOf(a: Actor) {
    return this.views.find((v) => v.actor === a) ?? null;
  }

  private addModel(a: Actor) {
    const model = new SoldierModel(a.team);
    model.setLayers(a.playerIndex === 0 ? 1 : a.playerIndex === 1 ? 2 : 0, a.team === "attackers" ? 3 : 4);
    this.world.scene.add(model.root);
    this.models.set(a.id, model);
  }

  private buildModelsAndViews() {
    for (const a of this.sim.actors) this.addModel(a);
    const humans = this.sim.actors.filter((a) => a.playerIndex >= 0).sort((a, b) => a.playerIndex - b.playerIndex);
    const split = humans.length > 1;
    this.views = humans.map((actor, i) => {
      const camera = new THREE.PerspectiveCamera(70, 1, 0.06, 700);
      camera.layers.enable(1);
      camera.layers.enable(2);
      camera.layers.disable(actor.playerIndex === 0 ? 1 : 2);
      camera.layers.enable(actor.team === "attackers" ? 3 : 4);
      const rect: Rect = !split
        ? { x: 0, y: 0, w: 1, h: 1 }
        : this.config.split === "vertical"
          ? { x: i * 0.5, y: 0, w: 0.5, h: 1 }
          : { x: 0, y: i * 0.5, w: 1, h: 0.5 };
      return {
        actor, camera, rect, vm: new ViewModel(actor.team), radar: null, bob: 0, bobAmp: 0, roll: 0, landKick: 0,
        shake: 0, smoothY: 0, hurt: 0, hurtRoll: 0, hitMarker: 0, hitKill: false, hitHead: false, damage: [], popups: [],
        spectate: null, nextSpectate: false, intro: 0, buyOpen: false, buyIndex: 0, lookDX: 0, lookDY: 0, keyHeld: 0,
        assist: false, shots: 0, melees: 0, throws: 0, shadowTimer: 0, inShadow: false,
      };
    });
  }

  /** reset presentation state when a new round begins */
  private newRound(levelStart: boolean) {
    this.effects.clear();
    this.predictShots.clear();
    this.killFeed = [];
    for (const v of this.views) {
      v.hitMarker = 0;
      v.spectate = null;
      v.intro = levelStart ? INTRO_FLIGHT : 0;
      v.buyOpen = false;
      v.damage = [];
      v.shake = 0;
      v.hurt = 0;
      v.smoothY = v.actor.pos.y;
      v.shots = v.actor.shotCounter;
      v.melees = v.actor.meleeCounter;
      v.throws = v.actor.throwCounter;
      v.camera.layers.disable(v.actor.playerIndex === 0 ? 1 : 2);
    }
    this.updateModels(0);
  }

  // ───────────────────────────── offline matches ─────────────────────────────

  startDemo() {
    this.setupOffline(demoConfig());
    this.input.active = false;
    this.input.exitLock();
    this.onHud?.(null);
  }

  startMatch(config: MatchConfig) {
    this.audio.init();
    this.setupOffline(config);
    this.input.releaseAll();
    this.input.active = true;
    this.input.requestLock();
    this.publishHud();
  }

  private setupOffline(config: MatchConfig) {
    this.teardown();
    this.role = "offline";
    this.paused = false;
    this.config = { ...config, loadouts: [{ ...config.loadouts[0] }, { ...config.loadouts[1] }] };
    const cfg = this.config;
    const sim = this.sim;
    const pve = cfg.mode === "solo" || cfg.mode === "coop";
    sim.reset({
      mapId: cfg.mapId, mode: cfg.mode, level: Math.max(1, cfg.startLevel), roundsToWin: cfg.roundsToWin, arsenal: cfg.botArsenal,
      roundTime: cfg.roundTime, bombTime: cfg.bombTime, friendlyTeam: pve ? cfg.p1Team : null,
    });
    const mine = cfg.p1Team;
    const theirs = otherTeam(mine);
    const bots = (team: Team, n: number) => {
      for (let i = 0; i < n; i++) sim.addBot(team);
    };
    if (cfg.mode === "demo") {
      bots("attackers", 5);
      bots("defenders", 5);
    } else if (cfg.mode === "versus") {
      sim.addHuman(t("name.player", { n: 1 }), mine, 0);
      sim.addHuman(t("name.player", { n: 2 }), theirs, 1);
      bots(mine, cfg.allyBots);
      bots(theirs, cfg.allyBots);
    } else {
      sim.addHuman(cfg.mode === "solo" ? t("name.you") : t("name.player", { n: 1 }), mine, 0);
      if (cfg.mode === "coop") sim.addHuman(t("name.player", { n: 2 }), mine, 1);
      bots(mine, cfg.allyBots);
      bots(theirs, cfg.enemyBots);
    }
    sim.commandFor = (a) => (a.playerIndex >= 0 ? (this.humanCmds[a.playerIndex] ?? null) : null);
    sim.loadoutFor = (a) => this.config.loadouts[a.playerIndex] ?? { primary: null, secondary: "p9" };
    sim.onRoundStart = (levelStart) => this.newRound(levelStart);
    sim.onMatchEnd = (winner) => this.finishMatch(winner);
    this.buildModelsAndViews();
    this.world.setMap(sim.map);
    this.radar = new Radar(sim.colliders, sim.map);
    this.world.setTimeOfDay(cfg.mode === "demo" ? "golden" : timeOfDayFor(sim.level));
    this.levelStartScores = this.views.map((v) => v.actor.score);
    sim.startMatch();
  }

  nextLevel() {
    const sim = this.sim;
    sim.setLevel(sim.level + 1);
    sim.scores = { attackers: 0, defenders: 0 };
    sim.round = 0;
    this.world.setTimeOfDay(timeOfDayFor(sim.level));
    this.levelStartScores = this.views.map((v) => v.actor.score);
    sim.startRound(true);
    this.setPaused(false);
  }

  retryLevel() {
    const sim = this.sim;
    sim.scores = { attackers: 0, defenders: 0 };
    sim.round = 0;
    for (const a of sim.actors) a.kills = a.assists = a.deaths = a.headshots = a.shotsFired = a.shotsHit = a.score = 0;
    this.views.forEach((v, i) => {
      v.actor.score = this.config.mode === "versus" ? 0 : (this.levelStartScores[i] ?? 0);
      v.popups = [];
    });
    sim.startRound(true);
    this.setPaused(false);
  }

  private finishMatch(winner: Team) {
    const mode = this.config.mode;
    const versus = mode === "versus";
    const lan = mode === "lan";
    const humanWon = versus || (lan ? this.views[0]?.actor.team === winner : winner === this.config.p1Team);
    const sim = this.sim;
    let bonus = 0;
    if (humanWon && !versus && !lan) {
      for (const v of this.views) {
        const acc = v.actor.shotsFired ? Math.min(1, v.actor.shotsHit / v.actor.shotsFired) : 0;
        const b = 500 * sim.level + Math.round(acc * 1000);
        v.actor.score += b;
        bonus += b;
      }
    }
    const progress = loadProgress();
    const best = Math.max(0, ...this.views.map((v) => v.actor.score));
    const pvp = versus || lan;
    // PvP scores don't count towards the campaign high score
    const newHighScore = !pvp && best > progress.highScore;
    const highScore = pvp ? progress.highScore : Math.max(best, progress.highScore);
    if (!pvp) saveProgress({ highScore, bestLevel: humanWon ? Math.max(progress.bestLevel, sim.level) : progress.bestLevel });
    this.input.active = false;
    this.input.releaseAll();
    this.input.exitLock();
    const players = sim.actors.filter((a) => (lan ? a.isHuman : a.playerIndex >= 0));
    const result: MatchResult = {
      mode, role: this.role, winner, humanWon, level: sim.level, scores: { ...sim.scores }, bonus, highScore, newHighScore,
      players: players.map((a) => ({
        name: a.name, team: a.team, score: a.score, kills: a.kills, assists: a.assists, deaths: a.deaths,
        headshots: a.headshots, accuracy: a.shotsFired ? Math.min(1, a.shotsHit / a.shotsFired) : 0,
      })),
    };
    this.publishHud();
    this.hostLink?.matchEnded(result);
    this.onEvent?.({ type: "matchEnd", result });
  }

  // ───────────────────────────── LAN host ─────────────────────────────

  startHost(settings: LanSettings, host: NetPlayer, others: NetPlayer[], link: HostLink) {
    this.audio.init();
    this.teardown();
    this.role = "host";
    this.hostLink = link;
    this.paused = false;
    this.config = {
      mode: "lan", mapId: settings.mapId, p1Team: host.team, enemyBots: settings.botsPerTeam, allyBots: settings.botsPerTeam, startLevel: settings.botLevel,
      roundsToWin: settings.roundsToWin, roundTime: settings.roundTime, bombTime: settings.bombTime, loadouts: [{ ...host.loadout }, { ...host.loadout }], split: "vertical", botArsenal: settings.arsenal,
    };
    const sim = this.sim;
    sim.reset({
      mapId: settings.mapId, mode: "lan", level: settings.botLevel, roundsToWin: settings.roundsToWin, arsenal: settings.arsenal,
      roundTime: settings.roundTime, bombTime: settings.bombTime, friendlyTeam: null,
    });
    sim.addHuman(host.name, host.team, 0, host.peer);
    for (const p of others) {
      sim.addHuman(p.name, p.team, -1, p.peer);
      this.remoteLoadouts.set(p.peer, { ...p.loadout });
    }
    for (const team of ["attackers", "defenders"] as Team[]) {
      // every team needs someone, otherwise rounds would end instantly
      const humans = sim.actors.some((a) => a.team === team);
      const count = !humans && settings.botsPerTeam === 0 ? 1 : settings.botsPerTeam;
      for (let i = 0; i < count; i++) sim.addBot(team);
    }
    sim.commandFor = (a) => (a.playerIndex === 0 ? (this.humanCmds[0] ?? null) : a.peer !== null ? this.remoteCommand(a) : null);
    sim.loadoutFor = (a) =>
      a.playerIndex === 0 ? this.config.loadouts[0] : (this.remoteLoadouts.get(a.peer ?? -1) ?? { primary: null, secondary: "p9" });
    sim.rewindFor = (a) => (a.playerIndex < 0 && a.peer !== null ? clamp(INTERP_DELAY + link.ping(a.peer) / 2000, 0, 0.3) : 0);
    sim.onRoundStart = (levelStart) => this.newRound(levelStart);
    sim.onMatchEnd = (winner) => this.finishMatch(winner);
    this.buildModelsAndViews();
    this.world.setMap(sim.map);
    this.radar = new Radar(sim.colliders, sim.map);
    this.world.setTimeOfDay(timeOfDayFor(settings.botLevel));
    this.input.releaseAll();
    this.input.active = true;
    this.input.requestLock();
    sim.startMatch();
    this.startTicker();
    this.publishHud();
  }

  roster(): RosterEntry[] {
    return this.sim.actors.map((a) => ({ id: a.id, name: a.name, team: a.team, human: a.isHuman, peer: a.peer }));
  }

  actorIdFor(peer: number) {
    return this.sim.actors.find((a) => a.peer === peer)?.id ?? -1;
  }

  loadoutOf(peer: number): Loadout {
    return this.remoteLoadouts.get(peer) ?? { primary: null, secondary: "p9" };
  }

  /** someone joins a running match: they take over a bot on their team if there is one */
  addPlayer(p: NetPlayer) {
    if (this.role !== "host") return;
    this.remoteLoadouts.set(p.peer, { ...p.loadout });
    const bot = this.sim.actors.find((a) => !a.isHuman && a.team === p.team);
    if (bot) {
      this.sim.brains.delete(bot.id);
      Object.assign(bot, { isHuman: true, peer: p.peer, name: p.name, recoilScale: 1, damageScale: 1, speedScale: 1 });
    } else {
      const a = this.sim.addHuman(p.name, p.team, -1, p.peer);
      // wait for the next round
      a.alive = false;
      a.health = 0;
      a.deathTime = this.sim.time - 10;
      a.equip(p.loadout);
      this.addModel(a);
    }
    this.announce({ key: "pop.joined", params: { name: p.name } });
  }

  removePlayer(peer: number) {
    if (this.role !== "host") return;
    const a = this.sim.actors.find((x) => x.peer === peer && x.playerIndex < 0);
    this.remote.delete(peer);
    this.remoteLoadouts.delete(peer);
    if (!a) return;
    const name = a.name;
    this.sim.takeOver(a);
    this.announce({ key: "pop.left", params: { name } });
  }

  private announce(msg: Msg) {
    for (const a of this.sim.actors) if (a.isHuman) this.sim.events.push({ e: "popup", a: a.id, msg, pts: 0 });
  }

  remoteInput(peer: number, msg: InputMsg) {
    const st = this.remote.get(peer) ?? { msg, edges: 0, sw: null, at: 0, seq: -1, seqAt: 0 };
    st.msg = msg;
    st.edges |= msg.e;
    if (msg.sw) st.sw = msg.sw;
    st.at = performance.now();
    this.remote.set(peer, st);
  }

  remoteBuy(peer: number, id: string) {
    const a = this.sim.actors.find((x) => x.peer === peer);
    if (!a) return;
    if (isNade(id)) {
      if (a.alive && !a.addNade(id)) return;
      this.remoteLoadouts.set(peer, withNade(this.loadoutOf(peer), id));
      return;
    }
    const def = WEAPONS[id as WeaponId];
    if (!def || def.slot === "knife") return;
    const lo = { ...this.loadoutOf(peer) };
    if (def.slot === "primary") lo.primary = id as WeaponId;
    else lo.secondary = id as WeaponId;
    this.remoteLoadouts.set(peer, lo);
    this.sim.buy(a, id as WeaponId);
  }


  private remoteCommand(a: Actor): Command {
    const cmd = emptyCommand(a.yaw, a.pitch);
    const st = this.remote.get(a.peer!);
    // drop stale input (e.g. the player alt-tabbed) so they don't run forever
    if (!st || performance.now() - st.at > 600) return cmd;
    const m = st.msg;
    cmd.moveF = clamp(m.mf, -1, 1);
    cmd.moveR = clamp(m.mr, -1, 1);
    cmd.yaw = Number.isFinite(m.y) ? m.y : a.yaw;
    cmd.pitch = Number.isFinite(m.p) ? clamp(m.p, -1.45, 1.45) : 0;
    cmd.fire = (m.b & HELD.fire) !== 0;
    cmd.crouch = (m.b & HELD.crouch) !== 0;
    cmd.walk = (m.b & HELD.walk) !== 0;
    cmd.use = (m.b & HELD.use) !== 0;
    cmd.firePressed = (st.edges & EDGE.fire) !== 0;
    cmd.altPressed = (st.edges & EDGE.alt) !== 0;
    cmd.reloadPressed = (st.edges & EDGE.reload) !== 0;
    cmd.jumpPressed = (st.edges & EDGE.jump) !== 0;
    cmd.grenadePressed = (st.edges & EDGE.grenade) !== 0;
    cmd.pickupPressed = (st.edges & EDGE.pickup) !== 0;
    if (st.sw && isNade(st.sw)) cmd.switchNade = st.sw;
    else cmd.switchTo = st.sw;
    st.edges = 0;
    st.sw = null;
    if (st.seq !== m.s) {
      st.seq = m.s;
      st.seqAt = this.sim.time;
    }
    return cmd;
  }

  private publishSnapshot(dt: number) {
    if (!this.hostLink) return;
    this.snapTimer += dt;
    if (this.snapTimer < 1 / 31) return;
    this.snapTimer = 0;
    const ack: Snapshot["ack"] = {};
    for (const [peer, st] of this.remote) ack[peer] = [st.seq, this.sim.time - st.seqAt];
    const ping: Snapshot["ping"] = {};
    for (const a of this.sim.actors) if (a.isHuman && a.peer !== null) ping[a.peer] = a.playerIndex === 0 ? 0 : this.hostLink.ping(a.peer);
    this.pings = ping;
    this.hostLink.publish(encodeSnapshot(this.sim, this.outbox, ack, ping));
    this.outbox = [];
  }

  /** keeps a hosted match running when the host's tab is in the background */
  private startTicker() {
    this.stopTicker();
    try {
      const url = URL.createObjectURL(new Blob(["setInterval(()=>postMessage(0),16)"], { type: "text/javascript" }));
      const worker = new Worker(url);
      let last = performance.now();
      worker.onmessage = () => {
        const now = performance.now();
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (document.hidden && this.role === "host" && dt > 0) this.update(dt);
      };
      this.ticker = { worker, url };
    } catch {
      this.ticker = null;
    }
  }

  private stopTicker() {
    if (!this.ticker) return;
    this.ticker.worker.terminate();
    URL.revokeObjectURL(this.ticker.url);
    this.ticker = null;
  }

  // ───────────────────────────── LAN client ─────────────────────────────

  startClient(info: StartInfo, link: ClientLink) {
    this.audio.init();
    this.teardown();
    this.role = "client";
    this.clientLink = link;
    this.ownPeer = info.peer;
    this.ownId = info.you;
    this.paused = false;
    const mine = info.roster.find((r) => r.id === info.you)?.team ?? "attackers";
    const s = info.settings;
    this.config = {
      mode: "lan", mapId: s.mapId, p1Team: mine, enemyBots: s.botsPerTeam, allyBots: s.botsPerTeam, startLevel: s.botLevel, roundsToWin: s.roundsToWin,
      roundTime: s.roundTime, bombTime: s.bombTime,
      loadouts: [{ ...info.loadout }, { ...info.loadout }], split: "vertical", botArsenal: s.arsenal,
    };
    const sim = this.sim;
    sim.reset({
      mapId: s.mapId, mode: "lan", level: info.level, roundsToWin: s.roundsToWin, arsenal: s.arsenal,
      roundTime: s.roundTime, bombTime: s.bombTime, friendlyTeam: null,
    });
    for (const r of info.roster) {
      const a = sim.addReplica(r.id, r.name, r.team, r.human, r.peer);
      a.equip(r.id === info.you ? info.loadout : { primary: null, secondary: "p9" });
      if (r.id === info.you) a.playerIndex = 0;
    }
    this.buildModelsAndViews();
    this.world.setMap(sim.map);
    this.radar = new Radar(sim.colliders, sim.map);
    this.world.setTimeOfDay(timeOfDayFor(info.level));
    this.input.releaseAll();
    this.input.active = true;
    this.input.requestLock();
  }

  syncRoster(roster: RosterEntry[]) {
    if (this.role !== "client") return;
    for (const r of roster) {
      let a = this.actorById(r.id);
      if (!a) {
        a = this.sim.addReplica(r.id, r.name, r.team, r.human, r.peer);
        a.equip({ primary: null, secondary: "p9" });
        this.addModel(a);
      }
      a.name = r.name;
      a.isHuman = r.human;
      a.peer = r.peer;
    }
    for (const a of [...this.sim.actors]) {
      if (roster.some((r) => r.id === a.id)) continue;
      const m = this.models.get(a.id);
      if (m) {
        this.world.scene.remove(m.root);
        m.dispose();
        this.models.delete(a.id);
      }
      this.sim.removeActor(a.id);
    }
  }

  applySnapshot(snap: Snapshot) {
    if (this.role !== "client") return;
    const now = performance.now() / 1000;
    const offset = snap.t - now;
    // network delay only ever makes the offset look smaller, so follow increases at once and decay slowly
    this.clockOffset =
      this.clockOffset === null || offset > this.clockOffset || this.clockOffset - offset > 0.5 ? offset : this.clockOffset * 0.95 + offset * 0.05;
    const sim = this.sim;
    const fresh = snap.r !== sim.round;
    sim.round = snap.r;
    sim.phase = snap.ph;
    sim.phaseTime = snap.pt;
    sim.level = snap.lv;
    sim.roundsToWin = snap.need;
    sim.scores = { attackers: snap.sc[0], defenders: snap.sc[1] };
    sim.banner = snap.bn;
    const b = snap.bomb;
    sim.bomb = {
      state: b.s, pos: new THREE.Vector3(...b.p), timer: b.t, site: b.site,
      carrier: b.c >= 0 ? this.actorById(b.c) : null, defuser: b.d >= 0 ? this.actorById(b.d) : null,
    };
    if (fresh) this.samples.clear();
    for (const st of snap.a) {
      const a = this.actorById(st.i);
      if (!a) continue;
      if (st.i === this.ownId) this.reconcile(a, st, snap, fresh);
      else {
        applyActorState(a, st, snap.t);
        applyRemoteWeapons(a, st);
        a.vel.set(st.v[0], 0, st.v[1]);
        a.onGround = (st.f & 2) !== 0;
        a.zoom = st.z;
        a.reloadTimer = st.f & 4 ? 1 : 0;
        a.killer = st.k >= 0 ? this.actorById(st.k) : null;
        let buf = this.samples.get(a.id);
        if (!buf) this.samples.set(a.id, (buf = []));
        buf.push({ t: snap.t, x: st.p[0], y: st.p[1], z: st.p[2], yaw: st.r[0], pitch: st.r[1], crouch: st.c });
        if (buf.length > 20) buf.shift();
      }
    }
    sim.drops = snap.drops;
    sim.zones = snap.zones.map(([k, x, y, z, t]) => ({ kind: k === 1 ? "smoke" : "fire", x, y, z, t, owner: null }));
    this.clientNades = snap.nades;
    this.pings = snap.ping;
    sim.intel.attackers.clear();
    sim.intel.defenders.clear();
    for (const [team, id, x, z, age, carrier] of snap.intel)
      sim.intel[team === 0 ? "attackers" : "defenders"].set(id, { x, z, time: snap.t - age, carrier: carrier === 1 });
    for (const e of snap.ev) sim.events.push(e);
    if (sim.events.length > 500) sim.events.splice(0, sim.events.length - 500);
    if (fresh) {
      this.history = [];
      this.newRound(snap.r === 1);
    }
  }

  /** blend the predicted local player towards the host's authoritative state */
  private reconcile(own: Actor, st: ActorState, snap: Snapshot, fresh: boolean) {
    const { alive: wasAlive, activeNade, nadeInHand } = own;
    applyActorState(own, st, snap.t);
    own.killer = st.k >= 0 ? this.actorById(st.k) : null;
    if (fresh || !own.alive || !wasAlive) {
      own.pos.set(st.p[0], st.p[1], st.p[2]);
      own.vel.set(st.v[0], 0, st.v[1]);
      if (fresh || !wasAlive) {
        own.yaw = st.r[0];
        own.pitch = st.r[1];
        own.punchPitch = own.punchYaw = 0;
        own.crouchAmount = st.c;
        own.tagged = 0;
        applyRemoteWeapons(own, st);
        own.resetWeaponState();
        own.drawTimer = own.weapon.def.draw;
      } else applyRemoteWeapons(own, st);
      this.history = [];
      return;
    }
    const now = performance.now() / 1000;
    const latency = (this.pings[this.ownPeer] ?? 40) / 1000;
    // a choice made here stands until the host has had time to confirm it
    const switching = now - this.lastSwitch <= 0.35 + latency;
    // weapons changed by the host: buy menu, pickups, drops
    let rebuilt = !own.weapons[own.slot];
    (["primary", "secondary"] as const).forEach((slot, i) => {
      if ((own.weapons[slot]?.def.id ?? null) !== st.w[i]) {
        own.weapons[slot] = makeWeapon(st.w[i]);
        if (st.s === slot) rebuilt = true;
      }
    });
    if (rebuilt || (st.s !== own.slot && !switching && own.weapons[st.s])) {
      own.slot = own.weapons[st.s] ? st.s : "knife";
      own.resetWeaponState();
      own.drawTimer = own.weapon.def.draw;
      own.weapon.ammo = st.am[0];
      own.weapon.reserve = st.am[1];
    } else if (st.s === own.slot && !(st.f & 4) && own.reloadTimer <= 0 && now - this.lastShot > 0.3 + latency) {
      own.weapon.ammo = st.am[0];
      own.weapon.reserve = st.am[1];
    }
    own.nadeInHand = switching ? nadeInHand : (st.f & 16) !== 0;
    if (switching) own.activeNade = activeNade;

    const server = tmp.set(st.p[0], st.p[1], st.p[2]);
    const ack = snap.ack[this.ownPeer];
    const sent = ack ? this.sentAt.get(ack[0]) : undefined;
    if (!ack || sent === undefined) {
      if (own.pos.distanceTo(server) > 3) own.pos.copy(server);
      return;
    }
    const target = sent + ack[1];
    let h = this.history[0];
    for (const e of this.history) {
      if (e.t > target) break;
      h = e;
    }
    if (!h) return;
    const ex = server.x - h.x, ey = server.y - h.y, ez = server.z - h.z;
    const error = Math.hypot(ex, ey, ez);
    if (error > 2) {
      own.pos.copy(server);
      own.vel.set(st.v[0], 0, st.v[1]);
      this.history = [];
    } else if (error > 0.12) {
      const k = 0.25;
      own.pos.x += ex * k;
      own.pos.y += ey * k;
      own.pos.z += ez * k;
      for (const e of this.history) {
        e.x += ex * k;
        e.y += ey * k;
        e.z += ez * k;
      }
    }
  }

  get myTeam(): Team | null {
    return this.views[0]?.actor.team ?? null;
  }

  endClientMatch() {
    this.input.active = false;
    this.input.releaseAll();
    this.input.exitLock();
  }

  private clientFrame(dt: number) {
    this.prepareHumanCommands(dt);
    const v = this.views[0];
    if (!v) return;
    const own = v.actor;
    const sim = this.sim;
    const now = performance.now() / 1000;
    const cmd = this.humanCmds[0] ?? emptyCommand(own.yaw, own.pitch);
    // the host gets the exact choice, so a merged or late message can't pick something else
    own.resolveSwitch(cmd);
    this.sendInput(cmd, dt, now);
    if (own.alive && sim.phase !== "matchEnd") {
      let c = cmd;
      if (own.plantProgress > 0 || own.defuseProgress > 0)
        c = { ...c, moveF: 0, moveR: 0, fire: false, firePressed: false, jumpPressed: false, grenadePressed: false };
      const shots = own.shotCounter;
      const { slot, activeNade, nadeInHand } = own;
      const reloading = own.reloadTimer > 0;
      const steps = Math.max(1, Math.ceil(dt * 60 - 0.05));
      for (let i = 0; i < steps; i++) {
        own.update(c, dt / steps, this.predictor, sim.phase === "freeze");
        c = { ...c, firePressed: false, altPressed: false, reloadPressed: false, jumpPressed: false, grenadePressed: false, quickSwitch: false, switchTo: null, switchNade: null, cycle: 0 };
      }
      if (own.shotCounter !== shots || (reloading && own.reloadTimer <= 0)) this.lastShot = now;
      if (own.slot !== slot || own.activeNade !== activeNade || own.nadeInHand !== nadeInHand) this.lastSwitch = now;
      this.history.push({ t: now, x: own.pos.x, y: own.pos.y, z: own.pos.z });
      while (this.history.length && this.history[0].t < now - 1.5) this.history.shift();
    }
    this.predictShots.update(dt, this.predictorShots);
    const serverNow = now + (this.clockOffset ?? 0);
    this.interpolate(serverNow - INTERP_DELAY);
    sim.time = serverNow;
    sim.phaseTime = Math.max(0, sim.phaseTime - dt);
    if (sim.phase === "planted") sim.bomb.timer = Math.max(0, sim.bomb.timer - dt);
  }

  private sendInput(cmd: Command, dt: number, now: number) {
    this.pendingEdges |= edgeBits(cmd);
    this.pendingSwitch = cmd.switchTo ?? cmd.switchNade ?? this.pendingSwitch;
    this.sendTimer += dt;
    if (this.sendTimer < 1 / 62) return;
    this.sendTimer = 0;
    const s = ++this.seq;
    this.sentAt.set(s, now);
    this.sentAt.delete(s - 120);
    this.clientLink?.input({
      s, mf: cmd.moveF, mr: cmd.moveR, y: cmd.yaw, p: cmd.pitch, b: heldBits(cmd), e: this.pendingEdges,
      sw: this.pendingSwitch,
    });
    this.pendingEdges = 0;
    this.pendingSwitch = null;
  }

  private interpolate(at: number) {
    for (const a of this.sim.actors) {
      if (a.id === this.ownId) continue;
      const buf = this.samples.get(a.id);
      if (!buf?.length) continue;
      let i = buf.length - 1;
      while (i > 0 && buf[i].t > at) i--;
      let s0 = buf[i];
      const s1 = buf[i + 1] ?? s0;
      // never glide across the map after a respawn or teleport
      if (Math.hypot(s1.x - s0.x, s1.z - s0.z) > 4) s0 = s1;
      const k = s1.t > s0.t ? clamp((at - s0.t) / (s1.t - s0.t), 0, 1) : 0;
      a.pos.set(lerp(s0.x, s1.x, k), lerp(s0.y, s1.y, k), lerp(s0.z, s1.z, k));
      a.yaw = s0.yaw + angleDiff(s1.yaw, s0.yaw) * k;
      a.pitch = lerp(s0.pitch, s1.pitch, k);
      a.crouchAmount = lerp(s0.crouch, s1.crouch, k);
    }
  }

  // ───────────────────────────── pause, settings, loadout ─────────────────────────────

  setPaused(p: boolean) {
    this.paused = p;
    this.input.releaseAll();
    this.input.active = !p && this.config.mode !== "demo" && this.sim.phase !== "matchEnd";
    if (p) this.input.exitLock();
    else this.input.requestLock();
  }

  requestPause() {
    if (this.config.mode === "demo" || this.sim.phase === "matchEnd" || this.paused) return;
    this.setPaused(true);
    this.onEvent?.({ type: "pause" });
  }

  updateSettings(s: Settings) {
    const qualityChanged = s.quality !== this.settings.quality;
    this.settings = s;
    this.audio.setVolume(s.volume);
    this.audio.announcer = s.announcer;
    this.input.wantFullscreen = s.fullscreen;
    if (qualityChanged) {
      this.gfx.setQuality(s.quality);
      this.world.setQuality(s.quality);
    }
  }

  setRadarCanvas(index: number, canvas: HTMLCanvasElement | null) {
    const v = this.views[index];
    if (v) v.radar = canvas;
  }

  toggleBuy(index: number) {
    const v = this.views[index];
    if (!v || this.sim.phase === "matchEnd") return;
    v.buyOpen = !v.buyOpen;
    if (v.buyOpen) {
      const lo = this.config.loadouts[index];
      v.buyIndex = Math.max(0, BUY_ITEMS.indexOf(lo.primary ?? lo.secondary));
    }
    this.audio.play("ui", 0.5);
  }

  /** Swap to any weapon at any time, including in the middle of a fight. */
  selectWeapon(index: number, id: WeaponId) {
    const v = this.views[index];
    const def = WEAPONS[id];
    if (!v || def.slot === "knife") return;
    const lo = this.config.loadouts[index];
    if (def.slot === "primary") lo.primary = id;
    else lo.secondary = id;
    v.buyIndex = BUY_ITEMS.indexOf(id);
    if (this.role === "client") this.clientLink?.buy(id);
    else this.sim.buy(v.actor, id);
    this.audio.play("switch", 0.7);
    if (this.sim.phase !== "freeze") v.buyOpen = false;
  }

  /** shop entry: a weapon or a grenade kind */
  buyItem(index: number, item: string) {
    if (isNade(item)) this.buyNade(index, item);
    else this.selectWeapon(index, item as WeaponId);
  }

  /** one more grenade of this kind: now if alive, and carried into the following rounds */
  buyNade(index: number, kind: NadeKind) {
    const v = this.views[index];
    if (!v || this.sim.phase === "matchEnd") return;
    if (this.role === "client") {
      this.clientLink?.buy(kind);
      return;
    }
    const a = v.actor;
    if (a.alive && !a.addNade(kind)) {
      this.viewMsg(v, { key: "nade.max" });
      return;
    }
    this.config.loadouts[index] = withNade(this.config.loadouts[index], kind);
    this.viewMsg(v, { key: "pop.nadeBought", params: { name: t(`nade.${kind}` as MessageKey) } });
    this.audio.play("switch", 0.7);
  }

  private viewMsg(v: HumanView, msg: Msg) {
    v.popups.push({ id: this.uid++, msg, points: 0, age: 0 });
    if (v.popups.length > 4) v.popups.shift();
  }

  // ───────────────────────────── main loop ─────────────────────────────

  private frame = (time: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, (time - this.last) / 1000);
    this.last = time;
    if (dt <= 0) return;
    this.update(dt);
    if (this.role !== "offline" || !this.paused) this.gfx.adapt(dt);
    this.render();
    this.hudTimer += dt;
    if (this.hudTimer >= 1 / 30) {
      this.hudTimer = 0;
      if (this.config.mode !== "demo") {
        this.publishHud();
        this.drawRadars();
      }
    }
  };

  /** one tick of logic (no drawing) */
  update(dt: number) {
    this.input.poll();
    if (this.input.pads.some((p) => p.pressed[9])) {
      if (this.paused) {
        this.setPaused(false);
        this.onEvent?.({ type: "resume" });
      } else this.requestPause();
    }
    // a network match never freezes; the menu only stops your own input
    if (this.role !== "offline" || !this.paused) {
      if (this.role === "client") this.clientFrame(dt);
      else this.simFrame(dt);
      this.handleEvents();
      if (this.role === "host") this.publishSnapshot(dt);
      this.updatePresentation(dt);
    }
    this.input.endFrame();
  }

  private simFrame(dt: number) {
    this.prepareHumanCommands(dt);
    const steps = Math.max(1, Math.ceil(dt * 60 - 0.05));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      this.sim.step(h);
      // edge triggered inputs are consumed by the first sub-step
      if (i === 0) {
        for (const c of this.humanCmds) {
          if (!c) continue;
          c.firePressed = c.altPressed = c.reloadPressed = c.jumpPressed = c.grenadePressed = c.quickSwitch = c.pickupPressed = false;
          c.switchTo = c.switchNade = null;
          c.cycle = 0;
        }
      }
    }
  }

  // ───────────────────────────── effects ─────────────────────────────

  private handleEvents() {
    const sim = this.sim;
    if (!sim.events.length) return;
    const events = sim.events;
    sim.events = [];
    for (const e of events) this.present(e);
    if (this.role === "host") this.outbox.push(...events);
  }

  private present(e: FxEvent) {
    const demo = this.config.mode === "demo";
    const mine = (id: number) => this.role === "client" && id === this.ownId;
    const viewFor = (id: number) => this.views.find((v) => v.actor.id === id);
    switch (e.e) {
      case "sound": {
        if (e.n === "beep") this.bombBlink = 0.11;
        if (demo || !this.views.length) return;
        const v = e.o !== undefined ? viewFor(e.o) : undefined;
        if (v) {
          if (this.role === "client" && PREDICTED_SOUNDS.has(e.n)) return;
          const pan = this.views.length > 1 ? (v.actor.playerIndex === 0 ? -0.4 : 0.4) : 0;
          this.audio.play(e.n, e.v * (e.n === "step" ? 0.45 : 0.8), pan, rand(0.96, 1.04));
        } else this.playSpatial(e.n, e.p[0], e.p[2], e.n === "step" ? e.v * 1.5 : e.v);
        break;
      }
      case "muzzle": {
        const a = this.actorById(e.a);
        if (a && !mine(e.a)) this.muzzleFx(a);
        break;
      }
      case "tracer":
        if (!mine(e.o)) this.tracerFx(e.o, tmp.fromArray(e.f), tmp2.fromArray(e.t), e.first);
        break;
      case "impact":
        if (!mine(e.o)) this.impactFx(e.p[0], e.p[1], e.p[2], e.n[0], e.n[1], e.n[2], e.s);
        break;
      case "blood":
        this.effects.blood(tmp.fromArray(e.p), e.d[0], e.d[1], e.d[2], e.head);
        break;
      case "explosion": {
        const p = new THREE.Vector3().fromArray(e.p);
        this.effects.explosion(p, e.s);
        for (const v of this.views) {
          const d = v.actor.pos.distanceTo(p);
          v.shake = Math.max(v.shake, clamp(e.s > 2 ? 1.8 - d / 35 : 1 - d / 18, 0, 1.8));
        }
        break;
      }
      case "kill":
        this.killFeed.push({ ...e.entry, age: 0 });
        if (this.killFeed.length > 6) this.killFeed.shift();
        break;
      case "popup": {
        const v = viewFor(e.a);
        if (!v) return;
        v.popups.push({ id: this.uid++, msg: e.msg, points: e.pts, age: 0 });
        if (v.popups.length > 4) v.popups.shift();
        break;
      }
      case "hit": {
        const v = viewFor(e.a);
        if (!v) return;
        v.hitMarker = e.kill ? 1.2 : 1;
        v.hitKill = e.kill;
        v.hitHead = e.head;
        if (!e.kill) this.audio.play(e.head ? "headshot" : "hit", 0.55);
        break;
      }
      case "hurt": {
        const v = viewFor(e.a);
        if (!v) return;
        v.hurt = Math.min(1, v.hurt + e.dmg / 55);
        v.damage.push({ x: e.x, z: e.z, t: 1.6 });
        if (v.damage.length > 5) v.damage.shift();
        v.hurtRoll = rand(-0.05, 0.05);
        v.shake = Math.min(0.9, v.shake + 0.16);
        if (mine(e.a)) {
          v.actor.punchPitch += Math.min(0.05, e.dmg * 0.0008);
          v.actor.tagged = 0.3;
        }
        this.audio.play("hurt", 0.8);
        break;
      }
      case "land": {
        const v = viewFor(e.a);
        if (v && !mine(e.a)) v.landKick = clamp(e.v * 0.022, 0, 0.24);
        break;
      }
      case "nade": {
        const p = new THREE.Vector3().fromArray(e.p);
        if (e.k === "flash") this.effects.flashBang(p);
        else if (e.k === "smoke") this.effects.smokeBurst(p);
        else this.effects.fireBurst(p);
        break;
      }
      case "say":
        if (!demo) this.audio.say(tm(e.msg), getLang());
        break;
      case "jingle":
        if (!demo && this.views.length) this.audio.play(this.views.some((v) => v.actor.team === e.w) ? "win" : "lose", 0.6);
        break;
      case "go":
        if (demo) return;
        this.audio.play("go", 0.5);
        for (const v of this.views) {
          v.buyOpen = false;
          v.intro = 0;
        }
        break;
    }
  }

  private playSpatial(name: SoundName, x: number, z: number, volume: number) {
    const listeners: Listener[] = this.views.map((v) => ({
      x: v.camera.position.x,
      z: v.camera.position.z,
      yaw: v.actor.alive ? v.actor.yaw : v.camera.rotation.y,
    }));
    this.audio.playAt(name, x, z, listeners, volume);
  }

  private visualMuzzle(a: Actor) {
    const view = this.viewOf(a);
    if (view) {
      const k = Math.tan((view.camera.fov * DEG) / 2) / Math.tan((view.vm.camera.fov * DEG) / 2);
      view.camera.updateMatrixWorld();
      return view.vm.muzzleWorld(view.camera, k, new THREE.Vector3());
    }
    const model = this.models.get(a.id);
    if (!model) return a.eyePos();
    model.root.updateMatrixWorld(true);
    return model.muzzleWorld(new THREE.Vector3());
  }

  private muzzleFx(a: Actor) {
    const view = this.viewOf(a);
    const weapon = a.weapon.def;
    if (weapon.slot === "knife") return;
    const big = weapon.category === "Sniper";
    const from = this.visualMuzzle(a);
    const dir = directionFrom(a.yaw + a.punchYaw, a.pitch + a.punchPitch);
    if (view) {
      this.effects.flash(from, big ? 16 : 8, 0.05);
      view.shake = Math.min(0.6, view.shake + (big ? 0.45 : weapon.id === "talon" ? 0.14 : 0.035));
    } else this.effects.muzzle(from, dir, big);
    this.models.get(a.id)?.kick();
    if (!big) {
      const right = new THREE.Vector3(Math.cos(a.yaw), 0, -Math.sin(a.yaw));
      const eject = view
        ? tmp.copy(a.eyePos(tmp2)).addScaledVector(dir, 0.45).addScaledVector(right, 0.16).add(tmp2.set(0, -0.12, 0))
        : tmp.copy(from).addScaledVector(dir, -0.35);
      this.effects.casing(eject, right, a.pos.y);
    }
  }

  private tracerFx(owner: number, from: THREE.Vector3, to: THREE.Vector3, first: boolean) {
    const a = first ? this.actorById(owner) : null;
    this.effects.tracer(a ? this.visualMuzzle(a) : from, to);
  }

  private impactFx(x: number, y: number, z: number, nx: number, ny: number, nz: number, surface: Surface) {
    this.effects.impact(x, y, z, nx, ny, nz, surface);
    if (this.config.mode !== "demo" && this.views.length && Math.random() < 0.55)
      this.playSpatial(surface === "metal" || Math.random() < 0.18 ? "ricochet" : "impact", x, z, 0.7);
  }

  // ───────────────────────────── input ─────────────────────────────

  private prepareHumanCommands(dt: number) {
    const inp = this.input;
    const split = this.views.length > 1;
    const p = (c: string) => inp.pressed.has(c);
    const s = this.settings;
    const sim = this.sim;
    const B = s.bindings;
    const held = (id: ActionId) => heldBinding(inp, B, id);
    const hit = (id: ActionId) => hitBinding(inp, B, id);

    for (const view of this.views) {
      const a = view.actor;
      const i = a.playerIndex;
      const primary = i === 0;
      const cmd = emptyCommand(a.yaw, a.pitch);
      this.humanCmds[i] = cmd;
      view.lookDX = view.lookDY = 0;
      if (!inp.active) continue;
      const pad = split ? inp.pads[primary ? 1 : 0] : inp.pads[0];
      const touch = primary ? inp.touch : null;

      // loadout menu (rebindable keys; player 2 moves with their guide keys)
      if (primary ? hit("buy") : hit("p2Buy") || !!pad?.pressed[8]) this.toggleBuy(i);
      const menu = view.buyOpen;
      if (menu) {
        if (primary) {
          BUY_ITEMS.forEach((id, n) => { if (p(`Digit${n + 1}`)) this.selectWeapon(i, id); });
          for (const kind of NADE_KINDS) if (p(NADE_CODE[kind])) this.buyNade(i, kind);
        } else {
          if (hit("p2Up")) view.buyIndex = (view.buyIndex + BUY_ALL.length - 1) % BUY_ALL.length;
          if (hit("p2Down")) view.buyIndex = (view.buyIndex + 1) % BUY_ALL.length;
          if (hit("p2Fire")) this.buyItem(i, BUY_ALL[view.buyIndex]);
        }
        if (pad) {
          if (pad.pressed[12]) view.buyIndex = (view.buyIndex + BUY_ALL.length - 1) % BUY_ALL.length;
          if (pad.pressed[13]) view.buyIndex = (view.buyIndex + 1) % BUY_ALL.length;
          if (pad.pressed[0]) this.buyItem(i, BUY_ALL[view.buyIndex]);
        }
      }

      // movement
      let mf = 0, mr = 0;
      if (primary) {
        mf = (held("forward") ? 1 : 0) - (held("back") ? 1 : 0);
        mr = (held("right") ? 1 : 0) - (held("left") ? 1 : 0);
      } else if (!menu) {
        mf = (held("p2Up") ? 1 : 0) - (held("p2Down") ? 1 : 0);
        mr = (held("p2Right") ? 1 : 0) - (held("p2Left") ? 1 : 0);
      }

      // look (positive lookX turns right, positive lookY looks up)
      const def = a.weapon.def;
      const sens = s.sensitivity * (a.zoom > 0 ? def.zoom[a.zoom - 1] : 1);
      const inv = s.invertY ? -1 : 1;
      let lookX = 0, lookY = 0;
      let mouseUsed = false;
      if (primary) {
        mouseUsed = inp.mouse.dx !== 0 || inp.mouse.dy !== 0;
        lookX += inp.mouse.dx * 0.0021 * sens;
        lookY -= inp.mouse.dy * 0.0021 * sens * inv;
      }
      // keyboard-only fallback for a solo player: arrows aim, Enter fires (fixed, not rebindable)
      if (primary && !split) {
        const kx = (inp.keys.has("ArrowRight") ? 1 : 0) - (inp.keys.has("ArrowLeft") ? 1 : 0);
        const ky = (inp.keys.has("ArrowUp") ? 1 : 0) - (inp.keys.has("ArrowDown") ? 1 : 0);
        view.keyHeld = kx || ky ? view.keyHeld + dt : 0;
        if (kx || ky) {
          const ramp = smooth(view.keyHeld / 0.45);
          lookX += kx * lerp(1.0, 3.0, ramp) * sens * dt;
          lookY += ky * lerp(0.6, 1.6, ramp) * sens * dt;
          view.assist = true;
        }
      }
      if (!primary && !menu) {
        const kx = (held("p2AimRight") ? 1 : 0) - (held("p2AimLeft") ? 1 : 0);
        const ky = (held("p2AimUp") ? 1 : 0) - (held("p2AimDown") ? 1 : 0);
        view.keyHeld = kx || ky ? view.keyHeld + dt : 0;
        if (kx || ky) {
          const ramp = smooth(view.keyHeld / 0.45);
          lookX += kx * lerp(1.0, 3.0, ramp) * sens * dt;
          lookY += ky * lerp(0.6, 1.6, ramp) * sens * dt;
          view.assist = true;
        }
      }
      if (pad) {
        lookX += pad.rx * Math.abs(pad.rx) * 3.3 * sens * dt;
        lookY -= pad.ry * Math.abs(pad.ry) * 2.2 * sens * dt * inv;
        mf -= pad.ly;
        mr += pad.lx;
        if (pad.rx || pad.ry || pad.lx || pad.ly) view.assist = true;
      }
      if (touch) {
        lookX += touch.lookDX * 0.0058 * sens;
        lookY -= touch.lookDY * 0.0046 * sens * inv;
        mf -= touch.moveY;
        mr += touch.moveX;
        if (touch.lookDX || touch.moveX || touch.moveY || touch.fire) view.assist = true;
      }
      if (mouseUsed) view.assist = false;

      // buttons
      if (primary) {
        cmd.fire = held("fire");
        cmd.firePressed = hit("fire");
        cmd.altPressed = hit("aim");
        cmd.jumpPressed = hit("jump");
        cmd.crouch = held("crouch");
        cmd.walk = held("walk");
        cmd.reloadPressed = hit("reload");
        cmd.use = held("use");
        cmd.pickupPressed = hit("pickup") || hit("use");
        cmd.grenadePressed = hit("grenade");
        cmd.quickSwitch = hit("quickSwitch");
        if (!menu) {
          if (hit("slot1")) cmd.switchTo = "primary";
          if (hit("slot2")) cmd.switchTo = "secondary";
          if (hit("slot3")) cmd.switchTo = "knife";
          for (const kind of NADE_KINDS) if (hit(NADE_ACTION[kind])) cmd.switchNade = kind;
        }
        cmd.cycle = Math.sign(inp.mouse.wheel);
        if (!split) {
          cmd.fire ||= inp.keys.has("Enter") || inp.keys.has("NumpadEnter");
          cmd.firePressed ||= p("Enter") || p("NumpadEnter");
          cmd.altPressed ||= p("Slash");
        }
      } else if (!menu) {
        cmd.fire = held("p2Fire");
        cmd.firePressed = hit("p2Fire");
        cmd.altPressed = hit("p2Aim");
        cmd.reloadPressed = hit("p2Reload");
        cmd.crouch = held("p2Crouch");
        cmd.jumpPressed = hit("p2Jump");
        cmd.use = held("p2Use");
        cmd.pickupPressed = hit("p2Use");
        cmd.grenadePressed = hit("p2Grenade");
        if (hit("p2Swap")) cmd.cycle = 1;
      }
      if (touch) {
        cmd.fire ||= touch.fire;
        cmd.firePressed ||= touch.firePressed;
        cmd.altPressed ||= touch.altPressed;
        cmd.reloadPressed ||= touch.reloadPressed;
        cmd.crouch ||= touch.crouch;
        cmd.jumpPressed ||= touch.jumpPressed;
        cmd.use ||= touch.use;
        cmd.pickupPressed ||= touch.pickupPressed;
        cmd.grenadePressed ||= touch.grenadePressed;
        if (touch.cyclePressed) cmd.cycle = 1;
      }
      if (pad) {
        cmd.fire ||= !!pad.down[7];
        cmd.firePressed ||= !!pad.pressed[7];
        cmd.altPressed ||= !!pad.pressed[6];
        cmd.reloadPressed ||= !!pad.pressed[2];
        cmd.pickupPressed ||= !!pad.pressed[2];
        cmd.use ||= !!pad.down[2];
        if (!menu) cmd.jumpPressed ||= !!pad.pressed[0];
        cmd.crouch ||= !!pad.down[1] || !!pad.down[10];
        cmd.grenadePressed ||= !!pad.pressed[4] || !!pad.pressed[5];
        if (pad.pressed[3]) cmd.cycle = 1;
      }

      if (s.aimAssist && view.assist && a.alive) {
        const active = lookX !== 0 || lookY !== 0 || cmd.fire || mf !== 0 || mr !== 0;
        if (active) [lookX, lookY] = this.aimAssist(a, lookX, lookY, dt);
      }

      if (view.intro > 0 || sim.phase === "matchEnd") {
        cmd.fire = cmd.firePressed = false;
        lookX = lookY = 0;
      }
      view.lookDX = lookX;
      view.lookDY = lookY;
      cmd.moveF = clamp(mf, -1, 1);
      cmd.moveR = clamp(mr, -1, 1);
      cmd.yaw = a.yaw - lookX;
      cmd.pitch = clamp(a.pitch + lookY, -1.45, 1.45);
      if (!a.alive && (cmd.firePressed || cmd.jumpPressed)) view.nextSpectate = true;
    }
  }

  /** Gentle friction + magnetism for keyboard, gamepad and touch players. */
  private aimAssist(a: Actor, lookX: number, lookY: number, dt: number): [number, number] {
    a.eyePos(tmp);
    let best: { dyaw: number; dpitch: number; score: number } | null = null;
    for (const e of this.sim.actors) {
      if (!e.alive || e.team === a.team) continue;
      const dx = e.pos.x - a.pos.x, dz = e.pos.z - a.pos.z;
      const flat = Math.hypot(dx, dz);
      if (flat > 65 || flat < 0.3) continue;
      const targetY = e.pos.y + e.eyeHeight - 0.32;
      const dyaw = angleDiff(yawTo(dx, dz), a.yaw + a.punchYaw);
      const dpitch = Math.atan2(targetY - tmp.y, flat) - (a.pitch + a.punchPitch);
      const score = Math.hypot(dyaw, dpitch * 0.35);
      if (score < 0.17 && (!best || score < best.score) && this.sim.collision.visible(tmp.x, tmp.y, tmp.z, e.pos.x, targetY, e.pos.z))
        best = { dyaw, dpitch, score };
    }
    if (!best) return [lookX, lookY];
    if (best.score < 0.07) {
      lookX *= 0.62;
      lookY *= 0.62;
    }
    const maxYaw = 0.75 * dt, maxPitch = 1.2 * dt;
    lookX -= clamp(best.dyaw, -maxYaw, maxYaw);
    lookY += clamp(best.dpitch, -maxPitch, maxPitch);
    return [lookX, lookY];
  }

  // ───────────────────────────── presentation ─────────────────────────────

  private updateModels(dt: number) {
    for (const a of this.sim.actors) {
      this.models.get(a.id)?.update(
        {
          x: a.pos.x, y: a.pos.y, z: a.pos.z, yaw: a.yaw, pitch: a.pitch + a.punchPitch, speed: a.horizontalSpeed,
          crouch: a.crouchAmount, onGround: a.onGround, alive: a.alive, deadFor: this.sim.time - a.deathTime, deathDir: a.deathDir,
          weapon: a.held, reloading: a.reloadTimer > 0, planting: a.plantProgress > 0 || a.defuseProgress > 0,
        },
        dt,
      );
    }
  }

  private syncItemMeshes(dt: number) {
    const sync = (meshes: Map<number, THREE.Mesh>, ids: number[], make: (id: number) => THREE.Mesh) => {
      for (const [id, m] of meshes) {
        if (!ids.includes(id)) {
          this.world.scene.remove(m);
          meshes.delete(id);
        }
      }
      for (const id of ids) {
        if (meshes.has(id)) continue;
        const m = make(id);
        this.world.scene.add(m);
        meshes.set(id, m);
      }
    };
    const drops = this.sim.drops;
    sync(this.dropMeshes, drops.map((d) => d.id), (id) => {
      const d = drops.find((x) => x.id === id)!;
      const m = new THREE.Mesh(weaponModel(d.weapon).geo, gunMaterial);
      m.castShadow = true;
      // lying on its side
      m.rotation.set(0, d.yaw, Math.PI / 2);
      m.position.set(d.x, d.y + 0.05, d.z);
      return m;
    });
    const nades =
      this.role === "client"
        ? this.clientNades.map(([id, x, y, z, k]) => ({ id, x, y, z, kind: NADE_KINDS[k] ?? "frag" }))
        : this.sim.ballistics.grenades.map((g) => ({ id: g.id, x: g.p.x, y: g.p.y, z: g.p.z, kind: g.kind }));
    sync(this.nadeMeshes, nades.map((n) => n.id), (id) => {
      const kind = nades.find((n) => n.id === id)?.kind ?? "frag";
      const m = new THREE.Mesh(weaponModel(kind).geo, gunMaterial);
      m.castShadow = true;
      return m;
    });
    for (const n of nades) {
      const m = this.nadeMeshes.get(n.id)!;
      const moving = m.position.distanceToSquared(tmp.set(n.x, n.y, n.z)) > 1e-5;
      m.position.copy(tmp);
      if (moving) {
        m.rotation.x += dt * 12;
        m.rotation.z += dt * 7;
      }
    }
  }

  /** smoke and fire keep emitting their particles while they last */
  private zoneAcc = 0;
  private zoneFx(dt: number) {
    this.zoneAcc += dt;
    if (this.zoneAcc < 0.05) return;
    this.zoneAcc = 0;
    for (const z of this.sim.zones) {
      const p = tmp.set(z.x, z.y, z.z);
      if (z.kind === "smoke") this.effects.smokeCloud(p);
      else this.effects.fireFlames(p);
    }
  }

  private updatePresentation(dt: number) {
    const demo = this.config.mode === "demo";
    this.effects.viewers = demo ? [this.demoCamera.position] : this.views.map((v) => v.camera.position);
    this.effects.update(dt);
    this.updateModels(dt);
    this.zoneFx(dt);
    this.syncItemMeshes(dt);
    for (const e of this.killFeed) e.age += dt;
    this.killFeed = this.killFeed.filter((e) => e.age < 6);
    this.bombBlink -= dt;
    const b = this.sim.bomb;
    this.bombMesh.visible = b.state === "planted" || b.state === "dropped" || b.state === "defused";
    if (this.bombMesh.visible) {
      this.bombMesh.position.copy(b.pos);
      this.bombLed.visible = b.state === "planted" ? this.bombBlink > 0 : b.state === "dropped";
      if (b.state === "dropped" && Math.random() < dt * 5) this.effects.sparkle(b.pos.x, b.pos.y + 0.35, b.pos.z, [3, 1.1, 0.2]);
    }

    if (demo) {
      this.updateDemoCamera(dt);
      return;
    }
    for (const v of this.views) {
      v.hitMarker = Math.max(0, v.hitMarker - dt * 3.5);
      v.hurt = Math.max(0, v.hurt - dt * 0.9);
      for (const d of v.damage) d.t -= dt;
      v.damage = v.damage.filter((d) => d.t > 0);
      for (const p of v.popups) p.age += dt;
      v.popups = v.popups.filter((p) => p.age < 2.4);
      this.updateCamera(v, dt);
      this.updateViewModel(v, dt);
    }
  }

  private updateViewModel(v: HumanView, dt: number) {
    const a = v.actor;
    v.vm.setWeapon(a.held);
    if (a.shotCounter !== v.shots) {
      v.shots = a.shotCounter;
      v.vm.fire();
    }
    if (a.meleeCounter !== v.melees) {
      v.melees = a.meleeCounter;
      v.vm.swing();
    }
    if (a.throwCounter !== v.throws) {
      v.throws = a.throwCounter;
      v.vm.throwAnim();
    }
    v.shadowTimer -= dt;
    if (v.shadowTimer <= 0) {
      v.shadowTimer = 0.12;
      const s = this.world.sunDir;
      a.eyePos(tmp);
      v.inShadow = !!this.sim.collision.raycast(tmp.x, tmp.y, tmp.z, s.x, s.y, s.z, 60);
    }
    v.vm.update(
      dt,
      {
        speed: a.horizontalSpeed, onGround: a.onGround, lookDX: v.lookDX, lookDY: v.lookDY, reload: a.reloadProgress,
        drawLeft: a.drawTimer, drawTotal: a.drawTime, zoomed: a.zoom > 0, crouch: a.crouchAmount,
      },
      v.camera.quaternion,
      this.world.sunDir,
      { sun: this.world.sun, hemi: this.world.hemi, env: this.world.scene.environment, envIntensity: this.world.scene.environmentIntensity },
      v.inShadow,
    );
  }

  private updateCamera(v: HumanView, dt: number) {
    const a = v.actor;
    const cam = v.camera;
    const aspect = (this.gfx.width * v.rect.w) / Math.max(1, this.gfx.height * v.rect.h);
    const baseFov = clamp(2 * Math.atan(Math.tan(HFOV / 2) / aspect), 56 * DEG, 82 * DEG) / DEG;
    let fov = baseFov;
    const ownLayer = a.playerIndex === 0 ? 1 : 2;

    if (a.alive) {
      cam.layers.disable(ownLayer);
      const speed = a.horizontalSpeed;
      if (a.onGround && speed > 0.4) v.bob += dt * speed * 2.1;
      v.bobAmp = damp(v.bobAmp, a.onGround ? Math.min(speed / 5, 1) : 0, 8, dt);
      v.smoothY = Math.abs(a.pos.y - v.smoothY) > 1 ? a.pos.y : damp(v.smoothY, a.pos.y, 20, dt);
      const rx = Math.cos(a.yaw), rz = -Math.sin(a.yaw);
      const lateral = a.vel.x * rx + a.vel.z * rz;
      v.roll = damp(v.roll, -lateral * 0.0042, 10, dt);
      v.landKick = damp(v.landKick, 0, 8, dt);
      v.shake = Math.max(0, v.shake - dt * 1.9);
      v.hurtRoll = damp(v.hurtRoll, 0, 6, dt);
      const side = Math.cos(v.bob) * 0.013 * v.bobAmp;
      cam.position.set(a.pos.x + rx * side, a.eyeHeight + v.smoothY + Math.sin(v.bob * 2) * 0.024 * v.bobAmp - v.landKick, a.pos.z + rz * side);
      const sk = Math.min(1.2, v.shake);
      cam.rotation.set(
        a.pitch + a.punchPitch + (Math.random() - 0.5) * sk * sk * 0.05,
        a.yaw + a.punchYaw + (Math.random() - 0.5) * sk * sk * 0.05,
        v.roll + v.hurtRoll,
        "YXZ",
      );
      if (a.zoom > 0) fov = baseFov * a.weapon.def.zoom[a.zoom - 1];
    } else {
      const dead = this.sim.time - a.deathTime;
      if (dead < 2.3) {
        const k = smooth(dead / 0.7);
        cam.position.set(a.pos.x, lerp(a.pos.y + a.eyeHeight, a.pos.y + 0.55, k), a.pos.z);
        const killer = a.killer;
        const targetYaw = killer && killer !== a ? yawTo(killer.pos.x - a.pos.x, killer.pos.z - a.pos.z) : a.yaw;
        cam.rotation.set(lerp(a.pitch, 0.1, k), a.yaw + angleDiff(targetYaw, a.yaw) * smooth(dead), k * 0.4 * a.deathDir, "YXZ");
      } else {
        cam.layers.enable(ownLayer);
        const mates = this.sim.actors.filter((m) => m.alive && m.team === a.team);
        let target = v.spectate;
        if (!target || !target.alive || v.nextSpectate) {
          target = mates.length ? mates[((target ? mates.indexOf(target) : -1) + 1) % mates.length] : null;
          v.spectate = target;
        }
        v.nextSpectate = false;
        if (target) {
          const dir = directionFrom(target.yaw, target.pitch * 0.5);
          const want = this.shoulderPosition(target, dir, 2.6, 0.55, 0.4);
          if (cam.position.distanceTo(want) > 6) cam.position.copy(want);
          else cam.position.lerp(want, 1 - Math.exp(-12 * dt));
          cam.lookAt(target.eyePos(tmp).addScaledVector(dir, 8));
        } else {
          const b = this.sim.bomb;
          const c = b.state === "planted" || b.state === "dropped" ? b.pos : a.pos;
          const ang = this.sim.time * 0.25;
          cam.position.set(c.x + Math.cos(ang) * 8, c.y + 8, c.z + Math.sin(ang) * 8);
          cam.lookAt(c.x, c.y + 0.5, c.z);
        }
      }
    }

    if (v.intro > 0) {
      v.intro = Math.max(0, v.intro - dt);
      const k = smooth(1 - v.intro / INTRO_FLIGHT);
      const south = a.team === "attackers" ? 1 : -1;
      const start = tmp.set(a.pos.x * 0.3 - 20 * south, 30, a.pos.z + 12 * south);
      const m = new THREE.Matrix4().lookAt(start, tmp2.set(0, 0, -6 * south), new THREE.Vector3(0, 1, 0));
      const q0 = new THREE.Quaternion().setFromRotationMatrix(m);
      const q1 = cam.quaternion.clone();
      cam.position.lerpVectors(start, cam.position.clone(), k);
      cam.quaternion.slerpQuaternions(q0, q1, smooth(k));
      fov = lerp(58, fov, k);
      cam.fov = fov;
    }
    cam.fov = damp(cam.fov, fov, 22, dt);
    cam.aspect = aspect;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }

  /** Over-the-shoulder camera position that never pokes through walls. */
  private shoulderPosition(target: Actor, dir: THREE.Vector3, back: number, side: number, up: number) {
    const eye = target.eyePos(new THREE.Vector3());
    const rx = Math.cos(target.yaw), rz = -Math.sin(target.yaw);
    const wall = this.sim.collision.raycast(eye.x, eye.y, eye.z, rx, 0, rz, side + 0.35);
    const s = wall ? Math.max(0, wall.t - 0.35) : side;
    const pivot = new THREE.Vector3(eye.x + rx * s, eye.y + up, eye.z + rz * s);
    const want = pivot.clone().addScaledVector(dir, -back);
    const ray = want.clone().sub(pivot);
    const len = ray.length();
    ray.divideScalar(len);
    const hit = this.sim.collision.raycast(pivot.x, pivot.y, pivot.z, ray.x, ray.y, ray.z, len + 0.3);
    if (hit) want.copy(pivot).addScaledVector(ray, Math.max(0.1, hit.t - 0.3));
    return want;
  }

  private updateDemoCamera(dt: number) {
    const d = this.demo;
    d.t -= dt;
    if (d.t <= 0 || (d.mode === 1 && !d.target?.alive)) {
      d.t = 7 + Math.random() * 3;
      d.mode = d.mode === 1 ? 0 : 1;
      const alive = this.sim.actors.filter((a) => a.alive);
      d.target = alive.length ? pick(alive) : null;
      d.angle = Math.random() * Math.PI * 2;
      const c = pick([this.sim.map.sites.A, this.sim.map.sites.B, { x: 0, z: 4 }, { x: 0, z: -14 }]);
      d.center.set(c.x, 0.5, c.z);
      if (d.mode === 1 && d.target) this.demoCamera.position.set(d.target.pos.x, 4, d.target.pos.z + 3);
    }
    const cam = this.demoCamera;
    if (d.mode === 1 && d.target) {
      const dir = directionFrom(d.target.yaw, 0);
      cam.position.lerp(this.shoulderPosition(d.target, dir, 3.4, 0.7, 1.0), 1 - Math.exp(-3.5 * dt));
      cam.lookAt(d.target.eyePos(tmp).addScaledVector(dir, 5));
    } else {
      d.angle += dt * 0.09;
      cam.position.set(d.center.x + Math.cos(d.angle) * 19, 13, d.center.z + Math.sin(d.angle) * 19);
      cam.lookAt(d.center);
    }
  }

  render() {
    const views: ViewDesc[] =
      this.config.mode === "demo"
        ? [{ camera: this.demoCamera, rect: { x: 0, y: 0, w: 1, h: 1 }, vmScene: null, vmCamera: null }]
        : this.views.map((v) => {
            const a = v.actor;
            const show = a.alive && v.intro <= 0 && !(a.zoom > 0 && a.weapon.def.category === "Sniper");
            return { camera: v.camera, rect: v.rect, vmScene: show ? v.vm.scene : null, vmCamera: v.vm.camera };
          });
    this.gfx.render(this.world.scene, views);
  }

  // ───────────────────────────── HUD ─────────────────────────────

  private objectiveFor(a: Actor): Msg {
    const b = this.sim.bomb;
    if (a.team === "attackers") {
      if (b.state === "planted") return { key: "obj.protect" };
      if (b.state === "dropped") return { key: "obj.recover" };
      if (a.hasBomb) return { key: "obj.plant" };
      return { key: "obj.escort" };
    }
    if (b.state === "planted") return { key: "obj.defuse", params: { site: b.site ?? "" } };
    return { key: "obj.defend" };
  }

  private playerHud(v: HumanView): PlayerHud {
    const sim = this.sim;
    const a = v.actor;
    const eye = a.eyePos();
    const ws = a.weapon;
    const def = ws.def;
    const i = a.playerIndex;
    const viewH = this.gfx.height * v.rect.h;
    const gap = clamp((Math.tan(a.currentSpread()) / Math.tan((v.camera.fov * DEG) / 2)) * (viewH / 2), 3, 80);
    const site = siteAt(sim.map, a.pos.x, a.pos.z);
    const touch = this.touchMode && i === 0;
    const bind = this.settings.bindings;
    const lab = (id: ActionId) => keyLabel(bind[id]?.[0]);
    const useKey = touch ? t("key.use") : i === 0 ? lab("use") : lab("p2Use");
    const pickKey = touch ? t("key.use") : i === 0 ? lab("pickup") : lab("p2Use");
    const buyKey = touch ? t("key.buy") : i === 0 ? lab("buy") : lab("p2Buy");
    let prompt: Msg | null = null;
    let progress: PlayerHud["progress"] = null;
    if (a.alive) {
      const drop = sim.phase !== "freeze" ? sim.dropNear(a) : null;
      if (a.plantProgress > 0) progress = { label: "hud.planting", value: a.plantProgress / PLANT_TIME };
      else if (a.defuseProgress > 0) progress = { label: "hud.defusing", value: a.defuseProgress / DEFUSE_TIME };
      else if (a.hasBomb && site && sim.phase === "live") prompt = { key: "prompt.plant", params: { key: useKey, site } };
      else if (sim.bomb.state === "planted" && a.team === "defenders" && sim.phase === "planted" && dist2D(a.pos.x, a.pos.z, sim.bomb.pos.x, sim.bomb.pos.z) < 1.7)
        prompt = { key: "prompt.defuse", params: { key: useKey } };
      else if (drop && !(WEAPONS[drop.weapon].slot === "primary" && !a.weapons.primary))
        prompt = { key: "prompt.pickup", params: { key: pickKey, weapon: WEAPONS[drop.weapon].name } };
      else if (!a.nadeInHand && def.slot !== "knife" && ws.ammo === 0 && ws.reserve === 0) prompt = { key: "prompt.noAmmo" };
      else if (sim.phase === "freeze" && !v.buyOpen && v.intro <= 0) prompt = { key: "prompt.loadout", params: { key: buyKey } };
    }
    const slots = (["primary", "secondary", "knife"] as const)
      .filter((s) => a.weapons[s])
      .map((s) => ({ slot: s, id: a.weapons[s]!.def.id, name: a.weapons[s]!.def.name, active: a.slot === s && !a.nadeInHand }));
    return {
      index: i,
      name: a.name,
      team: a.team,
      rect: v.rect,
      alive: a.alive,
      health: Math.max(0, a.health),
      armor: a.armor,
      weaponId: def.id,
      weaponName: def.name,
      ammo: ws.ammo,
      reserve: ws.reserve,
      reloadProgress: a.reloadProgress,
      slots,
      grenades: a.grenades,
      nades: { frag: a.grenades, flash: a.specials.flash, smoke: a.specials.smoke, fire: a.specials.fire },
      activeNade: a.activeNade,
      nadeInHand: a.nadeInHand,
      blind: a.blind,
      inSmoke: this.sim.zones.some((z) => z.kind === "smoke" && Math.hypot(z.x - eye.x, z.z - eye.z) < 2.8 && Math.abs(z.y - eye.y) < 2.8),
      hasBomb: a.hasBomb,
      crosshairGap: gap,
      sniperScope: a.alive && a.zoom > 0 && def.category === "Sniper",
      hitMarker: v.hitMarker,
      hitKill: v.hitKill,
      hitHead: v.hitHead,
      damage: v.damage.map((d) => ({ angle: -angleDiff(yawTo(d.x - a.pos.x, d.z - a.pos.z), a.yaw), alpha: clamp(d.t, 0, 1) })),
      hurt: v.hurt,
      prompt,
      progress,
      spectating: !a.alive && v.spectate && sim.time - a.deathTime >= 2.3 ? v.spectate.name : null,
      score: a.score,
      kills: a.kills,
      assists: a.assists,
      deaths: a.deaths,
      popups: v.popups.map((p) => ({ ...p })),
      buyOpen: v.buyOpen,
      buyIndex: v.buyIndex,
      loadout: { ...this.config.loadouts[i] },
      objective: this.objectiveFor(a),
      intro: v.intro > 0,
    };
  }

  private publishHud() {
    if (!this.onHud || this.config.mode === "demo") return;
    const sim = this.sim;
    const inp = this.input;
    const showScores =
      heldBinding(inp, this.settings.bindings, "scoreboard") || inp.touch.scoreboard || (inp.pads.some((p) => p.down[12]) && !this.views.some((v) => v.buyOpen));
    const byTeam = (team: Team) => sim.actors.filter((a) => a.team === team).map((a) => a.alive);
    this.onHud({
      mode: this.config.mode,
      role: this.role,
      split: this.config.split,
      phase: sim.phase,
      time: sim.phase === "planted" ? sim.bomb.timer : Math.max(0, sim.phaseTime),
      bombPlanted: sim.bomb.state === "planted",
      bombSite: sim.bomb.site,
      round: sim.round,
      roundsToWin: sim.roundsToWin,
      scores: { ...sim.scores },
      alive: { attackers: byTeam("attackers"), defenders: byTeam("defenders") },
      level: sim.level,
      banner: sim.banner,
      killFeed: this.killFeed.map((k) => ({ ...k })),
      players: this.views.map((v) => this.playerHud(v)),
      scoreboard: showScores ? this.scoreRows() : null,
      ping: this.role === "client" ? (this.pings[this.ownPeer] ?? null) : null,
    });
  }

  /** rating table: kills, assists and deaths for everyone */
  scoreRows(): ScoreRow[] {
    return this.sim.actors
      .map((a) => ({
        id: a.id,
        name: a.name,
        team: a.team,
        weapon: a.weapons.primary?.def.id ?? a.weapons.secondary?.def.id ?? "knife",
        kills: a.kills,
        assists: a.assists,
        deaths: a.deaths,
        score: a.isHuman ? a.score : a.kills * 100 + a.assists * 50 + a.headshots * 50,
        alive: a.alive,
        isHuman: a.isHuman,
        isMe: !!this.viewOf(a),
        hasBomb: a.hasBomb,
        ping: this.role !== "offline" && a.isHuman && a.peer !== null ? (this.pings[a.peer] ?? 0) : null,
      }))
      .sort((x, y) => y.score - x.score || y.kills - x.kills);
  }

  private drawRadars() {
    const sim = this.sim;
    for (const v of this.views) {
      if (!v.radar) continue;
      const me = v.actor;
      const viewer = me.alive || !v.spectate ? me : v.spectate;
      const dots: RadarDot[] = [];
      for (const a of sim.actors) {
        if (a.team === me.team) {
          dots.push({ x: a.pos.x, z: a.pos.z, yaw: a.yaw, team: a.team, kind: !a.alive ? "dead" : a === viewer ? "self" : "ally", bomb: a.hasBomb });
        } else if (a.alive) {
          const s = sim.intel[me.team].get(a.id);
          if (s && sim.time - s.time < 1.4) dots.push({ x: s.x, z: s.z, yaw: a.yaw, team: a.team, kind: "enemy", bomb: false });
        }
      }
      const b = sim.bomb;
      const bombMark =
        b.state === "planted" ? { x: b.pos.x, z: b.pos.z, planted: true } : b.state === "dropped" && me.team === "attackers" ? { x: b.pos.x, z: b.pos.z, planted: false } : null;
      this.radar.draw(v.radar, viewer.pos.x, viewer.pos.z, viewer.yaw, dots, bombMark, sim.time);
    }
  }
}
