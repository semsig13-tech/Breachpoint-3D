import type { MapDef, MapId } from "../mapkit";
import { dust } from "./dust";
import { inferno } from "./inferno";
import { lego } from "./lego";
import { nuke } from "./nuke";
import { train } from "./train";

export const MAPS: Record<MapId, MapDef> = { dust, inferno, nuke, train, lego };
export const MAP_IDS: MapId[] = ["dust", "inferno", "nuke", "train", "lego"];
export const MAP_LIST: MapDef[] = MAP_IDS.map((id) => MAPS[id]);
export const DEFAULT_MAP: MapDef = dust;

export const isMapId = (id: unknown): id is MapId => typeof id === "string" && id in MAPS;
export const getMap = (id: unknown): MapDef => (isMapId(id) ? MAPS[id] : DEFAULT_MAP);
