"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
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
  secret?: boolean;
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
    id: "matrix",
    mode: "dark",
    label: "Matrix Legacy",
    emoji: "🦎",
    swatch: "linear-gradient(135deg, #00FF41 0%, #059669 100%)",
    secret: true,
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

const HOLD_DURATION_MS = 3000;
const PULL_THRESHOLD_PX = 20;
const MAX_PULL_PX = 42;
const HEX_POOL = "0123456789ABCDEF#%&";
const TITLE_TARGET = "LEGACY // 01";

const unlockListeners = new Set<() => void>();
let cachedUnlockedRaw: string | null | undefined = undefined;
let cachedUnlocked = false;

function subscribeUnlock(listener: () => void): () => void {
  unlockListeners.add(listener);
  function onStorage(event: StorageEvent) {
    if (event.key === HUB_MATRIX_UNLOCKED_KEY) {
      cachedUnlockedRaw = undefined;
      listener();
    }
  }
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    unlockListeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function getUnlockSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(HUB_MATRIX_UNLOCKED_KEY);
  } catch {
    return false;
  }
  if (raw === cachedUnlockedRaw) return cachedUnlocked;
  cachedUnlockedRaw = raw;
  cachedUnlocked = raw === "1";
  return cachedUnlocked;
}

function getUnlockServerSnapshot(): boolean {
  return false;
}

function persistMatrixUnlock(): void {
  cachedUnlockedRaw = "1";
  cachedUnlocked = true;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(HUB_MATRIX_UNLOCKED_KEY, "1");
    } catch {
      // Ignore blocked storage.
    }
  }
  for (const listener of unlockListeners) listener();
}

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

