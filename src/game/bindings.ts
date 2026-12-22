/** Rebindeable controls: one action -> one or more key / mouse tokens ("KeyW", "Mouse0"). */

export type ActionId =
  | "forward" | "back" | "left" | "right" | "fire" | "aim" | "reload" | "crouch" | "walk" | "jump" | "use" | "pickup"
  | "grenade" | "quickSwitch" | "scoreboard" | "buy" | "slot1" | "slot2" | "slot3"
  | "nadeFrag" | "nadeFlash" | "nadeSmoke" | "nadeFire"
  | "p2Up" | "p2Down" | "p2Left" | "p2Right" | "p2AimUp" | "p2AimDown" | "p2AimLeft" | "p2AimRight"
  | "p2Fire" | "p2Aim" | "p2Reload" | "p2Crouch" | "p2Jump" | "p2Use" | "p2Swap" | "p2Grenade" | "p2Buy";

export type Bindings = Record<ActionId, string[]>;

export const P1_ACTIONS: ActionId[] = [
  "forward", "back", "left", "right", "fire", "aim", "reload", "crouch", "walk", "jump", "use", "pickup",
  "grenade", "quickSwitch", "scoreboard", "buy", "slot1", "slot2", "slot3", "nadeFrag", "nadeFlash", "nadeSmoke", "nadeFire",
];
export const P2_ACTIONS: ActionId[] = [
  "p2Up", "p2Down", "p2Left", "p2Right", "p2AimUp", "p2AimDown", "p2AimLeft", "p2AimRight",
  "p2Fire", "p2Aim", "p2Reload", "p2Crouch", "p2Jump", "p2Use", "p2Swap", "p2Grenade", "p2Buy",
];
export const ALL_ACTIONS: ActionId[] = [...P1_ACTIONS, ...P2_ACTIONS];

export const DEFAULT_BINDINGS: Bindings = {
  forward: ["KeyW"], back: ["KeyS"], left: ["KeyA"], right: ["KeyD"], fire: ["Mouse0"], aim: ["Mouse2"], reload: ["KeyR"],
  crouch: ["ControlLeft", "ControlRight", "KeyC"], walk: ["ShiftLeft"], jump: ["Space"], use: ["KeyE"], pickup: ["KeyF"],
  grenade: ["KeyG"], quickSwitch: ["KeyQ"], scoreboard: ["Tab"], buy: ["KeyB"], slot1: ["Digit1"], slot2: ["Digit2"], slot3: ["Digit3"],
  nadeFrag: ["Digit4"], nadeFlash: ["Digit5"], nadeSmoke: ["Digit6"], nadeFire: ["Digit7"],
  p2Up: ["KeyI"], p2Down: ["KeyK"], p2Left: ["KeyJ"], p2Right: ["KeyL"],
  p2AimUp: ["ArrowUp"], p2AimDown: ["ArrowDown"], p2AimLeft: ["ArrowLeft"], p2AimRight: ["ArrowRight"],
  p2Fire: ["Enter", "ShiftRight"], p2Aim: ["Semicolon"], p2Reload: ["KeyU"], p2Crouch: ["KeyO"], p2Jump: ["KeyM"], p2Use: ["KeyP"],
  p2Swap: ["KeyY"], p2Grenade: ["KeyH"], p2Buy: ["KeyN"],
};

export const cloneBindings = (b: Bindings): Bindings =>
  Object.fromEntries(ALL_ACTIONS.map((id) => [id, [...(b[id] ?? [])]])) as unknown as Bindings;

export const isMouseToken = (code: string) => /^Mouse[0-2]$/.test(code);

