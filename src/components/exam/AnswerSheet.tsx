"use client";

import type { InputHTMLAttributes, ReactNode } from "react";
import MediaImage from "@/components/ui/MediaImage";
import { inputClass } from "@/components/ui/styles";
import { planCloze } from "@/lib/cloze";
import {
  resolveOptionStyle,
  rowMedia,
  type NumberedQuestion,
  type RowMedia,
} from "@/lib/partLayout";
import { studentText } from "@/lib/questionText";
import type {
  ExamPart,
  McqQuestion,
  Question,
  UserAnswer,
  UserAnswersMap,
} from "@/types/exam";
import { InlineCloze } from "./AnswerRows";
import { BookSplitGroup, groupPageRows } from "./BookMedia";
import { useOptionalExamSession } from "./ExamSessionContext";
import QuestionFlagButton from "./QuestionFlagButton";
import { resolveRowWidget } from "./widgets/registry";

/* -------------------------------------------------------------------------
 * Sheet styles
 * ---------------------------------------------------------------------- */

/** Class strings shared by the book-first answer sheet. */

/**
 * Sheet card that holds all rows of one section. Surface, border and radius
 * come from the exam tokens, with the dark defaults as inline fallbacks.
 */
export const sheetClass =
  "overflow-hidden rounded-xl border border-[color:var(--exam-border,#24272B)] bg-[color:var(--exam-surface,#121416)] shadow-xs";

/** One compact answer row: badge, stem, then the answer control. */
export const rowClass =
  "flex flex-wrap items-center gap-x-2.5 gap-y-2 px-3 py-2.5 sm:flex-nowrap sm:gap-3 sm:px-4";

/** Book-style question stem next to its number badge. */
export const stemClass =
  "min-w-0 flex-1 text-[length:var(--exam-stem-size,15px)] leading-6 whitespace-pre-line text-[color:var(--exam-text,#EDEFF0)]";

/** Clean rounded question number badge (de-boxed for reduced visual clutter). */
export const numberClass =
  "inline-flex h-8 w-8 shrink-0 items-center justify-center whitespace-nowrap rounded-lg bg-hub-bg font-mono text-xs font-bold text-hub-accent tabular-nums";

/** Idle choice button. */
export const optionIdleClass =
  "rounded-lg border-hub-border/80 bg-hub-bg text-hub-text hover:border-hub-accent/60 hover:bg-hub-surface-hover";

/** Chosen choice button. */
export const optionSelectedClass =
  "rounded-lg border-hub-accent bg-hub-accent/15 text-hub-accent font-semibold";

/** Cloze gap box rendered inline in a passage. */
export const gapInputClass =
  "inline-block w-28 min-h-[38px] rounded-lg border border-hub-border bg-hub-bg px-2.5 py-1 align-baseline font-mono text-[14px] text-hub-text outline-none transition placeholder:text-hub-muted/50 focus:border-hub-accent focus:ring-2 focus:ring-hub-accent/25 sm:w-32";

/* -------------------------------------------------------------------------
 * Row prop types
 * ---------------------------------------------------------------------- */

export type { RowMedia };

/** Props shared by every choice row of the answer sheet. */
export interface ChoiceRowProps {
  question: McqQuestion;
  ordinal: number;
  value: string;
  onChange: (value: string) => void;
  media: RowMedia;
  /** Inline flag control rendered on compact single-row choice inputs. */
  flagControl?: ReactNode;
  /** Usage counts of each option id across sibling matching rows in this part. */
  usedOptionCounts?: ReadonlyMap<string, number>;
  /** Option ids already consumed by the printed Example (e.g. "e"). */
  exampleUsed?: ReadonlySet<string>;
  /** Option ids crossed out via right-click Answer Eliminator. */
  eliminatedOptions?: ReadonlySet<string>;
  /** Toggles strikethrough elimination for one option id. */
  onToggleEliminate?: (optionId: string) => void;
}

/** Props shared by every written row of the answer sheet. */
export interface WrittenRowProps {
  question: Question;
  ordinal: number;
  value: string;
  onChange: (value: string) => void;
  media: RowMedia;
  /** Inline flag control rendered inside compact single-row short-answer inputs. */
  flagControl?: ReactNode;
}

/* -------------------------------------------------------------------------
 * Shared text input
 * ---------------------------------------------------------------------- */

/** Moves focus to the next exam text input of the current answer sheet. */
export function focusNextExamInput(current: HTMLInputElement): void {
  const scope = current.closest("[data-answer-sheet]") ?? document;
  const inputs = Array.from(
    scope.querySelectorAll<HTMLInputElement>("input[data-exam-input]"),
  );
  const next = inputs[inputs.indexOf(current) + 1];
  if (!next) return;
  next.focus();
  next.scrollIntoView({ block: "nearest" });
}

