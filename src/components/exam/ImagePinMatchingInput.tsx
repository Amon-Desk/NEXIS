"use client";

import { useState, type DragEvent } from "react";
import MediaImage from "@/components/ui/MediaImage";
import { focusRingClass } from "@/components/ui/styles";
import { swissActiveGlowClass } from "@/components/ui/swissStyles";
import { scorablePinLabels, targetLetter } from "@/lib/imageScoring";
import type { ImagePinMatchingQuestion, ImagePinTarget } from "@/types/exam";

interface ImagePinMatchingInputProps {
  question: ImagePinMatchingQuestion;
  /** Storage key or resolved URL of the picture; resolved by `MediaImage`. */
  imagePath: string | undefined;
  value: Record<string, string>;
  onChange: (value: Record<string, string>) => void;
}

interface PinTargetProps {
  target: ImagePinTarget;
  index: number;
  /** Fixed label of an example pin, when the pin is an example. */
  exampleText: string | undefined;
  /** Label currently shown on the pin (example or student placement). */
  occupiedText: string | undefined;
  hovered: boolean;
  awaitingLabel: boolean;
  onActivate: () => void;
  onDragOver: () => void;
  onDragLeave: () => void;
  onDrop: (event: DragEvent<HTMLButtonElement>) => void;
}

/**
 * HUD visibility over busy photos: opaque pins by default, a bright emerald
 * ring while a name is waiting to be placed, solid jade once assigned.
 */
function pinClass(
  isExample: boolean,
  occupied: boolean,
  hovered: boolean,
  awaitingLabel: boolean,
): string {
  if (isExample) return "border-amber-300 bg-amber-400 text-amber-950";
  if (occupied) return "border-hub-accent bg-hub-accent text-hub-accent-fg";
  if (hovered) {
    return "border-sky-200 bg-sky-500 text-white ring-4 ring-sky-400/40";
  }
  if (awaitingLabel) {
    return "border-hub-accent bg-hub-accent text-hub-accent-fg ring-4 ring-hub-accent/40";
  }
  return "border-hub-border bg-hub-bg text-hub-text hover:border-hub-accent";
}

/** One numbered pin positioned over the picture. */
function PinTarget({
  target,
  index,
  exampleText,
  occupiedText,
  hovered,
  awaitingLabel,
  onActivate,
  onDragOver,
  onDragLeave,
  onDrop,
}: PinTargetProps) {
  const isExample = exampleText !== undefined;
  const letter = targetLetter(index);
  const label = isExample
    ? `Example: ${exampleText} at position ${letter}`
    : occupiedText
      ? `Position ${letter}: ${occupiedText}. Press to remove the name`
      : `Position ${letter}`;
  // Awaiting pins pulse and grow so the student sees where a name can go.
  const raised = hovered || awaitingLabel;

  return (
    <button
      type="button"
      disabled={isExample}
      aria-label={label}
      onClick={onActivate}
      onDragOver={(event) => {
        if (isExample) return;
        event.preventDefault();
        onDragOver();
      }}
      onDragLeave={onDragLeave}
      onDrop={(event) => {
        if (isExample) return;
        onDrop(event);
      }}
      className={`absolute flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-xs font-bold shadow-md transition select-none ${
        raised ? "z-10 scale-110" : "z-0"
      } ${awaitingLabel ? "animate-pulse" : ""} ${pinClass(
        isExample,
        Boolean(occupiedText),
        hovered,
        awaitingLabel,
      )} ${focusRingClass}`}
      style={{ left: `${target.x}%`, top: `${target.y}%` }}
    >
      {letter}
      {occupiedText && (
        <span
          className={`absolute top-full left-1/2 mt-1 max-w-36 -translate-x-1/2 truncate rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap shadow ${
            isExample
              ? "border-amber-300 bg-amber-950 text-amber-100"
              : "border-hub-accent bg-hub-bg text-hub-accent"
          }`}
        >
          {occupiedText}
          {isExample ? " · Example" : ""}
        </span>
      )}
    </button>
  );
}

/**
 * Listen-and-draw-lines picture task: drag name chips onto numbered pins. On
 * desktop the picture sits in the left column of the shared exam split grid and
 * the name bank in the right column, which stays in view while a tall picture
 * scrolls.
 */
