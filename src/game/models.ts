import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clamp, damp, smooth } from "./math";
import { isNade, NADE_COLOR } from "./nades";
import type { NadeKind, Team, WeaponId } from "./types";

type V3 = [number, number, number];
interface Part {
  g: THREE.BufferGeometry;
  c: number;
  p?: V3;
  r?: V3;
}

export function mergeParts(parts: Part[]): THREE.BufferGeometry {
  const color = new THREE.Color();
  const geos = parts.map(({ g: source, c, p, r }) => {
    const g = source.index ? source.toNonIndexed() : source;
    if (g !== source) source.dispose();
    if (r) {
      g.rotateX(r[0]);
      g.rotateY(r[1]);
      g.rotateZ(r[2]);
    }
    if (p) g.translate(p[0], p[1], p[2]);
    color.setHex(c);
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) arr.set([color.r, color.g, color.b], i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
    return g;
  });
  const merged = mergeGeometries(geos, false)!;
  geos.forEach((g) => g.dispose());
  return merged;
}

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
/** softened box, used for weapons seen up close */
const rbox = (w: number, h: number, d: number) => {
  const r = Math.min(w, h, d) * 0.3;
  return r > 0.0025 ? new RoundedBoxGeometry(w, h, d, 1, r) : box(w, h, d);
};
/** cylinder along the Z axis (barrels, tubes) */
const tube = (r: number, len: number, r2 = r) => new THREE.CylinderGeometry(r, r2, len, 10).rotateX(Math.PI / 2);
const ball = (r: number) => new THREE.SphereGeometry(r, 14, 10);

/** Capsule stretched between two points (limbs). */
function limb(from: V3, to: V3, radius: number, c: number): Part {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const dir = b.clone().sub(a);
  const len = dir.length();
  const g = new THREE.CapsuleGeometry(radius, Math.max(0.01, len), 4, 10);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  g.applyQuaternion(q);
  const mid = a.add(b).multiplyScalar(0.5);
  g.translate(mid.x, mid.y, mid.z);
  return { g, c };
}

export interface WeaponModel {
  geo: THREE.BufferGeometry;
  muzzle: THREE.Vector3;
}

/** anything that can be in the hands: a weapon or a grenade */
export type HeldItem = WeaponId | NadeKind;

const weaponCache = new Map<HeldItem, WeaponModel>();

