"use client";

import { useSound, useTheme } from "@/lib/prefs";
import { SoundOffIcon, SoundOnIcon } from "./Icons";

/** Solder-mask night toggle: Paper <-> PCB. */
export function ThemeToggle() {
  const [theme, setTheme] = useTheme();
  const on = theme === "pcb";
  return (
    <label className="flex cursor-pointer items-center gap-1.5" data-tip={on ? "PCB" : "Paper"}>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="Night mode"
        className="switch"
        onClick={() => setTheme(on ? "paper" : "pcb")}
      />
    </label>
  );
}

export function SoundToggle() {
  const [on, setOn] = useSound();
  return (
    <button
      type="button"
      className="icon-btn"
      onClick={() => setOn(!on)}
      aria-pressed={on}
      aria-label={on ? "Mute sounds" : "Unmute sounds"}
      data-tip={on ? "Sound on" : "Muted"}
    >
      {on ? <SoundOnIcon /> : <SoundOffIcon />}
    </button>
  );
}