interface ExamTextInputProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    "type" | "value" | "onChange"
  > {
  value: string;
  onValueChange: (value: string) => void;
  /** Enter jumps to the next gap of the section; off lets a form submit. */
  advanceOnEnter?: boolean;
  /** Replaces the default input styling (e.g. inline cloze gap boxes). */
  boxClassName?: string;
}

/**
 * Text gap input wired for exam typing: no autocorrect, no spellcheck and
 * Enter advancing to the next gap of the section.
 */
export function ExamTextInput({
  value,
  onValueChange,
  advanceOnEnter = true,
  boxClassName,
  onKeyDown,
  className,
  ...rest
}: ExamTextInputProps) {
  return (
    <input
      {...rest}
      type="text"
      value={value}
      onChange={(event) => onValueChange(event.target.value)}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (event.key !== "Enter" || !advanceOnEnter) return;
        event.preventDefault();
        focusNextExamInput(event.currentTarget);
      }}
      data-exam-input=""
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="none"
      spellCheck={false}
      enterKeyHint="next"
      className={boxClassName ?? `${inputClass} ${className ?? ""}`.trim()}
    />
  );
}

/* -------------------------------------------------------------------------
 * Answer sheet
 * ---------------------------------------------------------------------- */

/**
 * Picture of one row. Rows of a shared page read the copy drawn beside them,
 * so only a question with its own cropped region keeps a thumbnail. A page the
 * surrounding layout already draws (a pinned part page or a scene) counts as
 * drawn too, so scene questions never repeat their picture.
 */
function rowMediaFor(
  question: Question,
  pagePath: string | undefined,
  pinned: ReadonlySet<string>,
): RowMedia {
  const path = question.imagePath;
  const readsPage =
    path !== undefined &&
    path !== "" &&
    !question.imageCrop &&
    (path === pagePath || pinned.has(path));
  if (!readsPage) return rowMedia(question);
  return { zoomable: question.zoomable ?? true, sharedPage: true };
}

interface AnswerSheetProps {
  part: ExamPart;
  items: NumberedQuestion[];
  answers: UserAnswersMap;
  onAnswerChange: (questionId: string, value: UserAnswer) => void;
  /** Shows the plain section passage above the rows for list layouts. */
  showPassage?: boolean;
  /** Part navigation rendered at the bottom of the sheet. */
  footer?: ReactNode;
  /** Book pages the surrounding layout already draws; rows never repeat them. */
  pinnedPaths?: string[];
  className?: string;
}

/**
 * Minimalist answer sheet of one section: numbered rows with clean inputs.
 * Consecutive rows reading the same page become one book-first split, so a
 * shared page is drawn once instead of once per question.
 */