export function weaponModel(id: HeldItem): WeaponModel {
  const cached = weaponCache.get(id);
  if (cached) return cached;
  const BLK = 0x232528, DARK = 0x17181a, GUN = 0x34373c, WOOD = 0x8a4b23, BAKE = 0x6b3316, GREEN = 0x4b5a34, STEEL = 0xaeb3ba;
  let parts: Part[] = [];
  let muzzle: V3 = [0, 0.04, -0.2];
  switch (id) {
    case "p9":
      parts = [
        { g: rbox(0.036, 0.04, 0.2), c: 0x2a2d31, p: [0, 0.046, -0.05] },
        { g: rbox(0.032, 0.026, 0.16), c: 0x3a3d42, p: [0, 0.016, -0.035] },
        { g: rbox(0.032, 0.11, 0.05), c: BLK, r: [0.24, 0, 0], p: [0, -0.043, 0.028] },
        { g: rbox(0.008, 0.008, 0.055), c: BLK, p: [0, -0.012, -0.028] },
        { g: rbox(0.008, 0.03, 0.008), c: BLK, p: [0, 0.0, -0.055] },
        { g: rbox(0.007, 0.012, 0.008), c: DARK, p: [0, 0.072, -0.14] },
        { g: rbox(0.026, 0.012, 0.01), c: DARK, p: [0, 0.072, 0.04] },
        { g: tube(0.008, 0.012), c: DARK, p: [0, 0.046, -0.155] },
      ];
      muzzle = [0, 0.046, -0.17];
      break;
    case "talon":
      parts = [
        { g: rbox(0.044, 0.056, 0.26), c: STEEL, p: [0, 0.052, -0.07] },
        { g: rbox(0.02, 0.014, 0.24), c: 0x8b9097, p: [0, 0.086, -0.08] },
        { g: rbox(0.038, 0.03, 0.18), c: 0x8b9097, p: [0, 0.012, -0.04] },
        { g: rbox(0.04, 0.125, 0.058), c: 0x3b2a1e, r: [0.24, 0, 0], p: [0, -0.05, 0.035] },
        { g: rbox(0.009, 0.009, 0.06), c: GUN, p: [0, -0.02, -0.03] },
        { g: rbox(0.009, 0.034, 0.009), c: GUN, p: [0, -0.005, -0.06] },
        { g: rbox(0.008, 0.014, 0.012), c: DARK, p: [0, 0.098, -0.19] },
        { g: rbox(0.028, 0.014, 0.012), c: DARK, p: [0, 0.098, 0.05] },
        { g: tube(0.012, 0.015), c: DARK, p: [0, 0.052, -0.2] },
      ];
      muzzle = [0, 0.052, -0.215];
      break;
    case "viper":
      parts = [
        { g: rbox(0.052, 0.078, 0.23), c: 0x2b2e33, p: [0, 0.035, -0.05] },
        { g: tube(0.024, 0.11), c: 0x1c1e21, p: [0, 0.04, -0.21] },
        { g: tube(0.01, 0.06), c: DARK, p: [0, 0.04, -0.29] },
        { g: rbox(0.028, 0.18, 0.042), c: DARK, r: [-0.06, 0, 0], p: [0, -0.078, -0.08] },
        { g: rbox(0.032, 0.095, 0.042), c: BLK, r: [0.3, 0, 0], p: [0, -0.04, 0.045] },
        { g: rbox(0.012, 0.012, 0.17), c: GUN, p: [0.018, 0.052, 0.15] },
        { g: rbox(0.012, 0.012, 0.17), c: GUN, p: [-0.018, 0.052, 0.15] },
        { g: rbox(0.048, 0.08, 0.018), c: DARK, p: [0, 0.028, 0.235] },
        { g: rbox(0.012, 0.028, 0.012), c: DARK, p: [0, 0.088, -0.14] },
        { g: rbox(0.028, 0.024, 0.012), c: DARK, p: [0, 0.086, 0.03] },
        { g: rbox(0.018, 0.012, 0.18), c: DARK, p: [0, 0.08, -0.05] },
      ];
      muzzle = [0, 0.04, -0.325];
      break;
    case "hornet":
      parts = [
        { g: rbox(0.056, 0.092, 0.3), c: 0x46493d, p: [0, 0.035, -0.07] },
        { g: rbox(0.022, 0.014, 0.27), c: DARK, p: [0, 0.089, -0.07] },
        { g: rbox(0.034, 0.2, 0.058), c: 0x24251f, r: [-0.04, 0, 0], p: [0, -0.098, -0.11] },
        { g: rbox(0.032, 0.095, 0.044), c: BLK, r: [0.3, 0, 0], p: [0, -0.045, 0.045] },
        { g: rbox(0.03, 0.078, 0.17), c: 0x2e3029, p: [0, 0.018, 0.165] },
        { g: rbox(0.042, 0.1, 0.02), c: DARK, p: [0, 0.008, 0.255] },
        { g: tube(0.015, 0.09), c: DARK, p: [0, 0.035, -0.26] },
        { g: rbox(0.01, 0.03, 0.012), c: DARK, p: [0, 0.108, -0.19] },
        { g: rbox(0.028, 0.026, 0.012), c: DARK, p: [0, 0.106, 0.04] },
        { g: rbox(0.03, 0.07, 0.035), c: BLK, p: [0, -0.04, -0.19] },
      ];
      muzzle = [0, 0.035, -0.31];
      break;
    case "kestrel":
      parts = [
        { g: rbox(0.048, 0.068, 0.25), c: 0x2b2b2e, p: [0, 0.03, -0.03] },
        { g: rbox(0.04, 0.022, 0.23), c: 0x37373a, p: [0, 0.074, -0.03] },
        { g: rbox(0.05, 0.05, 0.17), c: WOOD, p: [0, 0.025, -0.24] },
        { g: rbox(0.036, 0.03, 0.15), c: WOOD, p: [0, 0.066, -0.235] },
        { g: tube(0.012, 0.09), c: GUN, p: [0, 0.066, -0.355] },
        { g: tube(0.011, 0.21), c: DARK, p: [0, 0.035, -0.42] },
        { g: rbox(0.012, 0.06, 0.018), c: DARK, p: [0, 0.062, -0.485] },
        { g: tube(0.017, 0.05), c: DARK, p: [0, 0.035, -0.54] },
        { g: rbox(0.03, 0.08, 0.058), c: BAKE, r: [-0.16, 0, 0], p: [0, -0.033, -0.078] },
        { g: rbox(0.03, 0.072, 0.058), c: BAKE, r: [-0.38, 0, 0], p: [0, -0.096, -0.097] },
        { g: rbox(0.03, 0.064, 0.058), c: BAKE, r: [-0.62, 0, 0], p: [0, -0.148, -0.128] },
        { g: rbox(0.032, 0.102, 0.044), c: WOOD, r: [0.36, 0, 0], p: [0, -0.047, 0.066] },
        { g: rbox(0.038, 0.058, 0.22), c: WOOD, r: [0.13, 0, 0], p: [0, 0.0, 0.2] },
        { g: rbox(0.042, 0.105, 0.022), c: 0x3a2416, p: [0, -0.016, 0.31] },
        { g: rbox(0.018, 0.02, 0.02), c: DARK, p: [0, 0.092, 0.06] },
      ];
      muzzle = [0, 0.035, -0.575];
      break;
    case "sentinel":
      parts = [
        { g: rbox(0.048, 0.072, 0.21), c: 0x26292d, p: [0, 0.035, -0.02] },
        { g: rbox(0.056, 0.058, 0.23), c: 0x3a3e43, p: [0, 0.038, -0.24] },
        { g: rbox(0.062, 0.012, 0.21), c: DARK, p: [0, 0.038, -0.24] },
        { g: rbox(0.024, 0.014, 0.45), c: DARK, p: [0, 0.079, -0.12] },
        { g: rbox(0.042, 0.042, 0.066), c: 0x1a1b1e, p: [0, 0.108, -0.035] },
        { g: rbox(0.03, 0.03, 0.006), c: 0x8e2222, p: [0, 0.11, -0.071] },
        { g: tube(0.011, 0.15), c: DARK, p: [0, 0.04, -0.42] },
        { g: tube(0.016, 0.048), c: DARK, p: [0, 0.04, -0.5] },
        { g: rbox(0.01, 0.055, 0.012), c: DARK, p: [0, 0.092, -0.34] },
        { g: rbox(0.03, 0.17, 0.058), c: 0x303338, r: [-0.2, 0, 0], p: [0, -0.078, -0.078] },
        { g: rbox(0.032, 0.098, 0.044), c: BLK, r: [0.36, 0, 0], p: [0, -0.045, 0.058] },
        { g: tube(0.019, 0.15), c: GUN, p: [0, 0.038, 0.155] },
        { g: rbox(0.042, 0.085, 0.09), c: BLK, p: [0, 0.016, 0.24] },
        { g: rbox(0.046, 0.11, 0.018), c: DARK, p: [0, 0.008, 0.29] },
      ];
      muzzle = [0, 0.04, -0.53];
      break;
    case "longbow":
      parts = [
        { g: rbox(0.058, 0.072, 0.42), c: GREEN, p: [0, 0.015, -0.06] },
        { g: rbox(0.052, 0.048, 0.2), c: GREEN, p: [0, 0.012, -0.36] },
        { g: tube(0.015, 0.44), c: 0x1c1e1f, p: [0, 0.036, -0.64] },
        { g: rbox(0.036, 0.036, 0.062), c: DARK, p: [0, 0.036, -0.87] },
        { g: tube(0.025, 0.27), c: 0x16171a, p: [0, 0.102, -0.05] },
        { g: tube(0.035, 0.065, 0.026), c: 0x16171a, p: [0, 0.102, -0.21] },
        { g: tube(0.026, 0.05, 0.032), c: 0x16171a, p: [0, 0.102, 0.11] },
        { g: rbox(0.044, 0.044, 0.004), c: 0x2c5c8a, p: [0, 0.102, -0.244] },
        { g: rbox(0.016, 0.032, 0.022), c: DARK, p: [0, 0.066, -0.12] },
        { g: rbox(0.016, 0.032, 0.022), c: DARK, p: [0, 0.066, 0.03] },
        { g: tube(0.007, 0.05), c: STEEL, r: [0, Math.PI / 2, 0], p: [0.048, 0.04, 0.07] },
        { g: ball(0.014), c: DARK, p: [0.076, 0.034, 0.07] },
        { g: rbox(0.034, 0.072, 0.072), c: 0x1d1f1c, p: [0, -0.046, -0.05] },
        { g: rbox(0.034, 0.102, 0.046), c: GREEN, r: [0.36, 0, 0], p: [0, -0.046, 0.095] },
        { g: rbox(0.048, 0.092, 0.22), c: GREEN, p: [0, -0.006, 0.255] },
        { g: rbox(0.036, 0.028, 0.11), c: 0x3a4628, p: [0, 0.052, 0.23] },
        { g: rbox(0.052, 0.125, 0.022), c: DARK, p: [0, -0.012, 0.375] },
        { g: tube(0.007, 0.17), c: GUN, p: [0.022, -0.03, -0.37] },
        { g: tube(0.007, 0.17), c: GUN, p: [-0.022, -0.03, -0.37] },
      ];
      muzzle = [0, 0.036, -0.91];
      break;
    case "knife":
      parts = [
        { g: rbox(0.007, 0.036, 0.17), c: 0xd8dde3, p: [0, 0.035, -0.13] },
        { g: rbox(0.0072, 0.026, 0.045), c: 0xd8dde3, r: [0.45, 0, 0], p: [0, 0.042, -0.228] },
        { g: rbox(0.008, 0.006, 0.16), c: 0x8e959d, p: [0, 0.052, -0.12] },
        { g: rbox(0.022, 0.064, 0.013), c: 0x333333, p: [0, 0.022, -0.04] },
        { g: rbox(0.024, 0.032, 0.115), c: 0x2b2018, p: [0, 0.016, 0.022] },
        { g: rbox(0.028, 0.036, 0.015), c: 0x444444, p: [0, 0.016, 0.085] },
      ];
      muzzle = [0, 0.035, -0.25];
      break;
    case "frag":
    case "flash":
    case "smoke":
    case "fire": {
      const body = parseInt(NADE_COLOR[id].slice(1), 16);
      const can = (r: number, h: number, y: number, c: number): Part => ({ g: new THREE.CylinderGeometry(r, r, h, 16), c, p: [0, y, 0] });
      parts = [
        // round for the frag grenade, a can with dark rims for the others
        ...(id === "frag"
          ? [{ g: ball(0.05), c: body }, { g: new THREE.TorusGeometry(0.049, 0.004, 6, 18).rotateX(Math.PI / 2), c: 0x3d4a20 }]
          : [can(0.036, 0.1, 0, body), can(0.038, 0.012, -0.05, DARK), can(0.038, 0.012, 0.05, DARK)]),
        can(0.018, 0.03, 0.066, STEEL),
        { g: rbox(0.014, 0.085, 0.008), c: STEEL, r: [0, 0, 0.12], p: [0.043, 0.036, 0] },
        { g: new THREE.TorusGeometry(0.014, 0.0025, 6, 14), c: 0xc9a227, p: [-0.03, 0.068, 0] },
      ];
      muzzle = [0, 0, 0];
      break;
    }
  }
  const model = { geo: mergeParts(parts), muzzle: new THREE.Vector3(...muzzle) };
  weaponCache.set(id, model);
  return model;
}

