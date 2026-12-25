"use client";

import { isAnswerFilled } from "@/lib/answers";
import {
  formatLocalNumber,
  isColorDropAnswer,
  isImageQuestion,
  isPinAnswerMap,
  questionPointCount,
} from "@/lib/imageScoring";
import { studentText } from "@/lib/questionText";
import MediaImage from "@/components/ui/MediaImage";
import type { Question, UserAnswer } from "@/types/exam";
import ImageColorDropInput from "./ImageColorDropInput";
import ImagePinMatchingInput from "./ImagePinMatchingInput";
import {
  FillBlankInput,
  MatchingInput,
  McqInput,
  TrueFalseInput,
} from "./QuestionInputs";

interface QuestionCardProps {
  question: Question;
  /** Part-local number of this question, e.g. `1` or `1–5` for an image task. */
  ordinal: number;
  value: UserAnswer | undefined;
  onChange: (value: UserAnswer) => void;
  /** Part-level image used by image questions without their own `imagePath`. */
  fallbackImagePath?: string;
  /**
   * Full-bleed card for interactive picture tasks: drops the card border and
   * padding so the widget's own split grid lines up with the shared exam columns.
   */
  flush?: boolean;
}

/** Renders one question with the input widget matching its type. */
export default function QuestionCard({
  question,
  ordinal,
  value,
  onChange,
  fallbackImagePath,
  flush = false,
}: QuestionCardProps) {
  const isImageType = isImageQuestion(question);
  const imagePath = question.imagePath ?? (isImageType ? fallbackImagePath : undefined);
  const stringValue = typeof value === "string" ? value : "";
  const answered = isAnswerFilled(value);
  const numberLabel = `Question ${formatLocalNumber(ordinal, questionPointCount(question))}`;
  const surfaceClass = flush
    ? "space-y-3"
    : `space-y-3 rounded-xl border p-3.5 transition-colors sm:p-4 ${
        answered
          ? "border-emerald-500/40 bg-zinc-900/90 shadow-[0_0_0_1px_rgba(16,185,129,0.12)]"
          : "border-zinc-800 bg-zinc-900/90"
      }`;

  return (
    <article className={surfaceClass}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-semibold tracking-wide text-emerald-400">
            {numberLabel}
          </p>
          <p className="text-zinc-100">{studentText(question.prompt)}</p>
        </div>

        {answered && (
          <span className="shrink-0 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-300">
            Answered
          </span>
        )}
      </div>

      {imagePath && !isImageType && (
        <MediaImage
          path={imagePath}
          alt={`Picture for ${numberLabel}`}
          className="max-h-64 w-auto rounded-lg border border-zinc-800"
        />
      )}

      {question.type === "mcq" && (
        <McqInput question={question} value={stringValue} onChange={onChange} />
      )}
      {question.type === "true_false" && (
        <TrueFalseInput
          question={question}
          value={stringValue}
          onChange={onChange}
        />
      )}
      {question.type === "fill_blank" && (
        <FillBlankInput value={stringValue} onChange={onChange} />
      )}
      {question.type === "matching" && (
        <MatchingInput
          question={question}
          value={isPinAnswerMap(value) ? value : {}}
          onChange={onChange}
        />
      )}
      {question.type === "image_pin_matching" && (
        <ImagePinMatchingInput
          question={question}
          imagePath={imagePath}
          value={isPinAnswerMap(value) ? value : {}}
          onChange={onChange}
        />
      )}
      {question.type === "image_color_drop" && (
        <ImageColorDropInput
          question={question}
          imagePath={imagePath}
          value={isColorDropAnswer(value) ? value : {}}
          onChange={onChange}
        />
      )}
    </article>
  );
}