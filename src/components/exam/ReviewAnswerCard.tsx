"use client";

import { useState } from "react";
import {
  swissFocusRing,
  swissMonoClass,
  swissPanelClass,
  swissTagDangerClass,
  swissTagSuccessClass,
} from "@/components/ui/swissStyles";
import type { QuestionReview } from "@/lib/review";
import { BookThumb } from "./BookMedia";

/** Clicks needed before the answer key of a wrong item is revealed. */
const REVEAL_CLICKS = 3;

interface ReviewAnswerCardProps {
  item: QuestionReview;
  /** Renders the question's own picture inline as a compact thumbnail. */
  showImage?: boolean;
  /** Shows expected answers immediately without the 3-click reveal gate (Practice Mode). */
  revealImmediately?: boolean;
  /** Displays verified explanations on incorrect answers when source content provides them (Practice Mode only). */
  showExplanation?: boolean;
}

/**
 * One card in the "Xem lại đáp án" grid. In Practice Mode, expected answers,
 * accepted alternatives, and verified explanations for incorrect answers are
 * shown directly after submission.
 */
export default function ReviewAnswerCard({
  item,
  showImage = false,
  revealImmediately = false,
  showExplanation = false,
}: ReviewAnswerCardProps) {
  const [clicks, setClicks] = useState(0);
  const revealed = revealImmediately || item.isCorrect || clicks >= REVEAL_CLICKS;
  const clicksLeft = REVEAL_CLICKS - clicks;
  const hasThumb = showImage && Boolean(item.imagePath);
  const hasAlternatives =
    Array.isArray(item.acceptedAnswers) && item.acceptedAnswers.length > 1;
  const primaryAnswer = hasAlternatives
    ? item.acceptedAnswers![0]
    : item.correctAnswer;
  const alternativeAnswers = hasAlternatives
    ? item.acceptedAnswers!.slice(1)
    : [];
  const explanationText =
    showExplanation && !item.isCorrect && item.explanation
      ? item.explanation
      : null;

  function handleReveal() {
    if (revealed) return;
    setClicks((prev) => Math.min(prev + 1, REVEAL_CLICKS));
  }

  return (
    <li
      onClick={revealed ? undefined : handleReveal}
      className={`${swissPanelClass} relative overflow-hidden p-4 pl-5 text-sm transition-colors duration-150 ${
        revealed ? "" : "cursor-pointer select-none hover:bg-hub-surface-hover"
      }`}
    >
      <span
        aria-hidden="true"
        className={`absolute inset-y-0 left-0 w-[2px] ${
          item.isCorrect ? "bg-emerald-400" : "bg-rose-500"
        }`}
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
                Câu {item.number}
              </span>
            </div>
            <span
              className={
                item.isCorrect ? swissTagSuccessClass : swissTagDangerClass
              }
            >
              {item.isCorrect ? "Đúng" : "Sai"}
            </span>
          </div>

          <div className="mt-3 text-xs text-hub-muted">
            <span>Trả lời của bạn: </span>
            {item.userAnswer.includes("\n") ? (
              <div className="mt-1.5 border border-hub-border bg-hub-bg p-2.5 text-sm leading-6 font-normal whitespace-pre-wrap break-words text-hub-text">
                {item.userAnswer}
              </div>
            ) : (
              <span className="text-sm font-medium whitespace-pre-wrap break-words text-hub-text">
                {item.userAnswer}
              </span>
            )}
          </div>

          {revealed ? (
            <div className="mt-1 space-y-1">
              <p className="text-xs text-hub-muted">
                Đáp án đúng:{" "}
                <span className="text-sm font-medium text-hub-accent">
                  {primaryAnswer}
                </span>
              </p>
              {alternativeAnswers.length > 0 && (
                <p className="text-xs text-hub-muted">
                  Đáp án chấp nhận khác:{" "}
                  <span className="font-medium text-hub-text">
                    {alternativeAnswers.join(" · ")}
                  </span>
                </p>
              )}
              {explanationText && (
                <p className="mt-2 border-t border-hub-border/70 pt-2 text-xs leading-relaxed text-hub-text">
                  <span className="font-mono text-[11px] text-hub-muted">
                    Giải thích:{" "}
                  </span>
                  {explanationText}
                </p>
              )}
            </div>
          ) : (
            <button
              type="button"
              aria-live="polite"
              className={`${swissFocusRing} mt-2.5 flex w-full items-center justify-between gap-2 rounded-[2px] border border-dashed border-hub-border bg-hub-bg px-2.5 py-1.5 text-left font-mono text-[11px] text-hub-muted transition-colors duration-150 hover:border-hub-accent/60 hover:text-hub-text`}
            >
              <span>
                {clicksLeft === REVEAL_CLICKS
                  ? "Nhấn 3 lần để xem đáp án"
                  : `Nhấn thêm ${clicksLeft} lần để xem đáp án`}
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