export const gunMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55 });
export const clothMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.06 });

export const TEAM_PALETTE: Record<Team, { uniform: number; vest: number; pants: number; head: number; accent: number; glove: number; sleeve: number }> = {
  attackers: { uniform: 0x8c7350, vest: 0x51432e, pants: 0x6a5940, head: 0x2e2822, accent: 0xe2781f, glove: 0x2a241d, sleeve: 0x8c7350 },
  defenders: { uniform: 0x34435c, vest: 0x1d2433, pants: 0x2a3447, head: 0x2b3546, accent: 0x2f9dff, glove: 0x15181d, sleeve: 0x34435c },
};

export type HoldType = "rifle" | "pistol" | "knife";
/** grenades are held like the knife: in one hand */
export const holdType = (id: HeldItem): HoldType => (id === "knife" || isNade(id) ? "knife" : id === "p9" || id === "talon" ? "pistol" : "rifle");

const geoCache = new Map<string, THREE.BufferGeometry>();
function cachedGeo(key: string, build: () => Part[]) {
  let g = geoCache.get(key);
  if (!g) {
    g = mergeParts(build());
    geoCache.set(key, g);
  }
  return g;
}

function legGeo(team: Team) {
  const c = TEAM_PALETTE[team];
  return cachedGeo(`leg-${team}`, () => [
    limb([0, -0.04, 0], [0, -0.44, -0.01], 0.092, c.pants),
    limb([0, -0.46, -0.01], [0, -0.8, 0.01], 0.072, c.pants),
    { g: box(0.15, 0.09, 0.2), c: 0x1f1b17, p: [0, -0.87, -0.035] },
    { g: box(0.13, 0.13, 0.13), c: 0x1f1b17, p: [0, -0.8, 0.005] },
    { g: box(0.13, 0.12, 0.05), c: c.vest, p: [0, -0.45, -0.085] },
  ]);
}

