"use client";

import { useState } from "react";
import { inputClass, secondaryButtonClass } from "@/components/ui/styles";
import type { ColorPaletteEntry } from "@/types/exam";

interface PaletteEditorProps {
  palette: ColorPaletteEntry[];
  onAdd: (entry: ColorPaletteEntry) => void;
  onRemove: (id: string) => void;
}

const PALETTE_ID = /^[a-z][a-z0-9_-]*$/;
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/** Swatch list plus a small form to add or drop palette colours. */
export default function PaletteEditor({
  palette,
  onAdd,
  onRemove,
}: PaletteEditorProps) {
  const [id, setId] = useState("");
  const [label, setLabel] = useState("");
  const [hex, setHex] = useState("#22c55e");

  const nextId = id.trim().toLowerCase();
  const trimmedLabel = label.trim();
  const duplicate = palette.some((entry) => entry.id === nextId);
  const canAdd =
    PALETTE_ID.test(nextId) &&
    trimmedLabel.length > 0 &&
    HEX_COLOR.test(hex) &&
    !duplicate;

  function handleAdd() {
    if (!canAdd) return;
    onAdd({ id: nextId, label: trimmedLabel, hex });
    setId("");
    setLabel("");
  }

  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold text-zinc-100">Palette</h3>
      <ul className="flex flex-wrap gap-2">
        {palette.map((entry) => (
          <li
            key={entry.id}
            className="flex items-center gap-1.5 rounded border border-zinc-700 px-2 py-1 text-xs text-zinc-300"
          >
            <span
              aria-hidden
              className="h-3 w-3 rounded-full border border-black/40"
              style={{ backgroundColor: entry.hex }}
            />
            {entry.label}
            <span className="font-mono text-[10px] text-zinc-500">
              {entry.id}
            </span>
            <button
              type="button"
              onClick={() => onRemove(entry.id)}
              aria-label={`Remove palette colour ${entry.label}`}
              className="text-rose-300 hover:text-rose-200"
            >
              ×
            </button>
          </li>
        ))}
      </ul>

      <div className="space-y-1 rounded-lg border border-zinc-800 p-2">
        <div className="flex gap-2">
          <input
            value={id}
            onChange={(event) => setId(event.target.value)}
            placeholder="id (e.g. red)"
            aria-label="Palette colour id"
            className={`${inputClass} min-h-[36px] min-w-0 flex-1 px-2 py-1.5 text-xs`}
          />
          <input
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            placeholder="label"
            aria-label="Palette colour label"
            className={`${inputClass} min-h-[36px] min-w-0 flex-1 px-2 py-1.5 text-xs`}
          />
        </div>
        <div className="flex gap-2">
          <input
            value={hex}
            onChange={(event) => setHex(event.target.value)}
            placeholder="#rrggbb"
            aria-label="Palette colour hex"
            className={`${inputClass} min-h-[36px] min-w-0 flex-1 px-2 py-1.5 font-mono text-xs`}
          />
          <input
            type="color"
            value={HEX_COLOR.test(hex) ? hex : "#000000"}
            onChange={(event) => setHex(event.target.value)}
            aria-label="Pick palette colour"
            className="h-9 w-10 rounded border border-zinc-700 bg-zinc-950"
          />
          <button
            type="button"
            onClick={handleAdd}
            disabled={!canAdd}
            className={`${secondaryButtonClass} px-3 py-1.5 text-xs`}
          >
            Add colour
          </button>
        </div>
        {duplicate && (
          <p className="text-xs text-amber-300">
            That palette id already exists.
          </p>
        )}
      </div>
    </section>
  );
}
