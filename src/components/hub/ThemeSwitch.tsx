"use client";

import {
  useHubTheme,
  type HubThemeId,
} from "@/components/shared/HubThemeContext";
import {
  swissInsetFocusRing,
  swissSegmentedTrackClass,
} from "@/components/ui/swissStyles";

const THEME_OPTIONS: readonly {
  id: HubThemeId;
  label: string;
  emoji: string;
  swatch: string;
}[] = [
  {
    id: "nordic",
    label: "Dino Aurora",
    emoji: "🦕",
    swatch: "linear-gradient(135deg, #4ADEBA 0%, #38BDF8 100%)",
  },
  {
    id: "vice",
    label: "Peppy Pink",
    emoji: "🐷",
    swatch: "linear-gradient(135deg, #FF4D8D 0%, #FF8A4C 100%)",
  },
  {
    id: "cloud9",
    label: "Cloudy Sky",
    emoji: "☁️",
    swatch: "linear-gradient(135deg, #38BDF8 0%, #FDE68A 100%)",
  },
];

/**
 * Compact 3-mascot theme switcher + light/dark mode toggle for the Hub top bar:
 * Dino Aurora | Peppy Pink | Cloudy Sky  |  Light / Dark.
 */
export default function ThemeSwitch() {
  const { theme, setTheme, colorMode, toggleColorMode } = useHubTheme();
  const isLight = colorMode === "light";

  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <div
        role="group"
        aria-label="Theme"
        className={`${swissSegmentedTrackClass} shrink-0 items-center gap-0.5`}
      >
        {THEME_OPTIONS.map((opt) => {
          const active = theme === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={active}
              aria-label={opt.label}
              title={opt.label}
              onClick={() => setTheme(opt.id)}
              className={`inline-flex h-[32px] w-[34px] items-center justify-center rounded-lg transition-all duration-150 motion-reduce:transition-none ${swissInsetFocusRing} ${
                active
                  ? "ring-1 ring-hub-accent/70 swiss-active-glow"
                  : "opacity-65 hover:bg-hub-surface-hover hover:opacity-100"
              }`}
              style={active ? { background: opt.swatch } : undefined}
            >
              <span
                aria-hidden="true"
                className={`text-[15px] leading-none transition-transform duration-150 ${
                  active ? "scale-110" : "scale-95"
                }`}
              >
                {opt.emoji}
              </span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        aria-pressed={isLight}
        aria-label={isLight ? "Switch to dark mode" : "Switch to light mode"}
        title={isLight ? "Dark mode" : "Light mode"}
        onClick={toggleColorMode}
        className={`inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl border border-hub-border bg-hub-surface text-hub-text transition-all duration-150 hover:border-hub-accent/60 hover:bg-hub-surface-hover motion-reduce:transition-none ${swissInsetFocusRing}`}
      >
        <span
          aria-hidden="true"
          className="text-[15px] leading-none transition-transform duration-150"
        >
          {isLight ? "☀️" : "🌙"}
        </span>
      </button>
    </div>
  );
}