function torsoGeo(team: Team) {
  const c = TEAM_PALETTE[team];
  return cachedGeo(`torso-${team}`, () => [
    { g: new THREE.CapsuleGeometry(0.18, 0.28, 4, 12).scale(1.18, 1, 0.78), c: c.uniform, p: [0, 0.28, 0] },
    { g: box(0.4, 0.36, 0.3), c: c.vest, p: [0, 0.32, 0] },
    { g: box(0.11, 0.13, 0.07), c: c.vest, p: [-0.11, 0.21, -0.17] },
    { g: box(0.11, 0.13, 0.07), c: c.vest, p: [0.03, 0.21, -0.17] },
    { g: box(0.09, 0.11, 0.06), c: c.head, p: [0.14, 0.23, -0.17] },
    { g: box(0.38, 0.07, 0.27), c: 0x1d1a16, p: [0, 0.03, 0] },
    { g: box(0.2, 0.22, 0.12), c: c.vest, p: [0, 0.34, 0.2] },
    { g: box(0.1, 0.06, 0.305), c: c.accent, p: [0, 0.47, 0] },
    { g: box(0.34, 0.1, 0.22), c: c.pants, p: [0, -0.04, 0] },
  ]);
}

function headGeo(team: Team) {
  const c = TEAM_PALETTE[team];
  return cachedGeo(`head-${team}`, () => {
    const parts: Part[] = [
      { g: new THREE.CylinderGeometry(0.058, 0.07, 0.1, 10), c: 0x9e6f52, p: [0, 0.0, 0] },
      { g: ball(0.122).scale(0.95, 1.05, 1), c: team === "attackers" ? c.head : 0xb5835f, p: [0, 0.12, 0] },
    ];
    if (team === "attackers") {
      parts.push(
        { g: box(0.16, 0.042, 0.03), c: 0xb5835f, p: [0, 0.135, -0.11] },
        { g: box(0.022, 0.016, 0.01), c: 0x14100c, p: [-0.04, 0.137, -0.128] },
        { g: box(0.022, 0.016, 0.01), c: 0x14100c, p: [0.04, 0.137, -0.128] },
        { g: new THREE.TorusGeometry(0.11, 0.028, 6, 18).rotateX(Math.PI / 2), c: c.accent, p: [0, 0.035, 0] },
      );
    } else {
      parts.push(
        { g: new THREE.SphereGeometry(0.145, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), c: c.head, p: [0, 0.13, 0] },
        { g: box(0.2, 0.05, 0.035), c: 0x0b1620, p: [0, 0.128, -0.118] },
        { g: box(0.2, 0.012, 0.04), c: c.accent, p: [0, 0.165, -0.12] },
        { g: box(0.04, 0.08, 0.06), c: 0x151a22, p: [0.13, 0.11, 0] },
        { g: box(0.04, 0.08, 0.06), c: 0x151a22, p: [-0.13, 0.11, 0] },
        { g: box(0.11, 0.05, 0.05), c: c.vest, p: [0, 0.055, -0.1] },
      );
    }
    return parts;
  });
}

