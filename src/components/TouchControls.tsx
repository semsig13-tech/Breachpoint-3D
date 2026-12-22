import { useEffect, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from "react";
import type { Game } from "@/game/game";
import type { PlayerHud } from "@/game/types";
import { NADE_KINDS } from "@/game/nades";
import { t } from "@/i18n";
import { cn } from "@/utils/cn";

const STICK = 58;

/** capture can fail if the finger already lifted; the button should still work */
const capture = (e: RPointerEvent) => {
  try {
    e.currentTarget.setPointerCapture(e.pointerId);
  } catch {
    /* pointer is gone */
  }
};

export function TouchControls({ game, player, onPause }: { game: Game; player: PlayerHud | undefined; onPause: () => void }) {
  const [stick, setStick] = useState<{ ox: number; oy: number; dx: number; dy: number } | null>(null);
  const [crouch, setCrouch] = useState(false);
  const stickId = useRef<number | null>(null);
  const looks = useRef(new Map<number, { x: number; y: number }>());
  const origin = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const input = game.input;
    return () => {
      input.releaseAll();
    };
  }, [game]);

  useEffect(() => {
    game.input.touch.crouch = crouch;
  });

  // ── movement joystick ──
  const stickDown = (e: RPointerEvent) => {
    if (stickId.current !== null) return;
    stickId.current = e.pointerId;
    capture(e);
    origin.current = { x: e.clientX, y: e.clientY };
    setStick({ ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 });
  };
  const stickMove = (e: RPointerEvent) => {
    if (e.pointerId !== stickId.current) return;
    let dx = e.clientX - origin.current.x;
    let dy = e.clientY - origin.current.y;
    const d = Math.hypot(dx, dy);
    if (d > STICK) {
      dx *= STICK / d;
      dy *= STICK / d;
    }
    game.input.touch.moveX = dx / STICK;
    game.input.touch.moveY = dy / STICK;
    setStick({ ox: origin.current.x, oy: origin.current.y, dx, dy });
  };
  const stickUp = (e: RPointerEvent) => {
    if (e.pointerId !== stickId.current) return;
    stickId.current = null;
    game.input.touch.moveX = game.input.touch.moveY = 0;
    setStick(null);
  };

  // ── look drag (also used by the fire button) ──
  const lookDown = (e: RPointerEvent) => {
    capture(e);
    looks.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const lookMove = (e: RPointerEvent) => {
    const last = looks.current.get(e.pointerId);
    if (!last) return;
    game.input.touch.lookDX += e.clientX - last.x;
    game.input.touch.lookDY += e.clientY - last.y;
    looks.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const lookUp = (e: RPointerEvent) => {
    looks.current.delete(e.pointerId);
  };

  const btn = (label: ReactNode, className: string, down: () => void, up?: () => void, drag?: boolean) => (
    <button
      type="button"
      className={cn(
        "pointer-events-auto absolute flex touch-none select-none items-center justify-center rounded-full border border-white/30 bg-black/45 px-0.5 text-center text-[11px] font-bold uppercase leading-tight text-white backdrop-blur-sm active:bg-white/30",
        className,
      )}
      onPointerDown={(e) => {
        e.preventDefault();
        capture(e);
        if (drag) looks.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        down();
      }}
      onPointerMove={drag ? lookMove : undefined}
      onPointerUp={(e) => {
        looks.current.delete(e.pointerId);
        up?.();
      }}
      onPointerCancel={(e) => {
        looks.current.delete(e.pointerId);
        up?.();
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {label}
    </button>
  );

  const touch = () => game.input.touch;
  const key = player?.prompt?.key;
  const showUse = !!player?.progress || key === "prompt.plant" || key === "prompt.defuse" || key === "prompt.pickup";

  return (
    <div className="pointer-events-none absolute inset-0 z-20 touch-none select-none">
      <div className="pointer-events-auto absolute bottom-0 left-0 h-[62%] w-[42%] touch-none" onPointerDown={stickDown} onPointerMove={stickMove} onPointerUp={stickUp} onPointerCancel={stickUp} />
      <div className="pointer-events-auto absolute bottom-0 right-0 h-[82%] w-[58%] touch-none" onPointerDown={lookDown} onPointerMove={lookMove} onPointerUp={lookUp} onPointerCancel={lookUp} />

      {stick ? (
        <div className="absolute rounded-full border-2 border-white/35 bg-white/5" style={{ left: stick.ox - STICK, top: stick.oy - STICK, width: STICK * 2, height: STICK * 2 }}>
          <div className="absolute h-12 w-12 rounded-full bg-white/55" style={{ left: STICK - 24 + stick.dx, top: STICK - 24 + stick.dy }} />
        </div>
      ) : (
        <div className="absolute bottom-10 left-10 flex h-28 w-28 items-center justify-center rounded-full border-2 border-dashed border-white/25 text-[10px] font-bold uppercase tracking-widest text-white/40">
          {t("touch.move")}
        </div>
      )}

      {btn(
        t("touch.fire"),
        "bottom-14 right-5 h-20 w-20 border-red-300/60 bg-red-600/55 text-sm",
        () => {
          touch().fire = true;
          touch().firePressed = true;
        },
        () => (touch().fire = false),
        true,
      )}
      {btn(t("touch.aim"), "bottom-36 right-4 h-14 w-14", () => (touch().altPressed = true))}
      {btn(t("touch.jump"), "bottom-4 right-28 h-14 w-14", () => (touch().jumpPressed = true))}
      {btn(t("touch.reload"), "bottom-20 right-28 h-14 w-14", () => (touch().reloadPressed = true))}
      {btn(t("touch.duck"), cn("bottom-36 right-24 h-14 w-14", crouch && "bg-amber-400/70 text-black"), () => setCrouch((c) => !c))}
      {btn(t("touch.swap"), "bottom-52 right-5 h-12 w-12", () => (touch().cyclePressed = true))}
      {player && NADE_KINDS.some((k) => player.nades[k] > 0) && btn(t("touch.he"), "bottom-52 right-20 h-12 w-12 border-lime-300/50 text-[9px]", () => (touch().grenadePressed = true))}
      {showUse &&
        btn(
          t("touch.use"),
          "bottom-24 right-48 h-20 w-20 animate-pulse border-amber-300 bg-amber-500/60 text-sm",
          () => {
            touch().use = true;
            touch().pickupPressed = true;
          },
          () => (touch().use = false),
        )}
      {btn(t("touch.scores"), "right-28 top-1.5 h-11 w-11 text-[9px]", () => (touch().scoreboard = true), () => (touch().scoreboard = false))}
      {btn(t("touch.buy"), "right-14 top-1.5 h-11 w-11 text-[9px]", () => game.toggleBuy(0))}
      <button
        type="button"
        onClick={onPause}
        className="pointer-events-auto absolute right-1.5 top-1.5 flex h-11 w-11 items-center justify-center rounded-full border border-white/30 bg-black/45 text-sm font-bold"
        aria-label="Pause"
      >
        ❚❚
      </button>
    </div>
  );
}
