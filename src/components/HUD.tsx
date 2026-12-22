import { useCallback, type CSSProperties } from "react";
import type { Game } from "@/game/game";
import {
  TEAM_COLOR, teamKey, type HudSnapshot, type KillFeedEntry, type KillSource, type PlayerHud, type ScoreRow, type Settings, type Team,
} from "@/game/types";
import { clock } from "@/game/timers";
import { BUY_ITEMS, WEAPONS } from "@/game/weapons";
import { keyLabel } from "@/game/bindings";
import { NADE_ACTION, NADE_COLOR, NADE_KINDS, NADE_LABEL } from "@/game/nades";
import { getLang, levelTitle, t, tm, type MessageKey } from "@/i18n";
import { cn } from "@/utils/cn";
import { WeaponIcon } from "./ui";

const weaponLabel = (w: KillSource) =>
  w === "grenade" ? t("weapon.grenade") : w === "fire" ? t("nade.fire") : w === "c4" ? t("weapon.c4") : w === "fall" ? t("weapon.fall") : w === "knife" ? t("weapon.knife") : WEAPONS[w].name;

function TeamScore({ team, score, alive, flip }: { team: Team; score: number; alive: boolean[]; flip?: boolean }) {
  return (
    <div className={cn("flex items-center gap-2 bg-slate-950/70 px-2 py-1", flip ? "flex-row-reverse rounded-r" : "rounded-l")}>
      <div className={cn("flex max-w-28 flex-wrap gap-0.5", !flip && "justify-end")}>
        {alive.map((a, i) => (
          <span key={i} className="h-3.5 w-2 rounded-[1px]" style={{ background: a ? TEAM_COLOR[team] : "rgba(255,255,255,0.14)" }} />
        ))}
      </div>
      <div className="text-center leading-none">
        <div className="text-2xl font-bold tabular-nums" style={{ color: TEAM_COLOR[team] }}>
          {score}
        </div>
        <div className="text-[9px] font-bold uppercase tracking-widest text-white/50">{t(team === "attackers" ? "team.atk" : "team.def")}</div>
      </div>
    </div>
  );
}

function TopBar({ hud }: { hud: HudSnapshot }) {
  const planted = hud.phase === "planted";
  const urgent = planted || (hud.phase === "live" && hud.time < 15);
  return (
    <div className="absolute left-1/2 top-1 z-10 flex -translate-x-1/2 flex-col items-center">
      <div className="flex items-stretch">
        <TeamScore team="attackers" score={hud.scores.attackers} alive={hud.alive.attackers} />
        <div className={cn("flex w-24 flex-col items-center justify-center bg-black/80 leading-none", planted && "animate-pulse bg-red-950/90")}>
          {planted && <span className="text-[10px] font-bold tracking-widest text-red-300">{t("hud.bomb", { site: hud.bombSite ?? "" })}</span>}
          <span className={cn("text-2xl font-bold tabular-nums", urgent ? "text-red-400" : "text-white")}>{hud.phase === "roundEnd" ? "—" : clock(hud.time)}</span>
          {hud.phase === "freeze" && <span className="text-[9px] tracking-wider text-sky-300">{t("hud.freeze")}</span>}
        </div>
        <TeamScore team="defenders" score={hud.scores.defenders} alive={hud.alive.defenders} flip />
      </div>
      <div className="hud-shadow mt-0.5 whitespace-nowrap text-[11px] font-bold uppercase tracking-[0.18em] text-white/75">
        {hud.mode === "lan"
          ? t("hud.roundLineLan", { round: hud.round, need: hud.roundsToWin })
          : t("hud.roundLine", { round: hud.round, need: hud.roundsToWin, level: hud.level, name: levelTitle(hud.level) })}
        {hud.ping !== null && <span className="ml-2 text-emerald-300">· {Math.round(hud.ping)} {t("unit.ms")}</span>}
      </div>
    </div>
  );
}

