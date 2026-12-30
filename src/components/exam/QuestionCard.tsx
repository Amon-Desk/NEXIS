"use client";

import { isAnswerFilled } from "@/lib/answers";
import {
  formatLocalNumber,
  isColorDropAnswer,
  isImageQuestion,
  isPinAnswerMap,
  questionPointCount,
} from "@/lib/imageScoring";
import { isLongFormWritingQuestion } from "@/lib/partLayout";
import { studentText } from "@/lib/questionText";
import MediaImage from "@/components/ui/MediaImage";
import { swissMonoClass, swissTagAccentClass } from "@/components/ui/swissStyles";
import type { ImageSize, Question, UserAnswer } from "@/types/exam";
import { useOptionalExamSession } from "./ExamSessionContext";
import ImageColorDropInput from "./ImageColorDropInput";
import ImagePinMatchingInput from "./ImagePinMatchingInput";
import QuestionFlagButton from "./QuestionFlagButton";
import QuestionInstantCheck from "./QuestionInstantCheck";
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
  /** Part-level natural image size used to pre-size viewport-fitted stages. */
  fallbackImageSize?: ImageSize;
  /**
   * Full-bleed card for interactive picture tasks: drops the card border and
   * padding so the widget's own split grid lines up with the shared exam columns.
   */
  flush?: boolean;
  /** Optional overrides when rendered outside ExamSessionProvider (e.g. Wrong Answer Review). */
  allowInstantCheck?: boolean;
  hideFlag?: boolean;
  onInstantResult?: (correct: boolean) => void;
}

/** Renders one question with the input widget matching its type. */
export default function QuestionCard({
  question,
  ordinal,
  value,
  onChange,
  fallbackImagePath,
  fallbackImageSize,
  flush = false,
  allowInstantCheck,
  hideFlag = false,
  onInstantResult,
}: QuestionCardProps) {
  const session = useOptionalExamSession();
  const isImageType = isImageQuestion(question);
  const imagePath = question.imagePath ?? (isImageType ? fallbackImagePath : undefined);
  const imageSize = question.imageSize ?? (isImageType ? fallbackImageSize : undefined);
  const stringValue = typeof value === "string" ? value : "";
  const answered = isAnswerFilled(value);
  const flagged = session ? session.flaggedQuestionIds.includes(question.id) : false;
  // Instant feedback is strictly prohibited during any active examination
  // (Practice Mode and Ranked/Test Mode). It is allowed only in standalone
  // post-examination Wrong Answer Review where no ExamSessionProvider exists.
  const instantCheckEnabled = !session && Boolean(allowInstantCheck);
  const numberLabel = `Question ${formatLocalNumber(ordinal, questionPointCount(question))}`;
  const surfaceClass = flush
    ? "flex min-h-0 flex-1 flex-col gap-2"
    : `space-y-3 rounded-none border p-3.5 transition-colors sm:p-4 ${
        answered
          ? "border-hub-accent/50 bg-hub-surface"
          : "border-hub-border bg-hub-surface"
      }`;

  return (
    <article data-question-id={question.id} className={surfaceClass}>
      {flush ? (
        <div className="flex shrink-0 items-center justify-between gap-2 px-0.5">
          <div className="flex min-w-0 items-center gap-2">
            <p
              className={`${swissMonoClass} shrink-0 text-[11px] font-semibold tracking-[0.06em] text-hub-accent`}
            >
              {numberLabel}
            </p>
            <p className="min-w-0 truncate text-sm font-medium text-hub-text">
              {studentText(question.prompt)}
            </p>
            {session && !hideFlag && (
              <QuestionFlagButton
                flagged={flagged}
                questionLabel={numberLabel}
                onToggle={() => session.onToggleFlag(question.id)}
              />
            )}
          </div>
          {answered && (
            <span className={`${swissTagAccentClass} shrink-0`}>Answered</span>
          )}
        </div>
      ) : (
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <p
                className={`${swissMonoClass} text-[11px] font-semibold tracking-[0.06em] text-hub-accent`}
              >
                {numberLabel}
              </p>
              {session && !hideFlag && (
                <QuestionFlagButton
                  flagged={flagged}
                  questionLabel={numberLabel}
                  onToggle={() => session.onToggleFlag(question.id)}
                />
              )}
            </div>
            <p className="text-hub-text">{studentText(question.prompt)}</p>
          </div>

          {answered && <span className={swissTagAccentClass}>Answered</span>}
        </div>
      )}

      {imagePath && !isImageType && (
        <MediaImage
          path={imagePath}
          alt={`Picture for ${numberLabel}`}
          className="max-h-64 w-auto rounded-none border border-hub-border"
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
        <FillBlankInput
          value={stringValue}
          onChange={onChange}
          multiline={isLongFormWritingQuestion(question)}
        />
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
          imageSize={imageSize}
          value={isPinAnswerMap(value) ? value : {}}
          onChange={onChange}
        />
      )}
      {question.type === "image_color_drop" && (
        <ImageColorDropInput
          question={question}
          imagePath={imagePath}
          imageSize={imageSize}
          value={isColorDropAnswer(value) ? value : {}}
          onChange={onChange}
        />
      )}

      {instantCheckEnabled && (
        <QuestionInstantCheck
          question={question}
          value={value}
          enabled={instantCheckEnabled}
          onResult={onInstantResult}
        />
      )}
    </article>
  );
}