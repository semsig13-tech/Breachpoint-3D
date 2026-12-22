import { useState } from "react";
import type { Progress } from "@/game/settings";
import type { BotArsenal, GameMode, Loadout, MatchConfig, Settings, Team, WeaponId } from "@/game/types";
import { getMap, MAP_LIST } from "@/game/map";
import { PRIMARY_IDS, SECONDARY_IDS, WEAPONS } from "@/game/weapons";
import { getLang, levelBriefText, levelTitle, t, type MessageKey } from "@/i18n";
import { cn } from "@/utils/cn";
import { LanPanel, type ConnectRequest } from "./LanPanel";
import { MatchTimers } from "./MatchTimers";
import { ControlsHelp, KeyBindingsEditor, LanguageSwitch, Panel, Segmented, SettingsForm, Slider, WeaponIcon } from "./ui";

type MenuMode = Exclude<GameMode, "demo">;

const MODES: { id: MenuMode; tag: string }[] = [
  { id: "solo", tag: "PvE" },
  { id: "versus", tag: "PvP" },
  { id: "coop", tag: "2P PvE" },
  { id: "lan", tag: "LAN PvP" },
];

const SIDES: { id: Team; cls: string; icon: string }[] = [
  { id: "attackers", cls: "from-amber-500/35 border-amber-400", icon: "✸" },
  { id: "defenders", cls: "from-sky-500/35 border-sky-400", icon: "⛨" },
];

const ARSENALS: BotArsenal[] = ["mixed", "pistols", "smg", "rifles", "snipers"];

function StatBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-16 text-[11px] font-semibold uppercase tracking-wider text-white/45">{label}</span>
      <span className="h-1.5 flex-1 overflow-hidden rounded bg-white/10">
        <span className="block h-full bg-amber-300" style={{ width: `${value}%` }} />
      </span>
    </div>
  );
}

function LoadoutPicker({ loadout, onChange }: { loadout: Loadout; onChange: (l: Loadout) => void }) {
  const [focus, setFocus] = useState<WeaponId>(loadout.primary ?? loadout.secondary);
  const def = WEAPONS[focus];
  const card = (id: WeaponId, selected: boolean, pickIt: () => void) => (
    <button
      key={id}
      type="button"
      onClick={() => {
        pickIt();
        setFocus(id);
      }}
      onPointerEnter={() => setFocus(id)}
      className={cn(
        "cut flex flex-col items-center gap-0.5 border px-1 py-2 transition",
        selected ? "border-amber-400 bg-amber-400/20 text-amber-200" : "border-white/10 bg-white/5 text-white/70 hover:bg-white/10",
      )}
    >
      <WeaponIcon id={id} className="h-7 w-full max-w-24" />
      <span className="text-[13px] font-bold leading-tight">{WEAPONS[id].name}</span>
      <span className="text-[10px] uppercase tracking-wider text-white/40">{t(`cat.${WEAPONS[id].category}`)}</span>
    </button>
  );
  return (
    <div>
      <div className="mb-1 text-xs font-semibold uppercase tracking-widest text-white/55">{t("menu.primary")}</div>
      <div className="grid grid-cols-3 gap-1.5">
        {PRIMARY_IDS.map((id) => card(id, loadout.primary === id, () => onChange({ ...loadout, primary: id })))}
        <button
          type="button"
          onClick={() => onChange({ ...loadout, primary: null })}
          className={cn("cut border px-1 text-sm font-bold uppercase", loadout.primary === null ? "border-amber-400 bg-amber-400/20 text-amber-200" : "border-white/10 bg-white/5 text-white/50")}
        >
          {t("menu.pistolOnly")}
        </button>
      </div>
      <div className="mb-1 mt-3 text-xs font-semibold uppercase tracking-widest text-white/55">{t("menu.sidearm")}</div>
      <div className="grid grid-cols-2 gap-1.5">{SECONDARY_IDS.map((id) => card(id, loadout.secondary === id, () => onChange({ ...loadout, secondary: id })))}</div>
      <div className="mt-3 rounded bg-black/35 p-2.5">
        <p className="mb-1.5 text-sm text-white/75">
          <span className="font-bold text-white">{def.name}</span> · {t(`blurb.${focus}` as MessageKey)}
        </p>
        <div className="grid grid-cols-2 gap-x-4 gap-y-0.5">
          <StatBar label={t("stat.damage")} value={def.stats.damage} />
          <StatBar label={t("stat.rate")} value={def.stats.rate} />
          <StatBar label={t("stat.control")} value={def.stats.control} />
          <StatBar label={t("stat.range")} value={def.stats.range} />
        </div>
      </div>
    </div>
  );
}