function KillFeed({ entries, compact }: { entries: KillFeedEntry[]; compact: boolean }) {
  return (
    <div className={cn("absolute right-2 z-10 flex flex-col items-end gap-1", compact ? "top-[3.75rem]" : "top-2")}>
      {entries.map((e) => (
        <div
          key={e.id}
          className={cn("flex items-center gap-1.5 rounded-sm bg-black/65 px-2 py-0.5 font-bold transition-opacity", compact ? "text-xs" : "text-sm")}
          style={{ opacity: e.age > 5 ? 6 - e.age : 1 }}
        >
          {e.killer && (
            <span style={{ color: TEAM_COLOR[e.killerTeam!] }}>
              {e.killer}
              {e.assist && <span className="opacity-75"> + {e.assist}</span>}
            </span>
          )}
          <span className="rounded-sm bg-white/10 px-1 text-[11px] uppercase text-white/75">{weaponLabel(e.weapon)}</span>
          {e.wallbang && <span>▦</span>}
          {e.headshot && <span className="text-red-400">◎</span>}
          <span style={{ color: TEAM_COLOR[e.victimTeam] }}>{e.victim}</span>
        </div>
      ))}
    </div>
  );
}

/** rating table: hold Tab */
function Scoreboard({ rows, hud }: { rows: ScoreRow[]; hud: HudSnapshot }) {
  const showPing = rows.some((r) => r.ping !== null);
  const mvp = rows.find((r) => r.score > 0)?.id;
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/45 p-2">
      <div className="cut flex max-h-full w-full max-w-3xl flex-col overflow-hidden bg-slate-950/92 p-3 sm:p-4">
        <div className="mb-2 flex justify-between gap-2 text-sm font-bold uppercase tracking-widest text-white/60">
          <span>{t("sb.title")}</span>
          <span>{t("ban.round", { n: hud.round })}</span>
        </div>
        <div className="min-h-0 overflow-y-auto">
          <table className="w-full text-sm">
            {(["attackers", "defenders"] as Team[]).map((team) => (
              <tbody key={team}>
                <tr className="border-b border-white/15 text-left" style={{ color: TEAM_COLOR[team] }}>
                  <th className="pt-2 pb-1 text-base font-bold uppercase tracking-wider">
                    {t(teamKey(team))} — {hud.scores[team]}
                  </th>
                  <th className="pt-2 pb-1 text-left text-[11px] uppercase">{t("sb.weapon")}</th>
                  <th className="w-16 pt-2 pb-1 text-right text-[11px] uppercase">{t("sb.k")}</th>
                  <th className="w-16 pt-2 pb-1 text-right text-[11px] uppercase">{t("sb.a")}</th>
                  <th className="w-16 pt-2 pb-1 text-right text-[11px] uppercase">{t("sb.d")}</th>
                  <th className="w-16 pt-2 pb-1 text-right text-[11px] uppercase">{t("sb.score")}</th>
                  {showPing && <th className="w-12 pt-2 pb-1 text-right text-[11px] uppercase">{t("sb.ping")}</th>}
                </tr>
                {rows
                  .filter((r) => r.team === team)
                  .map((r) => (
                    <tr key={r.id} className={cn("border-t border-white/5", !r.alive && "opacity-45", r.isMe && "bg-white/12")}>
                      <td className="py-0.5 pl-1 font-semibold">
                        {r.id === mvp && <span className="mr-1 text-amber-300">★</span>}
                        {r.name} {!r.isHuman && <span className="text-[10px] text-white/40">{t("bot")}</span>} {r.hasBomb && <span className="text-orange-400">◆</span>}
                        {!r.alive && <span className="ml-1 text-white/60">✝</span>}
                      </td>
                      <td className="text-white/70">
                        <span className="flex items-center gap-1.5">
                          <WeaponIcon id={r.weapon} className="h-4 w-10 shrink-0" />
                          <span className="hidden text-xs sm:inline">{WEAPONS[r.weapon].name}</span>
                        </span>
                      </td>
                      <td className="text-right text-base font-bold tabular-nums">{r.kills}</td>
                      <td className="text-right tabular-nums text-sky-200">{r.assists}</td>
                      <td className="text-right tabular-nums text-red-200">{r.deaths}</td>
                      <td className="pr-1 text-right font-bold tabular-nums text-amber-200">{r.score}</td>
                      {showPing && <td className="text-right tabular-nums text-emerald-200">{r.ping === null ? "—" : Math.round(r.ping)}</td>}
                    </tr>
                  ))}
              </tbody>
            ))}
          </table>
        </div>
      </div>
    </div>
  );
}

