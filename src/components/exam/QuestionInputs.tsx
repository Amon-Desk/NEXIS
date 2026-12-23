"use client";

import { inputClass, optionBaseClass } from "@/components/ui/styles";
import { getMediaUrl } from "@/lib/media";
import type {
  MatchingQuestion,
  McqQuestion,
  TrueFalseQuestion,
} from "@/types/exam";

/** Shared props for every question input widget. */
export interface QuestionInputProps<T> {
  value: T;
  onChange: (value: T) => void;
}

/** Single-choice list with optional option images. */
export function McqInput({
  question,
  value,
  onChange,
}: QuestionInputProps<string> & { question: McqQuestion }) {
  return (
    <ul className="space-y-2">
      {question.options.map((option) => {
        const selected = value === option.id;
        const imageUrl = getMediaUrl(option.imagePath);

        return (
          <li key={option.id}>
            <button
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option.id)}
              className={`${optionBaseClass} ${
                selected
                  ? "border-emerald-500 bg-emerald-500/10 text-zinc-100 shadow-[0_1px_0_0_#065f46]"
                  : "border-zinc-800 bg-zinc-950/40 text-zinc-200 hover:border-zinc-600 hover:bg-zinc-800/60"
              }`}
            >
              <span
                aria-hidden="true"
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                  selected ? "border-emerald-400" : "border-zinc-600"
                }`}
              >
                {selected && (
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                )}
              </span>
              {imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={imageUrl}
                  alt={`Lựa chọn ${option.text || option.id}`}
                  className="h-16 w-16 rounded object-cover"
                />
              )}
              {option.text && <span>{option.text}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Two toggle buttons using custom labels or Đúng/Sai. */
export function TrueFalseInput({
  question,
  value,
  onChange,
}: QuestionInputProps<string> & { question: TrueFalseQuestion }) {
  const labels: [string, string] = question.labels ?? ["Đúng", "Sai"];
  const choices: { id: "true" | "false"; label: string }[] = [
    { id: "true", label: labels[0] },
    { id: "false", label: labels[1] },
  ];

  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      {choices.map((choice) => {
        const selected = value === choice.id;
        return (
          <button
            key={choice.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(choice.id)}
            className={`min-h-[44px] w-full rounded-lg border px-4 py-2.5 text-sm font-medium transition active:translate-y-px sm:w-auto sm:min-w-36 ${
              selected
                ? "border-emerald-500 bg-emerald-600 text-white shadow-[0_2px_0_0_#065f46]"
                : "border-zinc-800 bg-zinc-950/40 text-zinc-200 hover:border-zinc-600 hover:bg-zinc-800/60"
            }`}
          >
            {choice.label}
          </button>
        );
      })}
    </div>
  );
}

/** Free-text input for fill-in-the-blank questions. */
export function FillBlankInput({
  value,
  onChange,
}: QuestionInputProps<string>) {
  return (
    <input
      type="text"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder="Nhập câu trả lời..."
      aria-label="Câu trả lời"
      autoComplete="off"
      className={`${inputClass} sm:max-w-md`}
    />
  );
}

/** One dropdown per left item, storing leftId -> rightId pairs. */
export function MatchingInput({
  question,
  value,
  onChange,
}: QuestionInputProps<Record<string, string>> & {
  question: MatchingQuestion;
}) {
  function handleSelect(leftId: string, rightId: string) {
    const next = { ...value };
    if (rightId) {
      next[leftId] = rightId;
    } else {
      delete next[leftId];
    }
    onChange(next);
  }

  return (
    <ul className="space-y-2">
      {question.leftItems.map((left) => {
        const selected = Boolean(value[left.id]);
        return (
          <li
            key={left.id}
            className={`flex flex-col gap-2 rounded-lg border p-3 text-sm transition-colors sm:flex-row sm:items-center sm:justify-between ${
              selected
                ? "border-emerald-500/40 bg-emerald-500/5"
                : "border-zinc-800 bg-zinc-950/40"
            }`}
          >
            <span className="font-medium text-zinc-200">{left.text}</span>
            <select
              aria-label={`Ghép cho ${left.text}`}
              value={value[left.id] ?? ""}
              onChange={(event) => handleSelect(left.id, event.target.value)}
              className={`${inputClass} sm:w-64 sm:shrink-0`}
            >
              <option value="">-- Chọn --</option>
              {question.rightItems.map((right) => (
                <option key={right.id} value={right.id}>
                  {right.text}
                </option>
              ))}
            </select>
          </li>
        );
      })}
    </ul>
  );
}
