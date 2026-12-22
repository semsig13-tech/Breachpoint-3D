/**
 * Authoritative game rules: movement, weapons, bots, bomb, rounds and scoring.
 * Has no rendering or audio. Everything the player should see or hear is emitted
 * as an FxEvent, which the local presentation plays and the LAN host forwards.
 */
import * as THREE from "three";
import type { MessageKey, Msg } from "@/i18n";
import { Actor, directionFrom, emptyCommand, RADIUS, type ActorHost, type Command, type WeaponState } from "./actor";
import type { SoundName } from "./audio";
import { Ballistics, type BallisticsHost, type Bullet, type HitZone } from "./ballistics";
import { BotBrain, planRound, type BombInfo, type BotContext, type Sighting } from "./bots";
import { buildColliders, CollisionWorld, type Collider, type Surface } from "./collision";
import { NADE_KINDS, startingNades } from "./nades";
import { BOMB_TIME, cleanTime, ROUND_TIME } from "./timers";
import { dealLoadouts, skillForLevel } from "./difficulty";
import { getMap, siteAt, type MapDef, type MapId } from "./map";
import { angleDiff, clamp, dist2D, pick, rand, shuffle, yawTo } from "./math";
import { NavGrid } from "./nav";
import type { Banner, BotArsenal, GameMode, KillFeedEntry, KillSource, Loadout, NadeKind, Phase, SiteId, Team, WeaponId } from "./types";
import { WEAPONS, type WeaponDef } from "./weapons";

const FREEZE_TIME = 4;
const INTRO_TIME = 5.2;
export const PLANT_TIME = 3.2;
export const DEFUSE_TIME = 6;
const ROUND_END_TIME = 4.5;

const NAMES: Record<Team, string[]> = {
  attackers: ["Viper", "Rook", "Hex", "Jackal", "Reaper", "Dune", "Cobra", "Nomad", "Saber", "Flint", "Mako", "Ash", "Vandal"],
  defenders: ["Atlas", "Bishop", "Echo", "Frost", "Hawk", "Iron", "Kilo", "Lima", "Nova", "Orion", "Pike", "Quill", "Ward"],
};

type V3 = [number, number, number];

/** smoke clouds block sight for 16 s, incendiary fires burn for 7 s */
export interface Zone {
  kind: "smoke" | "fire";
  x: number;
  y: number;
  z: number;
  t: number;
  owner: Actor | null;
}

function segmentNearPoint(ax: number, ay: number, az: number, bx: number, by: number, bz: number, px: number, py: number, pz: number, r: number) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const len2 = dx * dx + dy * dy + dz * dz || 1e-9;
  const t = clamp(((px - ax) * dx + (py - ay) * dy + (pz - az) * dz) / len2, 0, 1);
  const qx = ax + dx * t - px, qy = ay + dy * t - py, qz = az + dz * t - pz;
  return qx * qx + qy * qy + qz * qz < r * r;
}

export type FxEvent =
  | { e: "sound"; n: SoundName; p: V3; v: number; o?: number }
  | { e: "muzzle"; a: number }
  | { e: "tracer"; o: number; f: V3; t: V3; first: boolean }
  | { e: "impact"; o: number; p: V3; n: V3; s: Surface }
  | { e: "blood"; p: V3; d: V3; head: boolean }
  | { e: "explosion"; p: V3; s: number }
  | { e: "nade"; k: Exclude<NadeKind, "frag">; p: V3 }
  | { e: "kill"; entry: KillFeedEntry }
  | { e: "popup"; a: number; msg: Msg; pts: number }
  | { e: "hit"; a: number; head: boolean; kill: boolean }
  | { e: "hurt"; a: number; x: number; z: number; dmg: number }
  | { e: "land"; a: number; v: number }
  | { e: "say"; msg: Msg }
  | { e: "jingle"; w: Team }
  | { e: "go" };

export interface DroppedWeapon {
  id: number;
  weapon: WeaponId;
  ammo: number;
  reserve: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  age: number;
}

export interface SimOptions {
  mapId: MapId;
  mode: GameMode;
  level: number;
  roundsToWin: number;
  roundTime: number;
  bombTime: number;
  arsenal: BotArsenal;
  /** PvE: bots on this team stop improving after level 5 */
  friendlyTeam: Team | null;
}

const v3 = (v: { x: number; y: number; z: number }): V3 => [v.x, v.y, v.z];
const tmp = new THREE.Vector3();

export class Simulation implements ActorHost, BallisticsHost {
  colliders: Collider[] = buildColliders(getMap(undefined));
  collision = new CollisionWorld(this.colliders);
  nav = new NavGrid(this.colliders);
  map: MapDef = getMap(undefined);
  readonly ballistics = new Ballistics();
  actors: Actor[] = [];
  readonly brains = new Map<number, BotBrain>();
  private commands = new Map<number, Command>();
  events: FxEvent[] = [];
  drops: DroppedWeapon[] = [];
  zones: Zone[] = [];

