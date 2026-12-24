"use client";

import { inputClass } from "@/components/ui/styles";
import { clampPercent } from "@/lib/coords";
import { removePin, replacePin, targetName } from "@/lib/examEdit";
import { targetLetter } from "@/lib/imageScoring";
import type { ImagePinMatchingQuestion } from "@/types/exam";
import PercentField from "./PercentField";

interface PinEditorPanelProps {
  question: ImagePinMatchingQuestion;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onReplace: (next: ImagePinMatchingQuestion) => void;
}

/** Side panel for pin-matching questions: labels to pins, pin coordinates. */
export default function PinEditorPanel({
  question,
  selectedId,
  onSelect,
  onReplace,
}: PinEditorPanelProps) {
  function setNote(targetId: string, rawNote: string) {
    const note = rawNote.trim() ? rawNote : undefined;
    onReplace(replacePin(question, targetId, { note }));
  }

  function assign(labelId: string, targetId: string) {
    const answers: Record<string, string> = {};
    for (const [key, value] of Object.entries(question.answers)) {
      if (key === labelId) continue;
      // One label per pin: drop any other label already pointing at the target.
      if (targetId && value === targetId) continue;
      answers[key] = value;
    }
    if (targetId) answers[labelId] = targetId;
    onReplace({ ...question, answers });
  }

  return (
    <div className="space-y-4">
      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-zinc-100">Labels</h3>
        <p className="text-xs text-zinc-500">
          Choose the pin each label belongs to, or leave it untested to make
          it a distractor. Example labels are locked in the student view.
        </p>
        <ul className="space-y-2">
          {question.labels.map((label) => (
            <li
              key={label.id}
              className="flex flex-wrap items-center gap-2 rounded-lg border border-zinc-800 p-2"
            >
              <span className="text-sm font-medium text-zinc-100">
                {label.text}
              </span>
              {label.isExample && (
                <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 uppercase">
                  Example
                </span>
              )}
              <select
                aria-label={`Pin for ${label.text}`}
                value={question.answers[label.id] ?? ""}
                onChange={(event) => assign(label.id, event.target.value)}
                className={`${inputClass} min-h-[36px] px-2 py-1.5 text-xs sm:ml-auto sm:w-44`}
              >
                <option value="">Not tested (distractor)</option>
                {question.targets.map((target, index) => (
                  <option key={target.id} value={target.id}>
                    {targetLetter(index)} · {targetName(target.note, index)}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-zinc-100">
          Pins ({question.targets.length})
        </h3>
        <ul className="space-y-2">
          {question.targets.map((target, index) => {
            const selected = selectedId === target.id;
            return (
              <li
                key={target.id}
                className={`space-y-2 rounded-lg border p-2 ${
                  selected
                    ? "border-emerald-500/60 bg-emerald-500/5"
                    : "border-zinc-800"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelect(target.id)}
                    className="text-left text-sm font-medium text-zinc-100 hover:text-emerald-300"
                  >
                    {targetLetter(index)} · {targetName(target.note, index)}
                  </button>
                  <button
                    type="button"
                    onClick={() => onReplace(removePin(question, target.id))}
                    className="text-xs font-medium text-rose-300 hover:text-rose-200"
                  >
                    Remove
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <PercentField
                    label="X %"
                    value={target.x}
                    onChange={(x) =>
                      onReplace(
                        replacePin(question, target.id, { x: clampPercent(x) }),
                      )
                    }
                  />
                  <PercentField
                    label="Y %"
                    value={target.y}
                    onChange={(y) =>
                      onReplace(
                        replacePin(question, target.id, { y: clampPercent(y) }),
                      )
                    }
                  />
                </div>

                <label className="block text-xs font-medium text-zinc-400">
                  Note (shown in review)
                  <input
                    value={target.note ?? ""}
                    onChange={(event) => setNote(target.id, event.target.value)}
                    placeholder="e.g. the girl in the red hat"
                    className={`${inputClass} mt-1 min-h-[36px] px-2 py-1.5 text-xs`}
                  />
                </label>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
