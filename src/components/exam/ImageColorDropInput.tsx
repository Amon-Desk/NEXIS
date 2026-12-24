"use client";

import { useState, type DragEvent } from "react";
import ColorPaletteBar from "@/components/exam/ColorPaletteBar";
import ColorTextEditor from "@/components/exam/ColorTextEditor";
import ColorZoneItem from "@/components/exam/ColorZoneItem";
import MediaImage from "@/components/ui/MediaImage";
import { focusRingClass } from "@/components/ui/styles";
import { isZoneFilled, scorableColorZones } from "@/lib/imageScoring";
import type {
  ColorDropAnswer,
  ColorZoneAnswer,
  ImageColorDropQuestion,
  ImageColorZone,
} from "@/types/exam";

interface ImageColorDropInputProps {
  question: ImageColorDropQuestion;
  /** Storage key or resolved URL of the picture; resolved by `MediaImage`. */
  imagePath: string | undefined;
  value: ColorDropAnswer;
  onChange: (value: ColorDropAnswer) => void;
}

/**
 * Student-facing name of a zone. `zone.note` describes the expected answer and
 * is teacher-only, so it is never rendered here.
 */
function zoneLabel(index: number): string {
  return `Vùng ${index + 1}`;
}

/** Listen, colour and write task: drag colours onto zones and type words. */
export default function ImageColorDropInput({
  question,
  imagePath,
  value,
  onChange,
}: ImageColorDropInputProps) {
  const [selectedColorId, setSelectedColorId] = useState<string | null>(null);
  const [editingZoneId, setEditingZoneId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState("");
  const [dragColorId, setDragColorId] = useState<string | null>(null);
  const [dragOverZoneId, setDragOverZoneId] = useState<string | null>(null);

  const paletteById = new Map(question.palette.map((entry) => [entry.id, entry]));
  const editorInputId = `zone-text-${question.id}`;
  const scorableTotal = scorableColorZones(question).length;
  const filledCount = Math.min(
    question.zones.filter(
      (zone) => !zone.isExample && isZoneFilled(value[zone.id]),
    ).length,
    scorableTotal,
  );

  const editingIndex = question.zones.findIndex(
    (zone) => zone.id === editingZoneId,
  );
  const editingZone = editingIndex >= 0 ? question.zones[editingIndex] : null;

  function answerFor(zone: ImageColorZone): ColorZoneAnswer {
    if (zone.isExample) {
      return { color: zone.exampleColor, text: zone.exampleText };
    }
    return value[zone.id] ?? {};
  }

  function emitZone(zoneId: string, next: ColorZoneAnswer) {
    const nextAll: ColorDropAnswer = { ...value };
    const cleaned: ColorZoneAnswer = {};
    if (next.color) cleaned.color = next.color;
    const text = (next.text ?? "").trim();
    if (text) cleaned.text = text;
    if (cleaned.color || cleaned.text) nextAll[zoneId] = cleaned;
    else delete nextAll[zoneId];
    onChange(nextAll);
  }

  function commitColor(zoneId: string, colorId: string | null) {
    const current = value[zoneId] ?? {};
    emitZone(zoneId, { color: colorId ?? undefined, text: current.text });
  }

  function commitText(zoneId: string, rawText: string) {
    const current = value[zoneId] ?? {};
    emitZone(zoneId, { color: current.color, text: rawText });
  }

  function openEditor(zone: ImageColorZone) {
    if (zone.isExample) return;
    setEditingZoneId(zone.id);
    setDraftText(answerFor(zone).text ?? "");
  }

  function closeEditor() {
    setEditingZoneId(null);
    setDraftText("");
  }

  function handleEditorSubmit() {
    if (!editingZone) return;
    commitText(editingZone.id, draftText);
    closeEditor();
  }

  function handleZoneClick(zone: ImageColorZone) {
    if (zone.isExample) return;
    // Text zones always open the typing bar, even when a colour is selected.
    if (zone.kind === "text") {
      openEditor(zone);
      return;
    }
    if (selectedColorId) {
      commitColor(zone.id, selectedColorId);
      return;
    }
    if (zone.kind === "both") openEditor(zone);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>, zone: ImageColorZone) {
    if (zone.isExample || zone.kind === "text") return;
    event.preventDefault();
    const colorId = event.dataTransfer.getData("text/plain") || dragColorId;
    setDragOverZoneId(null);
    setDragColorId(null);
    if (colorId && paletteById.has(colorId)) commitColor(zone.id, colorId);
  }

  function handleDragLeave(zone: ImageColorZone) {
    setDragOverZoneId((current) => (current === zone.id ? null : current));
  }

  if (!imagePath) {
    return (
      <div className="rounded-lg border border-dashed border-zinc-700 p-6 text-center text-sm text-zinc-400">
        Missing picture for this question.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-zinc-400">
        Drag a colour onto a zone, or tap a colour and then tap a zone. Tap a
        text zone to type a word.
      </p>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:gap-4">
        <div className="order-2 min-w-0 flex-1 space-y-3 lg:order-1">
          <div className="relative w-full rounded-lg border border-zinc-800 bg-zinc-950">
            <MediaImage
              path={imagePath}
              alt="Picture for this question"
              draggable={false}
              className="block h-auto w-full rounded-lg select-none"
            />

            <div className="absolute inset-0">
              {question.zones.map((zone, index) => {
                const answer = answerFor(zone);
                return (
                  <ColorZoneItem
                    key={zone.id}
                    zone={zone}
                    index={index}
                    label={zoneLabel(index)}
                    colorHex={
                      (answer.color
                        ? paletteById.get(answer.color)?.hex
                        : undefined) ?? null
                    }
                    text={(answer.text ?? "").trim()}
                    hovered={dragOverZoneId === zone.id}
                    onActivate={handleZoneClick}
                    onOpenEditor={openEditor}
                    onDragOverZone={(item) => setDragOverZoneId(item.id)}
                    onDragLeaveZone={handleDragLeave}
                    onDropZone={handleDrop}
                  />
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-zinc-400">
              Filled {filledCount}/{scorableTotal} zones
            </p>
            {filledCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  closeEditor();
                  setSelectedColorId(null);
                  onChange({});
                }}
                className={`rounded text-xs font-medium text-zinc-400 underline decoration-dotted underline-offset-4 transition hover:text-zinc-200 ${focusRingClass}`}
              >
                Clear all
              </button>
            )}
          </div>

          {editingZone && (
            <ColorTextEditor
              inputId={editorInputId}
              label={zoneLabel(editingIndex)}
              value={draftText}
              onChange={setDraftText}
              onSubmit={handleEditorSubmit}
              onClose={closeEditor}
            />
          )}
        </div>

        {/* Colour palette: beside the picture on desktop, sticky while the
            long picture scrolls; a wrapping bar above it on small screens. */}
        <aside className="order-1 lg:sticky lg:top-2 lg:order-2 lg:w-40 lg:shrink-0">
          <ColorPaletteBar
            stacked
            palette={question.palette}
            selectedId={selectedColorId}
            onSelect={setSelectedColorId}
            onDragStartColor={(id) => {
              setDragColorId(id);
              setSelectedColorId(null);
            }}
            onDragEndColor={() => setDragColorId(null)}
          />
        </aside>
      </div>
    </div>
  );
}
