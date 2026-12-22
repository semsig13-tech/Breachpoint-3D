import * as THREE from "three";
import { emptyCommand, type Actor, type Command } from "./actor";
import type { CollisionWorld } from "./collision";
import type { BotSkill } from "./difficulty";
import { siteAt, type HoldSpot, type MapDef, type Pt } from "./map";
import { angleDiff, clamp, dist2D, pick, rand, randInt, shuffle, yawTo } from "./math";
import type { NavGrid } from "./nav";
import type { Phase, SiteId, Team } from "./types";

export interface BombInfo {
  state: "none" | "carried" | "dropped" | "planted" | "defused" | "exploded";
  pos: THREE.Vector3;
  carrier: Actor | null;
  timer: number;
  site: SiteId | null;
  defuser: Actor | null;
}

export interface Sighting {
  x: number;
  z: number;
  time: number;
  carrier: boolean;
}

export interface BotContext {
  map: MapDef;
  /** line of sight that also respects smoke clouds */
  sees(ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean;
  time: number;
  phase: Phase;
  liveFor: number;
  actors: Actor[];
  collision: CollisionWorld;
  nav: NavGrid;
  bomb: BombInfo;
  intel: Record<Team, Map<number, Sighting>>;
  spot(team: Team, enemy: Actor): void;
}

type Dir = { x: number; z: number } | null;

const eye = new THREE.Vector3();

export class BotBrain {
  private path: Pt[] = [];
  private pathI = 0;
  private goal: Pt | null = null;
  private repathAt = 0;
  private target: Actor | null = null;
  private visible = false;
  private seenSince = 0;
  private lastSeen = -99;
  private lastSeenPos = new THREE.Vector3();
  private perceiveAt = Math.random() * 0.1;
  private errYaw = 0;
  private errPitch = 0;
  private reaction = 0.5;
  private aimHead = false;
  private burstLeft = 0;
  private pauseUntil = 0;
  private lastShots = 0;
  private nextSemi = 0;
  private scopeAt = 0;
  private strafe = 0;
  private strafeUntil = 0;
  private crouchUntil = 0;
  private alertYaw = 0;
  private alertUntil = 0;
  private route: Pt[] = [];
  private routeI = 0;
  private site: SiteId = "A";
  private hold: HoldSpot = { site: "A", x: 0, z: 0, lx: 0, lz: 0 };
  private postSpot: Pt = { x: 0, z: 0 };
  private plantSpot: Pt = { x: 0, z: 0 };
  private startDelay = 0;
  private stuckCheck = 0;
  private stuckPos = new THREE.Vector3();
  private unstickUntil = 0;
  private unstickSide = 1;
  private rotator = false;
  private rotateAt = 0;
  private scanPhase = Math.random() * 6.28;
  private throwAt = 0;

  constructor(readonly actor: Actor, public skill: BotSkill) {}

  plan(site: SiteId, route: Pt[], hold: HoldSpot, index: number, map: MapDef) {
    this.site = site;
    this.route = route.map((p) => ({ x: p.x + rand(-1, 1), z: p.z + rand(-1, 1) }));
    this.routeI = 0;
    this.hold = hold;
    this.postSpot = map.postPlant[site][index % map.postPlant[site].length];
    this.plantSpot = pick(map.plantSpots[site]);
    this.startDelay = rand(0, 2.2);
    this.rotator = Math.random() < 0.6;
    this.target = null;
    this.visible = false;
    this.lastSeen = -99;
    this.goal = null;
    this.path = [];
    this.alertUntil = 0;
    this.pauseUntil = 0;
    this.burstLeft = 0;
    this.throwAt = 0;
    this.lastShots = this.actor.shotCounter;
  }

  onDamaged(from: Actor, now: number) {
    if (this.visible || from === this.actor) return;
    const a = this.actor;
    this.alertYaw = yawTo(from.pos.x - a.pos.x, from.pos.z - a.pos.z) + rand(-0.2, 0.2);
    this.alertUntil = now + 2;
    this.target = from;
    this.lastSeen = now - 0.1;
    this.lastSeenPos.copy(from.pos);
    this.seenSince = now;
    this.reaction = this.skill.reaction;
    this.errYaw = rand(-1, 1) * this.skill.aimError * 2;
  }

