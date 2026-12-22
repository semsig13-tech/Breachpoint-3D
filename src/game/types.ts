import type { Lang, MessageKey, Msg } from "@/i18n";
import type { Bindings } from "./bindings";
import type { MapId } from "./mapkit";

export type Team = "attackers" | "defenders";
export type GameMode = "solo" | "versus" | "coop" | "lan" | "demo";
export type WeaponId = "knife" | "p9" | "talon" | "viper" | "hornet" | "kestrel" | "sentinel" | "longbow";
export type KillSource = WeaponId | "grenade" | "fire" | "c4" | "fall";
/** frag = high explosive (HE); the rest are bought in the shop */
export type NadeKind = "frag" | "flash" | "smoke" | "fire";
export type Slot = "primary" | "secondary" | "knife";
export type Quality = "low" | "medium" | "high";
export type SplitMode = "vertical" | "horizontal";
export type SiteId = "A" | "B";
export type Phase = "freeze" | "live" | "planted" | "roundEnd" | "matchEnd";
export type BotArsenal = "mixed" | "pistols" | "smg" | "rifles" | "snipers";
/** offline = everything local; host = authoritative for a LAN match; client = mirrors a host */
export type NetRole = "offline" | "host" | "client";

export interface Loadout {
  primary: WeaponId | null;
  secondary: WeaponId;
  /** grenades bought for the next rounds (frag defaults to 1) */
  nades?: Partial<Record<NadeKind, number>>;
}

export interface MatchConfig {
  mode: GameMode;
  mapId: MapId;
  p1Team: Team;
  enemyBots: number;
  allyBots: number;
  startLevel: number;
  roundsToWin: number;
  /** round length and bomb fuse, seconds */
  roundTime: number;
  bombTime: number;
  loadouts: [Loadout, Loadout];
  split: SplitMode;
  botArsenal: BotArsenal;
}

export interface Settings {
  sensitivity: number;
  volume: number;
  quality: Quality;
  announcer: boolean;
  invertY: boolean;
  aimAssist: boolean;
  crosshairColor: string;
  language: Lang;
  fullscreen: boolean;
  bindings: Bindings;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Banner {
  title: Msg;
  sub: Msg | null;
  team: Team | null;
}

export interface KillFeedEntry {
  id: number;
  killer: string | null;
  killerTeam: Team | null;
  assist: string | null;
  victim: string;
  victimTeam: Team;
  weapon: KillSource;
  headshot: boolean;
  wallbang: boolean;
  age: number;
}

export interface Popup {
  id: number;
  msg: Msg;
  points: number;
  age: number;
}

export interface PlayerHud {
  index: number;
  name: string;
  team: Team;
  rect: Rect;
  alive: boolean;
  health: number;
  armor: number;
  weaponId: WeaponId;
  weaponName: string;
  ammo: number;
  reserve: number;
  reloadProgress: number;
  slots: { slot: Slot; id: WeaponId; name: string; active: boolean }[];
  grenades: number;
  nades: Record<NadeKind, number>;
  activeNade: NadeKind;
  /** the selected grenade is in the hand: fire throws it */
  nadeInHand: boolean;
  /** flash blindness 0..3.2 s; drives the white overlay */
  blind: number;
  inSmoke: boolean;
  hasBomb: boolean;
  crosshairGap: number;
  sniperScope: boolean;
  hitMarker: number;
  hitKill: boolean;
  hitHead: boolean;
  damage: { angle: number; alpha: number }[];
  hurt: number;
  prompt: Msg | null;
  progress: { label: MessageKey; value: number } | null;
  spectating: string | null;
  score: number;
  kills: number;
  assists: number;
  deaths: number;
  popups: Popup[];
  buyOpen: boolean;
  buyIndex: number;
  loadout: Loadout;
  objective: Msg;
  intro: boolean;
}

export interface ScoreRow {
  id: number;
  name: string;
  team: Team;
  weapon: WeaponId;
  kills: number;
  assists: number;
  deaths: number;
  score: number;
  alive: boolean;
  isHuman: boolean;
  isMe: boolean;
  hasBomb: boolean;
  ping: number | null;
}

export interface HudSnapshot {
  mode: GameMode;
  role: NetRole;
  split: SplitMode;
  phase: Phase;
  time: number;
  bombPlanted: boolean;
  bombSite: SiteId | null;
  round: number;
  roundsToWin: number;
  scores: Record<Team, number>;
  alive: Record<Team, boolean[]>;
  level: number;
  banner: Banner | null;
  killFeed: KillFeedEntry[];
  players: PlayerHud[];
  scoreboard: ScoreRow[] | null;
  ping: number | null;
}

export interface MatchResult {
  mode: GameMode;
  role: NetRole;
  winner: Team;
  humanWon: boolean;
  level: number;
  scores: Record<Team, number>;
  players: {
    name: string;
    team: Team;
    score: number;
    kills: number;
    assists: number;
    deaths: number;
    headshots: number;
    accuracy: number;
  }[];
  bonus: number;
  highScore: number;
  newHighScore: boolean;
}

export const otherTeam = (t: Team): Team => (t === "attackers" ? "defenders" : "attackers");
export const teamKey = (t: Team): MessageKey => (t === "attackers" ? "team.attackers" : "team.defenders");
export const TEAM_COLOR: Record<Team, string> = { attackers: "#f59e0b", defenders: "#38bdf8" };
