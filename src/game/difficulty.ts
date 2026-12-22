import { clamp, lerp, shuffle } from "./math";
import type { BotArsenal, Loadout, WeaponId } from "./types";

export interface BotSkill {
  reaction: number;
  aimError: number;
  aimSettle: number;
  turnSpeed: number;
  headshot: number;
  /** half field of view, radians */
  fov: number;
  viewDistance: number;
  burstPause: number;
  semiScale: number;
  recoilScale: number;
  compensation: number;
  strafe: number;
  crouch: number;
  damageScale: number;
  armor: number;
  grenade: number;
  hearing: number;
  moveScale: number;
}

export function skillForLevel(level: number): BotSkill {
  const t = clamp((level - 1) / 9, 0, 1);
  const extra = Math.max(0, level - 10);
  return {
    reaction: Math.max(0.14, lerp(0.95, 0.22, t) - extra * 0.012),
    aimError: Math.max(0.01, lerp(0.12, 0.018, t) - extra * 0.001),
    aimSettle: lerp(1.0, 4.2, t),
    turnSpeed: lerp(2.6, 8.5, t),
    headshot: lerp(0.03, 0.5, t),
    fov: lerp(0.9, 1.3, t),
    viewDistance: lerp(36, 95, t),
    burstPause: lerp(0.8, 0.16, t),
    semiScale: lerp(2.4, 1.15, t),
    recoilScale: lerp(0.8, 0.45, t),
    compensation: lerp(0.15, 0.85, t),
    strafe: level < 3 ? 0 : lerp(0.2, 0.85, t),
    crouch: lerp(0.04, 0.45, t),
    damageScale: lerp(0.55, 1.0, t),
    armor: level < 3 ? 0 : level < 5 ? 50 : 100,
    grenade: level >= 5 ? lerp(0.2, 0.6, t) : 0,
    hearing: lerp(12, 36, t),
    moveScale: lerp(0.82, 1.0, t),
  };
}

export type TimeOfDay = "noon" | "golden" | "sunset" | "night";
const TIMES: TimeOfDay[] = ["noon", "noon", "golden", "golden", "sunset", "sunset", "night", "night"];
export const timeOfDayFor = (level: number): TimeOfDay => TIMES[(level - 1) % TIMES.length];

/**
 * Deals weapons to a team of bots from a shuffled pool, so teammates carry
 * different guns instead of everyone holding the same rifle.
 */
export function dealLoadouts(level: number, count: number, arsenal: BotArsenal): Loadout[] {
  const sidearm = (): WeaponId => (Math.random() < (level >= 6 ? 0.3 : 0.12) ? "talon" : "p9");
  const deal = <T>(pool: T[]): T[] => {
    const bag = shuffle([...pool]);
    return Array.from({ length: count }, (_, i) => bag[i % bag.length]);
  };
  if (arsenal === "pistols") return deal<WeaponId>(["p9", "talon"]).map((secondary) => ({ primary: null, secondary }));
  let pool: (WeaponId | null)[];
  if (arsenal === "smg") pool = ["viper", "hornet"];
  else if (arsenal === "rifles") pool = ["kestrel", "sentinel"];
  else if (arsenal === "snipers") pool = ["longbow"];
  else if (level <= 1) pool = [null];
  else if (level === 2) pool = [null, "viper", null, "hornet", null];
  else if (level === 3) pool = [null, "viper", "hornet", "kestrel", null, "viper", "sentinel"];
  else if (level === 4) pool = ["kestrel", "viper", "sentinel", "hornet", null, "kestrel"];
  else if (level === 5) pool = ["kestrel", "sentinel", "hornet", "viper", "kestrel", "sentinel"];
  else pool = ["kestrel", "longbow", "sentinel", "hornet", "kestrel", "sentinel", "viper"];
  return deal(pool).map((primary) => ({ primary, secondary: sidearm() }));
}
