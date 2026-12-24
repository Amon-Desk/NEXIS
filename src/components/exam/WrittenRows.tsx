"use client";

import { focusRingClass, inputClass } from "@/components/ui/styles";
import { cleanStem, scrambleStem, scrambleTiles } from "@/lib/questionText";
import type { MatchingQuestion } from "@/types/exam";
import BookThumb from "./BookThumb";
import ExamTextInput from "./ExamTextInput";
import type { RowMedia, WrittenRowProps } from "./rowTypes";
import { numberClass, rowClass, stemClass } from "./sheetStyles";

function thumbFor(media: RowMedia, ordinal: number) {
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

/** One written gap: number, stem and a clean text box. */
export function FillBlankRow({
  question,
  ordinal,
  value,
  onChange,
  media,
}: WrittenRowProps) {
  const inputId = `answer-${question.id}`;
  return (
    <li className={rowClass}>
      {thumbFor(media, ordinal)}
      <span className={numberClass}>{ordinal}</span>
      <label htmlFor={inputId} className={`${stemClass} cursor-text`}>
        {cleanStem(question.prompt)}
      </label>
      <ExamTextInput
        id={inputId}
        value={value}
        onValueChange={onChange}
        aria-label={`Answer ${ordinal}`}
        placeholder="Type your answer"
        boxClassName={`${inputClass} sm:w-56 sm:shrink-0`}
      />
    </li>
  );
}

/** Indexes of the letter tiles the student already typed. */
function usedTiles(tiles: string[], value: string): Set<number> {
  const remaining = tiles.map((tile) => tile.toLowerCase());
  const used = new Set<number>();
  for (const char of value.toLowerCase()) {
    const index = remaining.indexOf(char);
    if (index < 0) continue;
    remaining[index] = "";
    used.add(index);
  }
  return used;
}

/** Scrambled word row: tappable letter tiles beside the answer box. */
export function UnscrambleRow({
  question,
  ordinal,
  value,
  onChange,
  media,
}: WrittenRowProps) {
  const tiles = scrambleTiles(question.prompt) ?? [];
  const stem = scrambleStem(question.prompt);
  const used = usedTiles(tiles, value);
  return (
    <li className={rowClass}>
      {thumbFor(media, ordinal)}
      <span className={numberClass}>{ordinal}</span>
      {stem && <p className={stemClass}>{stem}</p>}
      <ul className="flex flex-wrap gap-1.5">
        {tiles.map((tile, index) => (
          <li key={`${tile}-${index}`}>
            <button
              type="button"
              disabled={used.has(index)}
              aria-label={`Letter ${tile}`}
              onClick={() => onChange(value + tile.toLowerCase())}
              className={`inline-flex h-11 w-11 items-center justify-center rounded-lg border-2 text-base font-bold uppercase transition active:translate-y-px ${focusRingClass} ${
                used.has(index)
                  ? "border-zinc-800 bg-zinc-950/40 text-zinc-600"
                  : "border-zinc-600 bg-zinc-950 text-zinc-100 hover:border-emerald-400 hover:text-emerald-300"
              }`}
            >
              {tile}
            </button>
          </li>
        ))}
      </ul>
      <ExamTextInput
        value={value}
        onValueChange={onChange}
        aria-label={`Answer ${ordinal}`}
        placeholder="Type the word"
        boxClassName={`${inputClass} sm:w-48 sm:shrink-0`}
      />
    </li>
  );
}

interface MatchingRowProps {
  question: MatchingQuestion;
  ordinal: number;
  value: Record<string, string>;
  onChange: (value: Record<string, string>) => void;
}

/** Legacy matching question: one dropdown per left-hand item. */
export function MatchingRow({
  question,
  ordinal,
  value,
  onChange,
}: MatchingRowProps) {
  function choose(leftId: string, rightId: string) {
    const next = { ...value };
    if (rightId) next[leftId] = rightId;
    else delete next[leftId];
    onChange(next);
  }

  return (
    <li className="px-3 py-2.5 sm:px-4">
      <div className="flex items-start gap-2.5">
        <span className={numberClass}>{ordinal}</span>
        <div className="min-w-0 flex-1 space-y-2">
          <p className={stemClass}>{cleanStem(question.prompt)}</p>
          <ul className="space-y-1.5">
            {question.leftItems.map((left) => (
              <li key={left.id} className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1 font-serif text-[15px] leading-6 text-zinc-200">
                  {left.text}
                </span>
                <select
                  aria-label={`Match for ${left.text}`}
                  value={value[left.id] ?? ""}
                  onChange={(event) => choose(left.id, event.target.value)}
                  className={`${inputClass} sm:w-72 sm:shrink-0`}
                >
                  <option value="">— Choose —</option>
                  {question.rightItems.map((right) => (
                    <option key={right.id} value={right.id}>
                      {right.text}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </li>
  );
}
