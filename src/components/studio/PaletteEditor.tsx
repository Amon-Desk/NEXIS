"use client";

import { useState } from "react";
import {
  swissCompactInputClass,
  swissFocusRing,
  swissLabelClass,
  swissSubPanelClass,
} from "@/components/ui/swissStyles";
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
      <h3 className={`${swissLabelClass} text-hub-text`}>Bảng màu</h3>
      <ul className="flex flex-wrap gap-1.5">
        {palette.map((entry) => (
          <li
            key={entry.id}
            className="flex items-center gap-1.5 rounded-[2px] border border-hub-border bg-hub-bg px-2 py-1 text-xs text-hub-text"
          >
            <span
              aria-hidden
              className="h-3 w-3 rounded-[1px] border border-black/40"
              style={{ backgroundColor: entry.hex }}
            />
            {entry.label}
            <span className="font-mono text-[10px] text-hub-muted">
              {entry.id}
            </span>
            <button
              type="button"
              onClick={() => onRemove(entry.id)}
              aria-label={`Xoá màu ${entry.label}`}
              className={`-mr-0.5 inline-flex h-5 w-5 items-center justify-center rounded-[2px] text-hub-muted transition-colors duration-150 hover:text-rose-300 ${swissFocusRing}`}
            >
              ×
            </button>
          </li>
        ))}
      </ul>

      <div className={`${swissSubPanelClass} space-y-2`}>
        <div className="flex gap-2">
          <input
            value={id}
            onChange={(event) => setId(event.target.value)}
            placeholder="id (vd. red)"
            aria-label="Mã màu"
            className={`${swissCompactInputClass} min-w-0 flex-1`}
          />
          <input
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            placeholder="Tên hiển thị"
            aria-label="Tên màu"
            className={`${swissCompactInputClass} min-w-0 flex-1`}
          />
        </div>
        <div className="flex gap-2">
          <input
            value={hex}
            onChange={(event) => setHex(event.target.value)}
            placeholder="#rrggbb"
            aria-label="Mã hex"
            className={`${swissCompactInputClass} min-w-0 flex-1 font-mono`}
          />
          <input
            type="color"
            value={HEX_COLOR.test(hex) ? hex : "#000000"}
            onChange={(event) => setHex(event.target.value)}
            aria-label="Chọn màu"
            className="h-8 w-10 shrink-0 rounded-[2px] border border-hub-border bg-hub-bg"
          />
          <button
            type="button"
            onClick={handleAdd}
            disabled={!canAdd}
            className={`inline-flex min-h-[32px] shrink-0 items-center rounded-[2px] border border-hub-border bg-hub-surface px-3 font-mono text-[11px] tracking-[0.1em] text-hub-text uppercase transition-colors duration-150 hover:border-hub-accent hover:text-hub-accent disabled:cursor-not-allowed disabled:opacity-45 ${swissFocusRing}`}
          >
            Thêm màu
          </button>
        </div>
        {duplicate && (
          <p className="text-xs text-amber-300">Mã màu này đã tồn tại.</p>
        )}
      </div>
    </section>
  );
}
