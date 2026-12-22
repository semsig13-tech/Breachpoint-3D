import { useEffect, useState, type ReactNode } from "react";
import { cloneBindings, DEFAULT_BINDINGS, bindingLabel, keyLabel, P1_ACTIONS, P2_ACTIONS, setBinding, type ActionId, type Bindings } from "@/game/bindings";
import { NADE_ACTION, NADE_KINDS } from "@/game/nades";
import type { Settings, WeaponId } from "@/game/types";
import { t, type Lang, type MessageKey } from "@/i18n";
import { cn } from "@/utils/cn";

export function Panel({ title, right, children, className }: { title?: string; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("cut border border-white/10 bg-slate-950/75 p-3.5 shadow-2xl backdrop-blur-md", className)}>
      {title && (
        <header className="mb-3 flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.25em] text-white/60">
            <span className="h-3 w-1 bg-amber-400" />
            {title}
          </h2>
          {right}
        </header>
      )}
      {children}
    </section>
  );
}

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  className,
  disabled,
}: {
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <div className={cn("flex flex-wrap gap-1 rounded bg-black/40 p-1", className)}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          disabled={disabled}
          onClick={() => onChange(o.value)}
          className={cn(
            "flex-1 whitespace-nowrap rounded-sm px-2 py-1.5 text-sm font-bold uppercase tracking-wider transition",
            value === o.value ? "bg-amber-400 text-slate-950" : "text-white/60 enabled:hover:bg-white/10 enabled:hover:text-white",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format,
  disabled,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
  disabled?: boolean;
}) {
  return (
    <label className="block">
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-widest text-white/55">{label}</span>
        <span className="text-lg font-bold tabular-nums text-amber-300">{format ? format(value) : value}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} className="range w-full" />
    </label>
  );
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: "text" | "number";
  maxLength?: number;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold uppercase tracking-widest text-white/55">{label}</span>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 text-lg font-bold text-white outline-none select-text placeholder:text-white/25 focus:border-amber-400"
      />
    </label>
  );
}

export function Button({
  children,
  onClick,
  variant = "ghost",
  className,
  disabled,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "ghost" | "danger";
  className?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "cut px-5 py-2.5 text-base font-bold uppercase tracking-[0.2em] transition active:scale-[0.98] disabled:opacity-40",
        variant === "primary" && "bg-amber-400 text-slate-950 enabled:hover:bg-amber-300",
        variant === "ghost" && "bg-white/10 text-white enabled:hover:bg-white/20",
        variant === "danger" && "bg-red-600/80 text-white enabled:hover:bg-red-500",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" onClick={() => onChange(!value)} className="flex w-full items-center justify-between gap-2 py-1.5 text-left">
      <span className="text-sm font-semibold uppercase tracking-wider text-white/70">{label}</span>
      <span className={cn("relative h-5 w-10 shrink-0 rounded-full transition", value ? "bg-amber-400" : "bg-white/15")}>
        <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all", value ? "left-5.5" : "left-0.5")} />
      </span>
    </button>
  );
}

const ICONS: Record<WeaponId, ReactNode> = {
  knife: <path d="M50 17 L112 16 L100 24 L50 25 Z M46 12 h4 v18 h-4 Z M16 17 h30 v8 h-30 Z" />,
  p9: <path d="M26 9 h68 v11 h-22 v4 h-18 l-2 -4 h-4 l-6 17 h-17 l5 -17 h-4 Z" />,
  talon: <path d="M18 7 h88 v5 l-4 2 v6 h-30 v4 h-20 l-2 -4 h-5 l-6 18 h-20 l6 -18 h-7 Z" />,
  viper: <path d="M8 11 h5 v3 h19 v-3 h40 v3 h18 v1 h12 v4 h-12 v2 h-18 v3 h-9 v15 h-8 v-15 h-5 l-4 12 h-9 l4 -12 h-7 v-6 h-21 v3 h-5 Z" />,
  hornet: <path d="M8 12 h18 v-3 h56 v5 h18 v6 h-18 v4 h-12 l1 15 h-11 l-1 -15 h-8 l-5 12 h-9 l4 -12 h-13 v-3 h-20 Z" />,
  kestrel: <path d="M2 17 L24 13 h40 v-2 h40 v-4 h4 v9 h8 v3 h-30 v2 h-24 v2 q2 9 8 14 l-8 3 q-8 -8 -10 -17 h-12 l-3 12 h-7 l2 -12 h-10 L4 28 Z" />,
  sentinel: <path d="M4 13 h12 v3 h12 v-4 h8 v-6 h14 v6 h8 v1 h28 v3 h22 v-2 h8 v7 h-8 v-2 h-22 v3 h-30 l4 15 h-10 l-4 -15 h-6 l-4 12 h-7 l3 -12 h-8 v-3 l-10 3 L4 26 Z" />,
  longbow: <path d="M2 16 L30 13 h4 v-2 h-2 v-7 h9 v2 h22 v-3 h11 v10 h-6 v2 h18 v2 h24 v-2 h7 v8 h-7 v-3 h-24 v3 h-20 v2 h-10 l-1 7 h-9 l-1 -7 h-8 l-6 10 h-8 l3 -10 h-6 L2 30 Z" />,
};

