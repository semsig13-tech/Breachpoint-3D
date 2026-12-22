import { useSyncExternalStore } from "react";
import { en, type MessageKey } from "./en";
import { ru } from "./ru";

export type { MessageKey };
export type Lang = "en" | "ru";
export type Params = Record<string, string | number>;

/** A translatable message; game logic emits these so every screen renders its own language. */
export interface Msg {
  key: MessageKey;
  params?: Params;
}

const DICTIONARIES: Record<Lang, Record<MessageKey, string>> = { en, ru };
const listeners = new Set<() => void>();
let current: Lang = "en";

export const detectLang = (): Lang =>
  typeof navigator !== "undefined" && navigator.language?.toLowerCase().startsWith("ru") ? "ru" : "en";

export const getLang = () => current;

export function setLang(next: Lang) {
  if (next === current) return;
  current = next;
  document.documentElement.lang = next;
  listeners.forEach((f) => f());
}

export function t(key: MessageKey, params?: Params): string {
  let out: string = DICTIONARIES[current][key] ?? en[key] ?? key;
  if (params) for (const [k, v] of Object.entries(params)) out = out.split(`{${k}}`).join(String(v));
  return out;
}

export const tm = (m: Msg) => t(m.key, m.params);

export const levelTitle = (level: number) =>
  level <= 10 ? t(`level.${level}` as MessageKey) : t("level.beyond", { n: level - 10 });

export const levelBriefText = (level: number) =>
  t((level >= 9 ? "brief.9" : level >= 7 ? "brief.7" : `brief.${level}`) as MessageKey);

export function useLang(): Lang {
  return useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    getLang,
  );
}