  onNoise(x: number, z: number, now: number) {
    if (this.visible || now < this.alertUntil) return;
    this.alertYaw = yawTo(x - this.actor.pos.x, z - this.actor.pos.z) + rand(-0.25, 0.25);
    this.alertUntil = now + 1.3;
  }

  private perceive(ctx: BotContext) {
    const a = this.actor;
    const now = ctx.time;
    a.eyePos(eye);
    let best: Actor | null = null;
    let bestScore = Infinity;
    for (const e of ctx.actors) {
      if (!e.alive || e.team === a.team) continue;
      const dx = e.pos.x - a.pos.x, dz = e.pos.z - a.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > this.skill.viewDistance) continue;
      const ang = Math.abs(angleDiff(yawTo(dx, dz), a.yaw));
      if (ang > this.skill.fov && d > 2.5) continue;
      const hy = e.pos.y + e.eyeHeight;
      if (!ctx.sees(eye.x, eye.y, eye.z, e.pos.x, hy, e.pos.z) && !ctx.sees(eye.x, eye.y, eye.z, e.pos.x, hy - 0.6, e.pos.z)) continue;
      ctx.spot(a.team, e);
      const score = d * (e === this.target ? 0.6 : 1) + ang * 5;
      if (score < bestScore) {
        best = e;
        bestScore = score;
      }
    }
    if (best) {
      if (best !== this.target) {
        this.target = best;
        this.seenSince = now;
        this.reaction = this.skill.reaction * rand(0.8, 1.3);
        this.errYaw = rand(-1, 1) * this.skill.aimError * 2.2;
        this.errPitch = rand(-1, 1) * this.skill.aimError * 1.3;
        this.aimHead = Math.random() < this.skill.headshot;
      } else if (now - this.lastSeen > 0.9) this.seenSince = now - this.reaction * 0.55;
      this.visible = true;
      this.lastSeen = now;
      this.lastSeenPos.copy(best.pos);
    } else {
      if (this.visible && this.target && a.grenades > 0 && Math.random() < this.skill.grenade * 0.7) {
        const d = dist2D(a.pos.x, a.pos.z, this.lastSeenPos.x, this.lastSeenPos.z);
        if (d > 8 && d < 21) this.throwAt = now + 0.45;
      }
      this.visible = false;
      if (this.target && (!this.target.alive || now - this.lastSeen > 3.5)) this.target = null;
    }
  }