/** Arms in the aim group's local space (origin at chest). */
function armsGeo(team: Team, hold: HoldType) {
  const c = TEAM_PALETTE[team];
  return cachedGeo(`arms-${team}-${hold}`, () => {
    const shoulderR: V3 = [0.23, 0.02, 0.02];
    const shoulderL: V3 = [-0.23, 0.02, 0.02];
    let elbowR: V3, handR: V3, elbowL: V3, handL: V3;
    if (hold === "rifle") {
      elbowR = [0.24, -0.2, -0.06]; handR = [0.09, -0.11, -0.2];
      elbowL = [-0.18, -0.19, -0.24]; handL = [0.05, -0.08, -0.45];
    } else if (hold === "pistol") {
      elbowR = [0.2, -0.13, -0.2]; handR = [0.05, -0.06, -0.42];
      elbowL = [-0.18, -0.14, -0.22]; handL = [0.01, -0.08, -0.41];
    } else {
      elbowR = [0.26, -0.2, -0.06]; handR = [0.17, -0.16, -0.3];
      elbowL = [-0.28, -0.24, -0.02]; handL = [-0.22, -0.44, -0.1];
    }
    return [
      limb(shoulderR, elbowR, 0.064, c.sleeve),
      limb(elbowR, handR, 0.05, c.sleeve),
      limb(shoulderL, elbowL, 0.064, c.sleeve),
      limb(elbowL, handL, 0.05, c.sleeve),
      { g: ball(0.052), c: c.glove, p: handR },
      { g: ball(0.052), c: c.glove, p: handL },
      { g: box(0.1, 0.09, 0.1), c: c.accent, p: [-0.235, -0.04, 0.0] },
    ];
  });
}

