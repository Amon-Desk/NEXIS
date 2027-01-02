"use client";

import { useEffect, useRef, useState } from "react";
import {
  compactIconButtonClass,
  focusRingClass,
} from "@/components/ui/styles";
import { swissActiveGlowClass } from "@/components/ui/swissStyles";
import { getMediaFallbackUrl, getMediaUrl } from "@/lib/media";
import { formatTime } from "@/lib/time";

interface AudioPlayerProps {
  src?: string;
  /** Start of the active part in seconds; enables the "Play this part" jump. */
  partStartSec?: number;
  /** False when the current part has no audio (hides the player and pauses playback). */
  visible?: boolean;
}

/** Seconds skipped by the rewind button. */
const REWIND_SEC = 5;

const SPEED_OPTIONS = [
  { rate: 0.75, label: "0.75×" },
  { rate: 1, label: "1.00×" },
  { rate: 1.25, label: "1.25×" },
] as const;

type PlaybackRate = (typeof SPEED_OPTIONS)[number]["rate"];

/**
 * Inline mini audio player rendered inside the exam top bar. The shell mounts it
 * once, so switching parts never restarts playback or resets the position.
 */
export default function AudioPlayer({
  src,
  partStartSec,
  visible = true,
}: AudioPlayerProps) {
  const resolvedSrc = getMediaUrl(src);
  const fallbackSrc = getMediaFallbackUrl(src);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playInFlightRef = useRef(false);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [errorSrc, setErrorSrc] = useState<string | null>(null);
  const [stalledSrc, setStalledSrc] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<PlaybackRate>(1);

  // Keep the last resolved source across parts without audio so returning to
  // a shared-track listening part does not reset state.
  const targetSrc =
    failedSrc && failedSrc === resolvedSrc ? fallbackSrc : resolvedSrc;
  const [lastSrc, setLastSrc] = useState<string | undefined>(targetSrc);
  if (targetSrc && targetSrc !== lastSrc) {
    setLastSrc(targetSrc);
  }
  const activeSrc = targetSrc ?? lastSrc;
  const loadError = Boolean(activeSrc && errorSrc === activeSrc);
  const stalled = Boolean(activeSrc && stalledSrc === activeSrc);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.playbackRate = playbackRate;
  }, [playbackRate, activeSrc]);

  // Pause audio if the student navigates to a non-listening part (where the
  // player is hidden) so audio never keeps playing invisibly in the background.
  useEffect(() => {
    if (!visible) {
      audioRef.current?.pause();
    }
  }, [visible]);

  // Pause on unmount so leaving the exam never leaks background playback.
  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      audio?.pause();
    };
  }, []);

  function startPlayback() {
    const audio = audioRef.current;
    if (!audio || playInFlightRef.current) return;
    playInFlightRef.current = true;
    setErrorSrc(null);
    // Autoplay policies or rapid play/pause toggles can reject play() with AbortError.
    void audio
      .play()
      .catch(() => undefined)
      .finally(() => {
        playInFlightRef.current = false;
      });
  }

  function retryLoad() {
    const audio = audioRef.current;
    if (!audio) return;
    setErrorSrc(null);
    setStalledSrc(null);
    audio.load();
    startPlayback();
  }

  function cycleSpeed() {
    const idx = SPEED_OPTIONS.findIndex((opt) => opt.rate === playbackRate);
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    if (next) setPlaybackRate(next.rate);
  }

  function togglePlayback() {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) startPlayback();
    else audio.pause();
  }

  function seekTo(sec: number) {
    const audio = audioRef.current;
    if (!audio) return;
    try {
      audio.currentTime = sec;
    } catch {
      // Some browsers reject seeking before the audio is ready.
    }
    setCurrentSec(Math.floor(sec));
  }

  function rewind() {
    const audio = audioRef.current;
    if (!audio) return;
    seekTo(Math.max(0, audio.currentTime - REWIND_SEC));
  }

  function playPart() {
    if (partStartSec === undefined) return;
    seekTo(partStartSec);
    startPlayback();
  }

  if (!activeSrc) return null;

  const maxSec = Math.max(1, Math.floor(durationSec));

  return (
    <div className="flex min-w-0 flex-1 items-center gap-1 sm:gap-2">
      <audio
        ref={audioRef}
        src={activeSrc}
        preload="auto"
        onLoadStart={() => {
          setPlaying(false);
          setCurrentSec(0);
          setDurationSec(0);
          setErrorSrc(null);
          setStalledSrc(null);
        }}
        onError={() => {
          if (
            resolvedSrc &&
            fallbackSrc &&
            fallbackSrc !== resolvedSrc &&
            resolvedSrc !== failedSrc
          ) {
            setFailedSrc(resolvedSrc);
            return;
          }
          setPlaying(false);
          setStalledSrc(null);
          setErrorSrc(activeSrc ?? null);
        }}
        onWaiting={() => setStalledSrc(activeSrc ?? null)}
        onStalled={() => setStalledSrc(activeSrc ?? null)}
        onCanPlay={() => {
          setStalledSrc(null);
          setErrorSrc(null);
        }}
        onDurationChange={(event) => {
          event.currentTarget.playbackRate = playbackRate;
          setDurationSec(event.currentTarget.duration || 0);
        }}
        onLoadedMetadata={(event) => {
          event.currentTarget.playbackRate = playbackRate;
        }}
        onTimeUpdate={(event) =>
          setCurrentSec(Math.floor(event.currentTarget.currentTime))
        }
        onPlay={(event) => {
          event.currentTarget.playbackRate = playbackRate;
          setPlaying(true);
          setStalledSrc(null);
        }}
        onPause={() => setPlaying(false)}
      />

      {loadError ? (
        <button
          type="button"
          onClick={retryLoad}
          aria-label="Retry loading audio"
          className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-rose-500/60 bg-rose-500/10 px-3 font-mono text-[11px] font-medium text-rose-300 transition hover:border-rose-400 ${focusRingClass}`}
        >
          Lỗi âm thanh · Thử lại
        </button>
      ) : (
        <button
          type="button"
          onClick={togglePlayback}
          aria-label={playing ? "Pause listening audio" : "Play listening audio"}
          title={stalled ? "Đang tải âm thanh..." : playing ? "Tạm dừng" : "Phát"}
          className={`${compactIconButtonClass} h-9 w-9 rounded-lg ${
            playing
              ? "border-hub-accent/60 bg-hub-accent/15 text-hub-accent"
              : ""
          } ${stalled ? "animate-pulse border-amber-400/60 text-amber-300" : ""}`}
        >
          {playing ? <PauseIcon /> : <PlayIcon />}
        </button>
      )}

      <button
        type="button"
        onClick={rewind}
        aria-label="Rewind 5 seconds"
        title="Tua lại 5 giây"
        className={`${compactIconButtonClass} h-9 w-9 rounded-lg font-mono text-[11px]`}
      >
        -5s
      </button>

      <input
        type="range"
        min={0}
        max={maxSec}
        step={1}
        value={Math.min(currentSec, maxSec)}
        onChange={(event) => seekTo(Number(event.target.value))}
        aria-label="Seek audio"
        className={`h-1.5 min-w-4 flex-1 cursor-pointer accent-hub-accent ${focusRingClass}`}
      />

      {/* The clock only fits once the top bar reaches its widest layout. */}
      <span className="hidden shrink-0 font-mono text-[11px] tabular-nums text-hub-muted lg:inline">
        {formatTime(currentSec)} / {formatTime(durationSec)}
      </span>

      {/* Narrow mobile: single cycle button to preserve seek-bar width on 360px screens. */}
      <button
        type="button"
        onClick={cycleSpeed}
        aria-label={`Playback speed ${playbackRate}x. Tap to change`}
        title="Đổi tốc độ phát"
        className={`inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-hub-border bg-hub-surface px-2 font-mono text-[11px] font-semibold tabular-nums text-hub-text transition-colors hover:border-hub-accent hover:text-hub-accent sm:hidden ${focusRingClass}`}
      >
        {playbackRate}×
      </button>

      <div
        role="group"
        aria-label="Audio playback speed"
        className="hidden shrink-0 items-center gap-0.5 rounded-lg border border-hub-border/80 bg-hub-surface/90 p-0.5 sm:flex"
      >
        {SPEED_OPTIONS.map((option) => {
          const active = playbackRate === option.rate;
          return (
            <button
              key={option.rate}
              type="button"
              aria-pressed={active}
              onClick={() => setPlaybackRate(option.rate)}
              title={`Tốc độ ${option.label}`}
              className={`inline-flex h-7 items-center justify-center rounded-md px-2 font-mono text-[11px] font-medium tabular-nums transition-all duration-150 ${focusRingClass} ${
                active
                  ? `bg-hub-accent font-semibold text-hub-accent-fg shadow-xs ${swissActiveGlowClass}`
                  : "text-hub-muted hover:bg-hub-surface-hover hover:text-hub-text"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {partStartSec !== undefined && (
        <button
          type="button"
          onClick={playPart}
          aria-label="Play this part"
          title="Nghe từ đầu phần này"
          className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-hub-accent/40 bg-hub-accent/10 px-2.5 font-sans text-xs font-semibold whitespace-nowrap text-hub-accent transition-colors duration-150 hover:border-hub-accent hover:bg-hub-accent/20 active:translate-y-px ${focusRingClass}`}
        >
          <SkipBackIcon />
          <span className="hidden xl:inline">Nghe phần này</span>
        </button>
      )}
    </div>
  );
}

/** Play triangle icon. */
function PlayIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 12 12" className="h-3 w-3 fill-current">
      <path d="M3 1.5 10.5 6 3 10.5z" />
    </svg>
  );
}

/** Pause bars icon. */
function PauseIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 12 12" className="h-3 w-3 fill-current">
      <path d="M2.5 1.5h2.5v9H2.5zM7 1.5h2.5v9H7z" />
    </svg>
  );
}

/** Skip-to-start icon for the "Play this part" jump. */
function SkipBackIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 12 12" className="h-3 w-3 fill-current">
      <path d="M2 2h1.5v8H2zM10.5 2 4.5 6l6 4z" />
    </svg>
  );
}