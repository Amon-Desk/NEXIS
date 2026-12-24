"use client";

import { useState, type DragEvent } from "react";
import PinTarget from "@/components/exam/PinTarget";
import MediaImage from "@/components/ui/MediaImage";
import { focusRingClass } from "@/components/ui/styles";
import { scorablePinLabels, targetLetter } from "@/lib/imageScoring";
import type { ImagePinMatchingQuestion } from "@/types/exam";

interface ImagePinMatchingInputProps {
  question: ImagePinMatchingQuestion;
  /** Storage key or resolved URL of the picture; resolved by `MediaImage`. */
  imagePath: string | undefined;
  value: Record<string, string>;
  onChange: (value: Record<string, string>) => void;
}

/** Listen-and-draw-lines picture task: drag name chips onto numbered pins. */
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
    <div className="space-y-3">
      <p className="text-sm text-zinc-400">
        Drag a name onto a pin on the picture, or tap a name and then tap a pin.
        Tap a name or a placed pin again to take it back.
      </p>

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

      <div className="space-y-2">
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
                  className={`inline-flex min-h-[44px] cursor-grab items-center rounded-lg border px-3 py-1.5 text-sm font-medium transition select-none active:translate-y-px ${focusRingClass} ${
                    selected
                      ? "border-emerald-400 bg-emerald-600 text-white shadow-[0_2px_0_0_#065f46]"
                      : placed
                        ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-200"
                        : "border-zinc-700 bg-zinc-950/60 text-zinc-100 hover:border-zinc-500 hover:bg-zinc-800/70"
                  }`}
                >
                  <span>{label.text}</span>
                  {placed && targetIndex >= 0 && (
                    <span className="ml-1.5 rounded bg-emerald-500/20 px-1.5 py-0.5 text-xs text-emerald-300">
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
