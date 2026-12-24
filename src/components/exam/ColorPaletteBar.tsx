"use client";

import { focusRingClass } from "@/components/ui/styles";
import type { ColorPaletteEntry } from "@/types/exam";

interface ColorPaletteBarProps {
  palette: ColorPaletteEntry[];
  selectedId: string | null;
  /** Called with the new selection; `null` clears it. */
  onSelect: (id: string | null) => void;
  onDragStartColor: (id: string) => void;
  onDragEndColor: () => void;
  /**
   * Desktop sidebar: one swatch per row beside the picture. Below `lg` the
   * swatches stay a wrapping bar above the picture.
   */
  stacked?: boolean;
}

/** Draggable colour swatches; tap to select a colour, tap again to clear. */
export default function ColorPaletteBar({
  palette,
  selectedId,
  onSelect,
  onDragStartColor,
  onDragEndColor,
  stacked = false,
}: ColorPaletteBarProps) {
  const listClass = stacked
    ? "flex flex-wrap gap-2 lg:flex-col lg:flex-nowrap"
    : "flex flex-wrap gap-2";
  const buttonWidthClass = stacked ? "lg:w-full" : "";

  return (
    <ul aria-label="Colour palette" className={listClass}>
      {palette.map((entry) => {
        const selected = selectedId === entry.id;
        return (
          <li key={entry.id}>
            <button
              type="button"
              draggable
              aria-pressed={selected}
              onClick={() => onSelect(selected ? null : entry.id)}
              onDragStart={(event) => {
                event.dataTransfer.setData("text/plain", entry.id);
                event.dataTransfer.effectAllowed = "move";
                onDragStartColor(entry.id);
              }}
              onDragEnd={onDragEndColor}
              className={`inline-flex min-h-[44px] cursor-grab items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium transition select-none active:translate-y-px ${buttonWidthClass} ${focusRingClass} ${
                selected
                  ? "border-emerald-300 bg-emerald-600/40 text-white shadow-[0_0_0_2px_rgba(16,185,129,0.35)]"
                  : "border-zinc-700 bg-zinc-950/60 text-zinc-100 hover:border-zinc-500 hover:bg-zinc-800/70"
              }`}
            >
              <span
                aria-hidden
                className="h-4 w-4 rounded-full border border-black/30"
                style={{ backgroundColor: entry.hex }}
              />
              {entry.label}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
