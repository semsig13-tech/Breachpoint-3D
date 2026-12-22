import { TEAM_COLOR, teamKey, type BotArsenal, type Team } from "@/game/types";
import { getMap, MAP_IDS } from "@/game/map";
import { levelTitle, t } from "@/i18n";
import type { NetSession, SessionState } from "@/net/session";
import { cn } from "@/utils/cn";
import { MatchTimers } from "./MatchTimers";
import { Button, Panel, Segmented, Slider } from "./ui";

export function Lobby({ session, state, onStart, onLeave }: { session: NetSession; state: SessionState; onStart: () => void; onLeave: () => void }) {
  const host = state.role === "host";
  const me = state.players.find((p) => p.peer === state.myPeer);
  const s = state.settings;
  const arsenals: BotArsenal[] = ["mixed", "pistols", "smg", "rifles", "snipers"];
  return (
    <div className="absolute inset-0 overflow-y-auto bg-slate-950/70 backdrop-blur-sm">
      <div className="mx-auto flex min-h-full max-w-4xl flex-col justify-center gap-4 p-3 sm:p-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="text-4xl font-bold uppercase tracking-[0.2em] sm:text-5xl">{t("net.lobby")}</h1>
          {state.joinAddresses.length > 0 && (
            <div className="cut bg-slate-950/80 px-4 py-2 text-right">
              <div className="text-[11px] uppercase tracking-widest text-white/45">{t("net.joinAt")}</div>
              {state.joinAddresses.map((a) => (
                <div key={a} className="select-text font-mono text-lg font-bold text-emerald-300">
                  http://{a}
                </div>
              ))}
            </div>
          )}
        </header>

        <div className="grid gap-4 md:grid-cols-2">
          {(["attackers", "defenders"] as Team[]).map((team) => {
            const count = state.players.filter((p) => p.team === team).length;
            const free = Math.max(0, s.playersPerTeam - count);
            return (
            <Panel key={team} title={`${t(teamKey(team))} · ${count}/${s.playersPerTeam}${s.botsPerTeam ? ` + ${s.botsPerTeam} ${t("bot")}` : ""}`}>
              <ul className="space-y-1">
                {state.players
                  .filter((p) => p.team === team)
                  .map((p) => (
                    <li key={p.peer} className={cn("flex items-center gap-2 rounded-sm px-2 py-1.5", p.peer === state.myPeer ? "bg-white/15" : "bg-white/5")}>
                      <span className="h-3 w-1.5" style={{ background: TEAM_COLOR[team] }} />
                      <span className="flex-1 text-lg font-bold">{p.name}</span>
                      {p.host && <span className="rounded-sm bg-amber-400 px-1.5 text-[11px] font-bold text-black">{t("net.hostTag")}</span>}
                      {p.peer === state.myPeer && <span className="text-[11px] font-bold text-white/50">{t("net.youTag")}</span>}
                    </li>
                  ))}
              </ul>
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-2">
                <span className={cn("text-xs font-bold uppercase tracking-wider", free ? "text-emerald-300" : "text-rose-300")}>
                  {t("net.freeSlots", { n: free })}
                </span>
                <Button disabled={!me || me.team === team || free === 0} onClick={() => session.setProfile({ team })}>
                  {me?.team === team ? t("net.selectedTeam") : t("net.chooseTeam")}
                </Button>
              </div>
            </Panel>
            );
          })}
        </div>

        <Panel title={t("net.settings")}>
          <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <div className="mb-1 text-xs font-semibold uppercase tracking-widest text-white/55">{t("menu.map")}</div>
              <Segmented
                disabled={!host}
                value={s.mapId}
                onChange={(v) => session.updateSettings({ mapId: v })}
                options={MAP_IDS.map((id) => ({ value: id, label: t(getMap(id).nameKey) }))}
              />
              <p className="mt-1 text-xs text-white/50">{t(getMap(s.mapId).descKey)}</p>
            </div>
            <div>
              <div className="mb-1 text-xs font-semibold uppercase tracking-widest text-white/55">{t("menu.roundsToWin")}</div>
              <Segmented disabled={!host} value={s.roundsToWin} onChange={(v) => session.updateSettings({ roundsToWin: v })} options={[3, 5, 8, 13].map((n) => ({ value: n, label: n }))} />
            </div>
            <Slider disabled={!host} label={t("menu.botsPerTeam")} value={s.botsPerTeam} min={0} max={8} onChange={(v) => session.updateSettings({ botsPerTeam: v })} />
            <Slider disabled={!host} label={t("net.playersPerTeam")} value={s.playersPerTeam} min={Math.max(1, ...(["attackers", "defenders"] as Team[]).map((team) => state.players.filter((p) => p.team === team).length))} max={8} onChange={(v) => session.updateSettings({ playersPerTeam: v })} />
            <MatchTimers disabled={!host} value={s} onChange={(patch) => session.updateSettings(patch)} />
            <Slider
              disabled={!host}
              label={t("menu.botDifficulty")}
              value={s.botLevel}
              min={1}
              max={10}
              onChange={(v) => session.updateSettings({ botLevel: v })}
              format={(v) => `${v} · ${levelTitle(v)}`}
            />
            <div>
              <div className="mb-1 text-xs font-semibold uppercase tracking-widest text-white/55">{t("menu.arsenal")}</div>
              <Segmented disabled={!host} value={s.arsenal} onChange={(v) => session.updateSettings({ arsenal: v })} options={arsenals.map((a) => ({ value: a, label: t(`menu.arsenal.${a}`) }))} />
            </div>
          </div>
        </Panel>

        <div className="flex flex-wrap items-center justify-end gap-2">
          {!host && <p className="mr-auto animate-pulse text-base text-amber-200">{state.hostPresent ? t("net.waitStart") : t("net.waitHost")}</p>}
          <Button variant="danger" onClick={onLeave}>
            {t("net.leave")}
          </Button>
          {host && (
            <Button variant="primary" className="px-8 text-xl" onClick={onStart}>
              {t("net.start")} ▸
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