  private navigate(ctx: BotContext, gx: number, gz: number, arrive: number): Dir {
    const a = this.actor;
    if (dist2D(a.pos.x, a.pos.z, gx, gz) < arrive) return null;
    if (!this.goal || dist2D(gx, gz, this.goal.x, this.goal.z) > 0.8 || ctx.time > this.repathAt) {
      this.goal = { x: gx, z: gz };
      this.path = ctx.nav.findPath(a.pos.x, a.pos.z, gx, gz);
      this.pathI = 0;
      this.repathAt = ctx.time + 2.5 + Math.random();
    }
    while (this.pathI < this.path.length - 1 && dist2D(a.pos.x, a.pos.z, this.path[this.pathI].x, this.path[this.pathI].z) < 0.55) this.pathI++;
    const p = this.path[this.pathI] ?? this.goal;
    const dx = p.x - a.pos.x, dz = p.z - a.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.15) return null;
    return { x: dx / d, z: dz / d };
  }

  private isNearestBot(ctx: BotContext, pos: THREE.Vector3) {
    const a = this.actor;
    const mine = dist2D(a.pos.x, a.pos.z, pos.x, pos.z);
    return !ctx.actors.some((o) => o !== a && o.alive && !o.isHuman && o.team === a.team && dist2D(o.pos.x, o.pos.z, pos.x, pos.z) < mine - 0.3);
  }

  private considerRotation(ctx: BotContext) {
    if (ctx.time < this.rotateAt) return;
    this.rotateAt = ctx.time + 2;
    let a = 0, b = 0;
    for (const s of ctx.intel.defenders.values()) {
      if (ctx.time - s.time > 4 || Math.abs(s.x) < 6) continue;
      const w = s.carrier ? 2 : 1;
      if (s.x > 0) a += w;
      else b += w;
    }
    const want: SiteId | null = a >= 2 && a > b ? "A" : b >= 2 && b > a ? "B" : null;
    if (want && this.hold.site !== want) {
      this.hold = pick(ctx.map.holds.filter((h) => h.site === want));
      this.rotateAt = ctx.time + 9;
    }
  }

  private objective(ctx: BotContext, cmd: Command): { move: Dir; yaw: number } {
    const a = this.actor;
    const bomb = ctx.bomb;
    let move: Dir = null;
    let yaw = a.yaw;
    const faceMove = () => (move ? yawTo(move.x, move.z) : a.yaw);
    const faceAt = (x: number, z: number) => yawTo(x - a.pos.x, z - a.pos.z);
    const scan = (amp: number) => Math.sin(ctx.time * 0.6 + this.scanPhase) * amp;

    if (a.team === "attackers") {
      if (bomb.state === "planted") {
        move = this.navigate(ctx, this.postSpot.x, this.postSpot.z, 0.9);
        yaw = move ? faceMove() : faceAt(bomb.pos.x, bomb.pos.z) + scan(1.1);
      } else if (bomb.state === "dropped" && this.isNearestBot(ctx, bomb.pos)) {
        move = this.navigate(ctx, bomb.pos.x, bomb.pos.z, 0.5);
        yaw = faceMove();
      } else if (ctx.liveFor < this.startDelay) {
        yaw = a.yaw;
      } else if (this.routeI < this.route.length) {
        const wp = this.route[this.routeI];
        if (dist2D(a.pos.x, a.pos.z, wp.x, wp.z) < 2.2) this.routeI++;
        move = this.navigate(ctx, wp.x, wp.z, 1.2);
        yaw = faceMove();
      } else if (a.hasBomb) {
        move = this.navigate(ctx, this.plantSpot.x, this.plantSpot.z, 0.8);
        if (!move) {
          if (siteAt(ctx.map, a.pos.x, a.pos.z)) cmd.use = true;
          else this.plantSpot = pick(ctx.map.plantSpots[this.site]);
        } else yaw = faceMove();
      } else {
        move = this.navigate(ctx, this.postSpot.x, this.postSpot.z, 1.2);
        const s = ctx.map.sites[this.site];
        yaw = move ? faceMove() : faceAt(s.x, s.z1 - 6) + scan(1.2);
      }
    } else if (bomb.state === "planted") {
      const allyDefusing = bomb.defuser && bomb.defuser !== a;
      if (!allyDefusing && this.isNearestBot(ctx, bomb.pos)) {
        move = this.navigate(ctx, bomb.pos.x, bomb.pos.z, 1.1);
        if (dist2D(a.pos.x, a.pos.z, bomb.pos.x, bomb.pos.z) < 1.45) {
          cmd.use = true;
          cmd.crouch = true;
          move = null;
          yaw = faceAt(bomb.pos.x, bomb.pos.z);
        } else yaw = faceMove();
      } else {
        const sx = bomb.pos.x + Math.cos(this.scanPhase) * 4.5;
        const sz = bomb.pos.z + Math.sin(this.scanPhase) * 4.5;
        move = this.navigate(ctx, sx, sz, 1);
        yaw = move ? faceMove() : faceAt(bomb.pos.x, bomb.pos.z) + Math.PI + scan(1.4);
      }
    } else {
      if (this.rotator) this.considerRotation(ctx);
      move = this.navigate(ctx, this.hold.x, this.hold.z, 0.7);
      yaw = move ? faceMove() : faceAt(this.hold.lx, this.hold.lz) + scan(0.45);
    }
    return { move, yaw };
  }

  private engage(dt: number, ctx: BotContext, cmd: Command): { move: Dir; yaw: number; pitch: number } {
    const a = this.actor;
    const t = this.target!;
    const now = ctx.time;
    const skill = this.skill;
    a.eyePos(eye);
    const tp = this.visible ? t.pos : this.lastSeenPos;
    const aimY = tp.y + (this.aimHead ? t.eyeHeight + 0.02 : t.eyeHeight - 0.42);
    const dx = tp.x - eye.x, dy = aimY - eye.y, dz = tp.z - eye.z;
    const flat = Math.max(0.1, Math.hypot(dx, dz));
    const dist = Math.hypot(flat, dy);

    const k = Math.exp(-dt * skill.aimSettle);
    this.errYaw *= k;
    this.errPitch *= k;
    const lateral = Math.min(6, Math.abs(t.vel.x * dz - t.vel.z * dx) / flat);
    this.errYaw += (Math.random() - 0.5) * skill.aimError * (0.7 + lateral * 0.7) * dt * 7;
    this.errPitch += (Math.random() - 0.5) * skill.aimError * dt * 3.5;

    const trueYaw = yawTo(dx, dz);
    const truePitch = Math.atan2(dy, flat);
    const yaw = trueYaw + this.errYaw - a.punchYaw * skill.compensation;
    const pitch = truePitch + this.errPitch - a.punchPitch * skill.compensation;

    const ws = a.weapon;
    const def = ws.def;
    const { primary, secondary } = a.weapons;
    if (def.slot === "knife") {
      if (primary && primary.ammo + primary.reserve > 0) cmd.switchTo = "primary";
      else if (secondary && secondary.ammo + secondary.reserve > 0) cmd.switchTo = "secondary";
    } else if (ws.ammo === 0) {
      if (a.slot === "primary" && secondary && secondary.ammo > 0 && dist < 20) cmd.switchTo = "secondary";
      else if (ws.reserve > 0) cmd.reloadPressed = true;
      else cmd.switchTo = a.slot === "primary" ? "secondary" : "knife";
    }

    const angErr = Math.hypot(angleDiff(trueYaw, a.yaw + a.punchYaw * skill.compensation), truePitch - (a.pitch + a.punchPitch * skill.compensation));
    const tol = Math.max(0.035, Math.atan(0.45 / dist));
    const ready = this.visible && now - this.seenSince >= this.reaction;
    let firing = false;
    if (def.slot === "knife") {
      if (this.visible && dist < 2) cmd.fire = true;
    } else if (ready && angErr < tol + skill.aimError * 1.2) {
      if (def.category === "Sniper") {
        if ((a.zoom > 0 || dist < 7) && now > this.nextSemi && angErr < tol) {
          cmd.fire = cmd.firePressed = true;
          this.nextSemi = now + def.interval * skill.semiScale;
        }
        firing = true;
      } else if (!def.auto) {
        if (now > this.nextSemi) {
          cmd.fire = cmd.firePressed = true;
          this.nextSemi = now + def.interval * skill.semiScale * rand(1, 1.6);
        }
        firing = true;
      } else if (now > this.pauseUntil) {
        if (this.burstLeft <= 0) {
          this.burstLeft = dist < 9 ? 14 : dist < 22 ? randInt(3, 6) : randInt(2, 3);
          if (Math.random() < skill.crouch && dist > 8) this.crouchUntil = now + rand(0.5, 1.3);
        }
        cmd.fire = true;
        firing = true;
      }
    }
    if (a.shotCounter !== this.lastShots) {
      this.lastShots = a.shotCounter;
      if (def.auto && --this.burstLeft <= 0) this.pauseUntil = now + skill.burstPause * rand(0.6, 1.5);
    }
    if (def.category === "Sniper" && this.visible && dist > 7 && a.zoom === 0 && a.cooldown <= 0.1 && a.reloadTimer <= 0 && now > this.scopeAt) {
      cmd.altPressed = true;
      this.scopeAt = now + 0.7;
    }

    let move: Dir = null;
    if (def.slot === "knife") {
      if (flat > 1.2) move = this.navigate(ctx, tp.x, tp.z, 1);
    } else if (this.visible) {
      if (now > this.strafeUntil) {
        this.strafeUntil = now + rand(0.35, 0.95);
        this.strafe = Math.random() < skill.strafe ? (Math.random() < 0.5 ? -1 : 1) : 0;
      }
      const rx = Math.cos(trueYaw), rz = -Math.sin(trueYaw);
      if (this.strafe && ((!firing && def.category !== "Sniper") || dist < 8)) move = { x: rx * this.strafe, z: rz * this.strafe };
      if (dist < 2.5) move = { x: -dx / flat, z: -dz / flat };
      if (move && !ctx.nav.isWalkable(a.pos.x + move.x * 0.9, a.pos.z + move.z * 0.9)) {
        this.strafe = -this.strafe;
        move = null;
      }
    } else {
      if (now - this.lastSeen > 0.3 && (a.team === "attackers" || flat < 14) && !a.hasBomb) move = this.navigate(ctx, tp.x, tp.z, 2);
      if (def.slot !== "primary" || ws.ammo < def.mag * 0.3) cmd.reloadPressed = cmd.reloadPressed || ws.ammo < def.mag * 0.3;
    }
    if (now < this.crouchUntil) cmd.crouch = true;
    return { move, yaw, pitch };
  }

  update(dt: number, ctx: BotContext): Command {
    const a = this.actor;
    const now = ctx.time;
    const cmd = emptyCommand(a.yaw, a.pitch);
    if (!a.alive || ctx.phase === "freeze") return cmd;
    if (now >= this.perceiveAt) {
      this.perceive(ctx);
      this.perceiveAt = now + 0.09 + Math.random() * 0.05;
    }

    const busy =
      a.plantProgress > 1.6 || a.defuseProgress > 3 || (ctx.bomb.state === "planted" && ctx.bomb.defuser === a && ctx.bomb.timer < 8);
    const engaging = !busy && this.target !== null && this.target.alive && (this.visible || now - this.lastSeen < 1.3);

    let yaw: number;
    let pitch = 0;
    let move: Dir;
    let turn = this.skill.turnSpeed;

    if (engaging) {
      ({ yaw, pitch, move } = this.engage(dt, ctx, cmd));
    } else {
      ({ yaw, move } = this.objective(ctx, cmd));
      turn *= 0.8;
      if (now < this.alertUntil && !busy) {
        yaw = this.alertYaw;
        turn = this.skill.turnSpeed;
      }
      const ws = a.weapon;
      if (ws.def.slot !== "knife" && ws.ammo < ws.def.mag * 0.45 && ws.reserve > 0 && now - this.lastSeen > 1.5) cmd.reloadPressed = true;
      const p = a.weapons.primary;
      if (a.slot !== "primary" && p && p.ammo + p.reserve > 0) cmd.switchTo = "primary";
    }

    if (this.throwAt && now >= this.throwAt) {
      const dx = this.lastSeenPos.x - a.pos.x, dz = this.lastSeenPos.z - a.pos.z;
      const d = Math.hypot(dx, dz);
      yaw = yawTo(dx, dz);
      pitch = 0.5 * Math.asin(clamp((11 * d) / 225, 0, 1)) - 0.06;
      turn = 14;
      if (Math.abs(angleDiff(yaw, a.yaw)) < 0.12 && Math.abs(pitch - a.pitch) < 0.12) {
        cmd.grenadePressed = true;
        this.throwAt = 0;
      }
      if (now > this.throwAt + 1.2) this.throwAt = 0;
    }

    const maxTurn = turn * dt;
    cmd.yaw = a.yaw + clamp(angleDiff(yaw, a.yaw) * Math.min(1, dt * 14), -maxTurn, maxTurn);
    cmd.pitch = a.pitch + clamp((pitch - a.pitch) * Math.min(1, dt * 14), -maxTurn, maxTurn);

    if (move) {
      if (now > this.stuckCheck) {
        if (this.stuckPos.distanceTo(a.pos) < 0.3 && now - this.stuckCheck < 0.3) {
          this.unstickUntil = now + 0.45;
          this.unstickSide = Math.random() < 0.5 ? 1 : -1;
          cmd.jumpPressed = true;
          this.repathAt = 0;
        }
        this.stuckPos.copy(a.pos);
        this.stuckCheck = now + 1.1;
      }
      if (now < this.unstickUntil) move = { x: -move.z * this.unstickSide, z: move.x * this.unstickSide };
      const sy = Math.sin(cmd.yaw), cy = Math.cos(cmd.yaw);
      cmd.moveF = -sy * move.x - cy * move.z;
      cmd.moveR = cy * move.x - sy * move.z;
    } else {
      this.stuckCheck = now + 1.1;
      this.stuckPos.copy(a.pos);
    }
    // flashed bots can't aim or shoot until the glare fades
    if (a.blind > 0.3) cmd.fire = cmd.firePressed = cmd.altPressed = false;
    return cmd;
  }
}

/** Assign attack routes and defensive positions at the start of a round. */
export function planRound(brains: BotBrain[], map: MapDef) {
  const site: SiteId = Math.random() < 0.5 ? "A" : "B";
  const main = pick(map.routes[site]);
  const holdOrder = [0, 2, 4, 1, 3, 5, 6, 7, 8, 9, 10, 11];
  let atk = 0, def = 0;
  for (const b of shuffle([...brains])) {
    if (b.actor.team === "attackers") {
      b.plan(site, Math.random() < 0.68 ? main : pick(map.routes[site]), map.holds[0], atk++, map);
    } else {
      const hold = map.holds[holdOrder[def % holdOrder.length] % map.holds.length];
      b.plan(hold.site === "MID" ? "A" : hold.site, [], hold, def++, map);
    }
  }
}