const HOLD_OFFSET: Record<HoldType, V3> = {
  rifle: [0.08, -0.07, -0.24],
  pistol: [0.035, -0.035, -0.44],
  knife: [0.17, -0.15, -0.33],
};

let markerTex: THREE.CanvasTexture | null = null;
function markerTexture() {
  if (markerTex) return markerTex;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.strokeStyle = "rgba(0,0,0,0.8)";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(8, 14);
  ctx.lineTo(56, 14);
  ctx.lineTo(32, 52);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  markerTex = new THREE.CanvasTexture(c);
  return markerTex;
}

export interface SoldierState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  speed: number;
  crouch: number;
  onGround: boolean;
  alive: boolean;
  deadFor: number;
  deathDir: number;
  weapon: HeldItem;
  reloading: boolean;
  planting: boolean;
}

export class SoldierModel {
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  private legL: THREE.Mesh;
  private legR: THREE.Mesh;
  private upper = new THREE.Group();
  private head: THREE.Mesh;
  private aim = new THREE.Group();
  private arms: THREE.Mesh;
  private gun: THREE.Mesh;
  private weaponId: HeldItem = "p9";
  private phase = 0;
  private amp = 0;
  private recoil = 0;
  readonly marker: THREE.Sprite;

  constructor(private team: Team) {
    const mk = (g: THREE.BufferGeometry, m: THREE.Material = clothMaterial) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    };
    this.legL = mk(legGeo(team));
    this.legR = mk(legGeo(team));
    this.legL.position.set(-0.12, 0.92, 0);
    this.legR.position.set(0.12, 0.92, 0);
    const torso = mk(torsoGeo(team));
    this.head = mk(headGeo(team));
    this.head.position.set(0, 0.62, 0);
    this.arms = mk(armsGeo(team, "pistol"));
    this.gun = mk(weaponModel("p9").geo, gunMaterial);
    this.gun.position.set(...HOLD_OFFSET.pistol);
    this.aim.position.set(0, 0.45, 0);
    this.aim.add(this.arms, this.gun);
    this.upper.position.set(0, 0.92, 0);
    this.upper.add(torso, this.head, this.aim);
    this.body.add(this.legL, this.legR, this.upper);
    this.root.add(this.body);