function Crosshair({ gap, color }: { gap: number; color: string }) {
  const line = "absolute rounded-[1px] shadow-[0_0_2px_rgba(0,0,0,0.9)]";
  const style = (s: CSSProperties) => ({ ...s, background: color });
  return (
    <div className="absolute left-1/2 top-1/2">
      <span className={line} style={style({ width: 2, height: 7, left: -1, top: -gap - 7 })} />
      <span className={line} style={style({ width: 2, height: 7, left: -1, top: gap })} />
      <span className={line} style={style({ width: 7, height: 2, top: -1, left: -gap - 7 })} />
      <span className={line} style={style({ width: 7, height: 2, top: -1, left: gap })} />
      <span className={line} style={style({ width: 2, height: 2, top: -1, left: -1 })} />
    </div>
  );
}

function HitMarker({ strength, kill, head }: { strength: number; kill: boolean; head: boolean }) {
  if (strength <= 0.01) return null;
  const color = kill ? "#ff3b3b" : head ? "#ffd23b" : "#ffffff";
  return (
    <div className="absolute left-1/2 top-1/2" style={{ opacity: Math.min(1, strength), transform: `scale(${kill ? 1.35 : 1})` }}>
      {[45, 135, 225, 315].map((r) => (
        <span key={r} className="absolute h-[2px] w-2.5 shadow-[0_0_3px_black]" style={{ background: color, top: -1, left: 0, transformOrigin: "0 50%", transform: `rotate(${r}deg) translateX(6px)` }} />
      ))}
    </div>
  );
}

function BuyMenu({ p, game, touch }: { p: PlayerHud; game: Game; touch: boolean }) {
  const useDigits = p.index === 0;
  const rowClass = (cursor: boolean, on: boolean) =>
    cn("mb-0.5 flex w-full items-center gap-2 rounded-sm border px-2 py-0.5 text-left", cursor ? "border-white" : "border-transparent", on ? "bg-amber-400/25 text-amber-200" : "bg-white/5 hover:bg-white/15");
  return (
    <div className="pointer-events-auto absolute left-2 top-1/2 z-40 max-h-[90%] w-64 -translate-y-1/2 overflow-y-auto rounded bg-slate-950/90 p-2 shadow-2xl">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-sm font-bold uppercase tracking-[0.2em] text-amber-300">{t("buy.title")}</span>
        <button type="button" className="px-2 text-white/60 hover:text-white" onPointerDown={() => game.toggleBuy(p.index)}>
          ✕
        </button>
      </div>
      {BUY_ITEMS.map((id, n) => {
        const equipped = p.loadout.primary === id || p.loadout.secondary === id;
        return (
          <button key={id} type="button" onPointerDown={() => game.buyItem(p.index, id)} className={rowClass(!useDigits && p.buyIndex === n, equipped)}>
            {useDigits && !touch && <span className="w-3 text-xs font-bold text-white/45">{n + 1}</span>}
            <WeaponIcon id={id} className="h-5 w-12 shrink-0" />
            <span className="flex-1 text-sm font-bold">{WEAPONS[id].name}</span>
          </button>
        );
      })}
      <div className="mb-0.5 mt-2 text-[11px] font-bold uppercase tracking-[0.2em] text-white/50">{t("buy.nades")}</div>
      {NADE_KINDS.map((kind, k) => (
        <button key={kind} type="button" onPointerDown={() => game.buyItem(p.index, kind)} className={rowClass(!useDigits && p.buyIndex === BUY_ITEMS.length + k, p.activeNade === kind)}>
          {useDigits && !touch && <span className="w-3 text-xs font-bold text-white/45">{NADE_LABEL[kind]}</span>}
          <span className="inline-block h-5 w-5 shrink-0 rounded-full border border-white/30" style={{ background: NADE_COLOR[kind] }} />
          <span className="flex-1 text-sm font-bold">{t(`nade.${kind}` as MessageKey)}</span>
          <span className="text-xs font-bold tabular-nums text-white/70">×{p.nades[kind]}</span>
        </button>
      ))}
      <p className="mt-1 text-[11px] text-white/50">{touch && useDigits ? t("buy.hintTouch") : useDigits ? t("buy.hintP1") : t("buy.hintP2")}</p>
    </div>
  );
}