  mode: GameMode = "demo";
  level = 1;
  roundsToWin = 3;
  roundTime = ROUND_TIME.def;
  bombTime = BOMB_TIME.def;
  arsenal: BotArsenal = "mixed";
  private friendlyTeam: Team | null = null;

  phase: Phase = "freeze";
  phaseTime = 0;
  liveFor = 0;
  time = 0;
  round = 0;
  scores: Record<Team, number> = { attackers: 0, defenders: 0 };
  bomb: BombInfo = { state: "none", pos: new THREE.Vector3(), carrier: null, timer: 0, site: null, defuser: null };
  private bombBeep = 0;
  banner: Banner | null = null;
  private bannerTime = 0;
  intel: Record<Team, Map<number, Sighting>> = { attackers: new Map(), defenders: new Map() };
  private spotTimer = 0;
  private uid = 1;

  /** commands for human controlled actors (local or remote) */
  commandFor: (a: Actor) => Command | null = () => null;
  /** what a human starts each round with */
  loadoutFor: (a: Actor) => Loadout = () => ({ primary: null, secondary: "p9" });
  rewindFor: (a: Actor) => number = () => 0;
  onRoundStart: (levelStart: boolean) => void = () => {};
  onMatchEnd: (winner: Team) => void = () => {};

  // ───────────────────────────── roster ─────────────────────────────

  reset(o: SimOptions) {
    this.map = getMap(o.mapId);
    this.colliders = buildColliders(this.map);
    this.collision = new CollisionWorld(this.colliders);
    this.nav = new NavGrid(this.colliders);
    this.actors = [];
    this.brains.clear();
    this.commands.clear();
    this.ballistics.clear();
    this.events = [];
    this.drops = [];
    this.zones = [];
    this.intel.attackers.clear();
    this.intel.defenders.clear();
    this.mode = o.mode;
    this.level = o.level;
    this.roundsToWin = o.roundsToWin;
    this.roundTime = cleanTime(o.roundTime, ROUND_TIME);
    this.bombTime = cleanTime(o.bombTime, BOMB_TIME);
    this.arsenal = o.arsenal;
    this.friendlyTeam = o.friendlyTeam;
    this.scores = { attackers: 0, defenders: 0 };
    this.round = 0;
    this.phase = "freeze";
    this.phaseTime = 0;
    this.banner = null;
    this.bomb = { state: "none", pos: new THREE.Vector3(), carrier: null, timer: 0, site: null, defuser: null };
  }

  private botName(team: Team) {
    const used = new Set(this.actors.map((a) => a.name));
    return pick(NAMES[team].filter((n) => !used.has(n))) ?? `Bot ${this.uid}`;
  }

  addHuman(name: string, team: Team, playerIndex: number, peer: number | null = null) {
    const a = new Actor(this.uid++, name, team, true, playerIndex);
    a.peer = peer;
    this.actors.push(a);
    return a;
  }

  addBot(team: Team) {
    const a = new Actor(this.uid++, this.botName(team), team, false, -1);
    this.actors.push(a);
    const brain = new BotBrain(a, skillForLevel(this.level));
    this.brains.set(a.id, brain);
    this.applySkill(brain);
    return a;
  }

  /** Mirror of an actor that lives on the LAN host. */
  addReplica(id: number, name: string, team: Team, human: boolean, peer: number | null) {
    const a = new Actor(id, name, team, human, -1);
    a.peer = peer;
    this.actors.push(a);
    return a;
  }

  removeActor(id: number) {
    this.actors = this.actors.filter((a) => a.id !== id);
    this.brains.delete(id);
    this.commands.delete(id);
  }

  /** A network player left: a bot keeps playing their character. */
  takeOver(a: Actor) {
    a.isHuman = false;
    a.peer = null;
    a.name = this.botName(a.team);
    a.resetWeaponState();
    const brain = new BotBrain(a, skillForLevel(this.level));
    this.brains.set(a.id, brain);
    this.applySkill(brain);
    planRound([brain], this.map);
  }

  private botLevel(team: Team) {
    // teammates keep pace at first, then plateau so later levels really are harder
    return team === this.friendlyTeam ? Math.min(this.level, 5) : this.level;
  }

  private applySkill(brain: BotBrain) {
    const a = brain.actor;
    brain.skill = skillForLevel(this.botLevel(a.team));
    a.recoilScale = brain.skill.recoilScale;
    a.damageScale = brain.skill.damageScale;
    a.speedScale = brain.skill.moveScale;
  }

  setLevel(level: number) {
    this.level = level;
    for (const b of this.brains.values()) this.applySkill(b);
  }

  // ───────────────────────────── rounds ─────────────────────────────

  startMatch() {
    this.scores = { attackers: 0, defenders: 0 };
    this.round = 0;
    this.startRound(true);
  }