    const mat = new THREE.SpriteMaterial({
      map: markerTexture(), color: team === "attackers" ? 0xffa020 : 0x38bdf8, depthTest: false, depthWrite: false,
      sizeAttenuation: false, transparent: true, fog: false, toneMapped: false,
    });
    this.marker = new THREE.Sprite(mat);
    this.marker.scale.set(0.018, 0.018, 1);
    this.marker.position.set(0, 2.15, 0);
    this.marker.renderOrder = 10;
    this.root.add(this.marker);
  }

  setLayers(bodyLayer: number, markerLayer: number) {
    this.body.traverse((o) => o.layers.set(bodyLayer));
    this.marker.layers.set(markerLayer);
  }

  private setWeapon(id: HeldItem) {
    if (id === this.weaponId) return;
    this.weaponId = id;
    const hold = holdType(id);
    this.arms.geometry = armsGeo(this.team, hold);
    this.gun.geometry = weaponModel(id).geo;
    this.gun.position.set(...HOLD_OFFSET[hold]);
    // a grenade sits on top of the fist
    if (isNade(id)) this.gun.position.y += 0.06;
  }

  kick() {
    this.recoil = 1;
  }

  muzzleWorld(out: THREE.Vector3) {
    out.copy(weaponModel(this.weaponId).muzzle);
    return this.gun.localToWorld(out);
  }

  update(s: SoldierState, dt: number) {
    this.setWeapon(s.weapon);
    this.root.position.set(s.x, s.y, s.z);
    this.root.rotation.y = s.yaw;
    this.marker.visible = s.alive;

    if (!s.alive) {
      const k = smooth(clamp(s.deadFor / 0.55, 0, 1));
      this.body.rotation.x = k * (Math.PI / 2 - 0.04) * s.deathDir;
      this.body.position.y = k * 0.16;
      this.aim.rotation.x = -0.6 * k;
      this.head.rotation.x = 0.3 * k * s.deathDir;
      this.legL.rotation.x = 0.15 * k;
      this.legR.rotation.x = -0.1 * k;
      this.legL.scale.y = this.legR.scale.y = 1;
      return;
    }
    this.body.rotation.x = 0;
    this.body.position.y = 0;

    const target = s.onGround ? clamp(s.speed / 4.5, 0, 1) : 0.25;
    this.amp = damp(this.amp, target, 10, dt);
    this.phase += dt * Math.max(s.speed, 0.5) * 2.3;
    const swing = Math.sin(this.phase) * 0.72 * this.amp;
    const crouch = s.crouch;
    this.legL.position.y = this.legR.position.y = 0.92 - 0.34 * crouch;
    this.legL.scale.y = this.legR.scale.y = 1 - 0.36 * crouch;
    this.legL.rotation.x = swing + 0.5 * crouch + (s.onGround ? 0 : 0.5);
    this.legR.rotation.x = -swing - 0.25 * crouch - (s.onGround ? 0 : 0.2);
    this.upper.position.y = 0.92 - 0.36 * crouch + Math.abs(Math.cos(this.phase)) * 0.03 * this.amp;
    this.upper.rotation.x = -0.16 * crouch - (s.planting ? 0.55 : 0);
    this.recoil = damp(this.recoil, 0, 14, dt);
    const reloadDip = s.reloading ? -0.45 : 0;
    this.aim.rotation.x = damp(this.aim.rotation.x, s.planting ? -0.7 : s.pitch + reloadDip + this.recoil * 0.09, 18, dt);
    this.aim.position.z = this.recoil * 0.035;
    this.head.rotation.x = clamp(s.pitch * 0.55, -0.6, 0.6);
  }

  dispose() {
    (this.marker.material as THREE.Material).dispose();
  }
}
