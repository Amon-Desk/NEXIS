"use client";

import type { DragEvent } from "react";
import { focusRingClass } from "@/components/ui/styles";
import { targetLetter } from "@/lib/imageScoring";
import type { ImagePinTarget } from "@/types/exam";

interface PinTargetProps {
  target: ImagePinTarget;
  index: number;
  /** Fixed label of an example pin, when the pin is an example. */
  exampleText: string | undefined;
  /** Label currently shown on the pin (example or student placement). */
  occupiedText: string | undefined;
  hovered: boolean;
  awaitingLabel: boolean;
  onActivate: () => void;
  onDragOver: () => void;
  onDragLeave: () => void;
  onDrop: (event: DragEvent<HTMLButtonElement>) => void;
}

/**
 * HUD visibility over busy photos: opaque pins by default, a bright emerald
 * ring while a name is waiting to be placed, solid jade once assigned.
 */
function pinClass(
  isExample: boolean,
  occupied: boolean,
  hovered: boolean,
  awaitingLabel: boolean,
): string {
  if (isExample) return "border-amber-300 bg-amber-400 text-amber-950";
  if (occupied) return "border-emerald-200 bg-emerald-500 text-white";
  if (hovered) {
    return "border-sky-200 bg-sky-500 text-white ring-4 ring-sky-400/40";
  }
  if (awaitingLabel) {
    return "border-emerald-100 bg-emerald-500 text-emerald-950 ring-4 ring-emerald-400/50";
  }
  return "border-zinc-500 bg-zinc-900 text-zinc-100 hover:border-emerald-300";
}

/** One numbered pin positioned over the picture. */
export default function PinTarget({
  target,
  index,
  exampleText,
  occupiedText,
  hovered,
  awaitingLabel,
  onActivate,
  onDragOver,
  onDragLeave,
  onDrop,
}: PinTargetProps) {
  const isExample = exampleText !== undefined;
  const letter = targetLetter(index);
  const label = isExample
    ? `Example: ${exampleText} at position ${letter}`
    : occupiedText
      ? `Position ${letter}: ${occupiedText}. Press to remove the name`
      : `Position ${letter}`;
  // Awaiting pins pulse and grow so the student sees where a name can go.
  const raised = hovered || awaitingLabel;

  return (
    <button
      type="button"
      disabled={isExample}
      aria-label={label}
      onClick={onActivate}
      onDragOver={(event) => {
        if (isExample) return;
        event.preventDefault();
        onDragOver();
      }}
      onDragLeave={onDragLeave}
      onDrop={(event) => {
        if (isExample) return;
        onDrop(event);
      }}
      className={`absolute flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-xs font-bold shadow-md transition select-none ${
        raised ? "z-10 scale-110" : "z-0"
      } ${awaitingLabel ? "animate-pulse" : ""} ${pinClass(
        isExample,
        Boolean(occupiedText),
        hovered,
        awaitingLabel,
      )} ${focusRingClass}`}
      style={{ left: `${target.x}%`, top: `${target.y}%` }}
    >
      {letter}
      {occupiedText && (
        <span
          className={`absolute top-full left-1/2 mt-1 max-w-36 -translate-x-1/2 truncate rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap shadow ${
            isExample
              ? "border-amber-300 bg-amber-950 text-amber-100"
              : "border-emerald-300 bg-emerald-950 text-emerald-100"
          }`}
        >
          {occupiedText}
          {isExample ? " · Example" : ""}
        </span>
      )}
    </button>
  );
}
