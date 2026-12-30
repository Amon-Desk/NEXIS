"use client";

import {
  useEffect,
  useState,
  type CSSProperties,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  focusRingClass,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/ui/styles";
import { isZoneFilled, scorableColorZones } from "@/lib/imageScoring";
import { computeSmartHorizontalRatio } from "@/lib/viewportFit";
import type {
  ColorDropAnswer,
  ColorPaletteEntry,
  ColorZoneAnswer,
  ImageColorDropQuestion,
  ImageColorZone,
  ImageSize,
} from "@/types/exam";
import { ExamTextInput } from "./AnswerSheet";
import DualPaneLayout from "./layouts/DualPaneLayout";
import ViewportFittedStage from "./ViewportFittedStage";

interface ImageColorDropInputProps {
  question: ImageColorDropQuestion;
  /** Storage key or resolved URL of the picture; resolved by `MediaImage`. */
  imagePath: string | undefined;
  /** Optional natural pixel size of the picture. */
  imageSize?: ImageSize;
  value: ColorDropAnswer;
  onChange: (value: ColorDropAnswer) => void;
}

interface CustomTextCard {
  id: string;
  text: string;
}

type DragPayload =
  | { kind: "color"; colorId: string }
  | { kind: "text"; text: string; sourceZoneId?: string };

const MIME_PAYLOAD = "application/x-nexis-color-drop";

/**
 * Student-facing label of a zone. Technical names ("Vùng X"), sequence numbers,
 * and `zone.note` are never exposed to students to avoid leaking audio order.
 */
function zoneLabel(zone: ImageColorZone): string {
  return zone.isExample ? "Example target" : "Picture target";
}

function encodeDrag(event: DragEvent, payload: DragPayload) {
  const json = JSON.stringify(payload);
  event.dataTransfer.setData(MIME_PAYLOAD, json);
  event.dataTransfer.setData("text/plain", json);
  event.dataTransfer.effectAllowed = "move";
}

function decodeDrag(
  event: DragEvent,
  fallback: DragPayload | null,
): DragPayload | null {
  const raw =
    event.dataTransfer.getData(MIME_PAYLOAD) ||
    event.dataTransfer.getData("text/plain");
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as DragPayload;
      if (parsed && (parsed.kind === "color" || parsed.kind === "text")) {
        return parsed;
      }
    } catch {
      // Fallback for plain colorId strings
      if (fallback) return fallback;
    }
  }
  return fallback;
}