function PlayerPanel({ p, game, settings, compact, touch, hud }: { p: PlayerHud; game: Game; settings: Settings; compact: boolean; touch: boolean; hud: HudSnapshot }) {
  const radarRef = useCallback((el: HTMLCanvasElement | null) => game.setRadarCanvas(p.index, el), [game, p.index]);
  const style = { left: `${p.rect.x * 100}%`, top: `${p.rect.y * 100}%`, width: `${p.rect.w * 100}%`, height: `${p.rect.h * 100}%` };
  const showCrosshair = p.alive && !p.intro && !p.sniperScope && (p.nadeInHand || p.weaponId !== "longbow");
  const low = p.alive && p.health <= 30;
  const teamColor = TEAM_COLOR[p.team];
  const nade = p.nadeInHand ? p.activeNade : null;
  const lowAmmo = !nade && p.weaponId !== "knife" && p.ammo <= Math.ceil(WEAPONS[p.weaponId].mag * 0.25);
  const weaponName = nade ? t(`nade.${nade}` as MessageKey) : p.weaponId === "knife" ? t("weapon.knife") : p.weaponName;

  const vitals = (
    <div className={cn("flex items-end gap-3", compact ? "text-xl" : "text-3xl")}>
      <div className="flex items-center gap-1.5">
        <span className={cn("text-base", low ? "text-red-400" : "text-emerald-400")}>✚</span>
        <span className={cn("font-bold tabular-nums leading-none", low && "text-red-400")}>{p.health}</span>
        <span className="mb-0.5 hidden h-1.5 w-16 overflow-hidden rounded bg-white/15 sm:block">
          <span className={cn("block h-full", low ? "bg-red-500" : "bg-emerald-400")} style={{ width: `${p.health}%` }} />
        </span>
      </div>
      <div className="flex items-center gap-1.5">
        <span className="text-base text-sky-300">⛨</span>
        <span className="font-bold tabular-nums leading-none">{p.armor}</span>
      </div>
      {p.hasBomb && <span className="animate-pulse rounded bg-orange-500 px-1.5 text-sm font-bold text-black">C4</span>}
    </div>
  );

  const ammo = (
    <div className="flex flex-col items-end">
      <div className="flex items-baseline gap-1 leading-none">
        <span className={cn("font-bold tabular-nums", compact ? "text-3xl" : "text-5xl", lowAmmo && "text-red-400")}>{nade ? p.nades[nade] : p.weaponId === "knife" ? "—" : p.ammo}</span>
        {!nade && p.weaponId !== "knife" && <span className={cn("font-semibold tabular-nums text-white/55", compact ? "text-base" : "text-xl")}>/ {p.reserve}</span>}
      </div>
      <div className="flex items-center gap-2">
        {nade ? (
          <span className="inline-block h-4 w-4 rounded-full border border-white/40" style={{ background: NADE_COLOR[nade] }} />
        ) : (
          !compact && <WeaponIcon id={p.weaponId} className="h-5 w-14 text-white/80" />
        )}
        <span className="text-sm font-bold uppercase tracking-wider text-white/85">{weaponName}</span>
      </div>
    </div>
  );

  const nameTag = hud.mode === "versus" || hud.mode === "coop" || hud.mode === "lan" ? `${p.name} · ` : "";

  return (
    <div className="pointer-events-none absolute overflow-hidden" style={style}>
      {p.sniperScope && (
        <div className="absolute inset-0" style={{ background: "radial-gradient(circle closest-side at center, transparent 0 88%, rgba(0,0,0,0.55) 89%, #000 91%)" }}>
          <span className="absolute left-0 top-1/2 h-px w-full bg-black/85" />
          <span className="absolute left-1/2 top-0 h-full w-px bg-black/85" />
          <span className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-500" />
        </div>
      )}
      {(p.hurt > 0.01 || low) && (
        <div
          className={cn("absolute inset-0", low && p.hurt < 0.2 && "animate-pulse")}
          style={{ opacity: Math.max(p.hurt, low ? 0.45 : 0), background: "radial-gradient(ellipse at center, transparent 45%, rgba(170,0,0,0.75) 100%)" }}
        />
      )}
      {!p.alive && <div className="absolute inset-0 bg-slate-900/15" />}
      {p.blind > 0.02 && <div className="absolute inset-0 bg-white" style={{ opacity: Math.min(0.95, p.blind / 2.6) }} />}
      {p.inSmoke && <div className="absolute inset-0 bg-slate-300/70" />}

      {/* radar & objective (moved below the score bar in side-by-side split) */}
      <div className={cn("absolute left-2", hud.players.length > 1 && hud.split === "vertical" ? "top-14" : "top-2")}>
        <canvas ref={radarRef} width={280} height={280} className={compact ? "h-24 w-24" : "h-44 w-44"} />
        <div className={cn("hud-shadow mt-1 max-w-48 font-bold leading-tight", compact ? "text-[11px]" : "text-sm")}>
          <span style={{ color: teamColor }}>
            {nameTag}
            {t(teamKey(p.team))}
          </span>
          <div className="text-white/85">{tm(p.objective)}</div>
          <div className="text-amber-300">
            ★ {p.score.toLocaleString(getLang())}{" "}
            <span className="text-white/60">
              · {p.kills}/{p.assists}/{p.deaths}
            </span>
          </div>
        </div>
      </div>

      {/* vitals & ammo */}
      {p.alive &&
        (touch ? (
          <div className="hud-shadow absolute bottom-1.5 left-1/2 flex -translate-x-1/2 flex-col items-center gap-0.5 whitespace-nowrap rounded bg-black/35 px-3 py-1">
            <div className="flex items-end gap-4">
              {vitals}
              {ammo}
            </div>
          </div>
        ) : (
          <>
            <div className="hud-shadow absolute bottom-3 left-3 rounded bg-black/40 px-3 py-1.5">{vitals}</div>
            <div className="hud-shadow absolute bottom-3 right-3 flex flex-col items-end gap-1">
              <div className="flex flex-wrap justify-end gap-1">
                {p.slots.map((s) => (
                  <span key={s.slot} className={cn("flex items-center gap-1 rounded-sm px-1.5 py-0.5", s.active ? "bg-white/25" : "bg-black/45 text-white/50")}>
                    <span className="text-[10px] font-bold">{p.index === 0 ? (s.slot === "primary" ? 1 : s.slot === "secondary" ? 2 : 3) : ""}</span>
                    <WeaponIcon id={s.id} className="h-4 w-10" />
                  </span>
                ))}
                {NADE_KINDS.filter((k) => p.nades[k] > 0).map((k) => (
                  <span
                    key={k}
                    data-nade={k}
                    className={cn(
                      "flex items-center gap-1 whitespace-nowrap rounded-sm px-1.5 py-0.5 text-xs font-bold",
                      nade === k ? "bg-amber-400 text-black [text-shadow:none]" : p.activeNade === k ? "bg-white/25 text-white" : "bg-black/45 text-white/70",
                    )}
                  >
                    {p.index === 0 && <span className="text-[10px]">{keyLabel(settings.bindings[NADE_ACTION[k]]?.[0])}</span>}
                    <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: NADE_COLOR[k] }} />
                    {t(`nade.short.${k}` as MessageKey)} {p.nades[k]}
                  </span>
                ))}
              </div>
              <div className="rounded bg-black/40 px-3 py-1">{ammo}</div>
            </div>
          </>
        ))}

      {/* crosshair and feedback */}
      {showCrosshair && <Crosshair gap={p.crosshairGap} color={settings.crosshairColor} />}
      {p.alive && !nade && p.weaponId === "longbow" && !p.sniperScope && <span className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/60" />}
      <HitMarker strength={p.hitMarker} kill={p.hitKill} head={p.hitHead} />
      {p.damage.map((d, i) => (
        <div key={i} className="absolute left-1/2 top-1/2" style={{ transform: `rotate(${d.angle}rad)`, opacity: d.alpha }}>
          <div className="absolute -left-12 h-7 w-24" style={{ top: compact ? -90 : -125, background: "radial-gradient(ellipse 50% 100% at 50% 100%, rgba(255,40,40,0.95), transparent 75%)" }} />
        </div>
      ))}

      {p.reloadProgress >= 0 && (
        <div className="absolute left-1/2 top-[62%] w-32 -translate-x-1/2 text-center">
          <div className="hud-shadow text-[11px] font-bold tracking-[0.25em] text-white/80">{t("hud.reloading")}</div>
          <div className="h-1 overflow-hidden rounded bg-black/50">
            <div className="h-full bg-white" style={{ width: `${p.reloadProgress * 100}%` }} />
          </div>
        </div>
      )}
      {p.progress && (
        <div className="absolute left-1/2 top-[66%] w-60 -translate-x-1/2 text-center">
          <div className="hud-shadow text-sm font-bold tracking-[0.3em] text-amber-300">{t(p.progress.label)}</div>
          <div className="h-2.5 overflow-hidden rounded-sm border border-white/30 bg-black/60">
            <div className="h-full bg-amber-400" style={{ width: `${p.progress.value * 100}%` }} />
          </div>
        </div>
      )}
      {p.prompt && !p.progress && (
        <div className="hud-shadow absolute left-1/2 top-[68%] -translate-x-1/2 whitespace-nowrap rounded bg-black/55 px-3 py-1 text-sm font-bold uppercase tracking-wider">
          {tm(p.prompt)}
        </div>
      )}

      {/* score popups */}
      <div className="absolute left-1/2 top-[73%] flex -translate-x-1/2 flex-col items-center">
        {p.popups.map((pop) => (
          <div key={pop.id} className={cn("hud-shadow animate-pop whitespace-nowrap font-bold uppercase tracking-wider", compact ? "text-xs" : "text-base")} style={{ opacity: pop.age > 1.8 ? (2.4 - pop.age) / 0.6 : 1 }}>
            {pop.points > 0 && <span className="text-amber-300">+{pop.points} </span>}
            {tm(pop.msg)}
          </div>
        ))}
      </div>

      {!p.alive && hud.phase !== "roundEnd" && (
        <div className="hud-shadow absolute inset-x-0 bottom-[16%] text-center">
          {p.spectating ? (
            <>
              <div className="text-xs font-bold uppercase tracking-[0.35em] text-white/60">{t("hud.spectating")}</div>
              <div className="text-2xl font-bold" style={{ color: teamColor }}>
                {p.spectating}
              </div>
              <div className="text-xs text-white/60">{touch ? t("hud.nextMate.touch") : p.index === 0 ? t("hud.nextMate.p1") : t("hud.nextMate.p2")}</div>
            </>
          ) : (
            <div className="text-3xl font-bold uppercase tracking-[0.3em] text-red-400">{t("hud.eliminated")}</div>
          )}
        </div>
      )}

      {p.buyOpen && <BuyMenu p={p} game={game} touch={touch} />}
    </div>
  );
}