/** Accepts anything (e.g. old saved settings) and always returns a complete, sane set. */
export function sanitizeBindings(raw: unknown): Bindings {
  const out = cloneBindings(DEFAULT_BINDINGS);
  if (!raw || typeof raw !== "object") return out;
  const r = raw as Record<string, unknown>;
  const added: ActionId[] = [];
  for (const id of ALL_ACTIONS) {
    const v = r[id];
    if (!Array.isArray(v)) {
      added.push(id);
      continue;
    }
    const codes = v.filter((c): c is string => typeof c === "string" && /^(Key[A-Z]|Digit\d|Numpad\w+|F\d{1,2}|Mouse[0-2]|Arrow\w+|Shift\w*|Control\w*|Alt\w*|Space|Enter|Tab|Escape|Backspace|Semicolon|Quote|Comma|Period|Slash|Backslash|Backquote|Bracket\w+|Minus|Equal|CapsLock|Insert|Delete|Home|End|Page\w+)$/.test(c));
    if (codes.length) out[id] = [...new Set(codes)];
    else if (v.length === 0) out[id] = [];
  }
  // actions newer than the saved settings must not take over keys the player already uses
  for (const id of added) {
    const group = P2_ACTIONS.includes(id) ? P2_ACTIONS : P1_ACTIONS;
    out[id] = out[id].filter((c) => !group.some((a) => a !== id && out[a].includes(c)));
  }
  return out;
}

const NAMED: Record<string, string> = {
  Space: "Space", ShiftLeft: "L-Shift", ShiftRight: "R-Shift", ControlLeft: "L-Ctrl", ControlRight: "R-Ctrl",
  AltLeft: "L-Alt", AltRight: "R-Alt", ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→",
  Enter: "Enter", NumpadEnter: "Num-Enter", Tab: "Tab", Backspace: "Backspace", CapsLock: "CapsLock", Escape: "Esc",
  Semicolon: ";", Quote: "'", Comma: ",", Period: ".", Slash: "/", Backslash: "\\", Backquote: "`",
  BracketLeft: "[", BracketRight: "]", Minus: "-", Equal: "=", Mouse0: "LMB", Mouse1: "MMB", Mouse2: "RMB",
  Insert: "Ins", Delete: "Del", Home: "Home", End: "End", PageUp: "PgUp", PageDown: "PgDn",
};

/** Short, language-neutral label for a key or mouse token. */
export function keyLabel(code: string | undefined): string {
  if (!code) return "—";
  if (NAMED[code]) return NAMED[code];
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  if (code.startsWith("Numpad")) return "Num" + code.slice(6);
  return code;
}

export const bindingLabel = (codes: string[] | undefined) => (codes && codes.length ? codes.map(keyLabel).join(" / ") : "—");

/** Rebind one action. If the key is in use by the same player, the two actions trade keys. */
export function setBinding(b: Bindings, id: ActionId, code: string): Bindings {
  const next = cloneBindings(b);
  const group = P2_ACTIONS.includes(id) ? P2_ACTIONS : P1_ACTIONS;
  const old = next[id][0] ?? null;
  if (old === code) return next;
  for (const a of group) {
    if (a === id) continue;
    if (!next[a].includes(code)) continue;
    if (next[a][0] === code) next[a] = old ? [old, ...next[a].slice(1)] : next[a].slice(1);
    else next[a] = next[a].filter((c) => c !== code);
  }
  next[id] = [code];
  return next;
}

const heldToken = (inp: { keys: Set<string>; mouse: { down: boolean[] } }, code: string) =>
  isMouseToken(code) ? !!inp.mouse.down[Number(code.slice(5))] : inp.keys.has(code);
const pressedToken = (inp: { pressed: Set<string>; mouse: { pressed: boolean[] } }, code: string) =>
  isMouseToken(code) ? !!inp.mouse.pressed[Number(code.slice(5))] : inp.pressed.has(code);

export const heldBinding = (inp: { keys: Set<string>; mouse: { down: boolean[] } }, b: Bindings, id: ActionId) =>
  b[id].some((c) => heldToken(inp, c));
export const hitBinding = (inp: { pressed: Set<string>; mouse: { pressed: boolean[] } }, b: Bindings, id: ActionId) =>
  b[id].some((c) => pressedToken(inp, c));
