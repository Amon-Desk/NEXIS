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
  return {
    backgroundColor: hex
      ? `${hex}33`
      : hovered
        ? "rgba(16,185,129,0.14)"
        : "rgba(24,24,27,0.08)",
    borderColor: hex ?? (hovered ? "#34d399" : "rgba(161,161,170,0.85)"),
    borderStyle: hex ? "solid" : "dashed",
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
      aria-label={isExample ? `Ví dụ: ${label}` : `${label}. Chạm để chọn`}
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
        <span className="text-[11px] leading-none font-bold text-zinc-800">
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
          <span className="text-[11px] leading-tight font-medium text-zinc-800">
            {label}
          </span>
        )}
        {isExample && (
          <span className="rounded bg-amber-300 px-1 text-[10px] font-bold text-amber-950">
            Ví dụ
          </span>
        )}
      </span>

      {showTextButton && (
        <button
          type="button"
          aria-label={`Gõ chữ cho ${label}`}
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
