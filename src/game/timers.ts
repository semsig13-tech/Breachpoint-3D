/** Round length and bomb fuse: defaults, limits and formatting. All values are seconds. */
import { clamp } from "./math";

export interface TimerRange {
  def: number;
  min: number;
  max: number;
  step: number;
}

export const ROUND_TIME: TimerRange = { def: 105, min: 30, max: 300, step: 15 };
export const BOMB_TIME: TimerRange = { def: 40, min: 10, max: 90, step: 5 };

/** a usable value from anything: saved settings, older versions, the network */
export const cleanTime = (v: unknown, r: TimerRange) =>
  typeof v === "number" && Number.isFinite(v) ? clamp(Math.round(v), r.min, r.max) : r.def;

/** 105 -> "1:45" */
export function clock(seconds: number) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
