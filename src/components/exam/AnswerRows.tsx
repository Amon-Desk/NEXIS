"use client";

import type { ReactNode } from "react";
import MediaImage from "@/components/ui/MediaImage";
import { focusRingClass, inputClass } from "@/components/ui/styles";
import { swissActiveControlClass } from "@/components/ui/swissStyles";
import type { ClozePlan } from "@/lib/cloze";
import {
  cleanStem,
  escapeRegExp,
  isRedundantPrompt,
  scrambleStem,
  scrambleTiles,
} from "@/lib/questionText";
import type {
  MatchingQuestion,
  UserAnswer,
  UserAnswersMap,
} from "@/types/exam";
import {
  ExamTextInput,
  gapInputClass,
  numberClass,
  optionIdleClass,
  optionSelectedClass,
  rowClass,
  stemClass,
  type ChoiceRowProps,
  type RowMedia,
  type WrittenRowProps,
} from "./AnswerSheet";
import { BookThumb } from "./BookMedia";
import CroppedImage from "./CroppedImage";

const LETTERS = "ABCDEFGHIJ";
const PICTURE_LETTERS = "ABCDEF";

/** Thumbnail of one row; a shared page is drawn by the surrounding split. */
function thumbFor(media: RowMedia, ordinal: number) {
  if (!media.path) return undefined;
  return (
    <BookThumb
      path={media.path}
      size={media.size}
      ordinal={ordinal}
      zoomable={media.zoomable}
    />
  );
}

/* -------------------------------------------------------------------------
 * Choice rows
 * ---------------------------------------------------------------------- */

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
  flagControl?: ReactNode;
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
  flagControl,
}: ToggleRowProps) {
  const symbol = tone === "symbol";
  const showStem = !isRedundantPrompt(stem);
  return (
    <li className={rowClass}>
      {thumb}
      <span className={numberClass}>{ordinal}</span>
      {showStem ? (
        <p className={stemClass}>{stem}</p>
      ) : (
        <div className="min-w-0 flex-1" />
      )}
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
                onClick={() => onChange(option.id)}
                className={`inline-flex min-h-[44px] min-w-[48px] items-center justify-center border text-xl font-bold transition active:translate-y-px ${focusRingClass} ${
                  selected ? optionSelectedClass : optionIdleClass
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="flex shrink-0 overflow-hidden rounded-lg border border-hub-border">
          {options.map((option, index) => {
            const selected = value === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={selected}
                aria-label={option.ariaLabel}
                onClick={() => onChange(option.id)}
                className={`relative min-h-[40px] min-w-[64px] px-3 font-mono text-xs font-bold uppercase transition-colors duration-150 focus-visible:z-20 focus-visible:ring-2 focus-visible:ring-hub-accent focus-visible:ring-inset focus-visible:outline-none active:translate-y-px ${
                  index > 0 ? "border-l border-hub-border" : ""
                } ${
                  selected
                    ? `z-10 ${swissActiveControlClass}`
                    : "z-0 bg-hub-bg text-hub-muted hover:bg-hub-surface-hover hover:text-hub-text"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      )}
      {flagControl && <div className="shrink-0">{flagControl}</div>}
    </li>
  );
}

function isTickOption(option: { id: string; text: string }): boolean {
  const text = (option.text || option.id).trim().toLowerCase();
  return text === "✓" || text === "✗" || text === "tick";
}

