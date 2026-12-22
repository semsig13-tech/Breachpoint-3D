import { useEffect, useRef, useState } from "react";
import { HUD } from "@/components/HUD";
import type { ConnectRequest } from "@/components/LanPanel";
import { Lobby } from "@/components/Lobby";
import { MainMenu } from "@/components/MainMenu";
import { MatchEndScreen, PauseMenu } from "@/components/Overlays";
import { TouchControls } from "@/components/TouchControls";
import { Game } from "@/game/game";
import { isTouchDevice, loadConfig, loadProgress, loadSettings, saveConfig, saveSettings } from "@/game/settings";
import type { HudSnapshot, MatchConfig, MatchResult, Settings } from "@/game/types";
import { setLang, t, useLang } from "@/i18n";
import { NetSession, type SessionState } from "@/net/session";

const useViewport = () => {
  const [size, setSize] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => {
    const on = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return size;
};

export default function App() {
  useLang(); // re-render the whole UI when the language changes
  const host = useRef<HTMLDivElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [screen, setScreen] = useState<"menu" | "lobby" | "game">("menu");
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [paused, setPaused] = useState(false);
  const [result, setResult] = useState<MatchResult | null>(null);
  const [settings, setSettings] = useState<Settings>(() => {
    const s = loadSettings();
    setLang(s.language);
    return s;
  });
  const [config, setConfig] = useState<MatchConfig>(loadConfig);
  const [progress, setProgress] = useState(loadProgress);
  const [matchId, setMatchId] = useState(0);
  const [lockFailed, setLockFailed] = useState(false);
  const [touch, setTouch] = useState(isTouchDevice);
  const [error, setError] = useState(false);
  const [session, setSession] = useState<NetSession | null>(null);
  const [net, setNet] = useState<SessionState | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [netError, setNetError] = useState<string | null>(null);
  const view = useViewport();

  useEffect(() => {
    let instance: Game;
    try {
      instance = new Game(host.current!, loadSettings());
    } catch (err) {
      console.error(err);
      setError(true);
      return;
    }
    instance.onHud = setHud;
    instance.onEvent = (e) => {
      if (e.type === "pause") setPaused(true);
      else if (e.type === "resume") setPaused(false);
      else if (e.type === "lockFailed") setLockFailed(true);
      else {
        setResult(e.result);
        setProgress(loadProgress());
      }
    };
    setGame(instance);
    return () => {
      instance.dispose();
      setGame(null);
    };
  }, []);

  useEffect(() => {
    setLang(settings.language);
    game?.updateSettings(settings);
    saveSettings(settings);
  }, [game, settings]);

  useEffect(() => {
    if (game) game.touchMode = touch;
  }, [game, touch]);

  // follow whichever pointer was used last (matters on touch-screen laptops)
  useEffect(() => {
    const onPointer = (e: PointerEvent) => setTouch(e.pointerType !== "mouse");
    window.addEventListener("pointerdown", onPointer, true);
    return () => window.removeEventListener("pointerdown", onPointer, true);
  }, []);

  // guard against Ctrl+W / closing the tab by accident during a match
  useEffect(() => {
    if (screen === "menu") return;
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [screen]);

  useEffect(() => {
    if (!session) return;
    setNet(session.getState());
    const off = session.subscribe(() => setNet(session.getState()));
    return () => {
      off();
    };
  }, [session]);

  // follow the network session: lobby -> match -> end -> lobby / menu
  const netStatus = net?.status;
  useEffect(() => {
    if (!netStatus || !session) return;
    if (netStatus === "lobby") {
      setScreen("lobby");
      setHud(null);
      setPaused(false);
    } else if (netStatus === "playing") {
      setScreen("game");
      setPaused(false);
      setResult(null);
      setMatchId((n) => n + 1);
    } else if (netStatus === "closed") {
      const reason = session.getState().error;
      setNetError(reason ? t(reason) : null);
      setSession(null);
      setNet(null);
      setScreen("menu");
      setHud(null);
      setPaused(false);
    }
  }, [netStatus, session]);

  const start = (next: MatchConfig) => {
    if (!game) return;
    setConfig(next);
    saveConfig(next);
    setResult(null);
    setPaused(false);
    setLockFailed(game.input.lockFailed);
    game.touchMode = touch;
    if (touch) {
      document.documentElement
        .requestFullscreen?.()
        .then(() => lockLandscape())
        .catch(() => {});
    }
    game.startMatch(next);
    setScreen("game");
    setMatchId((n) => n + 1);
  };

  const connect = async (request: ConnectRequest, cfg: MatchConfig) => {
    if (!game || connecting) return;
    setConfig(cfg);
    saveConfig(cfg);
    setNetError(null);
    setConnecting(true);
    const profile = { name: request.name, team: cfg.p1Team, loadout: cfg.loadouts[0] };
    const next = new NetSession(game, request.role, profile);
    try {
      await next.connect(request.address, request.port);
      const state = next.getState();
      if (state.status === "closed") setNetError(state.error ? t(state.error) : null);
      else {
        game.audio.init();
        setSession(next);
        setScreen("lobby");
      }
    } catch (err) {
      console.warn(err);
      next.leave();
      setNetError(t("net.err.connect", { addr: `${request.address}:${request.port}` }));
    }
    setConnecting(false);
  };

  const quit = () => {
    session?.leave();
    setSession(null);
    setNet(null);
    setScreen("menu");
    setPaused(false);
    setResult(null);
    setHud(null);
    game?.startDemo();
    setProgress(loadProgress());
  };

  const resume = () => {
    setPaused(false);
    game?.setPaused(false);
  };

  const inGame = screen === "game" && game && hud;
  const compact = view.w < 900 || view.h < 540;
  const portrait = touch && view.h > view.w;
  const lan = !!session;
  const endResult = lan ? (net?.status === "ended" ? net.result : null) : result;

  return (
    <div className="fixed inset-0 overflow-hidden bg-black font-tactical text-white">
      <div ref={host} className="absolute inset-0" />

      {screen === "menu" && game && !error && (
        <MainMenu
          initial={config}
          settings={settings}
          onSettings={setSettings}
          progress={progress}
          touch={touch}
          onStart={start}
          onConfig={(c) => {
            setConfig(c);
            saveConfig(c);
          }}
          onConnect={connect}
          connecting={connecting}
          netError={netError}
        />
      )}

      {screen === "lobby" && session && net && (
        <Lobby session={session} state={net} onLeave={quit} onStart={() => session.start()} />
      )}

      {inGame && <HUD key={`hud-${matchId}`} hud={hud} game={game} settings={settings} touch={touch} compact={compact} />}
      {inGame && touch && !paused && !endResult && <TouchControls key={`touch-${matchId}`} game={game} player={hud.players[0]} onPause={() => game.requestPause()} />}

      {inGame && lockFailed && !touch && hud.phase === "freeze" && (
        <div className="pointer-events-none absolute bottom-24 left-1/2 z-10 -translate-x-1/2 rounded bg-black/70 px-3 py-1 text-center text-sm text-amber-200">
          {t("app.lockBlocked")}
        </div>
      )}

      {screen === "game" && paused && !endResult && (
        <PauseMenu
          settings={settings}
          onSettings={setSettings}
          touch={touch}
          lan={lan}
          onResume={resume}
          onRestart={() => {
            setPaused(false);
            game?.retryLevel();
          }}
          onQuit={quit}
        />
      )}
      {screen === "game" && endResult && (
        <MatchEndScreen
          result={endResult}
          onNext={() => {
            setResult(null);
            game?.nextLevel();
          }}
          onRetry={() => {
            setResult(null);
            if (session) session.start();
            else game?.retryLevel();
          }}
          onLobby={session && net?.role === "host" ? () => session.backToLobby() : undefined}
          onQuit={quit}
        />
      )}

      {screen === "game" && portrait && (
        <div className="absolute inset-0 z-[60] flex flex-col items-center justify-center bg-slate-950/95 p-8 text-center">
          <div className="mb-3 text-6xl">⟳</div>
          <div className="text-2xl font-bold uppercase tracking-widest">{t("app.rotate")}</div>
          <p className="mt-2 text-white/60">{t("app.rotateSub")}</p>
          <button type="button" onClick={quit} className="mt-6 rounded bg-white/10 px-5 py-2 font-bold uppercase tracking-widest">
            {t("app.back")}
          </button>
        </div>
      )}

      {!game && !error && (
        <div className="absolute inset-0 flex items-center justify-center text-xl font-bold uppercase tracking-[0.4em] text-white/70">{t("app.loading")}</div>
      )}
      {error && <div className="absolute inset-0 flex items-center justify-center p-8 text-center text-lg text-red-300">{t("app.noWebgl")}</div>}
    </div>
  );
}

function lockLandscape() {
  const orientation = (window.screen as unknown as { orientation?: { lock?: (o: string) => Promise<void> } }).orientation;
  void orientation?.lock?.("landscape")?.catch(() => {});
}
