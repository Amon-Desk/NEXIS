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
}

/**
 * One card in the "Xem lại đáp án" grid. Correct items show the answer key
 * right away; wrong or unanswered items keep it masked until the card has been
 * clicked three times, so the student can retry before seeing the key.
 */
export default function ReviewAnswerCard({
  item,
  showImage = false,
}: ReviewAnswerCardProps) {
  const [clicks, setClicks] = useState(0);
  const revealed = item.isCorrect || clicks >= REVEAL_CLICKS;
  const clicksLeft = REVEAL_CLICKS - clicks;
  const hasThumb = showImage && Boolean(item.imagePath);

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
            <p className="mt-1 text-xs text-hub-muted">
              Đáp án đúng:{" "}
              <span className="text-sm font-medium text-hub-accent">
                {item.correctAnswer}
              </span>
            </p>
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
