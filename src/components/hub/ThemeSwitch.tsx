"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  HUB_MATRIX_UNLOCKED_KEY,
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

const HOLD_DURATION_MS = 1000;
const PULL_THRESHOLD_PX = 18;
const MAX_PULL_PX = 40;
const HEX_POOL = "0123456789ABCDEF#%&";

function makeScramble(len: number): string {
  let out = "";
  for (let i = 0; i < len; i += 1) {
    out += HEX_POOL[Math.floor(Math.random() * HEX_POOL.length)];
  }
  return out;
}

function makeBar(pct: number): string {
  const filled = Math.round((pct / 100) * 10);
  return `${"█".repeat(filled)}${"░".repeat(10 - filled)}`;
}

/** Tiny zero-asset Web Audio terminal sound helper. */
function playTerminalBeep(
  ctxRef: React.MutableRefObject<AudioContext | null>,
  freq: number,
  durationMs: number,
  gainPeak: number,
  type: OscillatorType = "square",
) {
  if (typeof window === "undefined") return;
  try {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtor) return;
    if (!ctxRef.current) {
      ctxRef.current = new AudioCtor();
    }
    const ctx = ctxRef.current;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(gainPeak, ctx.currentTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      ctx.currentTime + durationMs / 1000,
    );
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationMs / 1000 + 0.015);
  } catch {
    // Ignore audio errors / autoplay restrictions.
  }
}

/** Matrix Legacy variant of the Yleng sprout mark (green phosphor + red pill leaves). */
function LegacySubLogo({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
      style={{ filter: "drop-shadow(0 0 8px rgba(0,255,65,0.65))" }}
    >
      <g transform="translate(60 60) scale(1.32) translate(-62 -64)">
        <path
          d="M 60 62 A 30 30 0 0 1 30 32 A 30 30 0 0 1 60 62 Z"
          fill="#00FF41"
        />
        <path
          d="M 60 62 A 36 36 0 0 1 94 28 A 36 36 0 0 1 60 62 Z"
          fill="#EF4444"
        />
        <path
          d="M 54 62 L 60 62 L 60 72 A 28 28 0 0 1 32 100 L 32 94 A 22 22 0 0 0 54 72 Z"
          fill="#E6FFEE"
        />
      </g>
    </svg>
  );
}

type SecretPhase = "idle" | "toggling" | "entered" | "exited";

/**
 * Clean 2x2 theme switcher with a TRUE secret pull-cord toggle for Legacy — The Matrix:
 * - Normal clicks switch Dark/Light & the 4 curated themes effortlessly
 * - Pull the switcher downward to TOGGLE Matrix Legacy ON
 * - Pull downward again to TOGGLE Matrix Legacy OFF (returns to previous theme)
 * - No extra pill clutter — Gecko-01 stays a hidden secret mode!
 */
