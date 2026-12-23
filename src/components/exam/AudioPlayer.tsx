"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cardClass } from "@/components/ui/styles";
import { getMediaUrl } from "@/lib/media";

interface AudioPlayerProps {
  src?: string;
  seekToSec?: number;
  seekTrigger?: number;
  /** Extra actions rendered inside the audio card, e.g. the rewind button. */
  children?: ReactNode;
}

/**
 * The single audio element of the exam room. Mounted once at shell level so
 * switching between parts never restarts playback.
 */
export default function AudioPlayer({
  src,
  seekToSec,
  seekTrigger,
  children,
}: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const resolvedSrc = getMediaUrl(src);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !resolvedSrc) return;
    if (seekTrigger === undefined || seekToSec === undefined) return;

    const applySeek = () => {
      try {
        audio.currentTime = seekToSec;
      } catch {
        // Some browsers reject seeking before the audio is ready.
      }
    };

    // readyState >= 1 means metadata is available, so seeking is safe now.
    if (audio.readyState >= 1) {
      applySeek();
      return;
    }

    audio.addEventListener("loadedmetadata", applySeek, { once: true });
    return () => audio.removeEventListener("loadedmetadata", applySeek);
  }, [resolvedSrc, seekToSec, seekTrigger]);

  if (!resolvedSrc) return null;

  return (
    <section
      aria-label="Bài nghe"
      className={`${cardClass} space-y-3 p-3 sm:p-4`}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
        <p className="flex shrink-0 items-center gap-2 text-sm font-medium text-zinc-300">
          <span
            aria-hidden="true"
            className="h-2 w-2 rounded-full bg-emerald-400"
          />
          Bài nghe
        </p>
        <audio
          ref={audioRef}
          src={resolvedSrc}
          controls
          preload="auto"
          className="h-11 w-full"
        />
      </div>
      {children}
    </section>
  );
}