export default function ImagePinMatchingInput({
  question,
  imagePath,
  value,
  onChange,
}: ImagePinMatchingInputProps) {
  const [selectedLabelId, setSelectedLabelId] = useState<string | null>(null);
  const [dragLabelId, setDragLabelId] = useState<string | null>(null);
  const [dragOverTargetId, setDragOverTargetId] = useState<string | null>(null);

  // Example pins are locked and always show their fixed label.
  const exampleTargetIds = new Set<string>();
  const exampleByTarget = new Map<string, string>();
  for (const label of question.labels) {
    if (!label.isExample) continue;
    const targetId = question.answers[label.id];
    if (targetId) {
      exampleTargetIds.add(targetId);
      exampleByTarget.set(targetId, label.text);
    }
  }

  // Only placements that still point at an existing, non-example pin count.
  const placements: Record<string, string> = {};
  const labelIdByTarget = new Map<string, string>();
  for (const label of question.labels) {
    if (label.isExample) continue;
    const targetId = value[label.id];
    if (!targetId || exampleTargetIds.has(targetId)) continue;
    if (!question.targets.some((target) => target.id === targetId)) continue;
    placements[label.id] = targetId;
    labelIdByTarget.set(targetId, label.id);
  }

  const chips = question.labels.filter((label) => !label.isExample);
  const placedCount = Object.keys(placements).length;
  const scorableCount = scorablePinLabels(question).length;

  function placeLabel(labelId: string, targetId: string) {
    const label = chips.find((item) => item.id === labelId);
    if (!label) return;
    if (exampleTargetIds.has(targetId)) return;
    if (!question.targets.some((target) => target.id === targetId)) return;

    const next: Record<string, string> = {};
    for (const [otherLabelId, otherTargetId] of Object.entries(placements)) {
      if (otherLabelId === labelId) continue;
      if (otherTargetId === targetId) continue;
      next[otherLabelId] = otherTargetId;
    }
    next[labelId] = targetId;
    setSelectedLabelId(null);
    onChange(next);
  }

  function removeLabel(labelId: string) {
    if (!(labelId in placements)) return;
    const next = { ...placements };
    delete next[labelId];
    onChange(next);
  }

  function handleChipClick(labelId: string) {
    if (labelId in placements) {
      removeLabel(labelId);
      return;
    }
    setSelectedLabelId((current) => (current === labelId ? null : labelId));
  }

  function handleTargetClick(targetId: string) {
    if (exampleTargetIds.has(targetId)) return;
    const occupant = labelIdByTarget.get(targetId);
    if (occupant) {
      removeLabel(occupant);
      return;
    }
    if (selectedLabelId) placeLabel(selectedLabelId, targetId);
  }

  function handleDrop(event: DragEvent<HTMLButtonElement>, targetId: string) {
    event.preventDefault();
    const labelId = event.dataTransfer.getData("text/plain") || dragLabelId;
    setDragOverTargetId(null);
    setDragLabelId(null);
    if (labelId) placeLabel(labelId, targetId);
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
      {/* Left column: the picture with its pins. The overlay shares the exact
          picture box (no padding, no offset), so percent pins stay true. */}
      <div className="relative w-full rounded-lg border border-zinc-800 bg-zinc-950">
        <MediaImage
          path={imagePath}
          alt="Picture for this question"
          draggable={false}
          className="block h-auto w-full rounded-lg select-none"
        />

        <div className="absolute inset-0">
          {question.targets.map((target, index) => {
            const exampleText = exampleByTarget.get(target.id);
            const studentLabelId = labelIdByTarget.get(target.id);
            const studentLabel = studentLabelId
              ? chips.find((label) => label.id === studentLabelId)
              : undefined;
            const occupiedText = exampleText ?? studentLabel?.text;

            return (
              <PinTarget
                key={target.id}
                target={target}
                index={index}
                exampleText={exampleText}
                occupiedText={occupiedText}
                hovered={dragOverTargetId === target.id}
                awaitingLabel={Boolean(selectedLabelId) && !occupiedText}
                onActivate={() => handleTargetClick(target.id)}
                onDragOver={() => setDragOverTargetId(target.id)}
                onDragLeave={() =>
                  setDragOverTargetId((current) =>
                    current === target.id ? null : current,
                  )
                }
                onDrop={(event) => handleDrop(event, target.id)}
              />
            );
          })}
        </div>
      </div>

      {/* Right column: instructions, progress and the name bank, sticky so a
          tall picture can be scrolled while every name stays reachable. */}
      <div className="exam-panel min-w-0 space-y-3 lg:sticky lg:top-4">
        <p className="text-sm text-zinc-400">
          Drag a name onto a pin on the picture, or tap a name and then tap a
          pin. Tap a name or a placed pin again to take it back.
        </p>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-zinc-400">
            Placed {placedCount}/{scorableCount} names
          </p>
          {placedCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setSelectedLabelId(null);
                onChange({});
              }}
              className={`rounded text-xs font-medium text-zinc-400 underline decoration-dotted underline-offset-4 transition hover:text-zinc-200 ${focusRingClass}`}
            >
              Clear all
            </button>
          )}
        </div>

        <ul className="flex flex-wrap gap-2">
          {chips.map((label) => {
            const placed = label.id in placements;
            const selected = selectedLabelId === label.id;
            const targetIndex = placed
              ? question.targets.findIndex(
                  (target) => target.id === placements[label.id],
                )
              : -1;

            return (
              <li key={label.id}>
                <button
                  type="button"
                  draggable
                  aria-pressed={selected}
                  onClick={() => handleChipClick(label.id)}
                  onDragStart={(event) => {
                    event.dataTransfer.setData("text/plain", label.id);
                    event.dataTransfer.effectAllowed = "move";
                    setDragLabelId(label.id);
                    setSelectedLabelId(null);
                  }}
                  onDragEnd={() => setDragLabelId(null)}
                  className={`inline-flex min-h-[44px] cursor-grab items-center rounded-none border px-3 py-1.5 text-sm font-medium transition-colors duration-150 select-none active:translate-y-px ${focusRingClass} ${
                    selected
                      ? `border-hub-accent bg-hub-accent font-semibold text-hub-accent-fg ${swissActiveGlowClass}`
                      : placed
                        ? "border-hub-accent/50 bg-hub-accent/10 text-hub-accent"
                        : "border-hub-border bg-hub-bg text-hub-text hover:border-hub-accent/60 hover:bg-hub-surface-hover"
                  }`}
                >
                  <span>{label.text}</span>
                  {placed && targetIndex >= 0 && (
                    <span
                      className={`ml-1.5 rounded-none px-1.5 py-0.5 font-mono text-xs ${
                        selected
                          ? "bg-hub-accent-fg/15 text-hub-accent-fg"
                          : "bg-hub-accent/15 text-hub-accent"
                      }`}
                    >
                      {targetLetter(targetIndex)}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
