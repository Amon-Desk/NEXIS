"use client";

import MediaImage from "@/components/ui/MediaImage";
import { focusRingClass, inputClass, optionBaseClass } from "@/components/ui/styles";
import { swissActiveGlowClass } from "@/components/ui/swissStyles";
import type {
  MatchingQuestion,
  McqQuestion,
  TrueFalseQuestion,
} from "@/types/exam";
import { ExamTextInput } from "./AnswerSheet";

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

        return (
          <li key={option.id}>
            <button
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option.id)}
              className={`${optionBaseClass} ${focusRingClass} ${
                selected
                  ? `border-hub-accent bg-hub-accent/10 text-hub-text ${swissActiveGlowClass}`
                  : "border-hub-border bg-hub-bg text-hub-text hover:border-hub-accent/60 hover:bg-hub-surface-hover"
              }`}
            >
              <span
                aria-hidden="true"
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-none border ${
                  selected ? "border-hub-accent" : "border-hub-border"
                }`}
              >
                {selected && (
                  <span className="h-2.5 w-2.5 rounded-none bg-hub-accent" />
                )}
              </span>
              {option.imagePath && (
                <MediaImage
                  path={option.imagePath}
                  alt={`Choice ${option.text || option.id}`}
                  className="h-16 w-16 rounded-none object-cover"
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

/** Two toggle buttons using custom labels or True/False. */
export function TrueFalseInput({
  question,
  value,
  onChange,
}: QuestionInputProps<string> & { question: TrueFalseQuestion }) {
  const labels: [string, string] = question.labels ?? ["True", "False"];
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
            className={`min-h-[44px] w-full rounded-none border px-4 py-2.5 font-mono text-xs tracking-[0.08em] uppercase transition-colors duration-150 active:translate-y-px sm:w-auto sm:min-w-36 ${focusRingClass} ${
              selected
                ? `border-hub-accent bg-hub-accent font-semibold text-hub-accent-fg ${swissActiveGlowClass}`
                : "border-hub-border bg-hub-bg text-hub-text hover:border-hub-accent hover:bg-hub-surface-hover"
            }`}
          >
            {choice.label}
          </button>
        );
      })}
    </div>
  );
}

/** Free-text input for fill-in-the-blank or long-form writing questions. */
export function FillBlankInput({
  value,
  onChange,
  multiline = false,
}: QuestionInputProps<string> & { multiline?: boolean }) {
  if (multiline) {
    return (
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={8}
        enterKeyHint="enter"
        autoComplete="off"
        autoCapitalize="sentences"
        spellCheck={false}
        aria-label="Bài viết"
        placeholder="Nhập bài viết của bạn tại đây… (nhấn Enter để xuống dòng)"
        className={`${inputClass} min-h-[200px] w-full resize-y px-3 py-2.5 text-[15px] leading-6 whitespace-pre-wrap break-words`}
      />
    );
  }
  return (
    <ExamTextInput
      value={value}
      onValueChange={onChange}
      placeholder="Type your answer..."
      aria-label="Answer"
      boxClassName={`${inputClass} sm:max-w-md`}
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
            className={`flex flex-col gap-2 rounded-none border p-3 text-sm transition-colors sm:flex-row sm:items-center sm:justify-between ${
              selected
                ? "border-hub-accent/50 bg-hub-accent/5"
                : "border-hub-border bg-hub-bg"
            }`}
          >
            <span className="font-medium text-hub-text">{left.text}</span>
            <select
              aria-label={`Match for ${left.text}`}
              value={value[left.id] ?? ""}
              onChange={(event) => handleSelect(left.id, event.target.value)}
              className={`${inputClass} sm:w-64 sm:shrink-0`}
            >
              <option value="">-- Choose --</option>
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
