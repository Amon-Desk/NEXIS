"use client";

import type { ReactNode } from "react";
import { planCloze } from "@/lib/cloze";
import { isPinAnswerMap } from "@/lib/imageScoring";
import {
  resolveOptionStyle,
  rowMedia,
  type NumberedQuestion,
} from "@/lib/partLayout";
import { cleanStem, studentText } from "@/lib/questionText";
import type { ExamPart, UserAnswer, UserAnswersMap } from "@/types/exam";
import {
  LetteredChoiceRow,
  SelectChoiceRow,
  TickCrossRow,
  ToggleRow,
  YesNoRow,
} from "./ChoiceRows";
import InlineCloze from "./InlineCloze";
import PictureMcqRow from "./PictureMcqRow";
import { FillBlankRow, MatchingRow, UnscrambleRow } from "./WrittenRows";
import { sheetClass } from "./sheetStyles";

const TRUE_FALSE_LABELS: [string, string] = ["True", "False"];

interface AnswerSheetProps {
  part: ExamPart;
  items: NumberedQuestion[];
  answers: UserAnswersMap;
  onAnswerChange: (questionId: string, value: UserAnswer) => void;
  /** Shows the plain section passage above the rows for list layouts. */
  showPassage?: boolean;
  /** Part navigation rendered at the bottom of the sheet. */
  footer?: ReactNode;
  className?: string;
}

/**
 * Minimalist answer sheet of one section: numbered rows with clean inputs,
 * never repeating a section picture that already sits in the left column.
 */
export default function AnswerSheet({
  part,
  items,
  answers,
  onAnswerChange,
  showPassage = false,
  footer,
  className,
}: AnswerSheetProps) {
  const cloze = planCloze(part, items);
  const clozeIds = new Set(
    cloze ? [...cloze.gaps.values()].map((gap) => gap.item.question.id) : [],
  );
  const rows = items.filter((item) => !clozeIds.has(item.question.id));

  function renderRow({ question, ordinal }: NumberedQuestion) {
    const raw = answers[question.id];
    const value = typeof raw === "string" ? raw : "";
    const onChange = (next: string) => onAnswerChange(question.id, next);
    const media = rowMedia(question);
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

  return (
    <div className={`${sheetClass} ${className ?? ""}`.trim()}>
      {cloze ? (
        <InlineCloze
          plan={cloze}
          answers={answers}
          onAnswerChange={onAnswerChange}
        />
      ) : (
        showPassage &&
        studentText(part.passage) !== "" && (
          <div className="border-b border-zinc-800 px-3 py-3 font-serif text-[15px] leading-7 whitespace-pre-line text-zinc-200 sm:px-4">
            {studentText(part.passage)}
          </div>
        )
      )}

      <ol className="divide-y divide-zinc-800/80">
        {rows.map(renderRow)}
      </ol>

      {footer && (
        <div className="border-t border-zinc-800 px-3 py-3 sm:px-4">{footer}</div>
      )}
    </div>
  );
}
