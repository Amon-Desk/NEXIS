"use client";

import { useState } from "react";
import { useLocale } from "@/components/shared/LocaleContext";
import { focusRingClass } from "@/components/ui/styles";
import { isAnswerFilled } from "@/lib/answers";
import { isQuestionCorrect } from "@/lib/grading";
import { isImageQuestion, scoreImageQuestion } from "@/lib/imageScoring";
import { describeCorrectAnswer } from "@/lib/review";
import { buildColorReview, buildPinReview } from "@/lib/reviewImage";
import type { Question, UserAnswer } from "@/types/exam";

interface QuestionInstantCheckProps {
  question: Question;
  value: UserAnswer | undefined;
  enabled: boolean;
  onResult?: (correct: boolean) => void;
  onRetry?: () => void;
  compact?: boolean;
}

export default function QuestionInstantCheck({
  question,
  value,
  enabled,
  onResult,
  onRetry,
  compact = false,
}: QuestionInstantCheckProps) {
  const { t } = useLocale();
  const [checkedSnapshot, setCheckedSnapshot] = useState<string | null>(null);

  if (!enabled) return null;

  const currentSnapshot = JSON.stringify(value ?? null);
  const isChecked =
    checkedSnapshot !== null && checkedSnapshot === currentSnapshot;
  const filled = isAnswerFilled(value);

  function handleCheck() {
    if (!filled) return;
    const correct = isQuestionCorrect(question, value);
    setCheckedSnapshot(currentSnapshot);
    onResult?.(correct);
  }

  function handleRetry() {
    setCheckedSnapshot(null);
    onRetry?.();
  }

  const isCorrect = isChecked ? isQuestionCorrect(question, value) : false;
  const explanation =
    typeof question.explanation === "string" &&
    question.explanation.trim().length > 0
      ? question.explanation.trim()
      : null;

  const expectedSummary = (() => {
    if (!isChecked || isCorrect) return null;
    if (!isImageQuestion(question)) {
      return describeCorrectAnswer(question) || null;
    }
    const items =
      question.type === "image_pin_matching"
        ? buildPinReview(question, value)
        : buildColorReview(question, value);
    const wrongItems = items.filter((item) => !item.isCorrect);
    if (wrongItems.length === 0) return null;
    return wrongItems
      .map((item) => `#${item.number}: ${item.correctAnswer}`)
      .join(" · ");
  })();

  const imageScore =
    isChecked && isImageQuestion(question)
      ? scoreImageQuestion(question, value)
      : null;

  return (
    <div className={compact ? "pt-1.5" : "pt-2"}>
      {!isChecked ? (
        <button
          type="button"
          disabled={!filled}
          onClick={handleCheck}
          className={`inline-flex h-7 items-center gap-1.5 rounded-none border px-2.5 font-mono text-[11px] font-medium transition-colors duration-150 ${focusRingClass} ${
            filled
              ? "border-hub-border bg-hub-bg text-hub-text hover:border-hub-accent hover:text-hub-accent"
              : "cursor-not-allowed border-hub-border/60 bg-hub-bg/40 text-hub-muted/50"
          }`}
        >
          {t.examChrome.instantCheckButton}
        </button>
      ) : (
        <div
          role="status"
          className={`space-y-1.5 rounded-none border px-3 py-2 text-xs ${
            isCorrect
              ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-300"
              : "border-rose-500/50 bg-rose-500/10 text-rose-300"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-semibold tracking-wider uppercase">
              {isCorrect
                ? t.examChrome.instantCheckCorrect
                : t.examChrome.instantCheckIncorrect}
              {imageScore ? ` (${imageScore.earned}/${imageScore.total})` : ""}
            </span>
            <button
              type="button"
              onClick={handleRetry}
              className={`rounded-none border border-current/30 px-2 py-0.5 font-mono text-[10px] font-medium transition-colors hover:bg-white/5 ${focusRingClass}`}
            >
              {t.examChrome.instantCheckRetry}
            </button>
          </div>

          {expectedSummary && (
            <p className="text-xs text-hub-text">
              <span className="font-mono text-[11px] text-hub-muted">
                {t.examChrome.instantCheckCorrectAnswer}
              </span>
              <span className="font-medium text-emerald-300">
                {expectedSummary}
              </span>
            </p>
          )}

          {explanation && (
            <p className="border-t border-current/20 pt-1.5 text-xs leading-relaxed text-hub-text">
              <span className="font-mono text-[11px] text-hub-muted">
                {t.examChrome.instantCheckExplanation}
              </span>
              {explanation}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
