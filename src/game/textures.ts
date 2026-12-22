import * as THREE from "three";
import type { MatKind } from "./map";
import { rand } from "./math";

type Ctx = CanvasRenderingContext2D;

function canvas(w: number, h = w): [HTMLCanvasElement, Ctx] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d", { willReadFrequently: true })!];
}

function grain(ctx: Ctx, size: number, amount: number) {
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * amount;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

function blotches(ctx: Ctx, size: number, count: number, colors: string[], rMin: number, rMax: number) {
  for (let i = 0; i < count; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = rand(rMin, rMax);
    const color = colors[Math.floor(Math.random() * colors.length)];
    for (const [ox, oy] of [[0, 0], [size, 0], [-size, 0], [0, size], [0, -size]]) {
      const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      g.addColorStop(0, color);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
}

function cracks(ctx: Ctx, size: number, count: number, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  for (let i = 0; i < count; i++) {
    let x = Math.random() * size;
    let y = Math.random() * size;
    let a = Math.random() * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 14; s++) {
      a += rand(-0.7, 0.7);
      x += Math.cos(a) * 7;
      y += Math.sin(a) * 7;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

/** Sobel filter on luminance to derive a tangent-space normal map. */
function normalMap(src: HTMLCanvasElement, strength: number): HTMLCanvasElement {
  const size = src.width;
  const data = src.getContext("2d")!.getImageData(0, 0, size, size).data;
  const lum = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) lum[i] = (data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11) / 255;
  const [out, ctx] = canvas(size);
  const img = ctx.createImageData(size, size);
  const at = (x: number, y: number) => lum[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1)) * strength;
      const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      img.data[i] = (-dx / len) * 127 + 128;
      img.data[i + 1] = (dy / len) * 127 + 128;
      img.data[i + 2] = (1 / len) * 127 + 128;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

export function toTexture(c: HTMLCanvasElement, srgb = true, aniso = 8) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
}

function blockWall(size: number, rows: number, cols: number, base: [number, number, number], mortar: string, vary: number, bevel: boolean) {
  const [c, ctx] = canvas(size);
  ctx.fillStyle = mortar;
  ctx.fillRect(0, 0, size, size);
  const rh = size / rows;
  const bw = size / cols;
  for (let r = 0; r < rows; r++) {
    const off = r % 2 ? bw / 2 : 0;
    for (let i = -1; i <= cols; i++) {
      const v = rand(-vary, vary);
      ctx.fillStyle = `rgb(${base[0] + v},${base[1] + v * 0.9},${base[2] + v * 0.8})`;
      const x = i * bw + off + 3;
      const y = r * rh + 3;
      ctx.fillRect(x, y, bw - 6, rh - 6);
      if (bevel) {
        ctx.fillStyle = "rgba(255,255,255,0.14)";
        ctx.fillRect(x, y, bw - 6, 3);
        ctx.fillStyle = "rgba(0,0,0,0.18)";
        ctx.fillRect(x, y + rh - 10, bw - 6, 4);
      }
    }
  }
  blotches(ctx, size, 60, ["rgba(60,40,20,0.12)", "rgba(255,240,210,0.1)"], size * 0.03, size * 0.16);
  grain(ctx, size, 28);
  return c;
}

function plaster(size: number) {
  const [c, ctx] = canvas(size);
  ctx.fillStyle = "#cdbb9c";
  ctx.fillRect(0, 0, size, size);
  blotches(ctx, size, 110, ["rgba(120,95,65,0.13)", "rgba(255,248,230,0.14)", "rgba(90,70,50,0.08)"], 14, 90);
  cracks(ctx, size, 5, "rgba(80,60,40,0.35)");
  // chipped render revealing the darker coat underneath
  for (let n = 0; n < 4; n++) {
    const cx = rand(40, size - 40), cy = rand(40, size - 40), r = rand(6, 16);
    ctx.fillStyle = "rgba(128,100,72,0.38)";
    ctx.beginPath();
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2;
      const k = r * rand(0.35, 1.1);
      ctx.lineTo(cx + Math.cos(a) * k * 1.5, cy + Math.sin(a) * k);
    }
    ctx.fill();
  }
  grain(ctx, size, 20);
  return c;
}

function concrete(size: number, tone: string) {
  const [c, ctx] = canvas(size);
  ctx.fillStyle = tone;
  ctx.fillRect(0, 0, size, size);
  blotches(ctx, size, 90, ["rgba(0,0,0,0.08)", "rgba(255,255,255,0.07)", "rgba(70,60,40,0.1)"], 10, 80);
  cracks(ctx, size, 4, "rgba(30,30,30,0.35)");
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, size / 2, size / 2);
  ctx.strokeRect(size / 2, size / 2, size / 2, size / 2);
  grain(ctx, size, 34);
  return c;
}

function sand(size: number) {
  const [c, ctx] = canvas(size);
  ctx.fillStyle = "#bfa078";
  ctx.fillRect(0, 0, size, size);
  blotches(ctx, size, 120, ["rgba(110,85,55,0.14)", "rgba(230,205,160,0.18)", "rgba(80,60,40,0.07)"], 8, 70);
  for (let i = 0; i < 700; i++) {
    const v = rand(90, 190);
    ctx.fillStyle = `rgb(${v + 20},${v},${v - 30})`;
    ctx.beginPath();
    ctx.ellipse(Math.random() * size, Math.random() * size, rand(0.6, 2.6), rand(0.6, 2), rand(0, 3), 0, Math.PI * 2);
    ctx.fill();
  }
  grain(ctx, size, 36);
  return c;
}

function crateTex(size: number) {
  const [c, ctx] = canvas(size);
  ctx.fillStyle = "#8a5a2e";
  ctx.fillRect(0, 0, size, size);
  const planks = 5;
  for (let i = 0; i < planks; i++) {
    const v = rand(-14, 14);
    ctx.fillStyle = `rgb(${150 + v},${103 + v},${55 + v * 0.6})`;
    ctx.fillRect(0, (i * size) / planks + 2, size, size / planks - 4);
    ctx.strokeStyle = "rgba(60,35,15,0.35)";
    for (let g = 0; g < 9; g++) {
      const y = (i * size) / planks + rand(5, size / planks - 5);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(size * 0.3, y + rand(-4, 4), size * 0.6, y + rand(-4, 4), size, y + rand(-3, 3));
      ctx.stroke();
    }
  }
  const f = size * 0.11;
  ctx.fillStyle = "#a9773f";
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.rotate(Math.PI / 4);
  ctx.fillRect(-size * 0.62, -f / 2, size * 1.24, f);
  ctx.restore();
  ctx.fillRect(0, 0, size, f);
  ctx.fillRect(0, size - f, size, f);
  ctx.fillRect(0, 0, f, size);
  ctx.fillRect(size - f, 0, f, size);
  ctx.strokeStyle = "rgba(40,22,8,0.75)";
  ctx.lineWidth = 3;
  ctx.strokeRect(f, f, size - f * 2, size - f * 2);
  ctx.strokeRect(1, 1, size - 2, size - 2);
  ctx.fillStyle = "#3b3530";
  for (const x of [f / 2, size - f / 2]) for (const y of [f / 2, size - f / 2, size / 2]) {
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  grain(ctx, size, 24);
  return c;
}

function corrugated(size: number, color: [number, number, number]) {
  const [c, ctx] = canvas(size);
  const ridges = 10;
  for (let x = 0; x < size; x++) {
    const s = Math.sin((x / size) * ridges * Math.PI * 2);
    const k = 1 + Math.sign(s) * Math.pow(Math.abs(s), 0.4) * 0.2;
    ctx.fillStyle = `rgb(${color[0] * k},${color[1] * k},${color[2] * k})`;
    ctx.fillRect(x, 0, 1, size);
  }
  blotches(ctx, size, 40, ["rgba(110,60,25,0.35)", "rgba(0,0,0,0.14)"], 5, 45);
  ctx.fillStyle = "rgba(20,20,20,0.55)";
  ctx.fillRect(0, 0, size, size * 0.04);
  ctx.fillRect(0, size * 0.96, size, size * 0.04);
  grain(ctx, size, 18);
  return c;
}

function sandbags(size: number) {
  const [c, ctx] = canvas(size);
  ctx.fillStyle = "#5b4d33";
  ctx.fillRect(0, 0, size, size);
  const rows = 8;
  const rh = size / rows;
  const bw = size / 2;
  for (let r = 0; r < rows; r++) {
    const off = r % 2 ? bw / 2 : 0;
    for (let x = -bw; x < size + bw; x += bw) {
      const v = rand(-9, 9);
      const g = ctx.createLinearGradient(0, r * rh, 0, (r + 1) * rh);
      g.addColorStop(0, `rgb(${188 + v},${167 + v},${122 + v})`);
      g.addColorStop(1, `rgb(${128 + v},${110 + v},${76 + v})`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(x + off + 2, r * rh + 1.5, bw - 4, rh - 3, rh * 0.42);
      ctx.fill();
      ctx.strokeStyle = "rgba(70,56,34,0.55)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(x + off + 12, r * rh + 4);
      ctx.lineTo(x + off + 12, (r + 1) * rh - 4);
      ctx.moveTo(x + off + 16, r * rh + rh * 0.52);
      ctx.lineTo(x + off + bw - 14, r * rh + rh * 0.56);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  grain(ctx, size, 30);
  return c;
}

function door(size: number) {
  const [c, ctx] = canvas(size);
  ctx.fillStyle = "#5d6e5a";
  ctx.fillRect(0, 0, size, size);
  blotches(ctx, size, 70, ["rgba(120,70,30,0.35)", "rgba(0,0,0,0.15)", "rgba(220,230,200,0.08)"], 6, 60);
  ctx.strokeStyle = "rgba(0,0,0,0.5)";
  ctx.lineWidth = 8;
  for (const x of [0.03, 0.34, 0.66, 0.97]) {
    ctx.beginPath();
    ctx.moveTo(x * size, 0);
    ctx.lineTo(x * size, size);
    ctx.stroke();
  }
  ctx.fillStyle = "#3b4139";
  ctx.fillRect(0, size * 0.15, size, size * 0.07);
  ctx.fillRect(0, size * 0.75, size, size * 0.07);
  ctx.fillStyle = "#9aa296";
  for (let x = 20; x < size; x += 42) for (const y of [0.185, 0.785]) {
    ctx.beginPath();
    ctx.arc(x, y * size, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  grain(ctx, size, 22);
  return c;
}

/** toy-brick plastic: a grid of studs on a coloured plate */
function plastic(size: number, base: [number, number, number]) {
  const [c, ctx] = canvas(size);
  const rgb = (k: number) => `rgb(${Math.min(255, Math.round(base[0] * k))},${Math.min(255, Math.round(base[1] * k))},${Math.min(255, Math.round(base[2] * k))})`;
  ctx.fillStyle = rgb(0.78);
  ctx.fillRect(0, 0, size, size);
  const n = 4, pitch = size / n;
  for (let iy = 0; iy < n; iy++) {
    for (let ix = 0; ix < n; ix++) {
      const cx = (ix + 0.5) * pitch, cy = (iy + 0.5) * pitch, r = pitch * 0.36;
      ctx.fillStyle = rgb(0.5);
      ctx.beginPath();
      ctx.arc(cx, cy + r * 0.18, r, 0, Math.PI * 2);
      ctx.fill();
      const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.1, cx, cy, r);
      g.addColorStop(0, rgb(1.28));
      g.addColorStop(0.55, rgb(1.0));
      g.addColorStop(1, rgb(0.66));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.strokeStyle = "rgba(0,0,0,0.28)";
  ctx.lineWidth = 3;
  for (let i = 0; i <= n; i++) {
    ctx.beginPath(); ctx.moveTo(i * pitch, 0); ctx.lineTo(i * pitch, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * pitch); ctx.lineTo(size, i * pitch); ctx.stroke();
  }
  grain(ctx, size, 9);
  return c;
}

export interface MaterialSet {
  materials: Record<MatKind, THREE.MeshStandardMaterial>;
  ground: THREE.MeshStandardMaterial;
  path: THREE.MeshStandardMaterial;
  site: THREE.MeshStandardMaterial;
  dispose(): void;
}

/** World meters covered by one texture repeat. 0 = fit the texture to each face. */
export const TILE: Record<MatKind, number> = {
  sandstone: 4, plaster: 5, brick: 3, concrete: 4, crate: 0, containerRed: 2.6, containerBlue: 2.6,
  containerGreen: 2.6, sandbag: 2.2, roof: 4, door: 0, trim: 2.5,
  legoRed: 2, legoBlue: 2, legoYellow: 2, legoGreen: 2,
};

export function createMaterials(aniso: number): MaterialSet {
  const textures: THREE.Texture[] = [];
  const mats: THREE.Material[] = [];
  const make = (c: HTMLCanvasElement, opts: { rough?: number; metal?: number; bump?: number; env?: number } = {}) => {
    const map = toTexture(c, true, aniso);
    const nm = toTexture(normalMap(c, opts.bump ?? 1.6), false, aniso);
    textures.push(map, nm);
    const m = new THREE.MeshStandardMaterial({
      map, normalMap: nm, roughness: opts.rough ?? 0.92, metalness: opts.metal ?? 0, envMapIntensity: opts.env ?? 0.45,
    });
    mats.push(m);
    return m;
  };

  const sandstone = make(blockWall(512, 8, 5, [196, 164, 118], "#8b7354", 22, true), { bump: 2.2 });
  const materials: Record<MatKind, THREE.MeshStandardMaterial> = {
    sandstone,
    plaster: make(plaster(512), { bump: 1.2 }),
    brick: make(blockWall(512, 16, 7, [156, 92, 66], "#b3a08a", 24, false), { bump: 2.0 }),
    concrete: make(concrete(256, "#8f8a80")),
    crate: make(crateTex(256), { rough: 0.8, bump: 2.4 }),
    containerRed: make(corrugated(256, [146, 56, 40]), { rough: 0.55, metal: 0.5, bump: 1.4, env: 0.9 }),
    containerBlue: make(corrugated(256, [48, 90, 120]), { rough: 0.55, metal: 0.5, bump: 1.4, env: 0.9 }),
    containerGreen: make(corrugated(256, [84, 104, 66]), { rough: 0.6, metal: 0.45, bump: 1.4, env: 0.9 }),
    sandbag: make(sandbags(256), { bump: 1.8 }),
    roof: make(concrete(256, "#5b5148")),
    door: make(door(256), { rough: 0.6, metal: 0.45, env: 0.8 }),
    trim: make(concrete(256, "#9a7f60")),
    legoRed: make(plastic(256, [214, 58, 52]), { rough: 0.34, bump: 1.4, env: 1.1 }),
    legoBlue: make(plastic(256, [48, 112, 214]), { rough: 0.34, bump: 1.4, env: 1.1 }),
    legoYellow: make(plastic(256, [238, 196, 44]), { rough: 0.34, bump: 1.4, env: 1.1 }),
    legoGreen: make(plastic(256, [64, 160, 86]), { rough: 0.34, bump: 1.4, env: 1.1 }),
  };

  const groundSand = make(sand(512), { bump: 1.0, rough: 1 });
  const path = make(concrete(512, "#9d9280"), { bump: 1.4 });
  const site = make(blockWall(256, 4, 4, [160, 140, 112], "#6e604c", 14, true), { bump: 1.8 });

  return {
    materials,
    ground: groundSand,
    path,
    site,
    dispose() {
      textures.forEach((t) => t.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}

export function letterTexture(text: string, color: string, bg: boolean) {
  const [c, ctx] = canvas(256);
  if (bg) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(128, 128, 108, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = color;
  ctx.font = `900 ${text.length > 1 ? 80 : 168}px Impact, 'Arial Black', sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 128, 138);
  // weathering
  ctx.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = `rgba(0,0,0,${rand(0.3, 0.9)})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, rand(1, 5), rand(1, 4));
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function softDot() {
  const [c, ctx] = canvas(64);
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.75)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function bulletHole() {
  const [c, ctx] = canvas(64);
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, "rgba(5,4,3,1)");
  g.addColorStop(0.25, "rgba(20,16,12,0.95)");
  g.addColorStop(0.45, "rgba(90,75,55,0.55)");
  g.addColorStop(1, "rgba(60,50,40,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = "rgba(20,15,10,0.6)";
  for (let i = 0; i < 7; i++) {
    const a = Math.random() * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(32 + Math.cos(a) * 5, 32 + Math.sin(a) * 5);
    ctx.lineTo(32 + Math.cos(a) * rand(12, 26), 32 + Math.sin(a) * rand(12, 26));
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function muzzleStar() {
  const [c, ctx] = canvas(128);
  ctx.translate(64, 64);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 62);
  g.addColorStop(0, "rgba(255,255,235,1)");
  g.addColorStop(0.2, "rgba(255,214,120,0.95)");
  g.addColorStop(0.55, "rgba(255,130,30,0.45)");
  g.addColorStop(1, "rgba(255,90,0,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const r = i % 2 ? 18 : rand(34, 62);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function windowTexture(lit: boolean) {
  const [c, ctx] = canvas(128, 160);
  ctx.fillStyle = "#4a3a2a";
  ctx.fillRect(0, 0, 128, 160);
  const g = ctx.createLinearGradient(0, 0, 128, 160);
  if (lit) {
    g.addColorStop(0, "#ffdd99");
    g.addColorStop(1, "#c98a3a");
  } else {
    g.addColorStop(0, "#5b7488");
    g.addColorStop(0.5, "#1a232c");
    g.addColorStop(1, "#2c3844");
  }
  ctx.fillStyle = g;
  ctx.fillRect(12, 12, 104, 136);
  ctx.fillStyle = "#4a3a2a";
  ctx.fillRect(60, 12, 8, 136);
  ctx.fillRect(12, 70, 104, 8);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
