"use client";

import {
  useState,
  type CSSProperties,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import MediaImage from "@/components/ui/MediaImage";
import {
  focusRingClass,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/ui/styles";
import { isZoneFilled, scorableColorZones } from "@/lib/imageScoring";
import type {
  ColorDropAnswer,
  ColorPaletteEntry,
  ColorZoneAnswer,
  ImageColorDropQuestion,
  ImageColorZone,
} from "@/types/exam";
import { ExamTextInput } from "./AnswerSheet";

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

interface ColorPaletteBarProps {
  palette: ColorPaletteEntry[];
  selectedId: string | null;
  /** Called with the new selection; `null` clears it. */
  onSelect: (id: string | null) => void;
  onDragStartColor: (id: string) => void;
  onDragEndColor: () => void;
}

/**
 * Draggable colour swatches; tap to select a colour, tap again to clear. One
 * swatch per row in the desktop side panel, a wrapping bar on small screens.
 */
function ColorPaletteBar({
  palette,
  selectedId,
  onSelect,
  onDragStartColor,
  onDragEndColor,
}: ColorPaletteBarProps) {
  return (
    <ul
      aria-label="Colour palette"
      className="flex flex-wrap gap-2 lg:flex-col lg:flex-nowrap"
    >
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
              className={`inline-flex min-h-[44px] cursor-grab items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium transition select-none active:translate-y-px lg:w-full ${focusRingClass} ${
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
function ColorZoneItem({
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

interface ColorTextEditorProps {
  inputId: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onClose: () => void;
}

/** Typing bar shown in the side panel while a text zone is being edited. */
function ColorTextEditor({
  inputId,
  label,
  value,
  onChange,
  onSubmit,
  onClose,
}: ColorTextEditorProps) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit();
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-2 rounded-lg border border-emerald-500/40 bg-zinc-950/80 p-3"
    >
      <label htmlFor={inputId} className="block text-sm font-medium text-zinc-200">
        {label} — type the word you hear
      </label>
      <div className="flex flex-wrap gap-2">
        <ExamTextInput
          id={inputId}
          autoFocus
          value={value}
          onValueChange={onChange}
          advanceOnEnter={false}
          placeholder="Type one English word"
          autoCapitalize="off"
          boxClassName={`${inputClass} min-w-0 flex-1`}
        />
        <button type="submit" className={primaryButtonClass}>
          Save
        </button>
        <button type="button" onClick={onClose} className={secondaryButtonClass}>
          Close
        </button>
      </div>
    </form>
  );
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
    <div className="exam-split-grid">
      {/* Picture column. Below `lg` the palette panel is ordered first so a
          colour can be picked before scrolling down to the picture. */}
      <div className="order-2 min-w-0 space-y-3 lg:order-1">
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
      </div>

      {/* Palette panel: instructions, swatches and the typing bar. Sticky, so
          the palette stays in view while a long picture scrolls. */}
      <aside className="exam-panel order-1 min-w-0 space-y-3 lg:order-2 lg:sticky lg:top-4">
        <p className="text-sm text-zinc-400">
          Drag a colour onto a zone, or tap a colour and then tap a zone. Tap a
          text zone to type a word.
        </p>

        <ColorPaletteBar
          palette={question.palette}
          selectedId={selectedColorId}
          onSelect={setSelectedColorId}
          onDragStartColor={(id) => {
            setDragColorId(id);
            setSelectedColorId(null);
          }}
          onDragEndColor={() => setDragColorId(null)}
        />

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
      </aside>
    </div>
  );
}
