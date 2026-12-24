"use client";

import {
  addPaletteEntry,
  removePaletteEntry,
  removeZone,
  replaceZone,
} from "@/lib/examEdit";
import type { ImageColorDropQuestion, ImageColorZone } from "@/types/exam";
import ColorZoneFields from "./ColorZoneFields";
import PaletteEditor from "./PaletteEditor";

interface ColorZoneEditorPanelProps {
  question: ImageColorDropQuestion;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onReplace: (next: ImageColorDropQuestion) => void;
}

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
        <h3 className="text-sm font-semibold text-zinc-100">
          Zones ({question.zones.length})
        </h3>
        <ul className="space-y-2">
          {question.zones.map((zone, index) => {
            const selected = zone.id === selectedId;
            const badge = zone.isExample
              ? "example"
              : zone.isDistractor
                ? "distractor"
                : zone.kind;
            return (
              <li
                key={zone.id}
                className={`rounded-lg border ${
                  selected ? "border-emerald-500/60" : "border-zinc-800"
                }`}
              >
                <div className="flex items-center justify-between gap-2 p-2">
                  <button
                    type="button"
                    onClick={() => onSelect(zone.id)}
                    className="text-left text-sm text-zinc-100 hover:text-emerald-300"
                  >
                    {index + 1} · {zone.id}
                    <span className="ml-2 text-xs text-zinc-500">{badge}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (selected) onSelect(null);
                      onReplace(removeZone(question, zone.id));
                    }}
                    className="text-xs font-medium text-rose-300 hover:text-rose-200"
                  >
                    Remove
                  </button>
                </div>

                {selected && selectedZone && selectedZone.id === zone.id && (
                  <div className="border-t border-zinc-800 p-2">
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
        </ul>
      </section>
    </div>
  );
}
