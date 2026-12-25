"use client";

import { useState } from "react";
import type { QuestionReview } from "@/lib/review";

/** Clicks needed before the answer key of a wrong item is revealed. */
const REVEAL_CLICKS = 3;

interface ReviewAnswerCardProps {
  item: QuestionReview;
}

/**
 * One card in the "Xem lại đáp án" grid. Correct items show the answer key
 * right away; wrong or unanswered items keep it masked until the card has been
 * clicked three times, so the student can retry before seeing the key.
 */
export default function ReviewAnswerCard({ item }: ReviewAnswerCardProps) {
  const [clicks, setClicks] = useState(0);
  const revealed = item.isCorrect || clicks >= REVEAL_CLICKS;
  const clicksLeft = REVEAL_CLICKS - clicks;

  function handleReveal() {
    if (revealed) return;
    setClicks((prev) => Math.min(prev + 1, REVEAL_CLICKS));
  }

  return (
    <li
      onClick={revealed ? undefined : handleReveal}
      className={`relative overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/90 p-4 pl-5 text-sm ${
        revealed ? "" : "cursor-pointer select-none"
      }`}
    >
      <span
        aria-hidden="true"
        className={`absolute inset-y-0 left-0 w-1 ${
          item.isCorrect ? "bg-emerald-500" : "bg-rose-500"
        }`}
      />
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          {item.partTitle && (
            <p className="truncate font-mono text-[10px] font-medium tracking-wider text-zinc-400 uppercase">
              {item.partTitle}
            </p>
          )}
          <span className="font-semibold text-zinc-100">Câu {item.number}</span>
        </div>
        <span
          className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${
            item.isCorrect
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
              : "border-rose-500/40 bg-rose-500/10 text-rose-300"
          }`}
        >
          {item.isCorrect ? "Đúng" : "Sai"}
        </span>
      </div>

      <p className="mt-2 text-zinc-400">
        Trả lời của bạn:{" "}
        <span className="text-zinc-100">{item.userAnswer}</span>
      </p>

      {revealed ? (
        <p className="text-zinc-400">
          Đáp án đúng:{" "}
          <span className="font-medium text-emerald-300">
            {item.correctAnswer}
          </span>
        </p>
      ) : (
        <button
          type="button"
          aria-live="polite"
          className="mt-1 flex w-full items-center justify-between gap-2 rounded-lg border border-dashed border-zinc-700 px-2.5 py-1.5 text-left text-xs text-zinc-500 transition hover:border-zinc-600 hover:text-zinc-400 focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:outline-none"
        >
          <span>
            {clicksLeft === REVEAL_CLICKS
              ? "Nhấn 3 lần để xem đáp án"
              : `Nhấn thêm ${clicksLeft} lần để xem đáp án`}
          </span>
          <span aria-hidden="true" className="font-mono text-[11px]">
            {clicksLeft}/3
          </span>
        </button>
      )}
    </li>
  );
}