export default function AnswerSheet({
  part,
  items,
  answers,
  onAnswerChange,
  showPassage = false,
  footer,
  pinnedPaths,
  className,
}: AnswerSheetProps) {
  const session = useOptionalExamSession();
  const cloze = planCloze(part, items);
  const clozeIds = new Set(
    cloze ? [...cloze.gaps.values()].map((gap) => gap.item.question.id) : [],
  );
  const rows = items.filter((item) => !clozeIds.has(item.question.id));
  const segments = groupPageRows(rows, { pinnedPaths });
  const hasSharedPage = segments.some((segment) => segment.page !== undefined);
  const pinned = new Set(pinnedPaths ?? []);

  const exampleUsedSet = (() => {
    const fromPart = Array.isArray(part.exampleUsed) ? part.exampleUsed : [];
    const fromUi = Array.isArray(part.ui?.exampleUsed)
      ? (part.ui.exampleUsed as unknown[]).filter(
          (v): v is string => typeof v === "string",
        )
      : [];
    const all = [...fromPart, ...fromUi]
      .map((v) => v.trim().toLowerCase())
      .filter(Boolean);
    return all.length > 0 ? new Set(all) : undefined;
  })();

  const exampleSummary =
    typeof part.exampleSummary === "string" && part.exampleSummary.trim()
      ? part.exampleSummary.trim()
      : typeof part.ui?.exampleSummary === "string" &&
          part.ui.exampleSummary.trim()
        ? part.ui.exampleSummary.trim()
        : undefined;

  const matchingOptionCounts = (() => {
    const mcqRows = rows.filter(
      (r): r is { question: McqQuestion; ordinal: number } =>
        r.question.type === "mcq" && r.question.options.length >= 5,
    );
    if (mcqRows.length < 2) return undefined;
    const counts = new Map<string, number>();
    for (const { question } of mcqRows) {
      const val = answers[question.id];
      if (typeof val === "string" && val) {
        const key = val.trim().toLowerCase();
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
    return counts;
  })();

  function renderRow(
    { question, ordinal }: NumberedQuestion,
    pagePath?: string,
  ) {
    // Row widgets are resolved through the registry so custom buttons, drag
    // and drop tasks or new styles can be added without touching this sheet.
    const resolvedStyle = resolveOptionStyle(question, part);
    const Widget = resolveRowWidget(question, resolvedStyle);
    if (!Widget) return null;

    const media = rowMediaFor(question, pagePath, pinned);
    // Part-level widget config is the default; question-level keys win.
    const ui = part.ui || question.ui ? { ...part.ui, ...question.ui } : undefined;
    const flagged = session ? session.flaggedQuestionIds.includes(question.id) : false;
    const isActive = session?.activeQuestionId === question.id;
    const eliminatedList = session?.eliminatedByQuestion?.[question.id];
    const eliminatedOptions =
      eliminatedList && eliminatedList.length > 0
        ? new Set(eliminatedList)
        : undefined;
    const handleToggleEliminate = session?.onToggleEliminate
      ? (optionId: string) => session.onToggleEliminate?.(question.id, optionId)
      : undefined;
    // Compact single-row widgets embed their flag inline; multi-row widgets
    // and essays keep the footer bar.
    const inlineFlag =
      (question.type === "fill_blank" && resolvedStyle === undefined) ||
      question.type === "true_false" ||
      (question.type === "mcq" &&
        (resolvedStyle === "tick_cross_right" ||
          resolvedStyle === "yes_no_toggle" ||
          resolvedStyle === "abc_horizontal" ||
          question.options.length > 4));
    const flagButton = session ? (
      <QuestionFlagButton
        flagged={flagged}
        questionLabel={`Câu ${ordinal}`}
        onToggle={() => session.onToggleFlag(question.id)}
      />
    ) : undefined;

    return (
      <div
        key={question.id}
        role="listitem"
        data-question-id={question.id}
        data-active={isActive ? "true" : undefined}
        onPointerDown={() => session?.onFocusQuestion?.(question.id)}
        onFocusCapture={() => session?.onFocusQuestion?.(question.id)}
        className={`relative transition-colors duration-150 ${
          isActive
            ? "bg-hub-accent/[0.08] before:pointer-events-none before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-hub-accent"
            : "bg-hub-surface"
        }`}
      >
        <ul className="list-none">
          <Widget
            question={question}
            ordinal={ordinal}
            value={answers[question.id]}
            onChange={(next) => onAnswerChange(question.id, next)}
            media={media}
            ui={ui}
            flagControl={inlineFlag ? flagButton : undefined}
            usedOptionCounts={matchingOptionCounts}
            exampleUsed={exampleUsedSet}
            eliminatedOptions={eliminatedOptions}
            onToggleEliminate={handleToggleEliminate}
          />
        </ul>
        {session && !inlineFlag && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-2.5 sm:px-4">
            <div className="flex items-center gap-1.5">
              {flagButton}
              {flagged && (
                <span className="font-mono text-[10px] tracking-wider text-amber-300 uppercase">
                  Đã đánh dấu
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  function renderRows(list: NumberedQuestion[], pagePath?: string) {
    const isWideGrid =
      part.layout === "question_list" &&
      list.length > 0 &&
      list.every(({ question }) => {
        const style = resolveOptionStyle(question, part);
        return style === "tick_cross_right" || style === "unscramble_side";
      });
    return (
      <div
        role="list"
        className={
          isWideGrid
            ? "divide-y divide-hub-border lg:grid lg:grid-cols-2 lg:gap-px lg:divide-y-0 lg:bg-hub-border"
            : "divide-y divide-hub-border"
        }
      >
        {list.map((item) => renderRow(item, pagePath))}
      </div>
    );
  }

  const sharedOptionGallery = (() => {
    const first = rows.find(
      ({ question }) =>
        question.type === "mcq" &&
        question.options.length > 4 &&
        question.options.some((opt) => Boolean(opt.imagePath)),
    );
    if (!first || first.question.type !== "mcq") return null;
    const opts = first.question.options.filter((opt) => Boolean(opt.imagePath));
    if (opts.length === 0) return null;
    return (
      <div className="border-b border-hub-border bg-hub-bg/60 p-3 sm:p-4">
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {opts.map((opt) => (
            <li
              key={opt.id}
              className="flex flex-col items-center gap-1.5 border border-hub-border bg-hub-surface p-2"
            >
              <MediaImage
                path={opt.imagePath!}
                alt={`Option ${opt.text || opt.id.toUpperCase()}`}
                className="max-h-32 w-full object-contain"
              />
              <span className="font-mono text-xs font-bold text-hub-accent uppercase">
                {opt.text || opt.id}
              </span>
            </li>
          ))}
        </ul>
      </div>
    );
  })();

  const usedLettersTracker = (() => {
    const mcqRows = rows.filter(
      (r): r is { question: McqQuestion; ordinal: number } =>
        r.question.type === "mcq" && r.question.options.length >= 5,
    );
    if (mcqRows.length < 2 || mcqRows.length !== rows.length) return null;
    const baseOptions = mcqRows[0].question.options;
    if (baseOptions.length > 10) return null;
    const letterIds = baseOptions.map((opt) => opt.id);
    if (!letterIds.every((id) => /^[a-j]$/i.test(id))) return null;

    const counts = new Map<string, number>();
    for (const { question } of mcqRows) {
      const val = answers[question.id];
      if (typeof val === "string" && val) {
        counts.set(val, (counts.get(val) ?? 0) + 1);
      }
    }

    return (
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hub-border/80 bg-hub-bg/70 px-3 py-2 sm:px-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 font-sans text-[10px] font-semibold tracking-[0.06em] text-hub-muted uppercase">
            Đã dùng
          </span>
          {baseOptions.map((opt) => {
            const optKey = opt.id.toLowerCase();
            const count = counts.get(opt.id) ?? counts.get(optKey) ?? 0;
            const isExample = exampleUsedSet?.has(optKey) ?? false;
            const dup = count > 1 || (isExample && count > 0);
            const used = count === 1 && !isExample;
            const label = opt.id.toUpperCase();
            const title =
              isExample && count > 0
                ? `${label} là đáp án ví dụ nhưng đang được chọn`
                : isExample
                  ? `${label} đã dùng cho ví dụ (Example)`
                  : dup
                    ? `${label} đang được chọn ${count} lần`
                    : used
                      ? `${label} đã chọn`
                      : `${label} chưa chọn`;
            return (
              <span
                key={opt.id}
                title={title}
                className={`inline-flex h-5 min-w-5 items-center justify-center gap-0.5 rounded-full px-1.5 font-mono text-[10px] font-bold tabular-nums transition-colors select-none ${
                  dup
                    ? "bg-amber-400/20 text-amber-400 ring-1 ring-amber-400/50"
                    : used
                      ? "bg-hub-accent/20 text-hub-accent ring-1 ring-hub-accent/40"
                      : isExample
                        ? "bg-hub-surface text-hub-muted/50 ring-1 ring-dashed ring-hub-border"
                        : "bg-hub-surface/60 text-hub-muted/60"
                }`}
              >
                <span className={isExample && count === 0 ? "line-through" : ""}>
                  {label}
                </span>
                {isExample && (
                  <span className="text-[8px] font-semibold tracking-tight uppercase">
                    VD
                  </span>
                )}
                {count > 1 && <span className="text-[9px]">×{count}</span>}
              </span>
            );
          })}
        </div>
        {exampleSummary && (
          <span className="font-sans text-[11px] text-hub-muted">
            Ví dụ: <span className="font-medium text-hub-text/90">{exampleSummary}</span>
          </span>
        )}
      </div>
    );
  })();

  const head = cloze ? (
    <InlineCloze plan={cloze} answers={answers} onAnswerChange={onAnswerChange} />
  ) : (
    <>
      {sharedOptionGallery}
      {usedLettersTracker}
      {showPassage && studentText(part.passage) !== "" && (
        <div className="border-b border-hub-border px-3 py-3 text-[15px] leading-7 whitespace-pre-line text-hub-text sm:px-4">
          {studentText(part.passage)}
        </div>
      )}
    </>
  );
  const cardClass = `${sheetClass} ${className ?? ""}`.trim();

  // Plain rows stay in one sheet card; runs sharing a page become book-first
  // splits so the page is drawn once instead of once per question.
  if (!hasSharedPage) {
    return (
      <div className={cardClass}>
        {head}
        {renderRows(rows)}
        {footer && (
          <div className="border-t border-zinc-800 px-3 py-3 sm:px-4">
            {footer}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {head && <div className={cardClass}>{head}</div>}

      {segments.map((segment) =>
        segment.page ? (
          <BookSplitGroup key={segment.key} page={segment.page}>
            <div className={cardClass}>
              {renderRows(segment.items, segment.page.path)}
            </div>
          </BookSplitGroup>
        ) : (
          <div key={segment.key} className={cardClass}>
            {renderRows(segment.items)}
          </div>
        ),
      )}

      {footer && (
        <div className={`${cardClass} px-3 py-3 sm:px-4`}>{footer}</div>
      )}
    </div>
  );
}

