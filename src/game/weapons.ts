import type { WeaponId } from "./types";

export type ShotSound = "pistol" | "heavy" | "smg" | "rifle" | "sniper" | "knife";

export interface WeaponDef {
  id: WeaponId;
  name: string;
  category: "Pistol" | "SMG" | "Rifle" | "Sniper" | "Melee";
  slot: "primary" | "secondary" | "knife";
  damage: number;
  /** fraction of damage that passes through body armor */
  armorPen: number;
  interval: number;
  auto: boolean;
  mag: number;
  reserve: number;
  reload: number;
  draw: number;
  /** muzzle velocity, m/s */
  velocity: number;
  /** damage multiplier per 10 meters */
  falloff: number;
  spread: number;
  scopedSpread: number;
  moveSpread: number;
  bloom: number;
  bloomMax: number;
  recoilUp: number;
  recoilSide: number;
  recovery: number;
  speed: number;
  /** meters of penetrable material the round can pass through */
  penetration: number;
  /** FOV multiplier per zoom level */
  zoom: number[];
  sound: ShotSound;
  stats: { damage: number; rate: number; control: number; range: number };
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  knife: {
    id: "knife", name: "Combat Knife", category: "Melee", slot: "knife",
    damage: 42, armorPen: 0.85, interval: 0.55, auto: true, mag: 1, reserve: 0, reload: 0, draw: 0.3,
    velocity: 0, falloff: 1, spread: 0, scopedSpread: 0, moveSpread: 0, bloom: 0, bloomMax: 0,
    recoilUp: 0, recoilSide: 0, recovery: 8, speed: 5.7, penetration: 0, zoom: [], sound: "knife", stats: { damage: 40, rate: 35, control: 100, range: 3 },
  },
  p9: {
    id: "p9", name: "P9 Sidearm", category: "Pistol", slot: "secondary",
    damage: 29, armorPen: 0.6, interval: 0.14, auto: false, mag: 17, reserve: 68, reload: 1.9, draw: 0.35,
    velocity: 375, falloff: 0.93, spread: 0.006, scopedSpread: 0.006, moveSpread: 0.022, bloom: 0.011, bloomMax: 0.05,
    recoilUp: 0.016, recoilSide: 0.006, recovery: 9, speed: 5.3, penetration: 0.3, zoom: [0.82], sound: "pistol", stats: { damage: 32, rate: 55, control: 82, range: 40 },
  },
  talon: {
    id: "talon", name: "Desert Talon", category: "Pistol", slot: "secondary",
    damage: 54, armorPen: 0.92, interval: 0.27, auto: false, mag: 7, reserve: 35, reload: 2.2, draw: 0.45,
    velocity: 470, falloff: 0.91, spread: 0.0042, scopedSpread: 0.0042, moveSpread: 0.055, bloom: 0.032, bloomMax: 0.09,
    recoilUp: 0.05, recoilSide: 0.012, recovery: 6.5, speed: 5.0, penetration: 0.7, zoom: [0.82], sound: "heavy", stats: { damage: 62, rate: 30, control: 40, range: 55 },
  },
  viper: {
    id: "viper", name: "Viper MP9", category: "SMG", slot: "primary",
    damage: 26, armorPen: 0.62, interval: 0.07, auto: true, mag: 30, reserve: 120, reload: 2.1, draw: 0.5,
    velocity: 400, falloff: 0.87, spread: 0.008, scopedSpread: 0.008, moveSpread: 0.012, bloom: 0.0035, bloomMax: 0.034,
    recoilUp: 0.0085, recoilSide: 0.0055, recovery: 8, speed: 5.3, penetration: 0.35, zoom: [0.8], sound: "smg", stats: { damage: 28, rate: 95, control: 75, range: 35 },
  },
  hornet: {
    id: "hornet", name: "Hornet .45", category: "SMG", slot: "primary",
    damage: 34, armorPen: 0.66, interval: 0.1, auto: true, mag: 25, reserve: 100, reload: 2.4, draw: 0.55,
    velocity: 385, falloff: 0.86, spread: 0.007, scopedSpread: 0.007, moveSpread: 0.018, bloom: 0.0045, bloomMax: 0.038,
    recoilUp: 0.012, recoilSide: 0.0065, recovery: 7.5, speed: 5.05, penetration: 0.45, zoom: [0.8], sound: "smg", stats: { damage: 36, rate: 70, control: 70, range: 40 },
  },
  kestrel: {
    id: "kestrel", name: "Kestrel AR-47", category: "Rifle", slot: "primary",
    damage: 36, armorPen: 0.775, interval: 0.1, auto: true, mag: 30, reserve: 90, reload: 2.45, draw: 0.65,
    velocity: 715, falloff: 0.98, spread: 0.0034, scopedSpread: 0.0034, moveSpread: 0.075, bloom: 0.0055, bloomMax: 0.042,
    recoilUp: 0.0165, recoilSide: 0.0105, recovery: 6.5, speed: 4.65, penetration: 1.0, zoom: [0.72], sound: "rifle", stats: { damage: 72, rate: 65, control: 38, range: 80 },
  },
  sentinel: {
    id: "sentinel", name: "M4 Sentinel", category: "Rifle", slot: "primary",
    damage: 32, armorPen: 0.71, interval: 0.09, auto: true, mag: 30, reserve: 90, reload: 2.9, draw: 0.65,
    velocity: 880, falloff: 0.975, spread: 0.0024, scopedSpread: 0.0024, moveSpread: 0.065, bloom: 0.0045, bloomMax: 0.034,
    recoilUp: 0.0125, recoilSide: 0.0085, recovery: 7, speed: 4.75, penetration: 0.95, zoom: [0.68], sound: "rifle", stats: { damage: 62, rate: 72, control: 60, range: 85 },
  },
  longbow: {
    id: "longbow", name: "AWM Longbow", category: "Sniper", slot: "primary",
    damage: 115, armorPen: 0.975, interval: 1.4, auto: false, mag: 5, reserve: 30, reload: 3.3, draw: 0.9,
    velocity: 900, falloff: 0.995, spread: 0.065, scopedSpread: 0.0006, moveSpread: 0.13, bloom: 0, bloomMax: 0,
    recoilUp: 0.065, recoilSide: 0.012, recovery: 5, speed: 4.1, penetration: 2.2, zoom: [0.42, 0.17], sound: "sniper", stats: { damage: 100, rate: 8, control: 25, range: 100 },
  },
};

export const PRIMARY_IDS: WeaponId[] = ["viper", "hornet", "kestrel", "sentinel", "longbow"];
export const SECONDARY_IDS: WeaponId[] = ["p9", "talon"];
export const BUY_ITEMS: WeaponId[] = [...PRIMARY_IDS, ...SECONDARY_IDS];
