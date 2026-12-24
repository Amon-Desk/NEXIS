"use client";

import type { ReactNode } from "react";
import { planCloze } from "@/lib/cloze";
import { isPinAnswerMap } from "@/lib/imageScoring";
import {
  resolveOptionStyle,
  rowMedia,
  type NumberedQuestion,
  type RowMedia,
} from "@/lib/partLayout";
import { cleanStem, studentText } from "@/lib/questionText";
import type {
  ExamPart,
  Question,
  UserAnswer,
  UserAnswersMap,
} from "@/types/exam";
import BookSplitGroup from "./BookSplitGroup";
import {
  LetteredChoiceRow,
  SelectChoiceRow,
  TickCrossRow,
  ToggleRow,
  YesNoRow,
} from "./ChoiceRows";
import InlineCloze from "./InlineCloze";
import { groupPageRows } from "./pageSegments";
import PictureMcqRow from "./PictureMcqRow";
import { FillBlankRow, MatchingRow, UnscrambleRow } from "./WrittenRows";
import { sheetClass } from "./sheetStyles";

const TRUE_FALSE_LABELS: [string, string] = ["True", "False"];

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
  const cloze = planCloze(part, items);
  const clozeIds = new Set(
    cloze ? [...cloze.gaps.values()].map((gap) => gap.item.question.id) : [],
  );
  const rows = items.filter((item) => !clozeIds.has(item.question.id));
  const segments = groupPageRows(rows, { pinnedPaths });
  const hasSharedPage = segments.some((segment) => segment.page !== undefined);
  const pinned = new Set(pinnedPaths ?? []);

  function renderRow(
    { question, ordinal }: NumberedQuestion,
    pagePath?: string,
  ) {
    const raw = answers[question.id];
    const value = typeof raw === "string" ? raw : "";
    const onChange = (next: string) => onAnswerChange(question.id, next);
    const media = rowMediaFor(question, pagePath, pinned);
    const style = resolveOptionStyle(question, part);

    if (question.type === "mcq") {
      const props = { question, ordinal, value, onChange, media };
      if (style === "abc_horizontal") return <PictureMcqRow key={question.id} {...props} />;
      if (style === "tick_cross_right") return <TickCrossRow key={question.id} {...props} />;
      if (style === "yes_no_toggle") return <YesNoRow key={question.id} {...props} />;
      if (question.options.length > 4) {
        return <SelectChoiceRow key={question.id} {...props} />;
      }
      return <LetteredChoiceRow key={question.id} {...props} />;
    }

    if (question.type === "true_false") {
      const labels = question.labels ?? TRUE_FALSE_LABELS;
      return (
        <ToggleRow
          key={question.id}
          ordinal={ordinal}
          stem={cleanStem(question.prompt)}
          value={value}
          onChange={onChange}
          options={[
            { id: "true", label: labels[0], ariaLabel: labels[0] },
            { id: "false", label: labels[1], ariaLabel: labels[1] },
          ]}
        />
      );
    }

    if (question.type === "fill_blank") {
      const props = { question, ordinal, value, onChange, media };
      if (style === "unscramble_side") {
        return <UnscrambleRow key={question.id} {...props} />;
      }
      return <FillBlankRow key={question.id} {...props} />;
    }

    if (question.type === "matching") {
      return (
        <MatchingRow
          key={question.id}
          question={question}
          ordinal={ordinal}
          value={isPinAnswerMap(raw) ? raw : {}}
          onChange={(next) => onAnswerChange(question.id, next)}
        />
      );
    }

    return null;
  }

  function renderRows(list: NumberedQuestion[], pagePath?: string) {
    return (
      <ol className="divide-y divide-zinc-800/80">
        {list.map((item) => renderRow(item, pagePath))}
      </ol>
    );
  }

  const head = cloze ? (
    <InlineCloze plan={cloze} answers={answers} onAnswerChange={onAnswerChange} />
  ) : (
    showPassage &&
    studentText(part.passage) !== "" && (
      <div className="border-b border-zinc-800 px-3 py-3 font-serif text-[15px] leading-7 whitespace-pre-line text-zinc-200 sm:px-4">
        {studentText(part.passage)}
      </div>
    )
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