/** Tiny zero-asset Web Audio terminal sound helper (ticks + unlock chime). */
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
function LegacySubLogo({ className = "h-7 w-7" }: { className?: string }) {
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

type EasterEggPhase = "idle" | "decrypting" | "denied" | "granted";

/**
 * Clean theme switcher with the hidden Matrix Legacy Easter egg:
 * - Hover the switcher, then pull/drag downward and hold for 3 seconds
 * - Shows a glowing pull cord, falling `0`/`1` drips, Web Audio ticks, and
 *   live `> decrypting... [████░░░░░░]` terminal progress readout
 * - At 100%, plays an unlock chime, flashes `ACCESS GRANTED`, scrambles in the
 *   `LEGACY // 01` sub-logo, and offers the Red Pill (Matrix) / Blue Pill (cancel)
 */
export default function ThemeSwitch() {
  const { theme, setTheme, colorMode, toggleColorMode } = useHubTheme();
  const matrixUnlocked = useSyncExternalStore(
    subscribeUnlock,
    getUnlockSnapshot,
    getUnlockServerSnapshot,
  );
  const isLight = colorMode === "light";
  const showMatrixPill = matrixUnlocked || theme === "matrix";
  const visibleThemes = THEME_OPTIONS.filter(
    (opt) => opt.mode === colorMode && (!opt.secret || showMatrixPill),
  );

  const [hovered, setHovered] = useState(false);
  const [pullY, setPullY] = useState(0);
  const [phase, setPhase] = useState<EasterEggPhase>("idle");
  const [progress, setProgress] = useState(0);
  const [scramble, setScramble] = useState("01A9F");
  const [decodedTitle, setDecodedTitle] = useState(TITLE_TARGET);
  const [sweepActive, setSweepActive] = useState(false);

  const pointerStartYRef = useRef<number | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const didDragRef = useRef(false);
  const holdStartRef = useRef<number | null>(null);
  const lastStepTickRef = useRef(-1);
  const tickRef = useRef<number | null>(null);
  const decodeRef = useRef<number | null>(null);
  const resetTimerRef = useRef<number | null>(null);
  const sweepTimerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const clearTimers = useCallback(() => {
    if (tickRef.current !== null) {
      window.clearInterval(tickRef.current);
      tickRef.current = null;
    }
    if (decodeRef.current !== null) {
      window.clearInterval(decodeRef.current);
      decodeRef.current = null;
    }
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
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

  const runTitleDecode = useCallback(() => {
    if (decodeRef.current !== null) {
      window.clearInterval(decodeRef.current);
    }
    let frame = 0;
    const totalFrames = 14;
    decodeRef.current = window.setInterval(() => {
      frame += 1;
      const revealedCount = Math.floor((frame / totalFrames) * TITLE_TARGET.length);
      let next = "";
      for (let i = 0; i < TITLE_TARGET.length; i += 1) {
        const ch = TITLE_TARGET[i];
        if (ch === " " || i < revealedCount) {
          next += ch;
        } else {
          next += HEX_POOL[Math.floor(Math.random() * HEX_POOL.length)];
        }
      }
      setDecodedTitle(next);
      if (frame >= totalFrames) {
        if (decodeRef.current !== null) {
          window.clearInterval(decodeRef.current);
          decodeRef.current = null;
        }
        setDecodedTitle(TITLE_TARGET);
      }
    }, 36);
  }, []);

  const startDecryptHold = useCallback(() => {
    if (holdStartRef.current !== null) return;
    clearTimers();
    holdStartRef.current = performance.now();
    lastStepTickRef.current = -1;
    setPhase("decrypting");
    setProgress(0);
    setScramble(makeScramble(5));

    tickRef.current = window.setInterval(() => {
      if (holdStartRef.current === null) return;
      const elapsed = performance.now() - holdStartRef.current;
      const pct = Math.min(100, Math.round((elapsed / HOLD_DURATION_MS) * 100));
      setProgress(pct);
      setScramble(makeScramble(5));

      const bucket = Math.floor(pct / 10);
      if (bucket > lastStepTickRef.current && pct < 100) {
        lastStepTickRef.current = bucket;
        playTerminalBeep(audioCtxRef, 420 + bucket * 38, 42, 0.025, "square");
      }

      if (pct >= 100) {
        if (tickRef.current !== null) {
          window.clearInterval(tickRef.current);
          tickRef.current = null;
        }
        holdStartRef.current = null;
        setPhase("granted");
        playTerminalBeep(audioCtxRef, 520, 80, 0.04, "sine");
        window.setTimeout(() => {
          playTerminalBeep(audioCtxRef, 780, 140, 0.045, "sine");
        }, 75);
        runTitleDecode();
      }
    }, 50);
  }, [clearTimers, runTitleDecode]);

  const endPull = useCallback(() => {
    const wasDecrypting = holdStartRef.current !== null;
    pointerStartYRef.current = null;
    activePointerIdRef.current = null;
    setPullY(0);

    if (wasDecrypting) {
      holdStartRef.current = null;
      if (tickRef.current !== null) {
        window.clearInterval(tickRef.current);
        tickRef.current = null;
      }
      playTerminalBeep(audioCtxRef, 175, 110, 0.035, "sawtooth");
      setPhase("denied");
      setProgress(0);
      resetTimerRef.current = window.setTimeout(() => {
        setPhase("idle");
      }, 900);
    }
  }, []);

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0 && event.pointerType === "mouse") return;
      pointerStartYRef.current = event.clientY;
      activePointerIdRef.current = event.pointerId;
      didDragRef.current = false;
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
      if (dy >= PULL_THRESHOLD_PX && phase !== "granted") {
        startDecryptHold();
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
  }, [endPull, phase, startDecryptHold]);

  const handleRedPill = useCallback(() => {
    persistMatrixUnlock();
    setTheme("matrix");
    setSweepActive(true);
    setPhase("idle");
    playTerminalBeep(audioCtxRef, 660, 120, 0.04, "sine");
    if (sweepTimerRef.current !== null) {
      window.clearTimeout(sweepTimerRef.current);
    }
    sweepTimerRef.current = window.setTimeout(() => {
      setSweepActive(false);
    }, 520);
  }, [setTheme]);

  const handleBluePill = useCallback(() => {
    playTerminalBeep(audioCtxRef, 300, 90, 0.028, "triangle");
    setPhase("idle");
  }, []);

  const showHint = hovered && phase === "idle" && !showMatrixPill;

  return (
    <div
      className="relative shrink-0"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => {
        setHovered(false);
        if (phase === "denied") setPhase("idle");
      }}
    >
      {/* Keyframes for pull drips + full-screen CRT sweep */}
      <style>{`
        @keyframes nexisCrtSweep {
          0% { transform: translateY(-100%); opacity: 0.9; }
          100% { transform: translateY(100%); opacity: 0; }
        }
        @keyframes nexisPullDrip {
          0% { transform: translateY(0); opacity: 0.9; }
          100% { transform: translateY(24px); opacity: 0; }
        }
      `}</style>

      {/* Subtle full-screen CRT green scanline sweep on entering Matrix Legacy */}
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
              animation: "nexisCrtSweep 480ms cubic-bezier(0.22, 1, 0.36, 1) forwards",
            }}
          />
        </div>
      )}

      {/* Glowing vertical pull-cord & falling code drips while dragging down */}
      {pullY > 4 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2"
          style={{ height: `${pullY + 4}px` }}
        >
          <div className="mx-auto h-full w-px bg-gradient-to-b from-transparent via-[#00FF41] to-[#00FF41] shadow-[0_0_8px_rgba(0,255,65,0.85)]" />
        </div>
      )}

      {/* Draggable pill wrapper (pulls downward softly during Easter egg hold) */}
      <div
        className={`${swissSegmentedTrackClass} relative shrink-0 items-center gap-0.5 select-none touch-none ${
          phase === "decrypting" ? "ring-1 ring-[#00FF41]/70" : ""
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
            phase === "decrypting"
              ? "0 0 18px rgba(0, 255, 65, 0.38)"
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

        {/* Micro falling 0/1 drips leaking off the bottom while pulling */}
        {phase === "decrypting" && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-1 inset-x-2 flex justify-between font-mono text-[9px] text-[#00FF41]"
          >
            {["0", "1", "0", "1"].map((bit, i) => (
              <span
                key={i}
                style={{
                  animation: `nexisPullDrip ${0.65 + i * 0.14}s linear ${i * 0.12}s infinite`,
                }}
              >
                {bit}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Subtle hover micro-cue inviting the user to pull down */}
      {showHint && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-full right-0 z-50 mt-1.5 flex items-center gap-1 rounded-md border border-[#00FF41]/30 bg-[#040905]/95 px-2 py-0.5 font-mono text-[10px] whitespace-nowrap text-[#00FF41] shadow-lg"
        >
          <span className="inline-block animate-bounce">↓</span>
          <span>hold 3s</span>
        </div>
      )}

      {/* Terminal decrypting readout / denied flash */}
      {(phase === "decrypting" || phase === "denied") && (
        <div
          role="status"
          aria-live="polite"
          className={`pointer-events-none absolute top-full right-0 z-50 mt-3 w-[216px] rounded-lg border bg-[#040905]/95 px-2.5 py-2 font-mono text-[11px] shadow-2xl backdrop-blur-md ${
            phase === "denied"
              ? "border-red-500/60 text-red-400"
              : "border-[#00FF41]/55 text-[#00FF41]"
          }`}
          style={{
            transform: pullY > 0 ? `translateY(${pullY}px)` : undefined,
            boxShadow:
              phase === "denied"
                ? "0 0 16px rgba(239, 68, 68, 0.35)"
                : "0 0 18px rgba(0, 255, 65, 0.28)",
          }}
        >
          {phase === "decrypting" ? (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span>&gt; decrypting...</span>
                <span className="opacity-70">{scramble}</span>
              </div>
              <div className="text-[10px] tracking-tight">
                [{makeBar(progress)}] {String(progress).padStart(3, " ")}%
              </div>
            </div>
          ) : (
            <div>&gt; ACCESS DENIED</div>
          )}
        </div>
      )}

      {/* Revealed Matrix Legacy sub-logo + Red/Blue Pill choice after 3s decrypt */}
      {phase === "granted" && (
        <div
          className="absolute top-full right-0 z-50 mt-2 w-[236px] rounded-xl border border-[#00FF41]/70 bg-[#040905]/95 p-2.5 shadow-2xl backdrop-blur-md"
          style={{
            boxShadow:
              "0 0 24px rgba(0, 255, 65, 0.35), inset 0 0 12px rgba(0, 255, 65, 0.08)",
          }}
        >
          <div className="mb-2 flex items-center justify-between gap-3 font-mono text-[10px] text-[#00FF41]">
            <span>&gt; ACCESS GRANTED</span>
            <button
              type="button"
              onClick={handleBluePill}
              aria-label="Close"
              className="rounded px-1 text-[#76A884] hover:text-[#00FF41]"
            >
              ×
            </button>
          </div>

          <div className="mb-2.5 flex items-center gap-2.5 rounded-lg border border-[#00FF41]/35 bg-[#08140C] px-2.5 py-2">
            <LegacySubLogo className="h-8 w-8" />
            <div className="leading-tight">
              <div className="font-mono text-[11px] font-bold tracking-wider text-[#00FF41]">
                {decodedTitle}
              </div>
              <div className="font-mono text-[10px] text-[#8BD9A0]">
                The Matrix · Gecko-01
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px] font-semibold">
            <button
              type="button"
              onClick={handleRedPill}
              className="flex items-center justify-center gap-1 rounded-full border border-red-400/70 bg-gradient-to-r from-red-600 to-rose-500 px-2.5 py-1.5 text-white shadow-[0_0_12px_rgba(239,68,68,0.45)] transition-transform duration-150 hover:scale-[1.03] focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
            >
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-white/90" />
              <span>RED PILL</span>
            </button>
            <button
              type="button"
              onClick={handleBluePill}
              className="flex items-center justify-center gap-1 rounded-full border border-sky-400/60 bg-gradient-to-r from-sky-600 to-blue-600 px-2.5 py-1.5 text-white shadow-[0_0_10px_rgba(56,189,248,0.3)] transition-transform duration-150 hover:scale-[1.03] focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-white/80" />
              <span>BLUE PILL</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