export function MainMenu({
  initial,
  settings,
  onSettings,
  progress,
  touch,
  onStart,
  onConfig,
  onConnect,
  connecting,
  netError,
}: {
  initial: MatchConfig;
  settings: Settings;
  onSettings: (s: Settings) => void;
  progress: Progress;
  touch: boolean;
  onStart: (c: MatchConfig) => void;
  onConfig: (c: MatchConfig) => void;
  onConnect: (r: ConnectRequest, c: MatchConfig) => void;
  connecting: boolean;
  netError: string | null;
}) {
  const [cfg, setCfgState] = useState<MatchConfig>(initial);
  const [who, setWho] = useState<0 | 1>(0);
  const [tab, setTab] = useState<"controls" | "keys" | "settings">("controls");
  const setCfg = (next: MatchConfig) => {
    setCfgState(next);
    onConfig(next);
  };
  const set = <K extends keyof MatchConfig>(k: K, v: MatchConfig[K]) => setCfg({ ...cfg, [k]: v });
  const lan = cfg.mode === "lan";
  const split = cfg.mode === "versus" || cfg.mode === "coop";
  const player = split ? who : 0;
  const maxLevel = Math.max(12, progress.bestLevel + 1);
  const side = t(cfg.p1Team === "attackers" ? "team.attackers" : "team.defenders");
  const summary =
    cfg.mode === "versus"
      ? t("menu.summary.duel", { side, bots: cfg.allyBots, rounds: cfg.roundsToWin })
      : t(cfg.mode === "coop" ? "menu.summary.coop" : "menu.summary.solo", {
          side, us: cfg.allyBots + (cfg.mode === "coop" ? 2 : 1), them: cfg.enemyBots, level: cfg.startLevel, name: levelTitle(cfg.startLevel), map: t(getMap(cfg.mapId).nameKey),
        });

  return (
    <div className="absolute inset-0 overflow-y-auto bg-gradient-to-br from-slate-950/85 via-slate-950/45 to-slate-950/75">
      <div className="mx-auto flex min-h-full max-w-6xl flex-col justify-center gap-3 p-3 pb-28 sm:p-4 lg:pb-24">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-5xl font-bold uppercase leading-none tracking-[0.12em] text-white drop-shadow-lg sm:text-6xl [@media(max-height:500px)]:text-4xl">
              Breach<span className="text-amber-400">point</span>
            </h1>
            <p className="mt-1 text-sm font-semibold uppercase tracking-[0.3em] text-white/60">{t("menu.tagline")}</p>
          </div>
          <div className="flex flex-wrap items-stretch gap-2 text-right">
            <LanguageSwitch value={settings.language} onChange={(language) => onSettings({ ...settings, language })} className="self-center bg-slate-950/70" />
            <div className="cut bg-slate-950/70 px-4 py-2">
              <div className="text-[11px] uppercase tracking-widest text-white/45">{t("menu.highScore")}</div>
              <div className="text-2xl font-bold tabular-nums text-amber-300">{progress.highScore.toLocaleString(getLang())}</div>
            </div>
            <div className="cut bg-slate-950/70 px-4 py-2">
              <div className="text-[11px] uppercase tracking-widest text-white/45">{t("menu.bestLevel")}</div>
              <div className="text-2xl font-bold tabular-nums text-sky-300">{progress.bestLevel || "—"}</div>
            </div>
          </div>
        </header>

        <div className="grid gap-3 lg:grid-cols-[1.08fr_1fr]">
          <div className="flex flex-col gap-3">
            <Panel title={t("menu.mode")}>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => set("mode", m.id)}
                    className={cn("cut border px-2 py-2 text-left transition", cfg.mode === m.id ? "border-amber-400 bg-amber-400/15" : "border-white/10 bg-white/5 hover:bg-white/10")}
                  >
                    <span className="rounded-sm bg-white/10 px-1.5 text-[10px] font-bold uppercase tracking-widest text-amber-300">{m.tag}</span>
                    <div className="mt-0.5 text-sm font-bold uppercase leading-tight">{t(`menu.mode.${m.id}`)}</div>
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-xs leading-snug text-white/55">{t(`menu.mode.${cfg.mode}.desc` as MessageKey)}</p>
              {split && touch && <p className="mt-2 text-sm text-amber-300">{t("menu.splitKeyboard")}</p>}
            </Panel>

            <Panel title={cfg.mode === "versus" ? t("menu.sideP1") : t("menu.side")}>
              <div className="grid grid-cols-2 gap-2">
                {SIDES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => set("p1Team", s.id)}
                    className={cn("cut border px-2.5 py-2 text-left transition", cfg.p1Team === s.id ? `bg-gradient-to-br to-transparent ${s.cls}` : "border-white/10 bg-white/5 opacity-70 hover:opacity-100")}
                  >
                    <div className="flex items-center gap-2 text-base font-bold uppercase leading-none tracking-wider">
                      <span className="text-xl">{s.icon}</span>
                      {t(s.id === "attackers" ? "team.attackers" : "team.defenders")}
                    </div>
                    <div className="mt-0.5 text-[11px] leading-tight text-white/60">{t(s.id === "attackers" ? "menu.attackers.desc" : "menu.defenders.desc")}</div>
                  </button>
                ))}
              </div>
            </Panel>

            {!lan && (
              <Panel title={t("menu.map")}>
                <div className="grid grid-cols-5 gap-1">
                  {MAP_LIST.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => set("mapId", m.id)}
                      data-map={m.id}
                      className={cn(
                        "cut border px-1 py-2 text-center text-[13px] font-bold uppercase leading-tight tracking-wide transition",
                        cfg.mapId === m.id ? "border-amber-400 bg-amber-400/20 text-amber-200" : "border-white/10 bg-white/5 text-white/70 hover:bg-white/10",
                      )}
                    >
                      {t(m.nameKey)}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-xs text-white/55">{t(getMap(cfg.mapId).descKey)}</p>
              </Panel>
            )}

            {lan ? (
              <LanPanel busy={connecting} error={netError} onConnect={(r) => onConnect(r, cfg)} />
            ) : (
              <Panel title={t("menu.match")}>
                <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                  {cfg.mode === "versus" ? (
                    <Slider label={t("menu.botsPerTeam")} value={cfg.allyBots} min={0} max={9} onChange={(v) => set("allyBots", v)} />
                  ) : (
                    <>
                      <Slider label={t("menu.enemyBots")} value={cfg.enemyBots} min={1} max={10} onChange={(v) => set("enemyBots", v)} />
                      <Slider label={t("menu.allyBots")} value={cfg.allyBots} min={0} max={9} onChange={(v) => set("allyBots", v)} />
                    </>
                  )}
                  <div>
                    <Slider label={cfg.mode === "versus" ? t("menu.botDifficulty") : t("menu.startLevel")} value={cfg.startLevel} min={1} max={maxLevel} onChange={(v) => set("startLevel", v)} />
                    <p className="text-xs text-white/55">
                      <b className="text-white/85">{levelTitle(cfg.startLevel)}:</b> {levelBriefText(cfg.startLevel)}
                    </p>
                  </div>
                  <div>
                    <div className="mb-1 text-xs font-semibold uppercase tracking-widest text-white/55">{t("menu.roundsToWin")}</div>
                    <Segmented value={cfg.roundsToWin} onChange={(v) => set("roundsToWin", v)} options={[2, 3, 5, 8].map((n) => ({ value: n, label: n }))} />
                  </div>
                  <MatchTimers value={cfg} onChange={(patch) => setCfg({ ...cfg, ...patch })} />
                  <div className="sm:col-span-2">
                    <div className="mb-1 text-xs font-semibold uppercase tracking-widest text-white/55">{t("menu.arsenal")}</div>
                    <Segmented value={cfg.botArsenal} onChange={(v) => set("botArsenal", v)} options={ARSENALS.map((a) => ({ value: a, label: t(`menu.arsenal.${a}`) }))} />
                  </div>
                  {split && (
                    <div className="sm:col-span-2">
                      <div className="mb-1 text-xs font-semibold uppercase tracking-widest text-white/55">{t("menu.splitLayout")}</div>
                      <Segmented
                        value={cfg.split}
                        onChange={(v) => set("split", v)}
                        options={[
                          { value: "vertical", label: t("menu.sideBySide") },
                          { value: "horizontal", label: t("menu.topBottom") },
                        ]}
                      />
                    </div>
                  )}
                </div>
              </Panel>
            )}
          </div>

          <div className="flex flex-col gap-3">
            <Panel
              title={t("menu.loadout")}
              right={
                split ? (
                  <Segmented
                    className="w-40"
                    value={who}
                    onChange={setWho}
                    options={[
                      { value: 0 as const, label: "P1" },
                      { value: 1 as const, label: "P2" },
                    ]}
                  />
                ) : undefined
              }
            >
              <LoadoutPicker
                key={player}
                loadout={cfg.loadouts[player]}
                onChange={(l) => {
                  const loadouts: [Loadout, Loadout] = [cfg.loadouts[0], cfg.loadouts[1]];
                  loadouts[player] = l;
                  set("loadouts", loadouts);
                }}
              />
            </Panel>
            <Panel>
              <Segmented
                className="mb-3"
                value={tab}
                onChange={setTab}
                options={[
                  { value: "controls" as const, label: t("menu.controls") },
                  { value: "keys" as const, label: t("keys.title") },
                  { value: "settings" as const, label: t("menu.settings") },
                ]}
              />
              {tab === "controls" ? (
                <div className="max-h-80 overflow-y-auto pr-2">
                  <ControlsHelp touch={touch} bindings={settings.bindings} />
                </div>
              ) : tab === "keys" ? (
                <div className="max-h-80 overflow-y-auto pr-2">
                  <KeyBindingsEditor bindings={settings.bindings} onChange={(bindings) => onSettings({ ...settings, bindings })} />
                </div>
              ) : (
                <SettingsForm settings={settings} onChange={onSettings} />
              )}
            </Panel>
          </div>
        </div>

        {!lan && (
          <div className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-4 border-t border-white/10 bg-slate-950/95 p-2 lg:sticky lg:bottom-2 lg:border lg:pl-4 lg:shadow-2xl">
            <div className="hidden flex-1 sm:block">
              <div className="text-[11px] font-bold uppercase tracking-[0.3em] text-white/45">{t("menu.ready")}</div>
              <div className="text-base font-bold uppercase tracking-wider text-white/90">{summary}</div>
            </div>
            <div className="w-full sm:w-96">
              <button
                type="button"
                onClick={() => onStart(cfg)}
                className="cut group relative w-full overflow-hidden bg-amber-400 px-6 py-3 text-2xl font-bold uppercase tracking-[0.35em] text-slate-950 shadow-lg shadow-amber-500/30 transition hover:bg-amber-300 active:scale-[0.99]"
              >
                {t("menu.deploy")}
                <span className="absolute inset-y-0 -left-1/3 w-1/4 -skew-x-12 bg-white/40 transition-all duration-700 group-hover:left-[115%]" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