export default function ThemeSwitch() {
  const { theme, setTheme, colorMode, toggleColorMode } = useHubTheme();
  const isLight = colorMode === "light";
  const isMatrix = theme === "matrix";
  const visibleThemes = THEME_OPTIONS.filter((opt) => opt.mode === colorMode);

  const [pullY, setPullY] = useState(0);
  const [phase, setPhase] = useState<SecretPhase>("idle");
  const [progress, setProgress] = useState(0);
  const [scramble, setScramble] = useState("01A9F");
  const [sweepActive, setSweepActive] = useState(false);

  const pointerStartYRef = useRef<number | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const didDragRef = useRef(false);
  const triggeredThisPullRef = useRef(false);
  const holdStartRef = useRef<number | null>(null);
  const lastStepTickRef = useRef(-1);
  const prevThemeRef = useRef<HubThemeId>("nordic");
  const themeRef = useRef<HubThemeId>(theme);
  const tickRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const sweepTimerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    themeRef.current = theme;
    if (theme !== "matrix") {
      prevThemeRef.current = theme;
    }
  }, [theme]);

  const clearTimers = useCallback(() => {
    if (tickRef.current !== null) {
      window.clearInterval(tickRef.current);
      tickRef.current = null;
    }
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearTimers();
      if (sweepTimerRef.current !== null) {
        window.clearTimeout(sweepTimerRef.current);
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [clearTimers]);

  const triggerToggleMatrix = useCallback(() => {
    const turningOff = themeRef.current === "matrix";
    if (turningOff) {
      const target =
        prevThemeRef.current === "matrix" ? "nordic" : prevThemeRef.current;
      setTheme(target);
      setPhase("exited");
      playTerminalBeep(audioCtxRef, 310, 110, 0.032, "triangle");
    } else {
      prevThemeRef.current = themeRef.current;
      try {
        window.localStorage.setItem(HUB_MATRIX_UNLOCKED_KEY, "1");
      } catch {
        // Ignore blocked storage.
      }
      setTheme("matrix");
      setPhase("entered");
      playTerminalBeep(audioCtxRef, 520, 75, 0.038, "sine");
      window.setTimeout(() => {
        playTerminalBeep(audioCtxRef, 780, 130, 0.042, "sine");
      }, 65);
    }

    setSweepActive(true);
    if (sweepTimerRef.current !== null) {
      window.clearTimeout(sweepTimerRef.current);
    }
    sweepTimerRef.current = window.setTimeout(() => {
      setSweepActive(false);
    }, 480);

    toastTimerRef.current = window.setTimeout(() => {
      setPhase("idle");
      setProgress(0);
    }, 1500);
  }, [setTheme]);

  const startDecryptToggle = useCallback(() => {
    if (holdStartRef.current !== null || triggeredThisPullRef.current) return;
    clearTimers();
    holdStartRef.current = performance.now();
    lastStepTickRef.current = -1;
    setPhase("toggling");
    setProgress(0);
    setScramble(makeScramble(5));

    tickRef.current = window.setInterval(() => {
      if (holdStartRef.current === null) return;
      const elapsed = performance.now() - holdStartRef.current;
      const pct = Math.min(100, Math.round((elapsed / HOLD_DURATION_MS) * 100));
      setProgress(pct);
      setScramble(makeScramble(5));

      const bucket = Math.floor(pct / 25);
      if (bucket > lastStepTickRef.current && pct < 100) {
        lastStepTickRef.current = bucket;
        playTerminalBeep(audioCtxRef, 460 + bucket * 55, 36, 0.024, "square");
      }

      if (pct >= 100) {
        if (tickRef.current !== null) {
          window.clearInterval(tickRef.current);
          tickRef.current = null;
        }
        holdStartRef.current = null;
        triggeredThisPullRef.current = true;
        triggerToggleMatrix();
      }
    }, 40);
  }, [clearTimers, triggerToggleMatrix]);

  const endPull = useCallback(() => {
    const wasHolding = holdStartRef.current !== null;
    pointerStartYRef.current = null;
    activePointerIdRef.current = null;
    triggeredThisPullRef.current = false;
    setPullY(0);

    if (wasHolding) {
      holdStartRef.current = null;
      if (tickRef.current !== null) {
        window.clearInterval(tickRef.current);
        tickRef.current = null;
      }
      setPhase("idle");
      setProgress(0);
    }
  }, []);

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0 && event.pointerType === "mouse") return;
      pointerStartYRef.current = event.clientY;
      activePointerIdRef.current = event.pointerId;
      didDragRef.current = false;
      triggeredThisPullRef.current = false;
    },
    [],
  );

  // Track drags on window instead of setPointerCapture so normal button clicks never get swallowed.
  useEffect(() => {
    function onWindowPointerMove(event: PointerEvent) {
      if (
        pointerStartYRef.current === null ||
        activePointerIdRef.current !== event.pointerId
      ) {
        return;
      }
      const dy = event.clientY - pointerStartYRef.current;
      if (dy > 6) {
        didDragRef.current = true;
      }
      if (dy <= 0) {
        setPullY(0);
        if (holdStartRef.current !== null) endPull();
        return;
      }
      const clamped = Math.min(MAX_PULL_PX, dy * 0.72);
      setPullY(clamped);
      if (dy >= PULL_THRESHOLD_PX && !triggeredThisPullRef.current) {
        startDecryptToggle();
      } else if (dy < PULL_THRESHOLD_PX && holdStartRef.current !== null) {
        endPull();
      }
    }

    function onWindowPointerUp(event: PointerEvent) {
      if (activePointerIdRef.current !== event.pointerId) return;
      endPull();
    }

    window.addEventListener("pointermove", onWindowPointerMove);
    window.addEventListener("pointerup", onWindowPointerUp);
    window.addEventListener("pointercancel", onWindowPointerUp);
    return () => {
      window.removeEventListener("pointermove", onWindowPointerMove);
      window.removeEventListener("pointerup", onWindowPointerUp);
      window.removeEventListener("pointercancel", onWindowPointerUp);
    };
  }, [endPull, startDecryptToggle]);

  return (
    <div className="relative shrink-0">
      <style>{`
        @keyframes nexisCrtSweep {
          0% { transform: translateY(-100%); opacity: 0.9; }
          100% { transform: translateY(100%); opacity: 0; }
        }
        @keyframes nexisPullDrip {
          0% { transform: translateY(0); opacity: 0.9; }
          100% { transform: translateY(22px); opacity: 0; }
        }
      `}</style>

      {/* Subtle full-screen CRT green scanline sweep on toggling Matrix Legacy */}
      {sweepActive && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[120] overflow-hidden"
        >
          <div
            className="h-full w-full"
            style={{
              background:
                "linear-gradient(to bottom, transparent 0%, rgba(0,255,65,0.22) 48%, rgba(0,255,65,0.55) 50%, rgba(0,255,65,0.14) 52%, transparent 100%)",
              animation: "nexisCrtSweep 460ms cubic-bezier(0.22, 1, 0.36, 1) forwards",
            }}
          />
        </div>
      )}

      {/* Glowing vertical pull-cord while dragging downward */}
      {pullY > 4 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2"
          style={{ height: `${pullY + 4}px` }}
        >
          <div className="mx-auto h-full w-px bg-gradient-to-b from-transparent via-[#00FF41] to-[#00FF41] shadow-[0_0_8px_rgba(0,255,65,0.85)]" />
        </div>
      )}

      {/* Draggable pill wrapper: pull down once to toggle Matrix ON, again to toggle OFF */}
      <div
        className={`${swissSegmentedTrackClass} relative shrink-0 items-center gap-0.5 select-none touch-none ${
          phase === "toggling" || isMatrix ? "ring-1 ring-[#00FF41]/55" : ""
        }`}
        role="group"
        aria-label="Theme and appearance"
        onPointerDown={handlePointerDown}
        onClickCapture={(event) => {
          if (didDragRef.current) {
            event.preventDefault();
            event.stopPropagation();
            didDragRef.current = false;
          }
        }}
        style={{
          transform: pullY > 0 ? `translateY(${pullY}px)` : undefined,
          transition:
            pullY > 0
              ? "box-shadow 180ms ease"
              : "transform 360ms cubic-bezier(0.22, 1.4, 0.36, 1), box-shadow 180ms ease",
          boxShadow:
            phase === "toggling"
              ? "0 0 18px rgba(0, 255, 65, 0.42)"
              : isMatrix
                ? "0 0 12px rgba(0, 255, 65, 0.22)"
                : undefined,
        }}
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
              <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l1.41 1.41" />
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

        <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-hub-border" />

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

        {/* Micro falling 0/1 drips while pulling */}
        {phase === "toggling" && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-1 inset-x-2 flex justify-between font-mono text-[9px] text-[#00FF41]"
          >
            {["0", "1", "0", "1"].map((bit, i) => (
              <span
                key={i}
                style={{
                  animation: `nexisPullDrip ${0.55 + i * 0.12}s linear ${i * 0.1}s infinite`,
                }}
              >
                {bit}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Tiny terminal readout / sub-logo confirmation toast */}
      {phase !== "idle" && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute top-full right-0 z-50 mt-2.5 w-[206px] rounded-lg border border-[#00FF41]/55 bg-[#040905]/95 px-2.5 py-2 font-mono text-[11px] text-[#00FF41] shadow-2xl backdrop-blur-md"
          style={{
            transform: pullY > 0 ? `translateY(${pullY}px)` : undefined,
            boxShadow: "0 0 18px rgba(0, 255, 65, 0.3)",
          }}
        >
          {phase === "toggling" ? (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <span>{isMatrix ? "> exiting..." : "> decrypting..."}</span>
                <span className="opacity-70">{scramble}</span>
              </div>
              <div className="text-[10px] tracking-tight">
                [{makeBar(progress)}] {String(progress).padStart(3, " ")}%
              </div>
            </div>
          ) : phase === "entered" ? (
            <div className="flex items-center gap-2">
              <LegacySubLogo className="h-6 w-6" />
              <div className="leading-tight">
                <div className="text-[10px] font-bold tracking-wider">
                  LEGACY // 01
                </div>
                <div className="text-[9px] text-[#8BD9A0]">
                  Gecko-01 active · pull to exit
                </div>
              </div>
            </div>
          ) : (
            <div className="text-[10px] text-[#8BD9A0]">
              &gt; legacy mode off
            </div>
          )}
        </div>
      )}
    </div>
  );
}
