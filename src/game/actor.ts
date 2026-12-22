import * as THREE from "three";
import type { SoundName } from "./audio";
import type { CollisionWorld } from "./collision";
import { clamp, rand } from "./math";
import type { Loadout, NadeKind, Slot, Team, WeaponId } from "./types";
import { isNade, NADE_KINDS } from "./nades";
import { WEAPONS, type WeaponDef } from "./weapons";

export interface Command {
  moveF: number;
  moveR: number;
  yaw: number;
  pitch: number;
  fire: boolean;
  firePressed: boolean;
  altPressed: boolean;
  reloadPressed: boolean;
  crouch: boolean;
  walk: boolean;
  jumpPressed: boolean;
  use: boolean;
  switchTo: Slot | null;
  /** take this grenade into the hand */
  switchNade: NadeKind | null;
  /** step through weapons and grenades: -1, 0 or 1 */
  cycle: number;
  quickSwitch: boolean;
  grenadePressed: boolean;
  /** pick up / swap a weapon lying on the ground */
  pickupPressed: boolean;
}

export const emptyCommand = (yaw = 0, pitch = 0): Command => ({
  moveF: 0, moveR: 0, yaw, pitch, fire: false, firePressed: false, altPressed: false, reloadPressed: false,
  crouch: false, walk: false, jumpPressed: false, use: false, switchTo: null, switchNade: null, cycle: 0, quickSwitch: false, grenadePressed: false, pickupPressed: false,
});

export interface WeaponState {
  def: WeaponDef;
  ammo: number;
  reserve: number;
}

export interface ActorHost {
  collision: CollisionWorld;
  fireBullet(actor: Actor, origin: THREE.Vector3, dir: THREE.Vector3, weapon: WeaponDef): void;
  melee(actor: Actor): void;
  throwGrenade(actor: Actor, kind: NadeKind): void;
  sound(name: SoundName, pos: THREE.Vector3, volume?: number, actor?: Actor): void;
  noise(actor: Actor, radius: number): void;
  landed(actor: Actor, speed: number): void;
}

export const RADIUS = 0.34;
export const STAND_HEIGHT = 1.8;
export const CROUCH_HEIGHT = 1.3;
const GRAVITY = 15.5;
const JUMP_SPEED = 5.6;
const FRICTION = 5.6;
const ACCEL = 9;
const AIR_ACCEL = 2.4;
/** running speed with a grenade in the hand, and the time it takes to pull one out */
const NADE_SPEED = 5.3;
const NADE_DRAW = 0.35;