  startRound(levelStart: boolean) {
    this.round++;
    const demo = this.mode === "demo";
    this.ballistics.clear();
    this.drops = [];
    this.zones = [];
    this.intel.attackers.clear();
    this.intel.defenders.clear();

    const index: Record<Team, number> = { attackers: 0, defenders: 0 };
    for (const a of this.actors) {
      const n = index[a.team]++;
      const sp = this.map.spawns[a.team][n % this.map.spawns[a.team].length];
      a.spawn(sp.x, sp.z, a.team === "attackers" ? 0 : Math.PI);
      if (a.isHuman) {
        const lo = this.loadoutFor(a);
        a.equip(lo);
        a.armor = 100;
        a.grenades = startingNades(lo, "frag");
        for (const k of NADE_KINDS.slice(1) as Exclude<NadeKind, "frag">[]) a.specials[k] = startingNades(lo, k);
        a.activeNade = "frag";
      }
    }
    for (const team of ["attackers", "defenders"] as Team[]) {
      const bots = shuffle(this.actors.filter((a) => a.team === team && !a.isHuman));
      const loadouts = dealLoadouts(this.botLevel(team), bots.length, this.arsenal);
      bots.forEach((a, i) => {
        const skill = this.brains.get(a.id)!.skill;
        a.equip(loadouts[i]);
        a.armor = skill.armor;
        a.grenades = Math.random() < skill.grenade ? 1 : 0;
      });
    }

    const attackers = this.actors.filter((a) => a.team === "attackers");
    const humans = attackers.filter((a) => a.isHuman);
    const carrier = attackers.length ? (humans.length && Math.random() < 0.7 ? pick(humans) : pick(attackers)) : null;
    this.bomb = {
      state: carrier ? "carried" : "none", pos: carrier ? carrier.pos.clone() : new THREE.Vector3(), carrier,
      timer: this.bombTime, site: null, defuser: null,
    };
    if (carrier) carrier.hasBomb = true;

    planRound([...this.brains.values()], this.map);
    this.phase = "freeze";
    this.phaseTime = demo ? 1.2 : levelStart ? INTRO_TIME : FREEZE_TIME;
    this.liveFor = 0;
    this.banner = {
      title: levelStart && this.mode !== "lan" ? { key: "ban.level", params: { level: this.level } } : { key: "ban.round", params: { n: this.round } },
      sub: levelStart ? { key: "ban.firstTo", params: { n: this.roundsToWin } } : { key: "ban.getReady" },
      team: null,
    };
    this.bannerTime = this.phaseTime;
    if (carrier?.isHuman) this.notify(carrier, { key: "pop.haveBomb" });
    this.onRoundStart(levelStart);
  }

  private goLive() {
    this.phase = "live";
    this.phaseTime = this.roundTime;
    this.liveFor = 0;
    this.banner = null;
    this.events.push({ e: "go" });
    this.events.push({ e: "say", msg: { key: pick<MessageKey>(["say.go1", "say.go2", "say.go3"]) } });
  }

  private endRound(winner: Team, reason: MessageKey) {
    if (this.phase === "roundEnd" || this.phase === "matchEnd") return;
    this.phase = "roundEnd";
    this.phaseTime = ROUND_END_TIME;
    this.scores[winner]++;
    for (const a of this.actors) a.plantProgress = a.defuseProgress = 0;
    this.bomb.defuser = null;
    this.banner = { title: { key: winner === "attackers" ? "ban.atkWin" : "ban.defWin" }, sub: { key: reason }, team: winner };
    this.bannerTime = ROUND_END_TIME;
    for (const a of this.actors) if (a.isHuman && a.team === winner) this.addScore(a, 200, { key: "pop.roundWon" });
    this.events.push({ e: "jingle", w: winner });
    const say: MessageKey = reason === "reason.defused" ? "say.defused" : winner === "attackers" ? "say.atkWin" : "say.defWin";
    this.events.push({ e: "say", msg: { key: say } });
  }

  private afterRound() {
    if (this.mode === "demo") {
      if (this.scores.attackers + this.scores.defenders >= 8) this.scores = { attackers: 0, defenders: 0 };
      this.startRound(false);
      return;
    }
    const need = this.roundsToWin;
    const winner: Team | null = this.scores.attackers >= need ? "attackers" : this.scores.defenders >= need ? "defenders" : null;
    if (!winner) this.startRound(false);
    else {
      this.phase = "matchEnd";
      this.banner = null;
      this.onMatchEnd(winner);
    }
  }

