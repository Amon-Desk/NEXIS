"use client";

import {
  swissCompactInputClass,
  swissFocusRing,
  swissLabelClass,
  swissTagWarnClass,
} from "@/components/ui/swissStyles";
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
        <h3 className={swissLabelClass}>Nhãn</h3>
        <p className="text-xs text-hub-muted">
          Chọn điểm mà mỗi nhãn trỏ tới, hoặc để trống để biến nhãn đó thành
          nhãn nhiễu. Nhãn ví dụ bị khoá trong giao diện học sinh.
        </p>
        <ul className="space-y-2">
          {question.labels.map((label) => (
            <li
              key={label.id}
              className="flex flex-wrap items-center gap-2 rounded-[2px] border border-hub-border bg-hub-bg p-2"
            >
              <span className="text-sm font-medium text-hub-text">
                {label.text}
              </span>
              {label.isExample && (
                <span className={swissTagWarnClass}>Ví dụ</span>
              )}
              <select
                aria-label={`Điểm cho nhãn ${label.text}`}
                value={question.answers[label.id] ?? ""}
                onChange={(event) => assign(label.id, event.target.value)}
                className={`${swissCompactInputClass} sm:ml-auto sm:w-44`}
              >
                <option value="">Không chấm (nhãn nhiễu)</option>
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
        <h3 className={swissLabelClass}>Điểm ({question.targets.length})</h3>
        <ul className="space-y-2">
          {question.targets.map((target, index) => {
            const selected = selectedId === target.id;
            return (
              <li
                key={target.id}
                className={`space-y-2 rounded-[2px] border p-2 transition-colors duration-150 ${
                  selected
                    ? "border-hub-accent bg-hub-accent/5"
                    : "border-hub-border bg-hub-bg"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelect(target.id)}
                    className={`rounded-[2px] text-left text-sm font-medium text-hub-text transition-colors duration-150 hover:text-hub-accent ${swissFocusRing}`}
                  >
                    {targetLetter(index)} · {targetName(target.note, index)}
                  </button>
                  <button
                    type="button"
                    onClick={() => onReplace(removePin(question, target.id))}
                    className={`rounded-[2px] font-mono text-[10px] tracking-[0.1em] text-rose-300 uppercase transition-colors duration-150 hover:text-rose-200 ${swissFocusRing}`}
                  >
                    Xoá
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

                <label className="block space-y-1">
                  <span className={swissLabelClass}>
                    Ghi chú (hiện khi xem lại)
                  </span>
                  <input
                    value={target.note ?? ""}
                    onChange={(event) => setNote(target.id, event.target.value)}
                    placeholder="vd. bạn gái đội mũ đỏ"
                    className={swissCompactInputClass}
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