export function HUD({ hud, game, settings, touch, compact }: { hud: HudSnapshot; game: Game; settings: Settings; touch: boolean; compact: boolean }) {
  const split = hud.players.length > 1;
  const showLockHint = !touch && !game.input.locked && !game.input.lockFailed && !game.paused && hud.phase !== "matchEnd";
  return (
    <div className="pointer-events-none absolute inset-0 select-none">
      {hud.players.map((p) => (
        <PlayerPanel key={p.index} p={p} game={game} settings={settings} compact={compact || split} touch={touch} hud={hud} />
      ))}
      {split && <div className={cn("absolute bg-black", hud.split === "vertical" ? "inset-y-0 left-1/2 w-1 -translate-x-1/2" : "inset-x-0 top-1/2 h-1 -translate-y-1/2")} />}
      <TopBar hud={hud} />
      <KillFeed entries={touch ? hud.killFeed.slice(-3) : hud.killFeed} compact={compact} />
      {hud.banner && (
        <div key={hud.banner.title.key} className="animate-banner hud-shadow absolute inset-x-0 top-[17%] z-10 px-2 text-center">
          <div className={cn("font-bold uppercase tracking-[0.18em]", compact ? "text-3xl" : "text-5xl")} style={{ color: hud.banner.team ? TEAM_COLOR[hud.banner.team] : "#fff" }}>
            {hud.banner.title.key === "ban.level"
              ? t("ban.level", { level: hud.level, name: levelTitle(hud.level).toUpperCase() })
              : tm(hud.banner.title)}
          </div>
          {hud.banner.sub && <div className={cn("font-semibold uppercase tracking-[0.22em] text-white/80", compact ? "text-xs" : "text-base")}>{tm(hud.banner.sub)}</div>}
        </div>
      )}
      {showLockHint && (
        <div className="hud-shadow absolute left-1/2 top-[30%] z-10 -translate-x-1/2 animate-pulse whitespace-nowrap rounded bg-black/60 px-4 py-2 text-sm font-bold uppercase tracking-[0.2em]">
          {t("hud.clickCapture")}
        </div>
      )}
      {hud.scoreboard && <Scoreboard rows={hud.scoreboard} hud={hud} />}
    </div>
  );
}
