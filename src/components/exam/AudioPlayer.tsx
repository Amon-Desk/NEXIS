"use client";

import { useRef, useState } from "react";
import {
  compactIconButtonClass,
  focusRingClass,
} from "@/components/ui/styles";
import { getMediaFallbackUrl, getMediaUrl } from "@/lib/media";
import { formatTime } from "@/lib/time";

interface AudioPlayerProps {
  src?: string;
  /** Start of the active part in seconds; enables the "Play this part" jump. */
  partStartSec?: number;
}

/** Seconds skipped by the rewind button. */
const REWIND_SEC = 5;

/**
 * Inline mini audio player rendered inside the exam top bar. The shell mounts it
 * once, so switching parts never restarts playback or resets the position.
 */
export default function AudioPlayer({ src, partStartSec }: AudioPlayerProps) {
  const resolvedSrc = getMediaUrl(src);
  const fallbackSrc = getMediaFallbackUrl(src);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  // A part without audio must not clear the source of the running element, so
  // the last resolved source is kept until another part provides one.
  const [activeSrc, setActiveSrc] = useState<string | undefined>(resolvedSrc);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);

  // A key the bucket does not carry yet retries the bundled `public/` copy
  // once, so one half-uploaded bucket cannot silence a whole listening test.
  const targetSrc =
    failedSrc && failedSrc === resolvedSrc ? fallbackSrc : resolvedSrc;
  if (targetSrc && targetSrc !== activeSrc) setActiveSrc(targetSrc);

  function startPlayback() {
    const audio = audioRef.current;
    if (!audio) return;
    // Autoplay policies reject play() before the first user gesture.
    void audio.play().catch(() => undefined);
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
        }}
        onError={() => {
          if (resolvedSrc && resolvedSrc !== failedSrc) {
            setFailedSrc(resolvedSrc);
          }
        }}
        onDurationChange={(event) =>
          setDurationSec(event.currentTarget.duration || 0)
        }
        onTimeUpdate={(event) =>
          setCurrentSec(Math.floor(event.currentTarget.currentTime))
        }
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />

      <button
        type="button"
        onClick={togglePlayback}
        aria-label={playing ? "Pause listening audio" : "Play listening audio"}
        title={playing ? "Pause" : "Play"}
        className={compactIconButtonClass}
      >
        {playing ? <PauseIcon /> : <PlayIcon />}
      </button>

      <button
        type="button"
        onClick={rewind}
        aria-label="Rewind 5 seconds"
        title="Rewind 5 seconds"
        className={`${compactIconButtonClass} text-[10px]`}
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
        className={`h-1 min-w-4 flex-1 cursor-pointer accent-hub-accent ${focusRingClass}`}
      />

      {/* The clock only fits once the top bar reaches its widest layout. */}
      <span className="hidden shrink-0 font-mono text-[11px] tabular-nums text-hub-muted lg:inline">
        {formatTime(currentSec)} / {formatTime(durationSec)}
      </span>

      {partStartSec !== undefined && (
        <button
          type="button"
          onClick={playPart}
          aria-label="Play this part"
          title="Play this part"
          className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-none border border-hub-accent/40 bg-hub-accent/10 px-1.5 font-mono text-[11px] font-medium whitespace-nowrap text-hub-accent transition-colors duration-150 hover:border-hub-accent hover:bg-hub-accent/20 active:translate-y-px sm:px-2 ${focusRingClass}`}
        >
          <SkipBackIcon />
          <span className="hidden lg:inline">Play this part</span>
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