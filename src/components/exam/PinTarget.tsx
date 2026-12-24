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

function pinClass(
  isExample: boolean,
  occupied: boolean,
  hovered: boolean,
  awaitingLabel: boolean,
): string {
  if (isExample) return "border-amber-400 bg-amber-400/90 text-amber-950";
  if (occupied) return "border-emerald-400 bg-emerald-500 text-white";
  if (hovered) return "border-sky-300 bg-sky-500/30 text-sky-50";
  if (awaitingLabel) {
    return "border-emerald-400 border-dashed bg-emerald-500/15 text-emerald-200";
  }
  return "border-zinc-300 bg-zinc-950/75 text-zinc-100 hover:border-emerald-400";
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
    ? `Ví dụ: ${exampleText} tại vị trí ${letter}`
    : occupiedText
      ? `Vị trí ${letter}: ${occupiedText}. Nhấn để bỏ tên`
      : `Vị trí ${letter}`;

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
      className={`absolute flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-xs font-bold shadow transition select-none ${pinClass(
        isExample,
        Boolean(occupiedText),
        hovered,
        awaitingLabel,
      )} ${hovered ? "scale-110" : ""} ${focusRingClass}`}
      style={{ left: `${target.x}%`, top: `${target.y}%` }}
    >
      {letter}
      {occupiedText && (
        <span
          className={`absolute top-full left-1/2 mt-1 max-w-36 -translate-x-1/2 truncate rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap shadow ${
            isExample
              ? "border-amber-400/70 bg-amber-950/90 text-amber-200"
              : "border-emerald-400/70 bg-emerald-950/90 text-emerald-200"
          }`}
        >
          {occupiedText}
          {isExample ? " · Ví dụ" : ""}
        </span>
      )}
    </button>
  );
}