  step(dt: number) {
    this.time += dt;
    this.phaseTime -= dt;
    if (this.phase === "freeze" && this.phaseTime <= 0) this.goLive();
    else if (this.phase === "live") {
      this.liveFor += dt;
      if (this.phaseTime <= 0) this.endRound("defenders", "reason.time");
    } else if (this.phase === "planted") this.liveFor += dt;
    else if (this.phase === "roundEnd" && this.phaseTime <= 0) this.afterRound();

    if (this.banner) {
      this.bannerTime -= dt;
      if (this.bannerTime <= 0) this.banner = null;
    }
    if (this.phase === "matchEnd") return;

    const frozen = this.phase === "freeze";
    const ctx: BotContext = {
      map: this.map, time: this.time, phase: this.phase, liveFor: this.liveFor, actors: this.actors, collision: this.collision,
      nav: this.nav, bomb: this.bomb, intel: this.intel, spot: this.spot, sees: this.sees,
    };
    for (const a of this.actors) {
      let cmd: Command;
      if (a.isHuman) cmd = this.commandFor(a) ?? emptyCommand(a.yaw, a.pitch);
      else cmd = this.brains.get(a.id)!.update(dt, ctx);
      if (a.alive && (a.plantProgress > 0 || a.defuseProgress > 0))
        cmd = { ...cmd, moveF: 0, moveR: 0, fire: false, firePressed: false, jumpPressed: false, grenadePressed: false };
      this.commands.set(a.id, cmd);
      a.update(cmd, dt, this, frozen);
      a.record(this.time);
    }
    this.separate();
    this.ballistics.update(dt, this);
    this.updateZones(dt);
    this.updateBomb(dt);
    if (this.phase !== "freeze") this.handlePickups();
    for (const d of this.drops) d.age += dt;

    this.spotTimer -= dt;
    if (this.spotTimer <= 0) {
      this.spotTimer = 0.16;
      this.humanSpotting();
    }
  }

  private spot = (team: Team, enemy: Actor) => {
    this.intel[team].set(enemy.id, { x: enemy.pos.x, z: enemy.pos.z, time: this.time, carrier: enemy.hasBomb });
  };

  private humanSpotting() {
    for (const a of this.actors) {
      if (!a.alive || !a.isHuman) continue;
      a.eyePos(tmp);
      for (const e of this.actors) {
        if (!e.alive || e.team === a.team) continue;
        if (Math.abs(angleDiff(yawTo(e.pos.x - a.pos.x, e.pos.z - a.pos.z), a.yaw)) > 0.95) continue;
        if (this.sees(tmp.x, tmp.y, tmp.z, e.pos.x, e.pos.y + e.eyeHeight - 0.2, e.pos.z)) this.spot(a.team, e);
      }
    }
  }

