"use client";

import {
  useHubTheme,
  type HubColorMode,
  type HubThemeId,
} from "@/components/shared/HubThemeContext";
import {
  swissInsetFocusRing,
  swissSegmentedTrackClass,
} from "@/components/ui/swissStyles";

interface ThemeOption {
  id: HubThemeId;
  mode: HubColorMode;
  label: string;
  emoji: string;
  swatch: string;
}

const THEME_OPTIONS: readonly ThemeOption[] = [
  {
    id: "nordic",
    mode: "dark",
    label: "Dino Forest",
    emoji: "🦕",
    swatch: "linear-gradient(135deg, #22C55E 0%, #10B981 100%)",
  },
  {
    id: "vice",
    mode: "dark",
    label: "Peppy Vice",
    emoji: "🐷",
    swatch: "linear-gradient(135deg, #FF4D8D 0%, #FF8A4C 100%)",
  },
  {
    id: "cloud9",
    mode: "light",
    label: "Cloudy Sky",
    emoji: "☁️",
    swatch: "linear-gradient(135deg, #38BDF8 0%, #C4B5FD 55%, #FDE68A 100%)",
  },
  {
    id: "kitsune",
    mode: "light",
    label: "Kitsune Shrine",
    emoji: "🦊",
    swatch: "linear-gradient(135deg, #EA580C 0%, #F59E0B 100%)",
  },
];

/**
 * Clean 2x2 theme switcher:
 * - Crisp Lucide Moon/Sun toggle switches between Dark & Light collections
 * - Segmented pill reveals only the 2 curated mascots for the active mode:
 *   Dark  -> Dino Forest | Peppy Vice
 *   Light -> Cloudy Sky  | Kitsune Shrine
 */
export default function ThemeSwitch() {
  const { theme, setTheme, colorMode, toggleColorMode } = useHubTheme();
  const isLight = colorMode === "light";
  const visibleThemes = THEME_OPTIONS.filter((opt) => opt.mode === colorMode);

  return (
    <div
      className={`${swissSegmentedTrackClass} shrink-0 items-center gap-0.5`}
      role="group"
      aria-label="Theme and appearance"
    >
      <button
        type="button"
        aria-label={isLight ? "Switch to dark themes" : "Switch to light themes"}
        title={isLight ? "Dark themes" : "Light themes"}
        onClick={toggleColorMode}
        className={`inline-flex h-[32px] w-[32px] items-center justify-center rounded-lg text-hub-muted transition-all duration-150 hover:bg-hub-surface-hover hover:text-hub-text motion-reduce:transition-none ${swissInsetFocusRing}`}
      >
        {isLight ? (
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4 text-amber-500"
          >
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
          </svg>
        ) : (
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4 text-hub-accent"
          >
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
          </svg>
        )}
      </button>

      <span
        aria-hidden="true"
        className="mx-0.5 h-4 w-px bg-hub-border"
      />

      {visibleThemes.map((opt) => {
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
  );
}
