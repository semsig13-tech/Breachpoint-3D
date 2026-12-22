/** LAN protocol: browser <-> relay server <-> browser. */
import type { InputMsg, Snapshot } from "@/game/netstate";
import type { MapId } from "@/game/mapkit";
import type { BotArsenal, Loadout, MatchResult, Team } from "@/game/types";

export const PROTOCOL = 3;
export const DEFAULT_PORT = 27015;

export interface LanSettings {
  mapId: MapId;
  roundsToWin: number;
  /** round length and bomb fuse, seconds */
  roundTime: number;
  bombTime: number;
  botsPerTeam: number;
  /** maximum number of human players on each team */
  playersPerTeam: number;
  botLevel: number;
  arsenal: BotArsenal;
}

export interface PlayerProfile {
  name: string;
  team: Team;
  loadout: Loadout;
}

export interface NetPlayer extends PlayerProfile {
  peer: number;
}

export interface LobbyPlayer {
  peer: number;
  name: string;
  team: Team;
  host: boolean;
}

export interface RosterEntry {
  id: number;
  name: string;
  team: Team;
  human: boolean;
  peer: number | null;
}

export interface StartInfo {
  you: number;
  peer: number;
  level: number;
  settings: LanSettings;
  roster: RosterEntry[];
  loadout: Loadout;
}

/** between the host browser and player browsers, relayed by the server */
export type PeerMsg =
  | { k: "profile"; profile: PlayerProfile; version: number }
  | { k: "lobby"; players: LobbyPlayer[]; settings: LanSettings; playing: boolean }
  | { k: "start"; info: StartInfo }
  | { k: "roster"; roster: RosterEntry[] }
  | { k: "snap"; s: Snapshot }
  | { k: "in"; i: InputMsg }
  | { k: "buy"; w: string }
  | { k: "ping"; t: number }
  | { k: "pong"; t: number }
  | { k: "end"; result: MatchResult }
  | { k: "toLobby" }
  | { k: "reject"; reason: "teamsFull" };

/** between a browser and the relay server */
export type ServerMsg =
  | { type: "welcome"; role: "host" | "client"; id: number; addresses: string[]; hasHost: boolean; peers: number[] }
  | { type: "join"; id: number }
  | { type: "leave"; id: number }
  | { type: "hostJoined" }
  | { type: "hostLeft" }
  | { type: "relay"; from: number; data: PeerMsg }
  | { type: "error"; code: "hostTaken" | "hostNotLocal" | "full" | "version" };
