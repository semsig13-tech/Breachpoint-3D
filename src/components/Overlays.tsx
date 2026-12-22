import { useState } from "react";
import { TEAM_COLOR, teamKey, type MatchResult, type Settings } from "@/game/types";
import { getLang, levelBriefText, levelTitle, t } from "@/i18n";
import { Button, ControlsHelp, KeyBindingsEditor, Segmented, SettingsForm } from "./ui";

export function PauseMenu({
  settings,
  onSettings,
  onResume,
  onRestart,
  onQuit,
  touch,
  lan,
}: {
  settings: Settings;
  onSettings: (s: Settings) => void;
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
  touch: boolean;
  lan: boolean;
}) {
  const [tab, setTab] = useState<"settings" | "controls" | "keys">("settings");
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-3 backdrop-blur-sm">
      <div className="cut my-auto max-h-full w-full max-w-xl overflow-y-auto border border-white/10 bg-slate-950/95 p-5">
        <h2 className="text-3xl font-bold uppercase tracking-[0.3em]">{lan ? t("pause.lanTitle") : t("pause.title")}</h2>
        {lan && <p className="text-sm text-amber-200">{t("pause.lanNote")}</p>}
        <div className="my-4 flex flex-wrap gap-2">
          <Button variant="primary" onClick={onResume}>
            {t("pause.resume")}
          </Button>
          {!lan && <Button onClick={onRestart}>{t("pause.restart")}</Button>}
          <Button variant="danger" onClick={onQuit}>
            {lan ? t("pause.leave") : t("pause.quit")}
          </Button>
        </div>
        <Segmented
          className="mb-3"
          value={tab}
          onChange={setTab}
          options={[
            { value: "settings" as const, label: t("menu.settings") },
            { value: "keys" as const, label: t("keys.title") },
            { value: "controls" as const, label: t("menu.controls") },
          ]}
        />
        {tab === "settings" ? (
          <SettingsForm settings={settings} onChange={onSettings} />
        ) : tab === "keys" ? (
          <KeyBindingsEditor bindings={settings.bindings} onChange={(bindings) => onSettings({ ...settings, bindings })} />
        ) : (
          <ControlsHelp touch={touch} bindings={settings.bindings} />
        )}
      </div>
    </div>
  );
}

export function MatchEndScreen({
  result,
  onNext,
  onRetry,
  onQuit,
  onLobby,
}: {
  result: MatchResult;
  onNext: () => void;
  onRetry: () => void;
  onQuit: () => void;
  /** LAN host only */
  onLobby?: () => void;
}) {
  const versus = result.mode === "versus";
  const lan = result.mode === "lan";
  const client = result.role === "client";
  const winnerName = result.players.find((p) => p.team === result.winner)?.name;
  const title = versus
    ? t("end.wins", { name: winnerName ?? t(teamKey(result.winner)) })
    : lan
      ? t(result.humanWon ? "end.victory" : "end.defeat")
      : result.humanWon
        ? t("end.cleared", { n: result.level })
        : t("end.failed");
  const players = [...result.players].sort((a, b) => b.score - a.score || b.kills - a.kills);
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-3 backdrop-blur-sm">
      <div className="cut animate-banner my-auto max-h-full w-full max-w-2xl overflow-y-auto border border-white/10 bg-slate-950/95 p-5 text-center">
        <div className="text-xs font-bold uppercase tracking-[0.4em] text-white/50">{t("end.over")}</div>
        <h2 className="text-4xl font-bold uppercase tracking-[0.12em] sm:text-5xl" style={{ color: result.humanWon ? TEAM_COLOR[result.winner] : "#f87171" }}>
          {title}
        </h2>
        <div className="my-2 flex items-center justify-center gap-4 text-3xl font-bold tabular-nums">
          <span style={{ color: TEAM_COLOR.attackers }}>
            {t("team.atk")} {result.scores.attackers}
          </span>
          <span className="text-white/30">:</span>
          <span style={{ color: TEAM_COLOR.defenders }}>
            {result.scores.defenders} {t("team.def")}
          </span>
        </div>
        <table className="mx-auto w-full text-sm">
          <thead className="text-white/45">
            <tr>
              <th className="text-left">{t("end.player")}</th>
              <th>{t("sb.k")}</th>
              <th>{t("sb.a")}</th>
              <th>{t("sb.d")}</th>
              <th>{t("end.hs")}</th>
              <th className="hidden sm:table-cell">{t("end.accuracy")}</th>
              <th className="text-right">{t("sb.score")}</th>
            </tr>
          </thead>
          <tbody className="font-bold">
            {players.map((p) => (
              <tr key={p.name} className="border-t border-white/10">
                <td className="py-1 text-left" style={{ color: TEAM_COLOR[p.team] }}>
                  {p.name}
                </td>
                <td>{p.kills}</td>
                <td>{p.assists}</td>
                <td>{p.deaths}</td>
                <td>{p.headshots}</td>
                <td className="hidden sm:table-cell">{Math.round(p.accuracy * 100)}%</td>
                <td className="text-right text-amber-300">{p.score.toLocaleString(getLang())}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {result.bonus > 0 && <div className="mt-2 text-sm text-emerald-300">{t("end.bonus", { n: result.bonus.toLocaleString(getLang()) })}</div>}
        {!versus && !lan && (
          <div className="mt-1 text-sm text-white/60">
            {result.newHighScore ? <b className="text-amber-300">{t("end.newHigh")}</b> : t("end.high", { n: result.highScore.toLocaleString(getLang()) })}
          </div>
        )}
        {!versus && !lan && result.humanWon && (
          <div className="mt-3 rounded bg-white/5 p-2 text-sm">
            <b className="uppercase tracking-wider text-sky-300">{t("end.next", { n: result.level + 1, name: levelTitle(result.level + 1) })}</b>
            <div className="text-white/70">{levelBriefText(result.level + 1)}</div>
          </div>
        )}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {client ? (
            <span className="animate-pulse text-amber-200">{t("end.waitHost")}</span>
          ) : (
            <>
              {!versus && !lan && result.humanWon && (
                <Button variant="primary" onClick={onNext}>
                  {t("end.nextBtn")}
                </Button>
              )}
              {(versus || lan || !result.humanWon) && (
                <Button variant="primary" onClick={onRetry}>
                  {versus || lan ? t("end.rematch") : t("end.retry")}
                </Button>
              )}
              {onLobby && <Button onClick={onLobby}>{t("end.lobby")}</Button>}
            </>
          )}
          <Button onClick={onQuit}>{lan ? t("pause.leave") : t("pause.quit")}</Button>
        </div>
      </div>
    </div>
  );
}
