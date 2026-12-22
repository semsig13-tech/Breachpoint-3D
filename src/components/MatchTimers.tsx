import { BOMB_TIME, clock, ROUND_TIME } from "@/game/timers";
import { t } from "@/i18n";
import { Slider } from "./ui";

export interface TimerValues {
  roundTime: number;
  bombTime: number;
}

/** Round length and bomb fuse sliders, shared by the main menu and the LAN lobby. */
export function MatchTimers({ value, onChange, disabled }: { value: TimerValues; onChange: (patch: Partial<TimerValues>) => void; disabled?: boolean }) {
  return (
    <>
      <Slider
        label={t("menu.roundTime")}
        value={value.roundTime}
        min={ROUND_TIME.min}
        max={ROUND_TIME.max}
        step={ROUND_TIME.step}
        disabled={disabled}
        onChange={(roundTime) => onChange({ roundTime })}
        format={clock}
      />
      <Slider
        label={t("menu.bombTime")}
        value={value.bombTime}
        min={BOMB_TIME.min}
        max={BOMB_TIME.max}
        step={BOMB_TIME.step}
        disabled={disabled}
        onChange={(bombTime) => onChange({ bombTime })}
        format={(v) => `${v} ${t("unit.s")}`}
      />
    </>
  );
}
