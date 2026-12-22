/** Shared map building blocks. Actual layouts live in ./maps. */
import type { MessageKey } from "@/i18n";
import type { SiteId, Team } from "./types";

/** World extents shared by every map (nav grid and radar use these). */
export const BOUNDS = { minX: -40, maxX: 40, minZ: -38, maxZ: 38 } as const;

export type MatKind =
  | "sandstone" | "plaster" | "brick" | "concrete" | "crate" | "containerRed" | "containerBlue" | "containerGreen"
  | "sandbag" | "roof" | "door" | "trim" | "legoRed" | "legoBlue" | "legoYellow" | "legoGreen";

export interface BoxDef {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  h: number;
  y: number;
  mat: MatKind;
}
export interface Pt {
  x: number;
  z: number;
}
export type Face = "px" | "nx" | "pz" | "nz";
export interface WindowDef {
  x: number;
  z: number;
  face: Face;
  y: number;
}
export interface LampDef {
  x: number;
  y: number;
  z: number;
  post: boolean;
}
export interface BarrelDef {
  x: number;
  z: number;
  color: number;
}
export interface SiteDef {
  x: number;
  z: number;
  x1: number;
  x2: number;
  z1: number;
  z2: number;
}
export interface HoldSpot {
  site: SiteId | "MID";
  x: number;
  z: number;
  lx: number;
  lz: number;
}
export type MapId = "dust" | "inferno" | "nuke" | "train" | "lego";
export interface SignDef {
  text: string;
  x: number;
  y: number;
  z: number;
  ry: number;
  size: number;
}

export interface MapDef {
  id: MapId;
  nameKey: MessageKey;
  descKey: MessageKey;
  boxes: BoxDef[];
  barrels: BarrelDef[];
  windows: WindowDef[];
  lamps: LampDef[];
  sites: Record<SiteId, SiteDef>;
  plantSpots: Record<SiteId, Pt[]>;
  postPlant: Record<SiteId, Pt[]>;
  holds: HoldSpot[];
  routes: Record<SiteId, Pt[][]>;
  spawns: Record<Team, Pt[]>;
  /** decorative paved rectangles: [x1, z1, x2, z2] */
  floors: [number, number, number, number][];
  signs?: SignDef[];
  awnings?: [number, number, number, number][];
}

export const box = (x1: number, z1: number, x2: number, z2: number, h: number, mat: MatKind, y = 0): BoxDef => ({ x1, z1, x2, z2, h, y, mat });
export const crate = (x: number, z: number, s = 1.2, y = 0): BoxDef => box(x - s / 2, z - s / 2, x + s / 2, z + s / 2, s, "crate", y);
/** square block of any material (toy bricks, containers, concrete pads) */
export const block = (x: number, z: number, s: number, h: number, mat: MatKind, y = 0): BoxDef => box(x - s / 2, z - s / 2, x + s / 2, z + s / 2, h, mat, y);

export const perimeter = (mat: MatKind, h = 8): BoxDef[] => [
  box(-39, -37, 39, -36, h, mat),
  box(-39, 36, 39, 37, h, mat),
  box(-39, -36, -38, 36, h, mat),
  box(38, -36, 39, 36, h, mat),
];

export const siteDef = (x1: number, z1: number, x2: number, z2: number): SiteDef => ({
  x: (x1 + x2) / 2, z: (z1 + z2) / 2, x1, x2, z1, z2,
});

export function siteAt(map: MapDef, x: number, z: number): SiteId | null {
  for (const id of ["A", "B"] as SiteId[]) {
    const s = map.sites[id];
    if (x >= s.x1 && x <= s.x2 && z >= s.z1 && z <= s.z2) return id;
  }
  return null;
}

export const isLego = (m: MatKind) => m.startsWith("lego");
export const siteIds: SiteId[] = ["A", "B"];
