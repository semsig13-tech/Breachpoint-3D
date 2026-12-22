/** Grenade kinds, shop entries and helpers shared by the simulation, the UI and the network code. */
import type { ActionId } from "./bindings";
import { BUY_ITEMS } from "./weapons";
import type { Loadout, NadeKind } from "./types";

export const NADE_KINDS: NadeKind[] = ["frag", "flash", "smoke", "fire"];
export const MAX_NADES = 2;

/** shop entries after the weapons */
export const BUY_ALL: string[] = [...BUY_ITEMS, ...NADE_KINDS];

/** keyboard shortcuts in the shop for player 1 (weapons use 1-7) */
export const NADE_CODE: Record<NadeKind, string> = { flash: "Digit8", smoke: "Digit9", frag: "Digit0", fire: "Minus" };
export const NADE_LABEL: Record<NadeKind, string> = { flash: "8", smoke: "9", frag: "0", fire: "-" };

/** rebindable keys that take a grenade into the hand */
export const NADE_ACTION: Record<NadeKind, ActionId> = { frag: "nadeFrag", flash: "nadeFlash", smoke: "nadeSmoke", fire: "nadeFire" };

export const NADE_COLOR: Record<NadeKind, string> = {
  frag: "#6b7f3a",
  flash: "#f4f1e8",
  smoke: "#8a9099",
  fire: "#e0572f",
};

export const isNade = (id: string): id is NadeKind => (NADE_KINDS as string[]).includes(id);

/** how many of a kind the player starts a round with */
export const startingNades = (lo: Loadout | undefined, kind: NadeKind) => lo?.nades?.[kind] ?? (kind === "frag" ? 1 : 0);

/** a loadout with one more grenade of this kind (capped) */
export function withNade(lo: Loadout, kind: NadeKind): Loadout {
  const nades = { ...(lo.nades ?? {}) };
  nades[kind] = Math.min(MAX_NADES, startingNades(lo, kind) + 1);
  return { ...lo, nades };
}