/** ✓/✗ row: big symbol buttons on the right, no long labels needed. */
export function TickCrossRow({
  question,
  ordinal,
  value,
  onChange,
  media,
  flagControl,
}: ChoiceRowProps) {
  return (
    <ToggleRow
      ordinal={ordinal}
      stem={cleanStem(question.prompt)}
      value={value}
      onChange={onChange}
      tone="symbol"
      thumb={thumbFor(media, ordinal)}
      flagControl={flagControl}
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
  flagControl,
}: ChoiceRowProps) {
  return (
    <ToggleRow
      ordinal={ordinal}
      stem={cleanStem(question.prompt)}
      value={value}
      onChange={onChange}
      thumb={thumbFor(media, ordinal)}
      flagControl={flagControl}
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
  eliminatedOptions,
  onToggleEliminate,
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
          const eliminated = !selected && (eliminatedOptions?.has(option.id) ?? false);
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={selected}
              title={
                onToggleEliminate
                  ? eliminated
                    ? "Chuột phải để bỏ gạch loại trừ"
                    : "Chuột phải để gạch loại trừ"
                  : undefined
              }
              onClick={() => onChange(option.id)}
              onContextMenu={(event) => {
                if (!onToggleEliminate) return;
                event.preventDefault();
                onToggleEliminate(option.id);
              }}
              className={`flex min-h-[44px] w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-sm transition-all duration-150 active:translate-y-px ${focusRingClass} ${
                selected
                  ? optionSelectedClass
                  : eliminated
                    ? "border-dashed border-hub-border/60 bg-hub-bg/40 text-hub-muted/50 opacity-55 hover:opacity-80"
                    : optionIdleClass
              }`}
            >
              <span
                className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border font-mono text-xs font-bold ${
                  selected
                    ? "border-hub-accent bg-hub-accent text-hub-accent-fg"
                    : "border-hub-border bg-hub-surface text-hub-muted"
                }`}
              >
                {LETTERS[index] ?? index + 1}
              </span>
              <span
                className={`min-w-0 flex-1 whitespace-pre-line ${
                  eliminated ? "line-through decoration-2" : ""
                }`}
              >
                {option.text || option.id}
              </span>
            </button>
          );
        })}
      </div>
    </li>
  );
}

/**
 * 1-tap letter button strip for matching tasks with 5–10 letter options (A–H).
 * Eliminates redundant "Question N" placeholders, shows duplicate/example
 * status at a glance, and keeps the flag button inline on the same row.
 */
export function LetterStripRow({
  question,
  ordinal,
  value,
  onChange,
  media,
  flagControl,
  usedOptionCounts,
  exampleUsed,
  eliminatedOptions,
  onToggleEliminate,
}: ChoiceRowProps) {
  const stem = cleanStem(question.prompt);
  const showStem = !isRedundantPrompt(question.prompt) && stem.length > 0;

  const strip = (
    <div
      role="group"
      aria-label={`Câu ${ordinal}`}
      className="flex min-w-0 flex-1 flex-wrap items-center gap-1"
    >
      {question.options.map((option, index) => {
        const letter = (option.text || LETTERS[index] || option.id).trim().toUpperCase();
        const optKey = option.id.toLowerCase();
        const selected = value === option.id;
        const eliminated = !selected && (eliminatedOptions?.has(option.id) ?? false);
        const totalUses = usedOptionCounts?.get(optKey) ?? 0;
        const isExample = exampleUsed?.has(optKey) ?? false;
        const isDup = selected && (totalUses > 1 || isExample);
        const usedElsewhere = !selected && totalUses > 0;

        const buttonTone = isDup
          ? "border-amber-400 bg-amber-400/20 text-amber-400 font-bold shadow-xs"
          : selected
            ? "border-hub-accent bg-hub-accent text-hub-accent-fg font-bold shadow-xs"
            : eliminated
              ? "border-dashed border-hub-border/60 bg-hub-bg/30 text-hub-muted/45 opacity-55 hover:opacity-80"
              : isExample
                ? "border-dashed border-hub-border bg-hub-bg/40 text-hub-muted/45 hover:border-hub-muted/60 hover:text-hub-muted"
                : usedElsewhere
                  ? "border-hub-border/70 bg-hub-bg/50 text-hub-muted/70 hover:border-hub-accent/50 hover:text-hub-text"
                  : optionIdleClass;

        const title = isDup
          ? isExample
            ? `${letter} là đáp án ví dụ`
            : `${letter} đang được chọn ở nhiều câu`
          : eliminated
            ? `${letter} đã gạch loại trừ (chuột phải để bỏ)`
            : isExample
              ? `${letter} đã dùng cho ví dụ (Example)`
              : usedElsewhere
                ? `${letter} đã chọn ở câu khác`
                : `Chọn ${letter} (chuột phải để gạch loại trừ)`;

        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={selected}
            aria-label={`Câu ${ordinal}: ${letter}`}
            title={title}
            onClick={() => onChange(option.id)}
            onContextMenu={(event) => {
              if (!onToggleEliminate) return;
              event.preventDefault();
              onToggleEliminate(option.id);
            }}
            className={`relative inline-flex h-9 min-w-[36px] items-center justify-center rounded-lg border px-2 font-mono text-xs font-semibold transition-all duration-150 active:translate-y-px ${focusRingClass} ${buttonTone}`}
          >
            <span
              className={
                (isExample && !selected) || eliminated
                  ? "line-through decoration-2"
                  : ""
              }
            >
              {letter}
            </span>
            {usedElsewhere && !isExample && (
              <span
                aria-hidden="true"
                className="absolute right-1 bottom-1 h-1 w-1 rounded-full bg-hub-accent/70"
              />
            )}
          </button>
        );
      })}
    </div>
  );

  if (!showStem && !media.path) {
    return (
      <li className="flex items-center gap-2.5 px-3 py-2.5 sm:gap-3 sm:px-4">
        <span className={numberClass}>{ordinal}</span>
        {strip}
        {flagControl && <div className="shrink-0">{flagControl}</div>}
      </li>
    );
  }

  return (
    <li className="space-y-1.5 px-3 py-2.5 sm:px-4">
      <div className="flex items-center gap-2 sm:gap-2.5">
        {thumbFor(media, ordinal)}
        <span className={numberClass}>{ordinal}</span>
        {showStem && (
          <p className="min-w-0 flex-1 text-sm font-medium text-hub-text">
            {stem}
          </p>
        )}
        {!showStem && <div className="min-w-0 flex-1" />}
        {flagControl && <div className="shrink-0">{flagControl}</div>}
      </div>
      <div className="sm:pl-9">{strip}</div>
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
  flagControl,
}: ChoiceRowProps) {
  const stem = cleanStem(question.prompt);
  const redundant = isRedundantPrompt(question.prompt);

  return (
    <li className="flex items-center gap-2.5 px-3 py-2.5 sm:px-4">
      {thumbFor(media, ordinal)}
      <span className={numberClass}>{ordinal}</span>
      {!redundant && stem && <p className={stemClass}>{stem}</p>}
      <select
        aria-label={`Answer ${ordinal}`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`${inputClass} !min-h-[38px] min-w-0 flex-1 py-1.5 text-sm sm:max-w-xs`}
      >
        <option value="">— Choose —</option>
        {question.options.map((option, index) => {
          const letter = LETTERS[index] ?? String(index + 1);
          const rawText = (option.text || option.id).trim();
          const showText =
            rawText.length > 0 && rawText.toUpperCase() !== letter.toUpperCase();
          return (
            <option key={option.id} value={option.id}>
              {showText ? `${letter}. ${rawText}` : letter}
            </option>
          );
        })}
      </select>
      {flagControl && <div className="shrink-0">{flagControl}</div>}
    </li>
  );
}

/* -------------------------------------------------------------------------
 * Written rows
 * ---------------------------------------------------------------------- */

/**
 * Compact short-answer row:
 * - Redundant placeholder prompts ("Question 1") are omitted so number + input +
 *   flag sit cleanly on a single horizontal row.
 * - Meaningful prompts stay visible and wrap adaptively when the pane narrows,
 *   while keeping the number badge and flag non-wrapping.
 */
export function FillBlankRow({
  question,
  ordinal,
  value,
  onChange,
  media,
  flagControl,
}: WrittenRowProps) {
  const inputId = `answer-${question.id}`;
  const stem = cleanStem(question.prompt);
  const redundant = isRedundantPrompt(question.prompt);

  if (redundant) {
    return (
      <li className="flex items-center gap-2.5 px-3 py-2.5 sm:px-4">
        {thumbFor(media, ordinal)}
        <span className={numberClass}>{ordinal}</span>
        <ExamTextInput
          id={inputId}
          value={value}
          onValueChange={onChange}
          aria-label={`Answer ${ordinal}`}
          placeholder="Answer"
          boxClassName={`${inputClass} !min-h-[38px] min-w-0 flex-1 max-w-xs py-1.5 text-sm`}
        />
        {flagControl && <div className="ml-auto shrink-0">{flagControl}</div>}
      </li>
    );
  }

  return (
    <li className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 px-3 py-2.5 sm:flex-nowrap sm:px-4">
      {thumbFor(media, ordinal)}
      <span className={numberClass}>{ordinal}</span>
      <label htmlFor={inputId} className={`${stemClass} cursor-text`}>
        {stem}
      </label>
      <div className="flex w-full items-center gap-2 sm:w-auto sm:shrink-0">
        <ExamTextInput
          id={inputId}
          value={value}
          onValueChange={onChange}
          aria-label={`Answer ${ordinal}`}
          placeholder="Answer"
          boxClassName={`${inputClass} !min-h-[38px] min-w-0 flex-1 py-1.5 text-sm sm:w-44 sm:flex-none`}
        />
        {flagControl && <div className="shrink-0">{flagControl}</div>}
      </div>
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
    <li className="space-y-2.5 px-3 py-3 sm:px-4">
      <div className="flex items-start gap-2.5">
        {thumbFor(media, ordinal)}
        <span className={numberClass}>{ordinal}</span>
        {stem && (
          <p className="min-w-0 flex-1 pt-0.5 font-mono text-sm font-medium tracking-wide text-hub-text">
            {stem}
          </p>
        )}
      </div>
      {tiles.length > 0 && (
        <ul className="flex flex-wrap gap-1.5 sm:pl-9">
          {tiles.map((tile, index) => (
            <li key={`${tile}-${index}`}>
              <button
                type="button"
                disabled={used.has(index)}
                aria-label={`Letter ${tile}`}
                onClick={() => onChange(value + tile.toLowerCase())}
                className={`inline-flex h-10 w-10 items-center justify-center border font-mono text-sm font-bold uppercase transition active:translate-y-px ${focusRingClass} ${
                  used.has(index)
                    ? "border-hub-border/50 bg-hub-bg/40 text-hub-muted/40"
                    : "border-hub-border bg-hub-bg text-hub-text hover:border-hub-accent hover:text-hub-accent"
                }`}
              >
                {tile}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="sm:pl-9">
        <ExamTextInput
          value={value}
          onValueChange={onChange}
          aria-label={`Answer ${ordinal}`}
          placeholder="Type the word"
          boxClassName={`${inputClass} w-full sm:max-w-xs`}
        />
      </div>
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

/* -------------------------------------------------------------------------
 * Picture multiple choice
 * ---------------------------------------------------------------------- */

function CheckIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="h-4 w-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 13l4 4L19 7" />
    </svg>
  );
}

/**
 * Picture multiple choice: the book strip stays inline as a thumbnail, and the
 * answer is a single row of big A/B/C buttons under it.
 */
export function PictureMcqRow({
  question,
  ordinal,
  value,
  onChange,
  media,
  flagControl,
  eliminatedOptions,
  onToggleEliminate,
}: ChoiceRowProps) {
  // Text-only sections still use the A/B/C strip, so the option text stands in
  // for the missing picture. A shared page keeps the strip picture-only.
  const hasPicture = Boolean(media.path) || Boolean(media.sharedPage);
  const redundant = isRedundantPrompt(question.prompt);
  const hasTextOptions = question.options.some((opt, index) => {
    const letter = PICTURE_LETTERS[index] ?? `${index + 1}`;
    const trimmed = (opt.text || "").trim();
    return (
      trimmed.length > 0 && trimmed.toUpperCase() !== letter.toUpperCase()
    );
  });

  const hasOptionImages = question.options.some((opt) => Boolean(opt.imagePath));
  const isCompactLetterGrid = !hasOptionImages && !hasTextOptions;
  const optionCount = question.options.length;
  const gridColsClass =
    optionCount === 2
      ? "grid-cols-2"
      : optionCount === 4
        ? "grid-cols-4"
        : "grid-cols-3";

  const grid = (
    <div
      className={`grid min-w-0 flex-1 gap-2 ${gridColsClass} ${
        isCompactLetterGrid
          ? optionCount === 4
            ? "max-w-[340px]"
            : "max-w-[270px]"
          : "sm:gap-3"
      }`}
    >
      {question.options.map((option, index) => {
        const selected = value === option.id;
        const eliminated = !selected && (eliminatedOptions?.has(option.id) ?? false);
        const letter = PICTURE_LETTERS[index] ?? `${index + 1}`;
        const optionImage = option.imagePath;
        const showText =
          !hasPicture && !optionImage && hasTextOptions && Boolean(option.text);
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={selected}
            aria-label={
              hasPicture || optionImage
                ? `Picture ${letter}`
                : `${letter}: ${option.text || option.id}`
            }
            title={
              onToggleEliminate
                ? eliminated
                  ? `${letter} đã gạch loại trừ (chuột phải để bỏ)`
                  : `Chọn ${letter} (chuột phải để gạch loại trừ)`
                : undefined
            }
            onClick={() => onChange(option.id)}
            onContextMenu={(event) => {
              if (!onToggleEliminate) return;
              event.preventDefault();
              onToggleEliminate(option.id);
            }}
            className={`group relative flex flex-col items-center justify-center gap-1 rounded-lg border font-mono font-bold transition-all duration-150 active:translate-y-px ${
              optionImage
                ? "min-h-[120px] p-2 text-base sm:min-h-[140px]"
                : isCompactLetterGrid
                  ? "h-11 px-2 text-sm"
                  : "min-h-[44px] px-3 py-2 text-sm"
            } ${focusRingClass} ${
              selected
                ? isCompactLetterGrid
                  ? "border-hub-accent bg-hub-accent text-hub-accent-fg shadow-xs"
                  : "border-hub-accent bg-hub-accent/15 text-hub-accent shadow-xs"
                : eliminated
                  ? "border-dashed border-hub-border/60 bg-hub-bg/35 text-hub-muted/45 opacity-55 hover:opacity-80"
                  : "border-hub-border/80 bg-hub-bg text-hub-text hover:border-hub-accent/60 hover:bg-hub-surface-hover"
            }`}
          >
            {optionImage && (
              <MediaImage
                path={optionImage}
                alt={`Option ${letter}`}
                className={`max-h-48 w-full object-contain sm:max-h-56 ${
                  eliminated ? "grayscale opacity-50" : ""
                }`}
              />
            )}
            <span
              className={`inline-flex items-center gap-1 text-sm ${
                eliminated ? "line-through decoration-2" : ""
              }`}
            >
              <span>{letter}</span>
              {selected && <CheckIcon />}
            </span>
            {showText && (
              <span
                className={`font-sans text-sm font-medium text-hub-text ${
                  eliminated ? "line-through decoration-2" : ""
                }`}
              >
                {option.text}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );

  if (redundant && !media.path) {
    return (
      <li className="flex items-center gap-3 px-3 py-2.5 sm:px-4">
        <span className={numberClass}>{ordinal}</span>
        {grid}
        {flagControl && <div className="ml-auto shrink-0">{flagControl}</div>}
      </li>
    );
  }

  return (
    <li className="space-y-2.5 px-3 py-3 sm:px-4">
      <div className="flex items-start gap-2.5">
        <span className={numberClass}>{ordinal}</span>
        <p className={`${stemClass} pt-0.5`}>{cleanStem(question.prompt)}</p>
        {flagControl && <div className="shrink-0">{flagControl}</div>}
      </div>

      {media.path && (
        <CroppedImage
          path={media.path}
          alt={`Picture strip for question ${ordinal}`}
          naturalSize={media.size}
          zoomable={media.zoomable}
          zoomTrigger="image"
          className="w-full"
        />
      )}

      {grid}
    </li>
  );
}

/* -------------------------------------------------------------------------
 * Inline cloze passage
 * ---------------------------------------------------------------------- */

interface InlineClozeProps {
  plan: ClozePlan;
  answers: UserAnswersMap;
  onAnswerChange: (questionId: string, value: UserAnswer) => void;
}

/** Splits a passage into text chunks and gap numbers: [text, "1", text, ...]. */
function splitGaps(body: string): string[] {
  return body.split(/\((\d+)\)(?:\s*_{2,})?/g);
}

/** Word-box entries already printed in the story or typed into a gap. */
function usedWords(plan: ClozePlan, answers: UserAnswersMap): Set<string> {
  const used = new Set<string>();
  for (const word of plan.bank) {
    const trimmed = word.trim().toLowerCase();
    if (!trimmed) continue;
    if (new RegExp(`\\b${escapeRegExp(trimmed)}\\b`, "i").test(plan.body)) {
      used.add(trimmed);
    }
  }
  for (const gap of plan.gaps.values()) {
    const raw = answers[gap.item.question.id];
    if (typeof raw === "string" && raw.trim()) used.add(raw.trim().toLowerCase());
  }
  return used;
}

/** Cloze passage with an optional word box and inline gap boxes. */
export function InlineCloze({
  plan,
  answers,
  onAnswerChange,
}: InlineClozeProps) {
  const chunks = splitGaps(plan.body);
  const used = usedWords(plan, answers);
  const words = plan.bank
    .flatMap((entry) => entry.split(/[·•\n]+/))
    .map((w) => w.trim())
    .filter(Boolean);

  return (
    <div className="space-y-4 border-b border-hub-border px-3 py-3 sm:px-4">
      {words.length > 0 && (
        <div className="space-y-2 border border-hub-border bg-hub-bg/60 p-3">
          <p className="font-mono text-[11px] font-semibold tracking-wider text-hub-muted uppercase">
            Word box
          </p>
          <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {words.map((word) => {
              const spent = used.has(word.trim().toLowerCase());
              return (
                <li
                  key={word}
                  className={`border px-2.5 py-1.5 text-center text-sm font-medium ${
                    spent
                      ? "border-hub-border/60 bg-hub-bg/40 text-hub-muted/50 line-through"
                      : "border-hub-border bg-hub-surface text-hub-text"
                  }`}
                >
                  {word}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <p className="text-[15px] leading-9 whitespace-pre-line text-hub-text">
        {chunks.map((chunk, index) => {
          if (index % 2 === 0) return <span key={index}>{chunk}</span>;
          const gap = plan.gaps.get(Number(chunk));
          if (!gap) return <span key={index}>({chunk})</span>;
          const raw = answers[gap.item.question.id];
          return (
            <span key={index} className="inline-flex items-baseline gap-1">
              <span className="font-mono text-[11px] font-bold text-hub-accent">
                ({gap.number})
              </span>
              <ExamTextInput
                value={typeof raw === "string" ? raw : ""}
                onValueChange={(next) =>
                  onAnswerChange(gap.item.question.id, next)
                }
                aria-label={`Gap ${gap.number}`}
                placeholder="…"
                boxClassName={gapInputClass}
              />
            </span>
          );
        })}
      </p>
    </div>
  );
}
