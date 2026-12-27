"use client";

import { numberClass, stemClass } from "@/components/exam/AnswerSheet";
import { BookThumb } from "@/components/exam/BookMedia";
import { inputClass } from "@/components/ui/styles";
import { swissMonoClass } from "@/components/ui/swissStyles";
import { cleanStem } from "@/lib/questionText";
import type { RowWidgetProps } from "./registry";

/** Counts words across paragraphs without collapsing or mutating the essay text. */
export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

const MIN_WORDS_RE =
  /(?:at\s+least\s+(\d+)\s+words|(\d+)\s+(?:or\s+more\s+)?words(?:\s+or\s+more)?)/i;

/** Resolves the minimum word count target from explicit `ui.minWords` or prompt text. */
export function resolveMinWords(
  prompt: string,
  ui?: Record<string, unknown>,
): number | null {
  const explicit = ui?.minWords;
  if (typeof explicit === "number" && Number.isFinite(explicit) && explicit > 0) {
    return Math.round(explicit);
  }
  const match = prompt.match(MIN_WORDS_RE);
  const raw = match?.[1] ?? match?.[2];
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Multiline long-form writing editor for essays, emails, and stories
 * (IELTS Writing Task 1/2, KET Part 6/7, Flyers Part 7, etc.).
 *
 * Uses a native `<textarea>` with `enterKeyHint="enter"` and NO Enter-key
 * interception so mobile keyboards show the Return/Enter key and students can
 * freely insert single or multiple consecutive paragraph breaks.
 */
export default function LongFormWritingRow({
  question,
  ordinal,
  value,
  onChange,
  media,
  ui,
}: RowWidgetProps) {
  const text = typeof value === "string" ? value : "";
  const words = countWords(text);
  const minWords = resolveMinWords(question.prompt, ui);
  const metTarget = minWords !== null && words >= minWords;
  const textareaId = `writing-${question.id}`;

  return (
    <li className="space-y-3 bg-hub-surface px-3 py-3 sm:px-4 sm:py-4">
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          {media.path && (
            <BookThumb
              path={media.path}
              size={media.size}
              ordinal={ordinal}
              zoomable={media.zoomable}
            />
          )}
          <span className={numberClass}>{ordinal}</span>
          <label htmlFor={textareaId} className={`${stemClass} cursor-text pt-0.5`}>
            {cleanStem(question.prompt)}
          </label>
        </div>

        <span
          aria-live="polite"
          className={`${swissMonoClass} shrink-0 border px-2 py-1 text-[11px] font-medium tabular-nums transition-colors ${
            metTarget
              ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-300"
              : "border-hub-border bg-hub-bg text-hub-muted"
          }`}
        >
          Số từ:{" "}
          <strong className={metTarget ? "text-emerald-300" : "text-hub-accent"}>
            {words}
          </strong>
          {minWords !== null && (
            <span className={metTarget ? "text-emerald-300/80" : "text-hub-muted"}>
              {" / "}
              {minWords}+
            </span>
          )}
        </span>
      </div>

      <textarea
        id={textareaId}
        value={text}
        onChange={(event) => onChange(event.target.value)}
        rows={10}
        enterKeyHint="enter"
        autoComplete="off"
        autoCapitalize="sentences"
        spellCheck={false}
        aria-label={`Bài viết câu ${ordinal}`}
        placeholder="Nhập bài viết của bạn tại đây… (nhấn Enter để xuống dòng hoặc tách đoạn)"
        className={`${inputClass} min-h-[220px] w-full resize-y px-3 py-2.5 text-[15px] leading-6 whitespace-pre-wrap break-words sm:min-h-[280px]`}
      />
    </li>
  );
}
