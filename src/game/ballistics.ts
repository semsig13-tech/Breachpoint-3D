/** Bullet and grenade physics. Pure simulation: no rendering, so the LAN host can run it. */
import * as THREE from "three";
import type { Actor } from "./actor";
import type { CollisionWorld, Surface } from "./collision";
import type { NadeKind } from "./types";
import type { WeaponDef } from "./weapons";

export type HitZone = "head" | "body" | "legs";

export interface Bullet {
  p: THREE.Vector3;
  v: THREE.Vector3;
  owner: Actor;
  weapon: WeaponDef;
  damageScale: number;
  dist: number;
  penetration: number;
  wallbang: boolean;
  ignore: Set<number>;
  /** true until the first tracer segment has been emitted */
  first: boolean;
  /** seconds to rewind targets for lag compensation */
  rewind: number;
}

export interface Grenade {
  id: number;
  kind: NadeKind;
  p: THREE.Vector3;
  v: THREE.Vector3;
  fuse: number;
  owner: Actor;
}

export interface Pose {
  x: number;
  y: number;
  z: number;
  crouch: number;
}

export interface BallisticsHost {
  actors: Actor[];
  collision: CollisionWorld;
  hitPose(actor: Actor, rewind: number): Pose;
  hitActor(victim: Actor, bullet: Bullet, damage: number, zone: HitZone, point: THREE.Vector3, dir: THREE.Vector3): void;
  bulletImpact(owner: Actor, x: number, y: number, z: number, nx: number, ny: number, nz: number, surface: Surface): void;
  bulletTracer(owner: Actor, from: THREE.Vector3, to: THREE.Vector3, first: boolean): void;
  explodeGrenade(pos: THREE.Vector3, owner: Actor, kind: NadeKind): void;
  bounceSound(pos: THREE.Vector3): void;
}

/** ray vs vertical finite cylinder, returns distance or Infinity */
function rayCylinder(o: THREE.Vector3, d: THREE.Vector3, cx: number, cz: number, r: number, y0: number, y1: number, max: number) {
  const fx = o.x - cx, fz = o.z - cz;
  const a = d.x * d.x + d.z * d.z;
  const c = fx * fx + fz * fz - r * r;
  if (a < 1e-9) return Infinity;
  const b = 2 * (fx * d.x + fz * d.z);
  const disc = b * b - 4 * a * c;
  if (disc < 0) return Infinity;
  let t = (-b - Math.sqrt(disc)) / (2 * a);
  if (t < 0) t = c < 0 ? 0 : Infinity;
  if (t > max) return Infinity;
  const y = o.y + d.y * t;
  return y >= y0 && y <= y1 ? t : Infinity;
}

function raySphere(o: THREE.Vector3, d: THREE.Vector3, cx: number, cy: number, cz: number, r: number, max: number) {
  const fx = o.x - cx, fy = o.y - cy, fz = o.z - cz;
  const b = fx * d.x + fy * d.y + fz * d.z;
  const c = fx * fx + fy * fy + fz * fz - r * r;
  const disc = b * b - c;
  if (disc < 0) return Infinity;
  const t = -b - Math.sqrt(disc);
  return t >= 0 && t <= max ? t : Infinity;
}

function rayActor(o: THREE.Vector3, d: THREE.Vector3, max: number, p: Pose): { t: number; zone: HitZone } | null {
  const headY = p.y + 1.64 - 0.52 * p.crouch + 0.03;
  const chestBottom = p.y + 0.86 - 0.34 * p.crouch;
  const head = raySphere(o, d, p.x, headY, p.z, 0.165, max);
  const body = rayCylinder(o, d, p.x, p.z, 0.33, chestBottom, headY - 0.17, max);
  const legs = rayCylinder(o, d, p.x, p.z, 0.27, p.y, chestBottom, max);
  const t = Math.min(head, body, legs);
  if (!Number.isFinite(t)) return null;
  return { t, zone: t === head ? "head" : t === body ? "body" : "legs" };
}

export class Ballistics {
  private bullets: Bullet[] = [];
  grenades: Grenade[] = [];
  private nextId = 1;

  spawn(owner: Actor, origin: THREE.Vector3, dir: THREE.Vector3, weapon: WeaponDef, rewind = 0) {
    this.bullets.push({
      p: origin.clone(), v: dir.clone().multiplyScalar(weapon.velocity), owner, weapon, damageScale: 1, dist: 0,
      penetration: weapon.penetration, wallbang: false, ignore: new Set([owner.id]), first: true, rewind,
    });
  }

  throwGrenade(owner: Actor, origin: THREE.Vector3, vel: THREE.Vector3, kind: NadeKind = "frag") {
    const fuse = kind === "frag" ? 1.7 : kind === "flash" ? 1.5 : kind === "smoke" ? 1.3 : 1.1;
    this.grenades.push({ id: this.nextId++, kind, p: origin.clone(), v: vel.clone(), fuse, owner });
  }

