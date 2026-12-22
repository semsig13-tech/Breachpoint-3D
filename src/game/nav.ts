import type { Collider } from "./collision";
import { BOUNDS, type Pt } from "./map";

/** Grid navigation with A* and line-of-walk smoothing. */
export class NavGrid {
  readonly w: number;
  readonly h: number;
  private blocked: Uint8Array;
  private cost: Float32Array;
  private g: Float32Array;
  private parent: Int32Array;
  private stamp: Uint32Array;
  private closed: Uint32Array;
  private gen = 0;
  private cell = 0.8;

  constructor(colliders: Collider[], radius = 0.42) {
    this.w = Math.ceil((BOUNDS.maxX - BOUNDS.minX) / this.cell);
    this.h = Math.ceil((BOUNDS.maxZ - BOUNDS.minZ) / this.cell);
    const n = this.w * this.h;
    this.blocked = new Uint8Array(n);
    this.cost = new Float32Array(n);
    this.g = new Float32Array(n);
    this.parent = new Int32Array(n);
    this.stamp = new Uint32Array(n);
    this.closed = new Uint32Array(n);
    const obstacles = colliders.filter((c) => c.maxY > 0.55 && c.minY < 1.7);
    for (let iz = 0; iz < this.h; iz++) {
      for (let ix = 0; ix < this.w; ix++) {
        const x = this.cx(ix), z = this.cz(iz);
        const hit =
          x - radius < BOUNDS.minX || x + radius > BOUNDS.maxX || z - radius < BOUNDS.minZ || z + radius > BOUNDS.maxZ ||
          obstacles.some((c) => x + radius > c.minX && x - radius < c.maxX && z + radius > c.minZ && z - radius < c.maxZ);
        this.blocked[iz * this.w + ix] = hit ? 1 : 0;
      }
    }
    // Prefer staying away from walls.
    for (let iz = 0; iz < this.h; iz++) {
      for (let ix = 0; ix < this.w; ix++) {
        let near = 0;
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (this.isBlockedCell(ix + dx, iz + dz)) near = 1;
        this.cost[iz * this.w + ix] = near * 0.6;
      }
    }
  }

  private cx(ix: number) { return BOUNDS.minX + (ix + 0.5) * this.cell; }
  private cz(iz: number) { return BOUNDS.minZ + (iz + 0.5) * this.cell; }
  private ix(x: number) { return Math.floor((x - BOUNDS.minX) / this.cell); }
  private iz(z: number) { return Math.floor((z - BOUNDS.minZ) / this.cell); }

  private isBlockedCell(ix: number, iz: number) {
    return ix < 0 || iz < 0 || ix >= this.w || iz >= this.h || this.blocked[iz * this.w + ix] === 1;
  }

  isWalkable(x: number, z: number) {
    return !this.isBlockedCell(this.ix(x), this.iz(z));
  }

  nearestWalkable(x: number, z: number): Pt {
    const sx = this.ix(x), sz = this.iz(z);
    if (!this.isBlockedCell(sx, sz)) return { x, z };
    for (let r = 1; r < 12; r++) {
      let best: Pt | null = null;
      let bd = Infinity;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r || this.isBlockedCell(sx + dx, sz + dz)) continue;
          const px = this.cx(sx + dx), pz = this.cz(sz + dz);
          const d = (px - x) ** 2 + (pz - z) ** 2;
          if (d < bd) { bd = d; best = { x: px, z: pz }; }
        }
      }
      if (best) return best;
    }
    return { x, z };
  }

  lineWalkable(ax: number, az: number, bx: number, bz: number) {
    const d = Math.hypot(bx - ax, bz - az);
    const steps = Math.ceil(d / 0.2);
    for (let i = 0; i <= steps; i++) {
      const t = steps === 0 ? 0 : i / steps;
      if (!this.isWalkable(ax + (bx - ax) * t, az + (bz - az) * t)) return false;
    }
    return true;
  }

  findPath(ax: number, az: number, bx: number, bz: number): Pt[] {
    const start = this.nearestWalkable(ax, az);
    const goal = this.nearestWalkable(bx, bz);
    if (this.lineWalkable(start.x, start.z, goal.x, goal.z)) return [goal];
    const w = this.w;
    const s = this.iz(start.z) * w + this.ix(start.x);
    const t = this.iz(goal.z) * w + this.ix(goal.x);
    const tx = t % w, tz = Math.floor(t / w);
    const gen = ++this.gen;
    const heap: number[] = [];
    const keys: number[] = [];
    const push = (node: number, f: number) => {
      let i = heap.length;
      heap.push(node);
      keys.push(f);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (keys[p] <= f) break;
        heap[i] = heap[p]; keys[i] = keys[p];
        i = p;
      }
      heap[i] = node; keys[i] = f;
    };
    const pop = () => {
      const top = heap[0];
      const node = heap.pop()!;
      const f = keys.pop()!;
      if (heap.length) {
        let i = 0;
        const n = heap.length;
        for (;;) {
          let c = i * 2 + 1;
          if (c >= n) break;
          if (c + 1 < n && keys[c + 1] < keys[c]) c++;
          if (keys[c] >= f) break;
          heap[i] = heap[c]; keys[i] = keys[c];
          i = c;
        }
        heap[i] = node; keys[i] = f;
      }
      return top;
    };
    const h = (node: number) => {
      const dx = Math.abs((node % w) - tx), dz = Math.abs(Math.floor(node / w) - tz);
      return Math.max(dx, dz) + 0.414 * Math.min(dx, dz);
    };
    this.g[s] = 0;
    this.stamp[s] = gen;
    this.parent[s] = -1;
    push(s, h(s));
    let found = false;
    while (heap.length) {
      const cur = pop();
      if (this.closed[cur] === gen) continue;
      this.closed[cur] = gen;
      if (cur === t) { found = true; break; }
      const cx = cur % w, cz = Math.floor(cur / w);
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dz) continue;
          const nx = cx + dx, nz = cz + dz;
          if (this.isBlockedCell(nx, nz)) continue;
          if (dx && dz && (this.isBlockedCell(cx + dx, cz) || this.isBlockedCell(cx, cz + dz))) continue;
          const nn = nz * w + nx;
          if (this.closed[nn] === gen) continue;
          const ng = this.g[cur] + (dx && dz ? 1.414 : 1) + this.cost[nn];
          if (this.stamp[nn] !== gen || ng < this.g[nn]) {
            this.stamp[nn] = gen;
            this.g[nn] = ng;
            this.parent[nn] = cur;
            push(nn, ng + h(nn));
          }
        }
      }
    }
    if (!found) return [goal];
    const raw: Pt[] = [];
    for (let n = t; n !== -1; n = this.parent[n]) raw.push({ x: this.cx(n % w), z: this.cz(Math.floor(n / w)) });
    raw.reverse();
    raw[raw.length - 1] = goal;
    // String pulling
    const out: Pt[] = [];
    let anchor: Pt = start;
    let i = 0;
    while (i < raw.length - 1) {
      let j = i + 1;
      while (j + 1 < raw.length && this.lineWalkable(anchor.x, anchor.z, raw[j + 1].x, raw[j + 1].z)) j++;
      out.push(raw[j]);
      anchor = raw[j];
      i = j;
    }
    if (!out.length) out.push(goal);
    return out;
  }
}
