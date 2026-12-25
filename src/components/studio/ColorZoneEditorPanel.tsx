"use client";

import {
  swissFocusRing,
  swissLabelClass,
  swissTagDangerClass,
  swissTagMutedClass,
  swissTagWarnClass,
} from "@/components/ui/swissStyles";
import {
  addPaletteEntry,
  removePaletteEntry,
  removeZone,
  replaceZone,
} from "@/lib/examEdit";
import type {
  ColorZoneKind,
  ImageColorDropQuestion,
  ImageColorZone,
} from "@/types/exam";
import ColorZoneFields from "./ColorZoneFields";
import PaletteEditor from "./PaletteEditor";

interface ColorZoneEditorPanelProps {
  question: ImageColorDropQuestion;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onReplace: (next: ImageColorDropQuestion) => void;
}

const KIND_LABELS: Record<ColorZoneKind, string> = {
  color: "màu",
  text: "chữ",
  both: "cả hai",
};

/** Side panel for colour-drop questions: palette, zone list and zone form. */
export default function ColorZoneEditorPanel({
  question,
  selectedId,
  onSelect,
  onReplace,
}: ColorZoneEditorPanelProps) {
  const selectedIndex = question.zones.findIndex(
    (zone) => zone.id === selectedId,
  );
  const selectedZone = selectedIndex >= 0 ? question.zones[selectedIndex] : null;

  function updateZone(next: ImageColorZone) {
    onReplace(replaceZone(question, next));
  }

  return (
    <div className="space-y-4">
      <PaletteEditor
        palette={question.palette}
        onAdd={(entry) => onReplace(addPaletteEntry(question, entry))}
        onRemove={(entryId) => onReplace(removePaletteEntry(question, entryId))}
      />

      <section className="space-y-2">
        <h3 className={swissLabelClass}>Vùng màu ({question.zones.length})</h3>
        <ul className="space-y-2">
          {question.zones.map((zone, index) => {
            const selected = zone.id === selectedId;
            return (
              <li
                key={zone.id}
                className={`rounded-[2px] border transition-colors duration-150 ${
                  selected
                    ? "border-hub-accent bg-hub-bg"
                    : "border-hub-border bg-hub-bg"
                }`}
              >
                <div className="flex items-center justify-between gap-2 p-2">
                  <button
                    type="button"
                    onClick={() => onSelect(zone.id)}
                    className={`flex min-h-[32px] min-w-0 flex-1 items-center gap-2 rounded-[2px] px-1 text-left font-mono text-xs tracking-[0.06em] text-hub-text uppercase transition-colors duration-150 hover:text-hub-accent ${swissFocusRing}`}
                  >
                    <span className="truncate">
                      {index + 1} · {zone.id}
                    </span>
                    {zone.isExample && (
                      <span className={swissTagWarnClass}>Ví dụ</span>
                    )}
                    {zone.isDistractor && (
                      <span className={swissTagDangerClass}>Nhiễu</span>
                    )}
                    {!zone.isExample && !zone.isDistractor && (
                      <span className={swissTagMutedClass}>
                        {KIND_LABELS[zone.kind]}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (selected) onSelect(null);
                      onReplace(removeZone(question, zone.id));
                    }}
                    className={`min-h-[32px] shrink-0 rounded-[2px] border border-transparent px-2 font-mono text-[10px] tracking-[0.1em] text-rose-300 uppercase transition-colors duration-150 hover:border-rose-500/60 hover:bg-rose-500/10 ${swissFocusRing}`}
                  >
                    Xoá
                  </button>
                </div>

                {selected && selectedZone && selectedZone.id === zone.id && (
                  <div className="p-2 pt-0">
                    <ColorZoneFields
                      question={question}
                      zone={zone}
                      index={index}
                      onChange={updateZone}
                    />
                  </div>
                )}
              </li>
            );
          })}
          {question.zones.length === 0 && (
            <li className="rounded-[2px] border border-dashed border-hub-border p-4 text-center text-xs text-hub-muted">
              Nhấp vào ảnh để tạo vùng màu đầu tiên.
            </li>
          )}
        </ul>
      </section>
    </div>
  );
}