  update(dt: number, host: BallisticsHost) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      if (!this.step(this.bullets[i], dt, host)) this.bullets.splice(i, 1);
    }
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.fuse -= dt;
      this.stepGrenade(g, dt, host);
      if (g.fuse <= 0) {
        this.grenades.splice(i, 1);
        host.explodeGrenade(g.p.clone(), g.owner, g.kind);
      }
    }
  }

  private stepGrenade(g: Grenade, dt: number, host: BallisticsHost) {
    g.v.y -= 11 * dt;
    let remaining = g.v.length() * dt;
    for (let k = 0; k < 3 && remaining > 1e-4; k++) {
      const speed = g.v.length();
      if (speed < 1e-4) break;
      const dx = g.v.x / speed, dy = g.v.y / speed, dz = g.v.z / speed;
      const hit = host.collision.raycast(g.p.x, g.p.y, g.p.z, dx, dy, dz, remaining + 0.06);
      if (!hit) {
        g.p.x += dx * remaining;
        g.p.y += dy * remaining;
        g.p.z += dz * remaining;
        break;
      }
      const travel = Math.max(0, hit.t - 0.06);
      g.p.x += dx * travel;
      g.p.y += dy * travel;
      g.p.z += dz * travel;
      remaining -= travel;
      // reflect: restitution on the normal, friction on the tangent
      const vn = g.v.x * hit.nx + g.v.y * hit.ny + g.v.z * hit.nz;
      if (vn >= 0) break;
      const n = new THREE.Vector3(hit.nx, hit.ny, hit.nz);
      const tangent = g.v.clone().sub(n.clone().multiplyScalar(vn)).multiplyScalar(0.72);
      g.v.copy(tangent).addScaledVector(n, -vn * 0.42);
      if (-vn > 1.6) host.bounceSound(g.p);
      if (hit.ny > 0.5 && g.v.length() < 0.7) {
        g.v.set(0, 0, 0);
        break;
      }
      remaining *= 0.5;
    }
    if (g.p.y < 0.05) g.p.y = 0.05;
  }

  private step(b: Bullet, dt: number, host: BallisticsHost): boolean {
    let remaining = b.v.length() * dt;
    b.v.y -= 9.81 * dt;
    const dir = b.v.clone().normalize();
    const from = b.p.clone();
    let alive = true;

    for (let guard = 0; guard < 5 && remaining > 1e-3 && alive; guard++) {
      const wall = host.collision.raycast(b.p.x, b.p.y, b.p.z, dir.x, dir.y, dir.z, remaining);
      let maxT = wall ? wall.t : remaining;
      let victim: Actor | null = null;
      let zone: HitZone = "body";
      for (const a of host.actors) {
        if (!a.alive || a.team === b.owner.team || b.ignore.has(a.id)) continue;
        const hit = rayActor(b.p, dir, maxT, host.hitPose(a, b.rewind));
        if (hit) {
          maxT = hit.t;
          victim = a;
          zone = hit.zone;
        }
      }

      if (victim) {
        const point = b.p.clone().addScaledVector(dir, maxT);
        b.dist += maxT;
        const damage = b.weapon.damage * Math.pow(b.weapon.falloff, b.dist / 10) * b.damageScale;
        host.hitActor(victim, b, damage, zone, point, dir);
        b.ignore.add(victim.id);
        b.p.copy(point);
        remaining -= maxT;
        // high powered rounds pass through bodies
        if (b.weapon.category === "Sniper") b.damageScale *= 0.55;
        else alive = false;
        continue;
      }

      if (wall) {
        b.p.set(wall.x, wall.y, wall.z);
        b.dist += wall.t;
        remaining -= wall.t;
        const surface: Surface = wall.collider?.surface ?? "sand";
        host.bulletImpact(b.owner, wall.x, wall.y, wall.z, wall.nx, wall.ny, wall.nz, surface);
        const thickness = wall.exitT - wall.t;
        if (wall.collider && wall.collider.pen && thickness < b.penetration) {
          const through = thickness + 0.02;
          b.damageScale *= Math.max(0.25, 1 - (thickness / b.weapon.penetration) * 0.6);
          b.penetration -= thickness;
          b.wallbang = true;
          b.p.addScaledVector(dir, through);
          b.dist += through;
          remaining = Math.max(0, remaining - through);
          host.bulletImpact(b.owner, b.p.x, b.p.y, b.p.z, dir.x, dir.y, dir.z, surface);
        } else alive = false;
        continue;
      }

      b.p.addScaledVector(dir, remaining);
      b.dist += remaining;
      remaining = 0;
    }

    if (b.first || from.distanceToSquared(b.p) > 1) {
      host.bulletTracer(b.owner, from, b.p, b.first);
      b.first = false;
    }
    return alive && b.dist < 180 && b.p.y > -1 && b.p.y < 60;
  }

  clear() {
    this.bullets.length = 0;
    this.grenades.length = 0;
  }
}
