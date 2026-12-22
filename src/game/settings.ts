import { detectLang } from "@/i18n";
import { cloneBindings, DEFAULT_BINDINGS, sanitizeBindings } from "./bindings";
import { isMapId } from "./map";
import { BOMB_TIME, cleanTime, ROUND_TIME } from "./timers";
import type { MatchConfig, Settings } from "./types";

const read = <T>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...(JSON.parse(raw) as Partial<T>) } : fallback;
  } catch {
    return fallback;
  }
};

const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable */
  }
};

export const isTouchDevice = () =>
  typeof window !== "undefined" && (window.matchMedia("(pointer: coarse)").matches || (navigator.maxTouchPoints > 0 && !window.matchMedia("(pointer: fine)").matches));

export const loadSettings = (): Settings => {
  const s = read<Settings>("breachpoint.settings", {
    sensitivity: 1,
    volume: 0.6,
    quality: isTouchDevice() ? "medium" : "high",
    announcer: true,
    invertY: false,
    aimAssist: true,
    crosshairColor: "#57ff8f",
    language: detectLang(),
    fullscreen: true,
    bindings: cloneBindings(DEFAULT_BINDINGS),
  });
  return { ...s, bindings: sanitizeBindings(s.bindings) };
};
export const saveSettings = (s: Settings) => write("breachpoint.settings", s);

export const loadConfig = (): MatchConfig => {
  const fallback: MatchConfig = {
    mode: "solo",
    mapId: "dust",
    p1Team: "attackers",
    enemyBots: 5,
    allyBots: 4,
    startLevel: 1,
    roundsToWin: 3,
    roundTime: ROUND_TIME.def,
    bombTime: BOMB_TIME.def,
    loadouts: [
      { primary: "kestrel", secondary: "p9" },
      { primary: "sentinel", secondary: "p9" },
    ],
    split: "vertical",
    botArsenal: "mixed",
  };
  const c = read<MatchConfig>("breachpoint.config", fallback);
  if (c.mode === "demo") c.mode = "solo";
  if (!isMapId(c.mapId)) c.mapId = "dust";
  c.roundTime = cleanTime(c.roundTime, ROUND_TIME);
  c.bombTime = cleanTime(c.bombTime, BOMB_TIME);
  if (!["mixed", "pistols", "smg", "rifles", "snipers"].includes(c.botArsenal)) c.botArsenal = "mixed";
  return c;
};
export const saveConfig = (c: MatchConfig) => write("breachpoint.config", c);

export interface Progress {
  highScore: number;
  bestLevel: number;
}
export const loadProgress = (): Progress => read<Progress>("breachpoint.progress", { highScore: 0, bestLevel: 0 });
export const saveProgress = (p: Progress) => write("breachpoint.progress", p);

export interface NetPrefs {
  name: string;
  address: string;
  port: number;
  bindIp: string;
}
export const loadNetPrefs = (): NetPrefs => read<NetPrefs>("breachpoint.net", { name: "", address: "", port: 27015, bindIp: "" });
export const saveNetPrefs = (p: NetPrefs) => write("breachpoint.net", p);