interface ColorPaletteBarProps {
  palette: ColorPaletteEntry[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onDragStartColor: (id: string) => void;
  onDragEnd: () => void;
}

/** Compact visual colour swatches; drag or tap to select, tap again to clear. */
function ColorPaletteBar({
  palette,
  selectedId,
  onSelect,
  onDragStartColor,
  onDragEnd,
}: ColorPaletteBarProps) {
  return (
    <ul aria-label="Colour palette" className="flex flex-wrap gap-2">
      {palette.map((entry) => {
        const selected = selectedId === entry.id;
        return (
          <li key={entry.id}>
            <button
              type="button"
              draggable
              aria-pressed={selected}
              aria-label={entry.label}
              title={entry.label}
              onClick={() => onSelect(selected ? null : entry.id)}
              onDragStart={(event) => {
                encodeDrag(event, { kind: "color", colorId: entry.id });
                onDragStartColor(entry.id);
              }}
              onDragEnd={onDragEnd}
              className={`relative inline-flex h-9 w-9 cursor-grab items-center justify-center rounded-none border-2 transition select-none active:cursor-grabbing active:scale-95 sm:h-10 sm:w-10 ${focusRingClass} ${
                selected
                  ? "border-hub-accent ring-2 ring-hub-accent ring-offset-2 ring-offset-hub-surface"
                  : "border-hub-border hover:border-hub-text/80"
              }`}
              style={{ backgroundColor: entry.hex }}
            >
              <span className="sr-only">{entry.label}</span>
              {selected && (
                <span
                  aria-hidden="true"
                  className="flex h-4 w-4 items-center justify-center border border-black/40 bg-white/95 font-mono text-[10px] leading-none font-bold text-zinc-950 shadow-sm"
                >
                  ✓
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

interface TextCardTrayProps {
  cards: CustomTextCard[];
  selectedCardId: string | null;
  draft: string;
  onDraftChange: (v: string) => void;
  onAddCard: () => void;
  onSelectCard: (id: string | null) => void;
  onEditCard: (id: string, nextText: string) => void;
  onRemoveCard: (id: string) => void;
  onDragStartText: (text: string) => void;
  onDragEnd: () => void;
}

/** Dedicated input + draggable custom text cards below the colour palette. */
function TextCardTray({
  cards,
  selectedCardId,
  draft,
  onDraftChange,
  onAddCard,
  onSelectCard,
  onEditCard,
  onRemoveCard,
  onDragStartText,
  onDragEnd,
}: TextCardTrayProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onAddCard();
  }

  function startEdit(card: CustomTextCard) {
    setEditingId(card.id);
    setEditValue(card.text);
  }

  function commitEdit(id: string) {
    const trimmed = editValue.trim();
    if (trimmed) onEditCard(id, trimmed);
    setEditingId(null);
    setEditValue("");
  }

  return (
    <div className="space-y-2 border-t border-hub-border pt-2.5">
      <form onSubmit={handleFormSubmit} className="flex items-center gap-1.5">
        <ExamTextInput
          value={draft}
          onValueChange={onDraftChange}
          advanceOnEnter={false}
          placeholder="Write a label..."
          aria-label="New text card word"
          boxClassName={`${inputClass} !min-h-[34px] min-w-0 flex-1 py-1 text-xs`}
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className={`${primaryButtonClass} !min-h-[34px] shrink-0 px-2.5 py-1 text-xs disabled:opacity-40`}
        >
          Add
        </button>
      </form>

      {cards.length > 0 && (
        <ul aria-label="Custom text cards" className="flex flex-wrap gap-1.5">
          {cards.map((card) => {
            const selected = selectedCardId === card.id;
            if (editingId === card.id) {
              return (
                <li key={card.id} className="flex w-full items-center gap-1">
                  <input
                    type="text"
                    autoFocus
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={editValue}
                    onChange={(e) => setEditValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        commitEdit(card.id);
                      } else if (e.key === "Escape") {
                        setEditingId(null);
                      }
                    }}
                    className={`${inputClass} min-w-0 flex-1 py-1 text-xs`}
                    aria-label="Edit text card"
                  />
                  <button
                    type="button"
                    onClick={() => commitEdit(card.id)}
                    className={`${primaryButtonClass} px-2 py-1 text-xs`}
                  >
                    Save
                  </button>
                </li>
              );
            }

            return (
              <li key={card.id} className="inline-flex items-stretch">
                <button
                  type="button"
                  draggable
                  aria-pressed={selected}
                  onClick={() => onSelectCard(selected ? null : card.id)}
                  onDragStart={(event) => {
                    encodeDrag(event, { kind: "text", text: card.text });
                    onDragStartText(card.text);
                  }}
                  onDragEnd={onDragEnd}
                  className={`inline-flex min-h-[34px] cursor-grab items-center border px-2.5 py-1 font-mono text-xs font-semibold transition select-none active:cursor-grabbing ${focusRingClass} ${
                    selected
                      ? "border-hub-accent bg-hub-accent/15 text-hub-accent"
                      : "border-hub-border bg-hub-surface text-hub-text hover:border-hub-muted/60"
                  }`}
                >
                  {card.text}
                </button>
                <button
                  type="button"
                  aria-label={`Edit ${card.text}`}
                  onClick={() => startEdit(card)}
                  className="border border-l-0 border-hub-border bg-hub-bg px-1.5 text-[11px] text-hub-muted hover:text-hub-text"
                  title="Edit"
                >
                  ✎
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${card.text}`}
                  onClick={() => onRemoveCard(card.id)}
                  className="border border-l-0 border-hub-border bg-hub-bg px-1.5 text-[11px] text-hub-muted hover:text-rose-400"
                  title="Remove"
                >
                  ×
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

interface ColorZoneItemProps {
  zone: ImageColorZone;
  label: string;
  colorHex: string | null;
  text: string;
  allowText: boolean;
  hovered: boolean;
  onActivate: (zone: ImageColorZone) => void;
  onOpenEditor: (zone: ImageColorZone) => void;
  onClearZone: (zone: ImageColorZone) => void;
  onDragStartZoneText: (zone: ImageColorZone, text: string) => void;
  onDragEnd: () => void;
  onDragOverZone: (zone: ImageColorZone) => void;
  onDragLeaveZone: (zone: ImageColorZone) => void;
  onDropZone: (event: DragEvent<HTMLDivElement>, zone: ImageColorZone) => void;
}

function zoneStyle(hex: string | null, hovered: boolean): CSSProperties {
  if (hex) {
    return {
      backgroundColor: `${hex}55`,
      borderColor: hex,
      borderStyle: "solid",
      boxShadow: "0 0 0 1px rgba(0,0,0,0.45)",
    };
  }
  return {
    backgroundColor: hovered
      ? "rgba(0,229,153,0.2)"
      : "rgba(255,255,255,0.03)",
    borderColor: hovered ? "#00E599" : "rgba(255,255,255,0.32)",
    borderStyle: "dashed",
    boxShadow: hovered ? "0 0 0 1px rgba(0,0,0,0.45)" : "none",
  };
}

/** One clickable/droppable colour/text target positioned over the picture. */
function ColorZoneItem({
  zone,
  label,
  colorHex,
  text,
  allowText,
  hovered,
  onActivate,
  onOpenEditor,
  onClearZone,
  onDragStartZoneText,
  onDragEnd,
  onDragOverZone,
  onDragLeaveZone,
  onDropZone,
}: ColorZoneItemProps) {
  const isExample = Boolean(zone.isExample);
  const canDrop = !isExample;
  // Show the text button uniformly on all non-example zones when the task uses
  // text labels, so students cannot infer which zones expect text vs colour.
  const showTextButton = !isExample && allowText;
  const hasAnswer = Boolean(colorHex || text);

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
      aria-label={isExample ? "Example" : label}
      data-zone-id={zone.id}
      onClick={() => onActivate(zone)}
      onKeyDown={handleKeyDown}
      onDragOver={(event) => {
        if (!canDrop) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        onDragOverZone(zone);
      }}
      onDragLeave={() => onDragLeaveZone(zone)}
      onDrop={(event) => onDropZone(event, zone)}
      className={`group absolute flex flex-col items-center justify-center overflow-hidden border text-center transition ${focusRingClass} ${
        isExample ? "cursor-default" : "cursor-pointer hover:border-white/75"
      } ${hovered ? "ring-2 ring-hub-accent" : ""}`}
      style={{
        left: `${zone.x}%`,
        top: `${zone.y}%`,
        width: `${zone.w}%`,
        height: `${zone.h}%`,
        ...zoneStyle(colorHex, hovered),
      }}
    >
      <span className="flex flex-wrap items-center justify-center gap-1 px-1">
        {colorHex && (
          <span
            aria-hidden
            className="pointer-events-none h-3.5 w-3.5 rounded-full border border-black/40"
            style={{ backgroundColor: colorHex }}
          />
        )}
        {text && (
          <span
            draggable={!isExample}
            onDragStart={(event) => {
              event.stopPropagation();
              encodeDrag(event, { kind: "text", text, sourceZoneId: zone.id });
              onDragStartZoneText(zone, text);
            }}
            onDragEnd={onDragEnd}
            title={!isExample ? "Drag to reposition" : undefined}
            className={`max-w-full truncate bg-zinc-950/95 px-1.5 py-0.5 font-mono text-[11px] font-semibold whitespace-nowrap text-hub-accent ${
              isExample ? "pointer-events-none" : "cursor-grab"
            }`}
          >
            {text}
          </span>
        )}
        {isExample && (
          <span className="pointer-events-none bg-amber-300 px-1 text-[10px] font-bold text-amber-950">
            Example
          </span>
        )}
      </span>

      {showTextButton && (
        <button
          type="button"
          aria-label="Edit text label"
          onClick={(event) => {
            event.stopPropagation();
            onOpenEditor(zone);
          }}
          className={`absolute top-0.5 right-0.5 flex h-6 w-6 items-center justify-center bg-zinc-950/85 font-mono text-[10px] font-bold text-zinc-100 opacity-70 shadow transition-opacity hover:opacity-100 group-hover:opacity-100 sm:h-5 sm:w-5 ${focusRingClass}`}
        >
          Aa
        </button>
      )}

      {!isExample && hasAnswer && (
        <button
          type="button"
          aria-label="Clear target"
          onClick={(event) => {
            event.stopPropagation();
            onClearZone(zone);
          }}
          className="absolute right-0.5 bottom-0.5 flex h-6 w-6 items-center justify-center bg-zinc-950/85 text-[11px] text-zinc-300 hover:text-rose-400 sm:h-5 sm:w-5"
          title="Clear"
        >
          ×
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

/** Inline typing bar shown in the side panel while editing a target's text. */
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
      className="space-y-2 border border-hub-accent/40 bg-hub-bg/90 p-3"
    >
      <label
        htmlFor={inputId}
        className="block font-mono text-xs font-semibold text-hub-accent"
      >
        {label} — edit text
      </label>
      <div className="flex flex-wrap gap-1.5">
        <ExamTextInput
          id={inputId}
          autoFocus
          value={value}
          onValueChange={onChange}
          advanceOnEnter={false}
          placeholder="Type one word"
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

/** Listen, colour and write task: drag/click colours & custom text cards onto targets. */
export default function ImageColorDropInput({
  question,
  imagePath,
  imageSize,
  value,
  onChange,
}: ImageColorDropInputProps) {
  const [selectedColorId, setSelectedColorId] = useState<string | null>(null);
  const [textCards, setTextCards] = useState<CustomTextCard[]>([]);
  const [selectedTextCardId, setSelectedTextCardId] = useState<string | null>(
    null,
  );
  const [newCardDraft, setNewCardDraft] = useState("");
  const [editingZoneId, setEditingZoneId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState("");
  const [dragPayload, setDragPayload] = useState<DragPayload | null>(null);
  const [dragOverZoneId, setDragOverZoneId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  useEffect(() => {
    if (!confirmClearAll) return;
    const timer = window.setTimeout(() => setConfirmClearAll(false), 4000);
    return () => window.clearTimeout(timer);
  }, [confirmClearAll]);

  const paletteById = new Map(
    question.palette.map((entry) => [entry.id, entry]),
  );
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
  const selectedTextCard =
    textCards.find((card) => card.id === selectedTextCardId) ?? null;
  // Hide Text Card controls completely on colour-only tasks (e.g. Starters P4).
  const needsTextCards = question.zones.some(
    (zone) => !zone.isExample && zone.kind !== "color",
  );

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

  function commitText(zoneId: string, rawText: string, clearSourceZoneId?: string) {
    const nextAll: ColorDropAnswer = { ...value };
    if (clearSourceZoneId && clearSourceZoneId !== zoneId) {
      const src = nextAll[clearSourceZoneId] ?? {};
      if (src.color) nextAll[clearSourceZoneId] = { color: src.color };
      else delete nextAll[clearSourceZoneId];
    }
    const current = nextAll[zoneId] ?? {};
    const text = rawText.trim();
    const cleaned: ColorZoneAnswer = {};
    if (current.color) cleaned.color = current.color;
    if (text) cleaned.text = text;
    if (cleaned.color || cleaned.text) nextAll[zoneId] = cleaned;
    else delete nextAll[zoneId];
    onChange(nextAll);
  }

  function handleAddTextCard() {
    const trimmed = newCardDraft.trim();
    if (!trimmed) return;
    const id = `tc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setTextCards((prev) => [...prev, { id, text: trimmed }]);
    setSelectedTextCardId(id);
    setSelectedColorId(null);
    setNewCardDraft("");
  }

  function handleEditTextCard(id: string, nextText: string) {
    setTextCards((prev) =>
      prev.map((c) => (c.id === id ? { ...c, text: nextText } : c)),
    );
  }

  function handleRemoveTextCard(id: string) {
    setTextCards((prev) => prev.filter((c) => c.id !== id));
    setSelectedTextCardId((curr) => (curr === id ? null : curr));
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
    if (selectedTextCard && needsTextCards) {
      commitText(zone.id, selectedTextCard.text);
      return;
    }
    if (selectedColorId) {
      commitColor(zone.id, selectedColorId);
      return;
    }
    if (needsTextCards) {
      openEditor(zone);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>, zone: ImageColorZone) {
    if (zone.isExample) return;
    event.preventDefault();
    const payload = decodeDrag(event, dragPayload);
    setDragOverZoneId(null);
    setDragPayload(null);
    if (!payload) return;

    if (payload.kind === "color") {
      if (paletteById.has(payload.colorId)) {
        commitColor(zone.id, payload.colorId);
      }
      return;
    }
    if (payload.kind === "text" && needsTextCards) {
      commitText(zone.id, payload.text, payload.sourceZoneId);
    }
  }

  function handleDragLeave(zone: ImageColorZone) {
    setDragOverZoneId((current) => (current === zone.id ? null : current));
  }

  if (!imagePath) {
    return (
      <div className="border border-dashed border-hub-border p-6 text-center text-sm text-hub-muted">
        Missing picture for this question.
      </div>
    );
  }

  return (
    <DualPaneLayout
      primaryOverflow="hidden"
      initialHorizontalRatio={computeSmartHorizontalRatio(imageSize, 56)}
      initialVerticalRatio={54}
      primaryLabel="Hình ảnh tô màu"
      secondaryLabel="Bảng màu và nhãn chữ"
      primary={
        <ViewportFittedStage
          imagePath={imagePath}
          naturalSize={imageSize}
          alt="Picture for this question"
          className="h-full min-h-0 flex-1"
        >
          {question.zones.map((zone) => {
            const answer = answerFor(zone);
            return (
              <ColorZoneItem
                key={zone.id}
                zone={zone}
                label={zoneLabel(zone)}
                colorHex={
                  (answer.color
                    ? paletteById.get(answer.color)?.hex
                    : undefined) ?? null
                }
                text={(answer.text ?? "").trim()}
                allowText={needsTextCards}
                hovered={dragOverZoneId === zone.id}
                onActivate={handleZoneClick}
                onOpenEditor={openEditor}
                onClearZone={(item) => emitZone(item.id, {})}
                onDragStartZoneText={(item, txt) =>
                  setDragPayload({
                    kind: "text",
                    text: txt,
                    sourceZoneId: item.id,
                  })
                }
                onDragEnd={() => {
                  setDragPayload(null);
                  setDragOverZoneId(null);
                }}
                onDragOverZone={(item) => setDragOverZoneId(item.id)}
                onDragLeaveZone={handleDragLeave}
                onDropZone={handleDrop}
              />
            );
          })}
        </ViewportFittedStage>
      }
      secondary={
        <aside className="min-w-0 space-y-3 border border-hub-border bg-hub-surface p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-[11px] font-medium tracking-[0.08em] text-hub-muted uppercase tabular-nums">
              {filledCount}/{scorableTotal} filled
            </p>
            {filledCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (!confirmClearAll) {
                    setConfirmClearAll(true);
                    return;
                  }
                  setConfirmClearAll(false);
                  closeEditor();
                  setSelectedColorId(null);
                  setSelectedTextCardId(null);
                  onChange({});
                }}
                className={`min-h-[32px] px-1.5 font-mono text-[11px] font-medium transition ${focusRingClass} ${
                  confirmClearAll
                    ? "border border-rose-500/60 bg-rose-500/15 text-rose-200"
                    : "text-hub-muted underline decoration-dotted underline-offset-4 hover:text-hub-text"
                }`}
              >
                {confirmClearAll ? "Confirm clear?" : "Clear all"}
              </button>
            )}
          </div>

          <p className="text-xs leading-snug text-hub-muted">
            {needsTextCards
              ? "Drag or tap a colour or label, then tap a target."
              : "Drag or tap a colour, then tap a target on the picture."}
          </p>

          <ColorPaletteBar
            palette={question.palette}
            selectedId={selectedColorId}
            onSelect={(id) => {
              setSelectedColorId(id);
              if (id) setSelectedTextCardId(null);
            }}
            onDragStartColor={(id) => {
              setDragPayload({ kind: "color", colorId: id });
              setSelectedColorId(null);
              setSelectedTextCardId(null);
            }}
            onDragEnd={() => {
              setDragPayload(null);
              setDragOverZoneId(null);
            }}
          />

          {needsTextCards && (
            <TextCardTray
              cards={textCards}
              selectedCardId={selectedTextCardId}
              draft={newCardDraft}
              onDraftChange={setNewCardDraft}
              onAddCard={handleAddTextCard}
              onSelectCard={(id) => {
                setSelectedTextCardId(id);
                if (id) setSelectedColorId(null);
              }}
              onEditCard={handleEditTextCard}
              onRemoveCard={handleRemoveTextCard}
              onDragStartText={(text) => {
                setDragPayload({ kind: "text", text });
                setSelectedTextCardId(null);
                setSelectedColorId(null);
              }}
              onDragEnd={() => {
                setDragPayload(null);
                setDragOverZoneId(null);
              }}
            />
          )}

          {editingZone && (
            <ColorTextEditor
              inputId={editorInputId}
              label={zoneLabel(editingZone)}
              value={draftText}
              onChange={setDraftText}
              onSubmit={handleEditorSubmit}
              onClose={closeEditor}
            />
          )}
        </aside>
      }
    />
  );
}
