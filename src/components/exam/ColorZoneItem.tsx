"use client";

import type { CSSProperties, DragEvent, KeyboardEvent } from "react";
import { focusRingClass } from "@/components/ui/styles";
import type { ImageColorZone } from "@/types/exam";

interface ColorZoneItemProps {
  zone: ImageColorZone;
  index: number;
  label: string;
  colorHex: string | null;
  text: string;
  hovered: boolean;
  onActivate: (zone: ImageColorZone) => void;
  onOpenEditor: (zone: ImageColorZone) => void;
  onDragOverZone: (zone: ImageColorZone) => void;
  onDragLeaveZone: (zone: ImageColorZone) => void;
  onDropZone: (event: DragEvent<HTMLDivElement>, zone: ImageColorZone) => void;
}

function zoneStyle(hex: string | null, hovered: boolean): CSSProperties {
  if (hex) {
    // A dark halo keeps the coloured outline crisp over bright photos.
    return {
      backgroundColor: `${hex}33`,
      borderColor: hex,
      borderStyle: "solid",
      boxShadow: "0 0 0 1px rgba(0,0,0,0.35)",
    };
  }
  // Uncoloured zones keep the photo visible, so the outline is white with a
  // dark halo to stay readable on light and dark artwork alike.
  return {
    backgroundColor: hovered ? "rgba(16,185,129,0.18)" : "rgba(255,255,255,0.06)",
    borderColor: hovered ? "#34d399" : "rgba(255,255,255,0.95)",
    borderStyle: "dashed",
    boxShadow: "0 0 0 1px rgba(0,0,0,0.45), 0 1px 2px rgba(0,0,0,0.35)",
  };
}

/** One clickable colour/text zone positioned over the picture. */
export default function ColorZoneItem({
  zone,
  index,
  label,
  colorHex,
  text,
  hovered,
  onActivate,
  onOpenEditor,
  onDragOverZone,
  onDragLeaveZone,
  onDropZone,
}: ColorZoneItemProps) {
  const isExample = Boolean(zone.isExample);
  const canDrop = !isExample && zone.kind !== "text";
  const showTextButton = !isExample && zone.kind !== "color";
  const colorEntry = colorHex !== null;

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (isExample) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onActivate(zone);
    }
  }

  return (
    <div
      role={isExample ? undefined : "button"}
      tabIndex={isExample ? -1 : 0}
      aria-disabled={isExample}
      aria-label={isExample ? `Example: ${label}` : `${label}. Tap to choose`}
      onClick={() => onActivate(zone)}
      onKeyDown={handleKeyDown}
      onDragOver={(event) => {
        if (!canDrop) return;
        event.preventDefault();
        onDragOverZone(zone);
      }}
      onDragLeave={() => onDragLeaveZone(zone)}
      onDrop={(event) => onDropZone(event, zone)}
      className={`absolute flex flex-col items-center justify-center overflow-hidden rounded-md border-2 text-center shadow-sm transition ${focusRingClass} ${
        isExample ? "cursor-default" : "cursor-pointer"
      } ${hovered ? "ring-2 ring-emerald-400" : ""}`}
      style={{
        left: `${zone.x}%`,
        top: `${zone.y}%`,
        width: `${zone.w}%`,
        height: `${zone.h}%`,
        ...zoneStyle(colorHex, hovered),
      }}
    >
      <span className="pointer-events-none flex flex-wrap items-center justify-center gap-1 px-1">
        <span className="rounded bg-white/85 px-1 text-[11px] leading-none font-bold text-zinc-800">
          {index + 1}.
        </span>
        {colorHex && (
          <span
            aria-hidden
            className="h-3 w-3 rounded-full border border-black/30"
            style={{ backgroundColor: colorHex }}
          />
        )}
        {text && (
          <span className="max-w-full truncate rounded bg-zinc-950/90 px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-zinc-100">
            {text}
          </span>
        )}
        {!colorEntry && !text && (
          <span className="rounded bg-white/85 px-1 text-[11px] leading-tight font-medium text-zinc-800">
            {label}
          </span>
        )}
        {isExample && (
          <span className="rounded bg-amber-300 px-1 text-[10px] font-bold text-amber-950">
            Example
          </span>
        )}
      </span>

      {showTextButton && (
        <button
          type="button"
          aria-label={`Type text for ${label}`}
          onClick={(event) => {
            event.stopPropagation();
            onOpenEditor(zone);
          }}
          className={`absolute top-0.5 right-0.5 flex h-6 w-6 items-center justify-center rounded bg-zinc-950/85 text-[11px] font-bold text-zinc-100 shadow ${focusRingClass}`}
        >
          Aa
        </button>
      )}
    </div>
  );
}