export function WeaponIcon({ id, className }: { id: WeaponId; className?: string }) {
  return (
    <svg viewBox="0 0 120 40" className={cn("fill-current", className)} aria-hidden>
      {ICONS[id]}
    </svg>
  );
}

export function ControlsHelp({ touch, bindings = DEFAULT_BINDINGS }: { touch?: boolean; bindings?: Bindings }) {
  const first = (id: ActionId) => keyLabel(bindings[id]?.[0]);
  const any = (id: ActionId) => bindingLabel(bindings[id]);
  const hold = (id: ActionId) => t("ctl.hold", { key: any(id) });
  const p1: [string, string][] = [
    [first("forward") + " " + first("left") + " " + first("back") + " " + first("right"), t("ctl.move")],
    [t("ctl.mouse"), t("ctl.aim")],
    [any("fire"), t("ctl.fire")],
    [any("aim"), t("ctl.scope")],
    [any("reload"), t("ctl.reload")],
    [any("crouch"), t("ctl.crouch")],
    [any("walk"), t("ctl.walk")],
    [any("jump"), t("ctl.jump")],
    [hold("use"), t("ctl.plant")],
    [any("pickup"), t("ctl.pickup")],
    [first("slot1") + " " + first("slot2") + " " + first("slot3") + " · " + t("ctl.wheel"), t("ctl.weapons")],
    [NADE_KINDS.map((k) => first(NADE_ACTION[k])).join(" ") + " · " + t("ctl.wheel"), t("ctl.nadePick")],
    [any("quickSwitch"), t("ctl.last")],
    [any("grenade"), t("ctl.grenade")],
    [any("buy"), t("ctl.buy")],
    [hold("scoreboard"), t("ctl.scoreboard")],
    ["Esc", t("ctl.pause")],
    ["← ↑ → + Enter", t("ctl.arrows")],
  ];
  const p2: [string, string][] = [
    [first("p2Up") + " " + first("p2Left") + " " + first("p2Down") + " " + first("p2Right"), t("ctl.move")],
    [first("p2AimUp") + " " + first("p2AimLeft") + " " + first("p2AimDown") + " " + first("p2AimRight"), t("ctl.aim")],
    [any("p2Fire"), t("ctl.fire")],
    [any("p2Aim"), t("ctl.scope")],
    [any("p2Reload"), t("ctl.reload")],
    [any("p2Crouch"), t("ctl.crouch")],
    [any("p2Jump"), t("ctl.jump")],
    [hold("p2Use"), t("ctl.plant") + " · " + t("ctl.pickup")],
    [any("p2Swap"), t("ctl.swap")],
    [any("p2Grenade"), t("ctl.grenade")],
    [any("p2Buy"), t("ctl.buy")],
  ];
  const touchGroup: [string, string][] = [
    [t("ctl.leftThumb"), t("ctl.move")], [t("ctl.rightDrag"), t("ctl.aim")], [t("ctl.fireDrag"), t("ctl.shootAim")],
    [t("ctl.buttons"), t("ctl.buttonsDesc")], [t("ctl.holdUse"), t("ctl.plant") + " · " + t("ctl.pickup")],
  ];
  const padGroup: [string, string][] = [
    [t("ctl.sticks"), t("ctl.moveAim")], ["RT · LT", t("ctl.fireScope")], ["X", t("ctl.padUse")], ["A · B", t("ctl.jumpCrouch")],
    ["Y · LB/RB", t("ctl.swapNade")], ["Back · Start", t("ctl.buyPause")], [t("ctl.padScores"), t("sb.title")],
  ];
  const groups = [
    { title: t("ctl.p1"), keys: p1 },
    { title: t("ctl.p2"), keys: p2 },
    { title: t("ctl.touch"), keys: touchGroup },
    { title: t("ctl.pad"), keys: padGroup },
  ];
  if (touch) groups.unshift(groups.splice(2, 1)[0]);
  return (
    <div>
      <p className="mb-3 rounded bg-amber-400/10 px-2 py-1.5 text-xs text-amber-200">{t("ctl.ctrlNote")}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {groups.map((g) => (
          <div key={g.title}>
            <h3 className="mb-1.5 text-xs font-bold uppercase tracking-[0.2em] text-amber-300">{g.title}</h3>
            <dl className="space-y-1">
              {g.keys.map(([k, v]) => (
                <div key={k + v} className="flex items-baseline justify-between gap-3 border-b border-white/5 pb-0.5">
                  <dt className="shrink-0 text-sm font-bold text-white">{k}</dt>
                  <dd className="text-right text-sm text-white/55">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Click an action, press a key (or a mouse button for player 1). Conflicts swap keys. */
export function KeyBindingsEditor({ bindings, onChange }: { bindings: Bindings; onChange: (b: Bindings) => void }) {
  const [group, setGroup] = useState<"p1" | "p2">("p1");
  const [listening, setListening] = useState<ActionId | null>(null);
  useEffect(() => {
    if (!listening) return;
    const p2 = P2_ACTIONS.includes(listening);
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === "Escape") {
        setListening(null);
        return;
      }
      if (e.code.startsWith("Meta") || e.code.startsWith("OS")) return;
      onChange(setBinding(bindings, listening, e.code));
      setListening(null);
    };
    const onMouse = (e: MouseEvent) => {
      if (p2) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.button > 2) return;
      onChange(setBinding(bindings, listening, "Mouse" + e.button));
      setListening(null);
    };
    const swallow = (e: Event) => e.preventDefault();
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("mousedown", onMouse, true);
    window.addEventListener("contextmenu", swallow, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("mousedown", onMouse, true);
      window.removeEventListener("contextmenu", swallow, true);
    };
  }, [listening, bindings, onChange]);
  const actions = group === "p1" ? P1_ACTIONS : P2_ACTIONS;
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Segmented
          className="w-48"
          value={group}
          onChange={(g) => {
            setListening(null);
            setGroup(g);
          }}
          options={[
            { value: "p1" as const, label: t("keys.p1") },
            { value: "p2" as const, label: t("keys.p2") },
          ]}
        />
        <button
          type="button"
          onClick={() => {
            setListening(null);
            onChange(cloneBindings(DEFAULT_BINDINGS));
          }}
          className="rounded bg-white/10 px-3 py-1.5 text-sm font-bold uppercase tracking-wider text-white/80 hover:bg-white/20"
        >
          {t("keys.reset")}
        </button>
      </div>
      <p className="mb-2 text-xs text-white/55">
        {t("keys.hint")} {t("keys.escHint")} {group === "p1" && t("keys.mouseHint")}
      </p>
      <div className="grid gap-x-4 sm:grid-cols-2">
        {actions.map((id) => (
          <div key={id} className="flex items-center justify-between gap-2 border-b border-white/5 py-1">
            <span className="truncate text-sm font-semibold text-white/75">{t(("act." + id) as MessageKey)}</span>
            <button
              type="button"
              data-bind={id}
              onClick={() => setListening(listening === id ? null : id)}
              className={cn(
                "min-w-20 shrink-0 rounded-sm border px-2 py-0.5 text-sm font-bold",
                listening === id ? "animate-pulse border-amber-300 bg-amber-400/25 text-amber-200" : "border-white/15 bg-white/5 text-white hover:bg-white/15",
              )}
            >
              {listening === id ? t("keys.press") : bindingLabel(bindings[id])}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LanguageSwitch({ value, onChange, className }: { value: Lang; onChange: (l: Lang) => void; className?: string }) {
  return (
    <Segmented
      className={className}
      value={value}
      onChange={onChange}
      options={[
        { value: "en" as Lang, label: "English" },
        { value: "ru" as Lang, label: "Русский" },
      ]}
    />
  );
}

const CROSSHAIRS = ["#57ff8f", "#ffffff", "#ffe14d", "#4de8ff", "#ff5cc8"];

export function SettingsForm({ settings, onChange }: { settings: Settings; onChange: (s: Settings) => void }) {
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...settings, [k]: v });
  return (
    <div className="space-y-3">
      <div>
        <div className="mb-1 text-xs font-semibold uppercase tracking-widest text-white/55">{t("set.language")}</div>
        <LanguageSwitch value={settings.language} onChange={(l) => set("language", l)} />
      </div>
      <Slider label={t("set.sensitivity")} value={settings.sensitivity} min={0.2} max={3} step={0.05} onChange={(v) => set("sensitivity", v)} format={(v) => v.toFixed(2)} />
      <Slider label={t("set.volume")} value={settings.volume} min={0} max={1} step={0.05} onChange={(v) => set("volume", v)} format={(v) => `${Math.round(v * 100)}%`} />
      <div>
        <div className="mb-1 text-xs font-semibold uppercase tracking-widest text-white/55">{t("set.graphics")}</div>
        <Segmented
          value={settings.quality}
          onChange={(v) => set("quality", v)}
          options={[
            { value: "low", label: t("set.low") },
            { value: "medium", label: t("set.medium") },
            { value: "high", label: t("set.high") },
          ]}
        />
      </div>
      <div className="grid gap-x-6 sm:grid-cols-2">
        <Toggle label={t("set.fullscreen")} value={settings.fullscreen} onChange={(v) => set("fullscreen", v)} />
        <Toggle label={t("set.aimAssist")} value={settings.aimAssist} onChange={(v) => set("aimAssist", v)} />
        <Toggle label={t("set.invertY")} value={settings.invertY} onChange={(v) => set("invertY", v)} />
        <Toggle label={t("set.announcer")} value={settings.announcer} onChange={(v) => set("announcer", v)} />
        <div className="flex items-center justify-between gap-2 py-1.5">
          <span className="text-sm font-semibold uppercase tracking-wider text-white/70">{t("set.crosshair")}</span>
          <span className="flex gap-1.5">
            {CROSSHAIRS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={c}
                onClick={() => set("crosshairColor", c)}
                className={cn("h-5 w-5 rounded-full border-2", settings.crosshairColor === c ? "border-white" : "border-transparent")}
                style={{ background: c }}
              />
            ))}
          </span>
        </div>
      </div>
    </div>
  );
}
