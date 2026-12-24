"use client";

import type { ReactNode } from "react";
import { focusRingClass, inputClass } from "@/components/ui/styles";
import { cleanStem } from "@/lib/questionText";
import BookThumb from "./BookThumb";
import type { ChoiceRowProps } from "./rowTypes";
import {
  numberClass,
  optionIdleClass,
  optionSelectedClass,
  rowClass,
  stemClass,
} from "./sheetStyles";

const LETTERS = "ABCDEFGHIJ";

export interface ToggleOption {
  id: string;
  label: string;
  ariaLabel: string;
}

interface ToggleRowProps {
  ordinal: number;
  stem: string;
  options: ToggleOption[];
  value: string;
  onChange: (value: string) => void;
  /** `symbol` renders big ✓/✗ buttons, `word` a segmented Yes/No pair. */
  tone?: "symbol" | "word";
  thumb?: ReactNode;
}

function thumbFor(media: ChoiceRowProps["media"], ordinal: number) {
  if (!media.path) return undefined;
  return (
    <BookThumb
      path={media.path}
      crop={media.crop}
      size={media.size}
      ordinal={ordinal}
      zoomable={media.zoomable}
    />
  );
}

/** Segmented Yes/No pair or big ✓/✗ buttons on the right of the stem. */
export function ToggleRow({
  ordinal,
  stem,
  options,
  value,
  onChange,
  tone = "word",
  thumb,
}: ToggleRowProps) {
  const symbol = tone === "symbol";
  return (
    <li className={rowClass}>
      {thumb}
      <span className={numberClass}>{ordinal}</span>
      <p className={stemClass}>{stem}</p>
      {symbol ? (
        <div className="flex shrink-0 items-center gap-2">
          {options.map((option) => {
            const selected = value === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={selected}
                aria-label={option.ariaLabel}
                onClick={() => onChange(selected ? "" : option.id)}
                className={`inline-flex min-h-[48px] min-w-[52px] items-center justify-center rounded-lg border-2 text-2xl font-bold transition active:translate-y-px ${focusRingClass} ${
                  selected ? optionSelectedClass : optionIdleClass
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="flex shrink-0 overflow-hidden rounded-lg border-2 border-zinc-700">
          {options.map((option, index) => {
            const selected = value === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={selected}
                aria-label={option.ariaLabel}
                onClick={() => onChange(selected ? "" : option.id)}
                className={`min-h-[44px] min-w-[68px] px-3 text-sm font-bold transition focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-inset focus-visible:outline-none active:translate-y-px ${
                  index > 0 ? "border-l-2 border-zinc-700" : ""
                } ${
                  selected
                    ? "bg-emerald-500/25 text-emerald-200"
                    : "bg-zinc-950/60 text-zinc-100 hover:bg-zinc-800/70"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      )}
    </li>
  );
}

function isTickOption(option: { id: string; text: string }): boolean {
  const text = (option.text || option.id).trim().toLowerCase();
  return text === "✓" || text === "✔" || text === "tick";
}

/** ✓/✗ row: big symbol buttons on the right, no long labels needed. */
export function TickCrossRow({
  question,
  ordinal,
  value,
  onChange,
  media,
}: ChoiceRowProps) {
  return (
    <ToggleRow
      ordinal={ordinal}
      stem={cleanStem(question.prompt)}
      value={value}
      onChange={onChange}
      tone="symbol"
      thumb={thumbFor(media, ordinal)}
      options={question.options.map((option) => ({
        id: option.id,
        label: option.text || option.id,
        ariaLabel: isTickOption(option) ? "Tick" : "Cross",
      }))}
    />
  );
}

/** Yes/No row for two-word multiple choice questions. */
export function YesNoRow({
  question,
  ordinal,
  value,
  onChange,
  media,
}: ChoiceRowProps) {
  return (
    <ToggleRow
      ordinal={ordinal}
      stem={cleanStem(question.prompt)}
      value={value}
      onChange={onChange}
      thumb={thumbFor(media, ordinal)}
      options={question.options.map((option) => {
        const label = option.text || option.id;
        const text = label.charAt(0).toUpperCase() + label.slice(1);
        return { id: option.id, label: text, ariaLabel: text };
      })}
    />
  );
}

/** Text multiple choice: stem followed by compact lettered option buttons. */
export function LetteredChoiceRow({
  question,
  ordinal,
  value,
  onChange,
  media,
}: ChoiceRowProps) {
  return (
    <li className="px-3 py-2.5 sm:px-4">
      <div className="flex items-start gap-2.5">
        {thumbFor(media, ordinal)}
        <span className={numberClass}>{ordinal}</span>
        <p className={`${stemClass} pt-0.5`}>{cleanStem(question.prompt)}</p>
      </div>
      <div className="mt-2 space-y-1.5 sm:pl-10">
        {question.options.map((option, index) => {
          const selected = value === option.id;
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(selected ? "" : option.id)}
              className={`flex min-h-[44px] w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-sm transition active:translate-y-px ${focusRingClass} ${
                selected ? optionSelectedClass : optionIdleClass
              }`}
            >
              <span
                className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-xs font-bold ${
                  selected
                    ? "border-emerald-300 text-emerald-200"
                    : "border-zinc-600 text-zinc-300"
                }`}
              >
                {LETTERS[index] ?? index + 1}
              </span>
              <span className="min-w-0 flex-1 whitespace-pre-line">
                {option.text || option.id}
              </span>
            </button>
          );
        })}
      </div>
    </li>
  );
}

/** Long option lists collapse into one compact dropdown row. */
export function SelectChoiceRow({
  question,
  ordinal,
  value,
  onChange,
  media,
}: ChoiceRowProps) {
  return (
    <li className={rowClass}>
      {thumbFor(media, ordinal)}
      <span className={numberClass}>{ordinal}</span>
      <p className={stemClass}>{cleanStem(question.prompt)}</p>
      <select
        aria-label={`Answer ${ordinal}`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`${inputClass} shrink-0 sm:w-56`}
      >
        <option value="">— Choose —</option>
        {question.options.map((option, index) => (
          <option key={option.id} value={option.id}>
            {LETTERS[index] ?? index + 1}. {option.text || option.id}
          </option>
        ))}
      </select>
    </li>
  );
}
