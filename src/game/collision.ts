import type * as THREE from "three";
import { BOUNDS, type MapDef, type MatKind } from "./map";

export type Surface = "stone" | "wood" | "metal" | "sand";

export interface Collider {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  pen: boolean;
  surface: Surface;
}

export interface RayHit {
  t: number;
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  exitT: number;
  collider: Collider | null;
}

const SURFACE: Record<MatKind, Surface> = {
  sandstone: "stone", plaster: "stone", brick: "stone", concrete: "stone", crate: "wood",
  containerRed: "metal", containerBlue: "metal", containerGreen: "metal", sandbag: "sand",
  roof: "stone", door: "metal", trim: "wood",
  legoRed: "wood", legoBlue: "wood", legoYellow: "wood", legoGreen: "wood",
};
const PENETRABLE: Partial<Record<MatKind, boolean>> = { crate: true, door: true, trim: true, plaster: true };

export const STEP_HEIGHT = 0.52;

export function buildColliders(map: MapDef): Collider[] {
  const out: Collider[] = map.boxes.map((b) => ({
    minX: b.x1, maxX: b.x2, minY: b.y, maxY: b.y + b.h, minZ: b.z1, maxZ: b.z2,
    pen: !!PENETRABLE[b.mat], surface: SURFACE[b.mat],
  }));
  for (const br of map.barrels) {
    out.push({
      minX: br.x - 0.36, maxX: br.x + 0.36, minY: 0, maxY: 1.15, minZ: br.z - 0.36, maxZ: br.z + 0.36,
      pen: true, surface: "metal",
    });
  }
  return out;
}

export class CollisionWorld {
  private scratch: Collider[] = [];

  constructor(public colliders: Collider[]) {}

  private overlapping(x: number, y: number, z: number, r: number, h: number): Collider[] {
    const out = this.scratch;
    out.length = 0;
    for (const c of this.colliders) {
      if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ && y + h > c.minY && y < c.maxY) out.push(c);
    }
    return out;
  }

  blocked(x: number, y: number, z: number, r: number, h: number): boolean {
    for (const c of this.colliders) {
      if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ && y + h > c.minY && y < c.maxY) return true;
    }
    return false;
  }

  private moveAxis(pos: THREE.Vector3, vel: THREE.Vector3, axis: "x" | "z", delta: number, r: number, h: number, canStep: boolean) {
    if (delta === 0) return;
    pos[axis] += delta;
    const hits = this.overlapping(pos.x, pos.y, pos.z, r, h);
    if (!hits.length) return;
    let top = -Infinity;
    for (const c of hits) top = Math.max(top, c.maxY);
    const rise = top - pos.y;
    const faces = hits.map((c) => (axis === "x" ? (delta > 0 ? c.minX : c.maxX) : delta > 0 ? c.minZ : c.maxZ));
    if (canStep && rise > 0 && rise <= STEP_HEIGHT && !this.blocked(pos.x, top + 0.002, pos.z, r, h)) {
      pos.y = top + 0.002;
      return;
    }
    pos[axis] = delta > 0 ? Math.min(...faces) - r - 0.001 : Math.max(...faces) + r + 0.001;
    vel[axis] = 0;
  }

  /** Moves a vertical box-shaped body; returns true when standing on something. */
  moveBody(pos: THREE.Vector3, vel: THREE.Vector3, r: number, h: number, dt: number, wasOnGround: boolean): boolean {
    const dx = vel.x * dt;
    const dz = vel.z * dt;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / 0.25));
    const canStep = wasOnGround || vel.y <= 0;
    for (let i = 0; i < steps; i++) {
      this.moveAxis(pos, vel, "x", vel.x === 0 ? 0 : dx / steps, r, h, canStep);
      this.moveAxis(pos, vel, "z", vel.z === 0 ? 0 : dz / steps, r, h, canStep);
    }

    pos.y += vel.y * dt;
    let onGround = false;
    if (pos.y <= 0) {
      pos.y = 0;
      if (vel.y < 0) vel.y = 0;
      onGround = true;
    }
    const hits = this.overlapping(pos.x, pos.y, pos.z, r, h);
    if (hits.length) {
      if (vel.y <= 0) {
        let top = -Infinity;
        for (const c of hits) top = Math.max(top, c.maxY);
        if (top - pos.y <= STEP_HEIGHT + 0.2) {
          pos.y = top + 0.001;
          vel.y = 0;
          onGround = true;
        }
      } else {
        let bottom = Infinity;
        for (const c of hits) bottom = Math.min(bottom, c.minY);
        pos.y = bottom - h - 0.001;
        vel.y = 0;
      }
    }
    if (!onGround && vel.y <= 0 && this.blocked(pos.x, pos.y - 0.03, pos.z, r, h)) onGround = true;

    pos.x = Math.min(BOUNDS.maxX - r, Math.max(BOUNDS.minX + r, pos.x));
    pos.z = Math.min(BOUNDS.maxZ - r, Math.max(BOUNDS.minZ + r, pos.z));
    return onGround;
  }

  /** Nearest hit along a normalized ray, including the ground plane. */
  raycast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxDist: number): RayHit | null {
    let bestT = maxDist;
    let best: Collider | null = null;
    let bnx = 0, bny = 0, bnz = 0, bexit = 0;
    let found = false;
    const idx = 1 / (dx || 1e-9);
    const idy = 1 / (dy || 1e-9);
    const idz = 1 / (dz || 1e-9);

    for (const c of this.colliders) {
      let tx1 = (c.minX - ox) * idx;
      let tx2 = (c.maxX - ox) * idx;
      if (tx1 > tx2) { const s = tx1; tx1 = tx2; tx2 = s; }
      let tmin = tx1;
      let tmax = tx2;
      let axis = 0;

      let ty1 = (c.minY - oy) * idy;
      let ty2 = (c.maxY - oy) * idy;
      if (ty1 > ty2) { const s = ty1; ty1 = ty2; ty2 = s; }
      if (ty1 > tmin) { tmin = ty1; axis = 1; }
      if (ty2 < tmax) tmax = ty2;
      if (tmin > tmax) continue;

      let tz1 = (c.minZ - oz) * idz;
      let tz2 = (c.maxZ - oz) * idz;
      if (tz1 > tz2) { const s = tz1; tz1 = tz2; tz2 = s; }
      if (tz1 > tmin) { tmin = tz1; axis = 2; }
      if (tz2 < tmax) tmax = tz2;
      if (tmin > tmax || tmax < 0) continue;

      const t = tmin > 0 ? tmin : 0;
      if (t < bestT) {
        bestT = t;
        best = c;
        found = true;
        bexit = tmax;
        bnx = axis === 0 ? (dx > 0 ? -1 : 1) : 0;
        bny = axis === 1 ? (dy > 0 ? -1 : 1) : 0;
        bnz = axis === 2 ? (dz > 0 ? -1 : 1) : 0;
      }
    }

    if (dy < 0) {
      const tg = -oy / dy;
      if (tg >= 0 && tg < bestT) {
        bestT = tg;
        best = null;
        found = true;
        bnx = 0; bny = 1; bnz = 0;
        bexit = tg;
      }
    }
    if (!found) return null;
    return {
      t: bestT, x: ox + dx * bestT, y: oy + dy * bestT, z: oz + dz * bestT,
      nx: bnx, ny: bny, nz: bnz, exitT: bexit, collider: best,
    };
  }

  visible(ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const d = Math.hypot(dx, dy, dz);
    if (d < 0.01) return true;
    return !this.raycast(ax, ay, az, dx / d, dy / d, dz / d, d - 0.05);
  }
}
