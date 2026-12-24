"use client";

import { useId, useState } from "react";
import { cardClass, focusRingClass } from "@/components/ui/styles";
import { isImageQuestion, questionPointCount } from "@/lib/imageScoring";
import { getMediaUrl } from "@/lib/media";
import type {
  ExamPart,
  Question,
  UserAnswer,
  UserAnswersMap,
} from "@/types/exam";
import QuestionCard from "./QuestionCard";

interface PartContentProps {
  part: ExamPart;
  answers: UserAnswersMap;
  onAnswerChange: (questionId: string, value: UserAnswer) => void;
}

/** Instructions longer than this start collapsed to keep questions above the fold. */
const INSTRUCTION_COLLAPSE_CHARS = 110;

interface NumberedQuestion {
  question: Question;
  ordinal: number;
}

/**
 * Part-local numbering: a multi-point image task spans several numbers, so the
 * next question continues where the previous one ended.
 */
function numberQuestions(questions: Question[]): NumberedQuestion[] {
  return questions.reduce<NumberedQuestion[]>((acc, question) => {
    const previous = acc[acc.length - 1];
    const ordinal = previous
      ? previous.ordinal + questionPointCount(previous.question)
      : 1;
    return [...acc, { question, ordinal }];
  }, []);
}

/**
 * Active part: a one-line instruction bar, then passage, banner image and one
 * card per question. Numbers are part-local, like the audio announces them.
 */
export default function PartContent({
  part,
  answers,
  onAnswerChange,
}: PartContentProps) {
  const [expanded, setExpanded] = useState(false);
  const instructionId = useId();
  const imageUrl = getMediaUrl(part.imagePath);
  // Image questions render their own overlay canvas, so hide the plain banner.
  const hasImageQuestion = part.questions.some(isImageQuestion);
  const instruction = part.instruction;
  const collapsible = instruction.length > INSTRUCTION_COLLAPSE_CHARS;

  const numberedQuestions = numberQuestions(part.questions);

  return (
    <section className="space-y-3">
      <div className="rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 py-2">
        <h2 className="flex items-baseline gap-2 text-xs leading-5 text-zinc-300">
          <span className="shrink-0 font-semibold text-zinc-100">
            {part.title}
          </span>
          <span
            id={instructionId}
            className={`min-w-0 flex-1 ${expanded ? "" : "line-clamp-1"}`}
          >
            {instruction}
          </span>
          {collapsible && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              aria-expanded={expanded}
              aria-controls={instructionId}
              className={`shrink-0 rounded text-[11px] font-medium text-emerald-400 hover:text-emerald-300 ${focusRingClass}`}
            >
              {expanded ? "Thu gọn" : "Xem thêm"}
            </button>
          )}
        </h2>
      </div>

      {part.passage && (
        <div
          className={`${cardClass} p-3 text-sm whitespace-pre-line text-zinc-200 sm:p-4`}
        >
          {part.passage}
        </div>
      )}

      {imageUrl && !hasImageQuestion && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageUrl}
          alt={`Hình minh hoạ cho ${part.title}`}
          className="max-h-72 w-auto rounded-lg border border-zinc-800"
        />
      )}

      <ul className="space-y-3">
        {numberedQuestions.map(({ question, ordinal }) => (
          <li key={question.id}>
            <QuestionCard
              question={question}
              ordinal={ordinal}
              value={answers[question.id]}
              onChange={(value) => onAnswerChange(question.id, value)}
              fallbackImagePath={part.imagePath}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}