export function directionFrom(yaw: number, pitch: number, out = new THREE.Vector3()) {
  const cp = Math.cos(pitch);
  return out.set(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
}

const slotOrder: Slot[] = ["primary", "secondary", "knife"];

export class Actor {
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  punchPitch = 0;
  punchYaw = 0;
  bloom = 0;
  health = 100;
  armor = 100;
  alive = true;
  crouchAmount = 0;
  onGround = true;
  weapons: Record<Slot, WeaponState | null> = { primary: null, secondary: null, knife: null };
  slot: Slot = "secondary";
  prevSlot: Slot = "knife";
  cooldown = 0;
  reloadTimer = 0;
  drawTimer = 0;
  private semiBuffer = 0;
  zoom = 0;
  private rezoom = 0;
  grenades = 0;
  /** flash / smoke / incendiary grenades carried; frag is `grenades` */
  specials: Record<"flash" | "smoke" | "fire", number> = { flash: 0, smoke: 0, fire: 0 };
  /** the selected grenade: what the quick-throw key throws, when carried */
  activeNade: NadeKind = "frag";
  /** the selected grenade is in the hand instead of a weapon, and fire throws it */
  nadeInHand = false;
  /** fire was used for a throw: ignore it until released so the gun doesn't go off next */
  private triggerLock = false;
  /** seconds of flash blindness left */
  blind = 0;
  /** burn damage accumulated but not yet applied */
  burn = 0;
  kills = 0;
  deaths = 0;
  score = 0;
  headshots = 0;
  shotsFired = 0;
  shotsHit = 0;
  roundKills = 0;
  private sprayIndex = 0;
  private sinceShot = 10;
  private stepDist = 0;
  tagged = 0;
  deathTime = 0;
  deathDir = 1;
  plantProgress = 0;
  defuseProgress = 0;
  hasBomb = false;
  recoilScale = 1;
  damageScale = 1;
  speedScale = 1;
  killer: Actor | null = null;
  assists = 0;
  /** damage received this round, per attacker id (for assists) */
  readonly damagedBy = new Map<number, number>();
  /** ammo left in weapons put away this round, so swapping never refills */
  private ammoCache = new Map<WeaponId, { ammo: number; reserve: number }>();
  /** network player id for remote humans */
  peer: number | null = null;
  /** recent positions, used for lag compensation on the LAN host */
  private history: { t: number; x: number; y: number; z: number; crouch: number }[] = [];
  /** counters consumed by the presentation layer */
  shotCounter = 0;
  meleeCounter = 0;
  throwCounter = 0;

  constructor(
    public id: number,
    public name: string,
    public team: Team,
    public isHuman: boolean,
    public playerIndex: number,
  ) {}

  get eyeHeight() {
    return 1.64 - 0.52 * this.crouchAmount;
  }

  get height() {
    return STAND_HEIGHT - (STAND_HEIGHT - CROUCH_HEIGHT) * this.crouchAmount;
  }

  eyePos(out = new THREE.Vector3()) {
    return out.set(this.pos.x, this.pos.y + this.eyeHeight, this.pos.z);
  }

  nadeCount(kind: NadeKind): number {
    return kind === "frag" ? this.grenades : this.specials[kind];
  }

  /** the selected grenade if carried, otherwise any grenade still carried */
  nadeToThrow(): NadeKind | null {
    const order: NadeKind[] = [this.activeNade, "frag", "flash", "smoke", "fire"];
    return order.find((k) => this.nadeCount(k) > 0) ?? null;
  }

  takeNade(kind: NadeKind) {
    if (kind === "frag") this.grenades--;
    else this.specials[kind]--;
  }

  /** buy one more grenade of this kind (at most 2 carried) and select it, unless another one is in the hand */
  addNade(kind: NadeKind): boolean {
    if (this.nadeCount(kind) >= 2) return false;
    if (kind === "frag") this.grenades++;
    else this.specials[kind]++;
    if (!this.nadeInHand) this.activeNade = kind;
    return true;
  }

  /** take a carried grenade into the hand */
  holdNade(kind: NadeKind, host: ActorHost) {
    if (this.nadeCount(kind) <= 0 || (this.nadeInHand && this.activeNade === kind)) return;
    this.resetWeaponState();
    this.activeNade = kind;
    this.nadeInHand = true;
    this.drawTimer = NADE_DRAW;
    host.sound("switch", this.pos, 0.6, this);
  }

  /** the weapon to return to after a grenade: the one held before it, or a gun if that was only the knife */
  private get backSlot(): Slot {
    if (this.slot !== "knife") return this.slot;
    const loaded = (s: Slot) => s !== "knife" && !!this.weapons[s] && this.weapons[s].ammo + this.weapons[s].reserve > 0;
    return slotOrder.find(loaded) ?? this.slot;
  }

  /** turn a wheel step or "last weapon" into the exact weapon or grenade it lands on */
  resolveSwitch(cmd: Command) {
    if (cmd.quickSwitch) cmd.switchTo = this.nadeInHand ? this.backSlot : this.prevSlot;
    else if (cmd.cycle) {
      const items: (Slot | NadeKind)[] = [...slotOrder.filter((s) => this.weapons[s]), ...NADE_KINDS.filter((k) => this.nadeCount(k) > 0)];
      const i = items.indexOf(this.nadeInHand ? this.activeNade : this.slot);
      const next = items[(i + (cmd.cycle > 0 ? 1 : -1) + items.length) % items.length];
      if (isNade(next)) cmd.switchNade = next;
      else cmd.switchTo = next;
    }
    cmd.quickSwitch = false;
    cmd.cycle = 0;
  }

  /** what is visibly in the hands */
  get held(): WeaponId | NadeKind {
    return this.nadeInHand ? this.activeNade : this.weapon.def.id;
  }

  get drawTime() {
    return this.nadeInHand ? NADE_DRAW : this.weapon.def.draw;
  }

  get weapon(): WeaponState {
    return this.weapons[this.slot] ?? this.weapons.knife!;
  }

  get horizontalSpeed() {
    return Math.hypot(this.vel.x, this.vel.z);
  }

  get reloadProgress() {
    return this.reloadTimer > 0 ? 1 - this.reloadTimer / this.weapon.def.reload : -1;
  }

  record(t: number) {
    this.history.push({ t, x: this.pos.x, y: this.pos.y, z: this.pos.z, crouch: this.crouchAmount });
    while (this.history.length && this.history[0].t < t - 0.5) this.history.shift();
  }

  /** where this actor was at time `t` (seconds of simulation) */
  poseAt(t: number) {
    const h = this.history;
    for (let i = h.length - 1; i >= 0; i--) if (h[i].t <= t) return h[i];
    return h[0] ?? { t, x: this.pos.x, y: this.pos.y, z: this.pos.z, crouch: this.crouchAmount };
  }

  /** Put a weapon in its slot (buy menu or pickup). Returns what was carried there before. */
  give(id: WeaponId, ammo?: number, reserve?: number): WeaponState | null {
    const def = WEAPONS[id];
    if (def.slot === "knife") return null;
    const old = this.weapons[def.slot];
    if (old) this.ammoCache.set(old.def.id, { ammo: old.ammo, reserve: old.reserve });
    const cached = this.ammoCache.get(id);
    this.weapons[def.slot] = { def, ammo: ammo ?? cached?.ammo ?? def.mag, reserve: reserve ?? cached?.reserve ?? def.reserve };
    if (this.slot !== def.slot) this.prevSlot = this.slot;
    this.slot = def.slot;
    this.resetWeaponState();
    this.drawTimer = def.draw;
    return old;
  }

  equip(loadout: Loadout) {
    const make = (id: keyof typeof WEAPONS): WeaponState => ({ def: WEAPONS[id], ammo: WEAPONS[id].mag, reserve: WEAPONS[id].reserve });
    this.weapons = {
      primary: loadout.primary ? make(loadout.primary) : null,
      secondary: make(loadout.secondary),
      knife: make("knife"),
    };
    this.ammoCache.clear();
    this.slot = loadout.primary ? "primary" : "secondary";
    this.prevSlot = loadout.primary ? "secondary" : "knife";
    this.resetWeaponState();
    this.drawTimer = this.weapon.def.draw;
  }

  resetWeaponState() {
    this.nadeInHand = false;
    this.cooldown = 0;
    this.reloadTimer = 0;
    this.zoom = 0;
    this.rezoom = 0;
    this.semiBuffer = 0;
    this.sprayIndex = 0;
    this.bloom = 0;
  }

  spawn(x: number, z: number, yaw: number) {
    this.pos.set(x, 0, z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = 0;
    this.punchPitch = this.punchYaw = 0;
    this.health = 100;
    this.alive = true;
    this.crouchAmount = 0;
    this.onGround = true;
    this.tagged = 0;
    this.plantProgress = this.defuseProgress = 0;
    this.hasBomb = false;
    this.killer = null;
    this.roundKills = 0;
    this.damagedBy.clear();
    this.history.length = 0;
  }

  currentSpread() {
    const def = this.weapon.def;
    if (this.nadeInHand || def.slot === "knife") return 0;
    let s = def.category === "Sniper" && this.zoom > 0 ? def.scopedSpread : def.spread;
    const f = clamp((this.horizontalSpeed / def.speed - 0.22) / 0.7, 0, 1);
    s += def.moveSpread * f;
    if (!this.onGround) s += 0.085;
    s += this.bloom;
    s *= 1 - 0.3 * this.crouchAmount;
    if (this.zoom > 0 && def.category !== "Sniper") s *= 0.7;
    return s;
  }

  selectSlot(slot: Slot, host: ActorHost) {
    if (!this.weapons[slot] || (slot === this.slot && !this.nadeInHand)) return;
    if (slot !== this.slot) this.prevSlot = this.slot;
    this.slot = slot;
    this.resetWeaponState();
    this.drawTimer = this.weapon.def.draw;
    host.sound("switch", this.pos, 0.6, this);
  }

  private startReload(host: ActorHost) {
    const ws = this.weapon;
    if (ws.def.slot === "knife" || ws.ammo >= ws.def.mag || ws.reserve <= 0 || this.reloadTimer > 0 || this.drawTimer > 0) return;
    this.reloadTimer = ws.def.reload;
    this.zoom = 0;
    this.rezoom = 0;
    host.sound("reload", this.pos, 0.8, this);
  }

  private accelerate(wx: number, wz: number, wishSpeed: number, accel: number, dt: number) {
    const current = this.vel.x * wx + this.vel.z * wz;
    const add = wishSpeed - current;
    if (add <= 0) return;
    const a = Math.min(accel * Math.max(wishSpeed, 1.5) * dt, add);
    this.vel.x += wx * a;
    this.vel.z += wz * a;
  }

  private move(cmd: Command, dt: number, host: ActorHost, frozen: boolean) {
    let wantCrouch = cmd.crouch;
    if (!wantCrouch && this.crouchAmount > 0.01 && host.collision.blocked(this.pos.x, this.pos.y + 0.02, this.pos.z, RADIUS, STAND_HEIGHT)) wantCrouch = true;
    this.crouchAmount = clamp(this.crouchAmount + (wantCrouch ? 1 : -1) * dt * 7, 0, 1);

    const def = this.weapon.def;
    let maxSpeed = (this.nadeInHand ? NADE_SPEED : def.speed) * this.speedScale;
    if (this.crouchAmount > 0.5) maxSpeed *= 0.42;
    else if (cmd.walk) maxSpeed *= 0.52;
    if (this.zoom > 0) maxSpeed *= 0.55;
    if (this.tagged > 0) maxSpeed *= 0.65;

    let mf = frozen ? 0 : cmd.moveF;
    let mr = frozen ? 0 : cmd.moveR;
    const len = Math.hypot(mf, mr);
    if (len > 1) {
      mf /= len;
      mr /= len;
    }
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    let wx = -sy * mf + cy * mr;
    let wz = -cy * mf - sy * mr;
    const wl = Math.hypot(wx, wz);
    const wish = wl * maxSpeed;
    if (wl > 1e-4) {
      wx /= wl;
      wz /= wl;
    }

    if (this.onGround) {
      const speed = this.horizontalSpeed;
      if (speed > 1e-3) {
        const control = Math.max(speed, 1.8);
        const k = Math.max(0, speed - control * FRICTION * dt) / speed;
        this.vel.x *= k;
        this.vel.z *= k;
      }
      if (wl > 1e-4) this.accelerate(wx, wz, wish, ACCEL, dt);
    } else if (wl > 1e-4) {
      this.accelerate(wx, wz, Math.min(wish, 1.2), AIR_ACCEL, dt);
    }

    if (cmd.jumpPressed && this.onGround && !frozen) {
      this.vel.y = JUMP_SPEED;
      this.onGround = false;
      host.sound("jump", this.pos, 0.4, this);
      host.noise(this, 13);
    }
    this.vel.y -= GRAVITY * dt;
    const wasGround = this.onGround;
    const fall = -this.vel.y;
    this.onGround = host.collision.moveBody(this.pos, this.vel, RADIUS, this.height, dt, wasGround);
    if (!wasGround && this.onGround && fall > 4.5) host.landed(this, fall);

    const hs = this.horizontalSpeed;
    if (this.onGround && hs > 2.6 && this.crouchAmount < 0.5 && !cmd.walk) {
      this.stepDist += hs * dt;
      if (this.stepDist > 2.15) {
        this.stepDist = 0;
        host.sound("step", this.pos, 0.55, this);
        host.noise(this, 11);
      }
    }
  }

  update(cmd: Command, dt: number, host: ActorHost, frozen: boolean) {
    if (!this.alive) {
      this.vel.x *= Math.exp(-6 * dt);
      this.vel.z *= Math.exp(-6 * dt);
      this.vel.y -= GRAVITY * dt;
      this.onGround = host.collision.moveBody(this.pos, this.vel, RADIUS, 0.4, dt, this.onGround);
      return;
    }
    this.yaw = cmd.yaw;
    this.pitch = clamp(cmd.pitch, -1.45, 1.45);
    this.tagged = Math.max(0, this.tagged - dt);
    this.blind = Math.max(0, this.blind - dt);
    this.move(cmd, dt, host, frozen);

    this.sinceShot += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.drawTimer = Math.max(0, this.drawTimer - dt);
    this.semiBuffer = Math.max(0, this.semiBuffer - dt);
    if (this.rezoom > 0 && this.cooldown <= 0.08) {
      this.zoom = this.rezoom;
      this.rezoom = 0;
    }

    // switching
    this.resolveSwitch(cmd);
    if (cmd.switchTo) this.selectSlot(cmd.switchTo, host);
    else if (cmd.switchNade) this.holdNade(cmd.switchNade, host);

    const ws = this.weapon;
    const def = ws.def;
    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        const take = Math.min(def.mag - ws.ammo, ws.reserve);
        ws.ammo += take;
        ws.reserve -= take;
        this.reloadTimer = 0;
        this.sprayIndex = 0;
      }
    }
    if (cmd.reloadPressed && !this.nadeInHand) this.startReload(host);
    if (cmd.altPressed && !this.nadeInHand && def.zoom.length && this.reloadTimer <= 0 && this.drawTimer <= 0) {
      this.zoom = (this.zoom + 1) % (def.zoom.length + 1);
      this.rezoom = 0;
      host.sound("zoom", this.pos, 0.6, this);
    }
    if (!cmd.fire) this.triggerLock = false;
    // a click while the grenade is still being pulled out counts once it is ready
    if (this.nadeInHand && cmd.firePressed && !frozen) this.semiBuffer = 0.4;
    const nade = this.nadeToThrow();
    const byFire = this.nadeInHand && this.semiBuffer > 0;
    if ((cmd.grenadePressed || byFire) && !frozen && nade && this.drawTimer <= 0) {
      this.takeNade(nade);
      this.triggerLock = byFire;
      this.semiBuffer = 0;
      this.drawTimer = 0.55;
      this.reloadTimer = 0;
      this.zoom = 0;
      if (this.nadeInHand && this.nadeCount(nade) <= 0) {
        // that was the last one: back to the weapon
        const back = this.backSlot;
        if (back !== this.slot) this.prevSlot = this.slot;
        this.slot = back;
        this.resetWeaponState();
        this.drawTimer = Math.max(0.55, this.weapon.def.draw);
      }
      // keep the selection on a grenade that is actually carried
      this.activeNade = this.nadeToThrow() ?? nade;
      this.throwCounter++;
      host.throwGrenade(this, nade);
    }

    const armed = !this.nadeInHand && !this.triggerLock;
    if (cmd.firePressed && !def.auto && armed) this.semiBuffer = 0.14;
    const wants = !frozen && armed && (def.auto ? cmd.fire : this.semiBuffer > 0);
    if (wants && this.cooldown <= 0 && this.drawTimer <= 0 && this.reloadTimer <= 0) {
      this.semiBuffer = 0;
      if (def.slot === "knife") {
        this.cooldown = def.interval;
        this.meleeCounter++;
        host.melee(this);
      } else if (ws.ammo <= 0) {
        if (ws.reserve > 0) this.startReload(host);
        else {
          if (cmd.firePressed) host.sound("dry", this.pos, 0.7, this);
          this.cooldown = 0.25;
        }
      } else this.shoot(host, ws);
    }
    // automatic reload on an empty magazine
    if (!this.nadeInHand && ws.ammo === 0 && ws.reserve > 0 && this.cooldown <= 0 && this.reloadTimer <= 0 && this.drawTimer <= 0 && def.slot !== "knife") this.startReload(host);

    const settled = this.sinceShot > def.interval * 1.3 + 0.03;
    if (settled) {
      const k = Math.exp(-dt * def.recovery);
      this.punchPitch *= k;
      this.punchYaw *= k;
      this.bloom *= Math.exp(-dt * 6);
      if (this.sinceShot > 0.32) this.sprayIndex = 0;
    } else {
      this.punchPitch *= Math.exp(-dt * 0.5);
      this.punchYaw *= Math.exp(-dt * 0.5);
      this.bloom *= Math.exp(-dt * 1.2);
    }
  }

  private shoot(host: ActorHost, ws: WeaponState) {
    const def = ws.def;
    ws.ammo--;
    this.cooldown = def.interval;
    this.shotsFired++;
    this.sinceShot = 0;
    this.shotCounter++;

    const yaw = this.yaw + this.punchYaw;
    const pitch = this.pitch + this.punchPitch;
    const dir = directionFrom(yaw, pitch);
    const spread = this.currentSpread();
    if (spread > 0) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * spread;
      const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const up = new THREE.Vector3().crossVectors(right, dir).normalize();
      dir.addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
    }
    host.fireBullet(this, this.eyePos(), dir, def);

    // recoil: climbs for the first shots, then sways side to side
    const i = this.sprayIndex++;
    const vertical = i < 2 ? 0.85 : i < 10 ? 1.15 : 0.28;
    const side = i < 3 ? rand(-0.35, 0.35) : Math.sin((i - 3) * 0.46) * 1.2 + rand(-0.35, 0.35);
    const k = (1 - 0.25 * this.crouchAmount) * this.recoilScale * (this.zoom > 0 && def.category !== "Sniper" ? 0.82 : 1);
    this.punchPitch += def.recoilUp * vertical * k;
    this.punchYaw += def.recoilSide * side * k;
    this.bloom = Math.min(def.bloomMax, this.bloom + def.bloom);
    if (def.category === "Sniper" && this.zoom > 0) {
      this.rezoom = this.zoom;
      this.zoom = 0;
    }
    host.sound(def.sound, this.pos, 1, this);
    host.noise(this, 42);
  }
}