  private separate() {
    const list = this.actors;
    const min = RADIUS * 2;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (!b.alive || Math.abs(a.pos.y - b.pos.y) > 1.4) continue;
        let dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        const d = Math.hypot(dx, dz);
        if (d >= min) continue;
        if (d < 1e-3) {
          dx = 1;
          dz = 0;
        } else {
          dx /= d;
          dz /= d;
        }
        const push = (min - d) / 2;
        this.nudge(a, -dx * push, -dz * push);
        this.nudge(b, dx * push, dz * push);
      }
    }
  }

  private nudge(a: Actor, dx: number, dz: number) {
    if (!this.collision.blocked(a.pos.x + dx, a.pos.y + 0.55, a.pos.z + dz, RADIUS, a.height - 0.55)) {
      a.pos.x += dx;
      a.pos.z += dz;
    }
  }

  // ───────────────────────────── weapons on the ground ─────────────────────────────

  dropNear(a: Actor): DroppedWeapon | null {
    let best: DroppedWeapon | null = null;
    let bd = 1.35;
    for (const d of this.drops) {
      const dd = dist2D(a.pos.x, a.pos.z, d.x, d.z);
      if (dd < bd && Math.abs(a.pos.y - d.y) < 1.5) {
        best = d;
        bd = dd;
      }
    }
    return best;
  }

  private handlePickups() {
    for (const a of this.actors) {
      if (!a.alive || !this.drops.length) continue;
      const drop = this.dropNear(a);
      if (!drop) continue;
      const def = WEAPONS[drop.weapon];
      const auto = def.slot === "primary" && !a.weapons.primary && drop.age > 0.8;
      const asked = this.commands.get(a.id)?.pickupPressed && a.plantProgress === 0 && a.defuseProgress === 0;
      if (!auto && !asked) continue;
      this.drops = this.drops.filter((d) => d !== drop);
      const old = a.give(drop.weapon, drop.ammo, drop.reserve);
      if (old) this.dropWeapon(a, old);
      this.sound("pickup", a.pos, 0.7, a);
      this.notify(a, { key: "pop.pickedUp", params: { weapon: def.name } });
    }
  }

  private dropWeapon(a: Actor, ws: WeaponState) {
    const fwd = directionFrom(a.yaw, 0);
    let x = a.pos.x + fwd.x * 0.8, z = a.pos.z + fwd.z * 0.8;
    if (this.collision.blocked(x, a.pos.y + 0.1, z, 0.15, 0.5)) {
      x = a.pos.x;
      z = a.pos.z;
    }
    const floor = this.collision.raycast(x, a.pos.y + 0.6, z, 0, -1, 0, 12);
    this.drops.push({
      id: this.uid++, weapon: ws.def.id, ammo: ws.ammo, reserve: ws.reserve, x, y: floor ? floor.y : 0, z, yaw: rand(0, Math.PI * 2), age: 0,
    });
    if (this.drops.length > 30) this.drops.shift();
  }

  /** Loadout menu: swap weapons at any moment, including mid-fight. */
  buy(a: Actor, id: WeaponId) {
    const def = WEAPONS[id];
    if (def.slot === "knife" || !a.alive || this.phase === "matchEnd") return;
    if (a.weapons[def.slot]?.def.id === id) {
      a.selectSlot(def.slot, this);
      return;
    }
    a.give(id);
    this.notify(a, { key: "pop.equipped", params: { weapon: def.name } });
  }

  // ───────────────────────────── bomb ─────────────────────────────

  private updateBomb(dt: number) {
    const b = this.bomb;
    if (this.phase !== "live" && this.phase !== "planted") return;
    if (b.state === "carried" && b.carrier) {
      const c = b.carrier;
      b.pos.copy(c.pos);
      const site = siteAt(this.map, c.pos.x, c.pos.z);
      if (c.alive && this.phase === "live" && site && c.onGround && c.pos.y < 1.3 && this.commands.get(c.id)?.use) {
        if (c.plantProgress === 0) this.sound("plant", c.pos, 0.7);
        c.plantProgress += dt;
        if (c.plantProgress >= PLANT_TIME) this.plant(c, site);
      } else c.plantProgress = 0;
    } else if (b.state === "dropped") {
      for (const a of this.actors) {
        if (a.alive && a.team === "attackers" && dist2D(a.pos.x, a.pos.z, b.pos.x, b.pos.z) < 1.15 && Math.abs(a.pos.y - b.pos.y) < 1.6) {
          b.state = "carried";
          b.carrier = a;
          a.hasBomb = true;
          this.notify(a, { key: "pop.recovered" });
          this.sound("pickup", a.pos, 0.8, a);
          break;
        }
      }
    } else if (b.state === "planted") {
      b.timer -= dt;
      this.bombBeep -= dt;
      if (this.bombBeep <= 0) {
        this.sound("beep", b.pos, 1.3);
        this.bombBeep = clamp(b.timer / 32, 0.13, 1.1);
      }
      if (b.timer <= 0) {
        this.explodeBomb();
        return;
      }
      const canDefuse = (a: Actor) =>
        a.alive && a.team === "defenders" && a.onGround && !!this.commands.get(a.id)?.use &&
        dist2D(a.pos.x, a.pos.z, b.pos.x, b.pos.z) < 1.7 && Math.abs(a.pos.y - b.pos.y) < 1.2;
      if (b.defuser && !canDefuse(b.defuser)) {
        b.defuser.defuseProgress = 0;
        b.defuser = null;
      }
      if (!b.defuser) b.defuser = this.actors.find(canDefuse) ?? null;
      const d = b.defuser;
      if (d) {
        if (d.defuseProgress === 0) this.sound("defuse", d.pos, 1);
        d.defuseProgress += dt;
        if (d.defuseProgress >= DEFUSE_TIME) this.defuse(d);
      }
    }
  }

  private plant(c: Actor, site: SiteId) {
    const b = this.bomb;
    b.state = "planted";
    b.pos.copy(c.pos);
    b.site = site;
    b.timer = this.bombTime;
    b.carrier = null;
    c.hasBomb = false;
    c.plantProgress = 0;
    this.phase = "planted";
    this.bombBeep = 0.8;
    this.banner = { title: { key: "ban.planted" }, sub: { key: "ban.plantedSub", params: { site, s: this.bombTime } }, team: "attackers" };
    this.bannerTime = 3;
    if (c.isHuman) this.addScore(c, 150, { key: "pop.planted" });
    this.sound("plant", c.pos, 0.9);
    this.events.push({ e: "say", msg: { key: "say.planted" } });
  }

  private defuse(d: Actor) {
    this.bomb.state = "defused";
    d.defuseProgress = 0;
    this.bomb.defuser = null;
    if (d.isHuman) this.addScore(d, 250, { key: "pop.defused" });
    this.endRound("defenders", "reason.defused");
  }

  private explodeBomb() {
    const b = this.bomb;
    b.state = "exploded";
    this.endRound("attackers", "reason.destroyed");
    const p = b.pos.clone();
    p.y += 0.5;
    this.events.push({ e: "explosion", p: v3(p), s: 2.6 });
    this.sound("explosion", p, 2);
    for (const a of this.actors) {
      const d = a.pos.distanceTo(b.pos);
      if (a.alive && d < 18) {
        a.deathDir = 1;
        this.applyDamage(a, null, d < 9 ? 220 : 220 * (1 - (d - 9) / 9), 1, "body", "c4", false, p);
      }
    }
  }

  // ───────────────────────────── ActorHost ─────────────────────────────

  fireBullet(actor: Actor, origin: THREE.Vector3, dir: THREE.Vector3, weapon: WeaponDef) {
    this.events.push({ e: "muzzle", a: actor.id });
    this.ballistics.spawn(actor, origin, dir, weapon, this.rewindFor(actor));
  }

  melee(actor: Actor) {
    this.sound("knife", actor.pos, 0.9, actor);
    const eye = actor.eyePos();
    let victim: Actor | null = null;
    let best = 2.1;
    for (const e of this.actors) {
      if (!e.alive || e.team === actor.team) continue;
      const dx = e.pos.x - actor.pos.x, dz = e.pos.z - actor.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < best && Math.abs(e.pos.y - actor.pos.y) < 1.4 && Math.abs(angleDiff(yawTo(dx, dz), actor.yaw)) < 0.9 &&
        this.collision.visible(eye.x, eye.y, eye.z, e.pos.x, e.pos.y + 1, e.pos.z)) {
        best = d;
        victim = e;
      }
    }
    if (victim) {
      const dx = victim.pos.x - actor.pos.x, dz = victim.pos.z - actor.pos.z;
      const d = Math.max(0.01, Math.hypot(dx, dz));
      const facingDot = (-Math.sin(victim.yaw) * dx - Math.cos(victim.yaw) * dz) / d;
      victim.deathDir = facingDot < 0 ? 1 : -1;
      this.events.push({ e: "blood", p: [victim.pos.x, victim.pos.y + 1.2, victim.pos.z], d: [dx / d, 0.2, dz / d], head: false });
      this.applyDamage(victim, actor, facingDot > 0.45 ? 180 : WEAPONS.knife.damage, WEAPONS.knife.armorPen, "body", "knife", false, actor.pos);
    } else {
      const dir = directionFrom(actor.yaw, actor.pitch);
      const hit = this.collision.raycast(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, 1.7);
      if (hit) this.events.push({ e: "impact", o: -1, p: [hit.x, hit.y, hit.z], n: [hit.nx, hit.ny, hit.nz], s: hit.collider?.surface ?? "sand" });
    }
  }

  throwGrenade(actor: Actor, kind: NadeKind) {
    const dir = directionFrom(actor.yaw, actor.pitch);
    const eye = actor.eyePos();
    const origin = eye.clone().addScaledVector(dir, 0.4);
    if (this.collision.raycast(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, 0.55)) origin.copy(eye);
    const vel = dir.clone().multiplyScalar(15);
    vel.x += actor.vel.x * 0.6;
    vel.z += actor.vel.z * 0.6;
    vel.y += 2;
    this.ballistics.throwGrenade(actor, origin, vel, kind);
    this.sound("switch", actor.pos, 0.9, actor);
  }

  sound(name: SoundName, pos: THREE.Vector3, volume = 1, actor?: Actor) {
    if (this.mode === "demo") return;
    this.events.push({ e: "sound", n: name, p: v3(pos), v: volume, o: actor?.id });
  }

  noise(actor: Actor, radius: number) {
    for (const b of this.brains.values()) {
      const o = b.actor;
      if (!o.alive || o.team === actor.team) continue;
      if (dist2D(o.pos.x, o.pos.z, actor.pos.x, actor.pos.z) < Math.min(radius, b.skill.hearing)) b.onNoise(actor.pos.x, actor.pos.z, this.time);
    }
  }

  landed(actor: Actor, speed: number) {
    this.sound("land", actor.pos, clamp(speed / 10, 0.25, 1), actor);
    this.noise(actor, 14);
    if (actor.isHuman) this.events.push({ e: "land", a: actor.id, v: speed });
    if (speed > 11) this.applyDamage(actor, null, (speed - 11) * 14, 1, "legs", "fall", false, actor.pos);
  }

  // ───────────────────────────── BallisticsHost ─────────────────────────────

  hitPose(a: Actor, rewind: number) {
    return rewind > 0 ? a.poseAt(this.time - rewind) : { x: a.pos.x, y: a.pos.y, z: a.pos.z, crouch: a.crouchAmount };
  }

  hitActor(victim: Actor, bullet: Bullet, damage: number, zone: HitZone, point: THREE.Vector3, dir: THREE.Vector3) {
    const facing = -Math.sin(victim.yaw) * dir.x - Math.cos(victim.yaw) * dir.z;
    victim.deathDir = facing < 0 ? 1 : -1;
    this.events.push({ e: "blood", p: v3(point), d: v3(dir), head: zone === "head" });
    this.applyDamage(victim, bullet.owner, damage, bullet.weapon.armorPen, zone, bullet.weapon.id, bullet.wallbang, bullet.owner.pos);
  }

  bulletImpact(owner: Actor, x: number, y: number, z: number, nx: number, ny: number, nz: number, surface: Surface) {
    this.events.push({ e: "impact", o: owner.id, p: [x, y, z], n: [nx, ny, nz], s: surface });
  }

  bulletTracer(owner: Actor, from: THREE.Vector3, to: THREE.Vector3, first: boolean) {
    this.events.push({ e: "tracer", o: owner.id, f: v3(from), t: v3(to), first });
  }

  explodeGrenade(pos: THREE.Vector3, owner: Actor, kind: NadeKind = "frag") {
    if (kind === "flash") return this.flashBang(pos);
    if (kind === "smoke" || kind === "fire") {
      this.events.push({ e: "nade", k: kind, p: v3(pos) });
      this.zones.push({ kind: kind === "smoke" ? "smoke" : "fire", x: pos.x, y: pos.y + 0.2, z: pos.z, t: kind === "smoke" ? 16 : 7, owner });
      this.sound(kind === "smoke" ? "bounce" : "explosion", pos, kind === "smoke" ? 0.9 : 0.4);
      return;
    }
    this.events.push({ e: "explosion", p: v3(pos), s: 1 });
    this.sound("explosion", pos, 1.3);
    for (const a of this.actors) {
      if (!a.alive || (a.team === owner.team && a !== owner)) continue;
      const d = Math.hypot(a.pos.x - pos.x, a.pos.y + 0.9 - pos.y, a.pos.z - pos.z);
      if (d > 8.5) continue;
      const exposed =
        this.collision.visible(pos.x, pos.y + 0.25, pos.z, a.pos.x, a.pos.y + 1, a.pos.z) ||
        this.collision.visible(pos.x, pos.y + 0.25, pos.z, a.pos.x, a.pos.y + a.eyeHeight, a.pos.z);
      const dmg = 105 * Math.pow(1 - d / 8.5, 1.05) * (exposed ? 1 : 0.12);
      if (dmg < 1) continue;
      a.deathDir = 1;
      this.applyDamage(a, owner, dmg, 0.6, "body", "grenade", false, pos);
    }
  }

  bounceSound(pos: THREE.Vector3) {
    this.sound("bounce", pos, 0.8);
  }

  /** blinds everyone who can see the blast; sight behind a wall is weaker */
  private flashBang(pos: THREE.Vector3) {
    this.events.push({ e: "nade", k: "flash", p: v3(pos) });
    this.sound("explosion", pos, 0.45);
    for (const a of this.actors) {
      if (!a.alive) continue;
      const eye = a.eyePos();
      const d = Math.hypot(eye.x - pos.x, eye.y - pos.y, eye.z - pos.z);
      if (d > 16) continue;
      const los = this.collision.visible(pos.x, pos.y + 0.2, pos.z, eye.x, eye.y, eye.z);
      a.blind = Math.max(a.blind, (1 - d / 16) * (los ? 3.2 : 0.8));
    }
  }

  /** burning ground hurts enemies standing in it */
  private updateZones(dt: number) {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      this.zones[i].t -= dt;
      if (this.zones[i].t <= 0) this.zones.splice(i, 1);
    }
    for (const z of this.zones) {
      if (z.kind !== "fire") continue;
      for (const a of this.actors) {
        if (!a.alive || Math.hypot(a.pos.x - z.x, a.pos.z - z.z) > 2.6 || Math.abs(a.pos.y - z.y) > 1.6) continue;
        a.burn += dt * 16;
        if (a.burn >= 1) {
          const dmg = Math.floor(a.burn);
          a.burn -= dmg;
          this.applyDamage(a, z.owner, dmg, 1, "body", "fire", false, new THREE.Vector3(z.x, z.y, z.z));
        }
      }
    }
  }

  /** line of sight: walls block it, and so do smoke clouds */
  sees = (ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean => {
    if (!this.collision.visible(ax, ay, az, bx, by, bz)) return false;
    for (const z of this.zones) {
      if (z.kind === "smoke" && segmentNearPoint(ax, ay, az, bx, by, bz, z.x, z.y, z.z, 2.8)) return false;
    }
    return true;
  };

  // ───────────────────────────── damage & score ─────────────────────────────

  applyDamage(
    victim: Actor, attacker: Actor | null, amount: number, armorPen: number, zone: HitZone, weapon: KillSource, wallbang: boolean,
    source: THREE.Vector3,
  ) {
    if (!victim.alive || this.phase === "freeze" || this.phase === "matchEnd") return;
    const enemy = attacker !== null && attacker !== victim;
    if (enemy && attacker.team === victim.team) return;
    let dmg = amount * (enemy ? attacker.damageScale : 1);
    if (zone === "head") dmg *= 4;
    else if (zone === "legs") dmg *= 0.75;
    if (victim.armor > 0 && zone !== "legs" && armorPen < 1) {
      const through = dmg * armorPen;
      victim.armor = Math.max(0, victim.armor - Math.ceil((dmg - through) * 0.5));
      dmg = through;
    }
    const dealt = Math.max(1, Math.round(dmg));
    if (enemy) victim.damagedBy.set(attacker.id, (victim.damagedBy.get(attacker.id) ?? 0) + Math.min(dealt, victim.health));
    victim.health -= dealt;
    victim.tagged = 0.3;

    if (enemy && attacker.isHuman) {
      attacker.shotsHit++;
      this.events.push({ e: "hit", a: attacker.id, head: zone === "head", kill: false });
    }
    if (victim.isHuman) {
      this.events.push({ e: "hurt", a: victim.id, x: source.x, z: source.z, dmg: dealt });
      victim.punchPitch += Math.min(0.05, dealt * 0.0008);
    } else this.brains.get(victim.id)?.onDamaged(attacker ?? victim, this.time);

    if (victim.health <= 0) this.kill(victim, attacker, weapon, zone === "head", wallbang);
  }

  private kill(victim: Actor, attacker: Actor | null, weapon: KillSource, headshot: boolean, wallbang: boolean) {
    victim.alive = false;
    victim.health = 0;
    victim.deaths++;
    victim.deathTime = this.time;
    victim.killer = attacker;
    victim.zoom = 0;
    victim.plantProgress = 0;
    victim.defuseProgress = 0;
    if (this.bomb.defuser === victim) this.bomb.defuser = null;
    victim.vel.set(0, Math.min(0, victim.vel.y), 0);

    // assist: the other enemy who did the most damage (at least 40)
    let assist: Actor | null = null;
    let most = 39;
    for (const [id, dmg] of victim.damagedBy) {
      const a = this.actors.find((x) => x.id === id);
      if (a && a !== attacker && a.team !== victim.team && dmg > most) {
        assist = a;
        most = dmg;
      }
    }
    if (assist) {
      assist.assists++;
      this.addScore(assist, 50, { key: "pop.assist", params: { name: victim.name } });
    }

    const credited = attacker && attacker !== victim && attacker.team !== victim.team ? attacker : null;
    if (credited) {
      credited.kills++;
      credited.roundKills++;
      if (headshot) credited.headshots++;
      if (credited.isHuman) {
        this.events.push({ e: "hit", a: credited.id, head: headshot, kill: true });
        this.addScore(credited, 100, { key: "pop.eliminated", params: { name: victim.name } });
        if (headshot) this.addScore(credited, 50, { key: "pop.headshot" });
        if (wallbang) this.addScore(credited, 25, { key: "pop.wallbang" });
        const n = credited.roundKills;
        const enemies = this.actors.filter((a) => a.team === victim.team).length;
        if (n >= 3 && n === enemies) {
          this.addScore(credited, 300, { key: "pop.ace" });
          this.events.push({ e: "say", msg: { key: "say.ace" } });
        } else if (n >= 2) {
          this.addScore(credited, 25 * (n - 1), { key: n === 2 ? "pop.double" : n === 3 ? "pop.triple" : "pop.rampage" });
        }
      }
    }

    if (this.bomb.carrier === victim && this.bomb.state === "carried") {
      this.bomb.state = "dropped";
      this.bomb.carrier = null;
      this.bomb.pos.copy(victim.pos);
      victim.hasBomb = false;
      for (const a of this.actors) if (a.team === "attackers") this.notify(a, { key: "pop.dropped" });
    }

    // drop the best gun so others can pick it up
    const best = victim.weapons.primary ?? (victim.weapons.secondary?.def.id !== "p9" ? victim.weapons.secondary : null);
    if (best) {
      this.dropWeapon(victim, best);
      victim.weapons[best.def.slot] = null;
    }

    this.events.push({
      e: "kill",
      entry: {
        id: this.uid++,
        killer: credited?.name ?? null,
        killerTeam: credited?.team ?? null,
        assist: assist?.name ?? null,
        victim: victim.name,
        victimTeam: victim.team,
        weapon,
        headshot,
        wallbang,
        age: 0,
      },
    });
    this.checkElimination();
  }

  private checkElimination() {
    if (this.phase !== "live" && this.phase !== "planted") return;
    const has = (t: Team) => this.actors.some((a) => a.team === t);
    const alive = (t: Team) => this.actors.some((a) => a.team === t && a.alive);
    if (has("defenders") && !alive("defenders")) this.endRound("attackers", "reason.defElim");
    else if (has("attackers") && !alive("attackers") && this.bomb.state !== "planted") this.endRound("defenders", "reason.atkElim");
  }

  private addScore(a: Actor, points: number, msg: Msg) {
    a.score += points;
    this.notify(a, msg, points);
  }

  private notify(a: Actor, msg: Msg, pts = 0) {
    if (a.isHuman) this.events.push({ e: "popup", a: a.id, msg, pts });
  }
}
