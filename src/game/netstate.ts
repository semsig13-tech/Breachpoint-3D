/** Wire format for LAN play: host snapshots and client inputs. */
import type { Actor, Command } from "./actor";
import type { DroppedWeapon, FxEvent, Simulation } from "./sim";
import { NADE_KINDS } from "./nades";
import type { Banner, NadeKind, Phase, SiteId, Slot, Team, WeaponId } from "./types";
import { WEAPONS } from "./weapons";

export interface ActorState {
  i: number;
  p: [number, number, number];
  v: [number, number];
  r: [number, number];
  c: number;
  /** 1 alive, 2 on ground, 4 reloading, 8 carries bomb, 16 grenade in the hand */
  f: number;
  h: number;
  ar: number;
  s: Slot;
  w: [WeaponId | null, WeaponId | null];
  am: [number, number];
  z: number;
  /** kills, assists, deaths, score, headshots */
  st: [number, number, number, number, number];
  g: number;
  pd: [number, number];
  k: number;
  dd: number;
  dt: number;
  /** flash, smoke, incendiary counts, then the selected kind index (NADE_KINDS) */
  sp: [number, number, number, number];
  /** flash blindness */
  bl: number;
}

export interface Snapshot {
  t: number;
  ph: Phase;
  pt: number;
  r: number;
  lv: number;
  need: number;
  sc: [number, number];
  bn: Banner | null;
  bomb: { s: "none" | "carried" | "dropped" | "planted" | "defused" | "exploded"; p: [number, number, number]; t: number; site: SiteId | null; c: number; d: number };
  a: ActorState[];
  /** id, x, y, z, kind index */
  nades: [number, number, number, number, number][];
  /** smoke (1) and fire (2) zones: kind, x, y, z, seconds left */
  zones: [number, number, number, number, number][];
  drops: DroppedWeapon[];
  /** team (0 attackers), actor id, x, z, age, carrying bomb */
  intel: [number, number, number, number, number, number][];
  ev: FxEvent[];
  /** per peer: last input sequence applied and how long ago (sim seconds) */
  ack: Record<number, [number, number]>;
  ping: Record<number, number>;
}

/** held buttons */
export const HELD = { fire: 1, crouch: 2, walk: 4, use: 8 };
/** one-shot presses */
export const EDGE = { fire: 1, alt: 2, reload: 4, jump: 8, grenade: 16, pickup: 32 };

export interface InputMsg {
  s: number;
  mf: number;
  mr: number;
  y: number;
  p: number;
  b: number;
  e: number;
  /** weapon slot or grenade picked since the last message; the latest one wins */
  sw: Slot | NadeKind | null;
}

export const heldBits = (c: Command) =>
  (c.fire ? HELD.fire : 0) | (c.crouch ? HELD.crouch : 0) | (c.walk ? HELD.walk : 0) | (c.use ? HELD.use : 0);

export const edgeBits = (c: Command) =>
  (c.firePressed ? EDGE.fire : 0) | (c.altPressed ? EDGE.alt : 0) | (c.reloadPressed ? EDGE.reload : 0) | (c.jumpPressed ? EDGE.jump : 0) |
  (c.grenadePressed ? EDGE.grenade : 0) | (c.pickupPressed ? EDGE.pickup : 0);

const TEAMS: Team[] = ["attackers", "defenders"];

export function encodeSnapshot(sim: Simulation, events: FxEvent[], ack: Snapshot["ack"], ping: Snapshot["ping"]): Snapshot {
  const b = sim.bomb;
  const intel: Snapshot["intel"] = [];
  TEAMS.forEach((team, ti) => {
    for (const [id, s] of sim.intel[team]) if (sim.time - s.time < 2) intel.push([ti, id, s.x, s.z, sim.time - s.time, s.carrier ? 1 : 0]);
  });
  return {
    t: sim.time,
    ph: sim.phase,
    pt: sim.phaseTime,
    r: sim.round,
    lv: sim.level,
    need: sim.roundsToWin,
    sc: [sim.scores.attackers, sim.scores.defenders],
    bn: sim.banner,
    bomb: { s: b.state, p: [b.pos.x, b.pos.y, b.pos.z], t: b.timer, site: b.site, c: b.carrier?.id ?? -1, d: b.defuser?.id ?? -1 },
    a: sim.actors.map((a) => ({
      i: a.id,
      p: [a.pos.x, a.pos.y, a.pos.z],
      v: [a.vel.x, a.vel.z],
      r: [a.yaw, a.pitch],
      c: a.crouchAmount,
      f: (a.alive ? 1 : 0) | (a.onGround ? 2 : 0) | (a.reloadTimer > 0 ? 4 : 0) | (a.hasBomb ? 8 : 0) | (a.nadeInHand ? 16 : 0),
      h: a.health,
      ar: a.armor,
      s: a.slot,
      w: [a.weapons.primary?.def.id ?? null, a.weapons.secondary?.def.id ?? null],
      am: [a.weapon.ammo, a.weapon.reserve],
      z: a.zoom,
      st: [a.kills, a.assists, a.deaths, a.score, a.headshots],
      g: a.grenades,
      pd: [a.plantProgress, a.defuseProgress],
      k: a.killer?.id ?? -1,
      dd: a.deathDir,
      dt: a.alive ? 0 : sim.time - a.deathTime,
      sp: [a.specials.flash, a.specials.smoke, a.specials.fire, NADE_KINDS.indexOf(a.activeNade)],
      bl: a.blind,
    })),
    nades: sim.ballistics.grenades.map((g) => [g.id, g.p.x, g.p.y, g.p.z, NADE_KINDS.indexOf(g.kind)]),
    zones: sim.zones.map((z) => [z.kind === "smoke" ? 1 : 2, z.x, z.y, z.z, z.t]),
    drops: sim.drops,
    intel,
    ev: events,
    ack,
    ping,
  };
}

export const makeWeapon = (id: WeaponId | null) => (id ? { def: WEAPONS[id], ammo: WEAPONS[id].mag, reserve: WEAPONS[id].reserve } : null);

/** Copy the authoritative fields of a snapshot onto a mirrored actor. */
export function applyActorState(a: Actor, s: ActorState, time: number) {
  a.health = s.h;
  a.armor = s.ar;
  a.alive = (s.f & 1) !== 0;
  a.hasBomb = (s.f & 8) !== 0;
  [a.kills, a.assists, a.deaths, a.score, a.headshots] = s.st;
  a.grenades = s.g;
  a.specials = { flash: s.sp[0], smoke: s.sp[1], fire: s.sp[2] };
  a.activeNade = (NADE_KINDS[s.sp[3]] ?? "frag") as NadeKind;
  a.nadeInHand = (s.f & 16) !== 0;
  a.blind = s.bl;
  a.plantProgress = s.pd[0];
  a.defuseProgress = s.pd[1];
  a.deathDir = s.dd;
  a.deathTime = time - s.dt;
}

/** Weapon identity and state for actors we don't predict. */
export function applyRemoteWeapons(a: Actor, s: ActorState) {
  if ((a.weapons.primary?.def.id ?? null) !== s.w[0]) a.weapons.primary = makeWeapon(s.w[0]);
  if ((a.weapons.secondary?.def.id ?? null) !== s.w[1]) a.weapons.secondary = makeWeapon(s.w[1]);
  if (!a.weapons.knife) a.weapons.knife = makeWeapon("knife");
  a.slot = a.weapons[s.s] ? s.s : "knife";
  a.weapon.ammo = s.am[0];
  a.weapon.reserve = s.am[1];
}
