"use client";

import { useState } from "react";
import { useLocale } from "@/components/shared/LocaleContext";
import {
  swissFocusRing,
  swissMonoClass,
  swissPanelClass,
  swissTagDangerClass,
  swissTagMutedClass,
  swissTagSuccessClass,
  swissTagWarnClass,
} from "@/components/ui/swissStyles";
import type { QuestionGradingStatus } from "@/lib/grading";
import type { QuestionReview } from "@/lib/review";
import { BookThumb } from "./BookMedia";

const REVEAL_CLICKS = 3;

interface ReviewAnswerCardProps {
  item: QuestionReview;
  showImage?: boolean;
  revealImmediately?: boolean;
  showExplanation?: boolean;
}

export default function ReviewAnswerCard({
  item,
  showImage = false,
  revealImmediately = false,
  showExplanation = false,
}: ReviewAnswerCardProps) {
  const { t } = useLocale();
  const [clicks, setClicks] = useState(0);
  const status: QuestionGradingStatus =
    item.status ?? (item.isCorrect ? "correct" : "incorrect");
  const isSubjective = Boolean(item.isSubjective);
  const revealed =
    isSubjective || revealImmediately || item.isCorrect || clicks >= REVEAL_CLICKS;
  const clicksLeft = REVEAL_CLICKS - clicks;
  const hasThumb = showImage && Boolean(item.imagePath);
  const hasAlternatives =
    !isSubjective &&
    Array.isArray(item.acceptedAnswers) &&
    item.acceptedAnswers.length > 1;
  const primaryAnswer = hasAlternatives
    ? item.acceptedAnswers![0]
    : item.correctAnswer;
  const alternativeAnswers = hasAlternatives
    ? item.acceptedAnswers!.slice(1)
    : [];
  const explanationText =
    showExplanation && !item.isCorrect && !isSubjective && item.explanation
      ? item.explanation
      : null;

  const badgeClass =
    status === "correct" || status === "graded"
      ? swissTagSuccessClass
      : status === "incorrect"
        ? swissTagDangerClass
        : status === "pending"
          ? swissTagWarnClass
          : swissTagMutedClass;
  const barClass =
    status === "correct" || status === "graded"
      ? "bg-emerald-400"
      : status === "incorrect"
        ? "bg-rose-500"
        : status === "pending"
          ? "bg-amber-400"
          : "bg-hub-border";

  function handleReveal() {
    if (revealed) return;
    setClicks((prev) => Math.min(prev + 1, REVEAL_CLICKS));
  }

  return (
    <li
      onClick={revealed ? undefined : handleReveal}
      className={`${swissPanelClass} relative overflow-hidden rounded-xl p-4 pl-5 text-sm transition-colors duration-150 ${
        revealed ? "" : "cursor-pointer select-none hover:bg-hub-surface-hover"
      }`}
    >
      <span
        aria-hidden="true"
        className={`absolute inset-y-0 left-0 w-[3px] ${barClass}`}
      />
      <div className={hasThumb ? "flex items-start gap-3" : ""}>
        {hasThumb && item.imagePath && (
          <div
            onClick={(event) => event.stopPropagation()}
            className="shrink-0"
          >
            <BookThumb
              path={item.imagePath}
              size={item.imageSize}
              ordinal={item.number}
              zoomable={item.zoomable ?? true}
            />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-1">
              {item.partTitle && (
                <p
                  className={`${swissMonoClass} truncate text-[10px] tracking-[0.12em] text-hub-muted`}
                >
                  {item.partTitle}
                </p>
              )}
              <span className="block font-mono text-sm font-semibold text-hub-text">
                {t.examChrome.reviewQuestionPrefix(item.number)}
              </span>
            </div>
            <span className={`${badgeClass} rounded-lg`}>
              {t.examChrome.reviewStatusLabels[status]}
            </span>
          </div>

          <div className="mt-3 text-xs text-hub-muted">
            <span>{t.examChrome.reviewYourAnswer}</span>
            {item.userAnswer.includes("\n") ? (
              <div className="mt-1.5 rounded-lg border border-hub-border/80 bg-hub-bg p-3 text-sm leading-6 font-normal whitespace-pre-wrap break-words text-hub-text">
                {item.userAnswer}
              </div>
            ) : (
              <span className="text-sm font-medium whitespace-pre-wrap break-words text-hub-text">
                {item.userAnswer}
              </span>
            )}
          </div>

          {isSubjective ? (
            <p className="mt-2 border-t border-hub-border/70 pt-2 text-xs text-hub-muted">
              {status === "pending"
                ? t.examChrome.reviewPendingTeacherNote
                : status === "ungraded"
                  ? t.examChrome.reviewAnonSubjectiveNote
                  : t.examChrome.reviewNoResponseNote}
              {typeof item.wordCount === "number" && item.wordCount > 0 && (
                <span className="ml-2 font-mono text-[11px] text-hub-muted">
                  · {t.examChrome.reviewWordCount(item.wordCount)}
                </span>
              )}
            </p>
          ) : revealed ? (
            <div className="mt-1 space-y-1">
              <p className="text-xs text-hub-muted">
                {t.examChrome.reviewCorrectAnswer}
                <span className="text-sm font-medium text-hub-accent">
                  {primaryAnswer}
                </span>
              </p>
              {alternativeAnswers.length > 0 && (
                <p className="text-xs text-hub-muted">
                  {t.examChrome.reviewAltAnswers}
                  <span className="font-medium text-hub-text">
                    {alternativeAnswers.join(" · ")}
                  </span>
                </p>
              )}
              {explanationText && (
                <p className="mt-2 border-t border-hub-border/70 pt-2 text-xs leading-relaxed text-hub-text">
                  <span className="font-mono text-[11px] text-hub-muted">
                    {t.examChrome.reviewExplanation}
                  </span>
                  {explanationText}
                </p>
              )}
            </div>
          ) : (
            <button
              type="button"
              aria-live="polite"
              className={`${swissFocusRing} mt-2.5 flex w-full items-center justify-between gap-2 rounded-lg border border-dashed border-hub-border bg-hub-bg px-3 py-2 text-left font-sans text-xs font-medium text-hub-muted transition-colors duration-150 hover:border-hub-accent/60 hover:text-hub-text`}
            >
              <span>
                {clicksLeft === REVEAL_CLICKS
                  ? t.examChrome.reviewRevealFirst
                  : t.examChrome.reviewRevealMore(clicksLeft)}
              </span>
              <span aria-hidden="true" className="tabular-nums">
                {clicksLeft}/3
              </span>
            </button>
          )}
        </div>
      </div>
    </li>
  );
}
