"use client";

import { useState } from "react";
import { hubMonoClass, hubPanelClass } from "@/components/hub/hubStyles";
import { useLocale } from "@/components/shared/LocaleContext";
import {
  swissActiveControlClass,
  swissFocusRing,
  swissInputClass,
  swissSegmentedTrackClass,
} from "@/components/ui/swissStyles";
import {
  createPracticeSession,
  validateTypedAnswer,
  type PracticeAnswerRecord,
  type PracticeMode,
  type PracticeSession,
} from "@/lib/vocab/practiceEngine";
import type { VocabularyEntry } from "@/lib/vocab/types";

interface VocabPracticeProps {
  setId: string;
  entries: readonly VocabularyEntry[];
  /** Full set pool used to draw distractors even when practicing a Review subset. */
  fullPool?: readonly VocabularyEntry[];
  onRecordAnswer: (entryId: string, isCorrect: boolean) => void;
  onReturnToSet: () => void;
}

export default function VocabPractice({
  setId,
  entries,
  fullPool,
  onRecordAnswer,
  onReturnToSet,
}: VocabPracticeProps) {
  const { t } = useLocale();
  const [mode, setMode] = useState<PracticeMode>("en_to_vi");
  const [session, setSession] = useState<PracticeSession>(() =>
    createPracticeSession({
      setId,
      entries,
      fullPool,
      requestedMode: "en_to_vi",
    }),
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [typedInput, setTypedInput] = useState("");
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [records, setRecords] = useState<PracticeAnswerRecord[]>([]);
  const [completed, setCompleted] = useState(false);

  function startFreshSession(nextMode: PracticeMode) {
    setMode(nextMode);
    setSession(
      createPracticeSession({
        setId,
        entries,
        fullPool,
        requestedMode: nextMode,
      }),
    );
    setCurrentIndex(0);
    setTypedInput("");
    setSelectedOptionId(null);
    setRecords([]);
    setCompleted(false);
  }

  if (entries.length === 0 || session.questions.length === 0) {
    return (
      <div
        className={`${hubPanelClass} border-dashed px-5 py-10 text-center text-sm text-hub-muted`}
      >
        {t.vocab.emptySetWords}
      </div>
    );
  }

  const question = session.questions[currentIndex];
  const currentRecord = records.find((r) => r.questionIndex === currentIndex);
  const isAnswered = currentRecord !== undefined;

  function submitMcqOption(optionId: string) {
    if (isAnswered || !question) return;
    const isCorrect = optionId === question.correctOptionId;
    const chosenLabel =
      question.options.find((o) => o.id === optionId)?.label ?? "";
    setSelectedOptionId(optionId);
    setRecords((prev) => [
      ...prev,
      {
        questionIndex: question.index,
        entryId: question.entry.id,
        userAnswer: chosenLabel,
        isCorrect,
      },
    ]);
    onRecordAnswer(question.entry.id, isCorrect);
  }

  function submitTypedAnswer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!question) return;
    if (isAnswered) {
      handleAdvance();
      return;
    }
    if (!typedInput.trim()) return;
    const isCorrect = validateTypedAnswer(typedInput, question.entry);
    setRecords((prev) => [
      ...prev,
      {
        questionIndex: question.index,
        entryId: question.entry.id,
        userAnswer: typedInput.trim(),
        isCorrect,
      },
    ]);
    onRecordAnswer(question.entry.id, isCorrect);
  }

  function handleAdvance() {
    if (currentIndex + 1 >= session.questions.length) {
      setCompleted(true);
      return;
    }
    setCurrentIndex((prev) => prev + 1);
    setTypedInput("");
    setSelectedOptionId(null);
  }

  if (completed) {
    const correctCount = records.filter((r) => r.isCorrect).length;
    const totalCount = session.questions.length;
    const accuracy =
      totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;
    const missedEntries = records
      .filter((r) => !r.isCorrect)
      .map((r) => session.questions[r.questionIndex]?.entry)
      .filter((e): e is VocabularyEntry => Boolean(e));

    return (
      <div
        key={`${session.sessionId}:summary`}
        className={`${hubPanelClass} mx-auto flex w-full max-w-2xl flex-col gap-5 p-5 sm:p-6`}
      >
        <div className="space-y-1">
          <p
            className={`${hubMonoClass} text-[11px] tracking-[0.16em] text-hub-muted`}
          >
            {t.vocab.practice.summaryHeading}
          </p>
          <p className="text-xs text-hub-muted">
            {t.vocab.practice.summaryDisclaimer}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="border border-hub-border bg-hub-bg p-3">
            <p className={`${hubMonoClass} text-[10px] text-hub-muted`}>
              {t.vocab.practice.summaryCorrect}
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-hub-accent">
              {correctCount}
            </p>
          </div>
          <div className="border border-hub-border bg-hub-bg p-3">
            <p className={`${hubMonoClass} text-[10px] text-hub-muted`}>
              {t.vocab.practice.summaryTotal}
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-hub-text">
              {totalCount}
            </p>
          </div>
          <div className="border border-hub-border bg-hub-bg p-3">
            <p className={`${hubMonoClass} text-[10px] text-hub-muted`}>
              {t.vocab.practice.summaryAccuracy}
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-hub-text">
              {accuracy}%
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <h3
            className={`${hubMonoClass} text-[11px] tracking-[0.12em] text-hub-muted`}
          >
            {t.vocab.practice.summaryReviewNeeded}
          </h3>
          {missedEntries.length === 0 ? (
            <p className="border border-hub-accent/40 bg-hub-accent/10 px-3.5 py-3 text-sm text-hub-accent">
              {t.vocab.practice.summaryPerfect}
            </p>
          ) : (
            <ul className="divide-y divide-hub-border border border-hub-border bg-hub-bg">
              {missedEntries.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-baseline justify-between gap-2 px-3.5 py-2.5 text-sm"
                >
                  <span className="font-semibold text-hub-text">
                    {entry.word}
                  </span>
                  <span className="text-hub-muted">{entry.meaningVi}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => startFreshSession(mode)}
            className={`inline-flex min-h-[40px] items-center justify-center border border-hub-accent bg-hub-accent/15 px-4 font-mono text-xs font-semibold text-hub-accent uppercase hover:bg-hub-accent/25 ${swissFocusRing}`}
          >
            {t.vocab.practice.summaryRetry}
          </button>
          <button
            type="button"
            onClick={onReturnToSet}
            className={`inline-flex min-h-[40px] items-center justify-center border border-hub-border bg-hub-bg px-4 font-mono text-xs text-hub-text uppercase hover:border-hub-muted ${swissFocusRing}`}
          >
            {t.vocab.practice.summaryReturn}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      key={session.sessionId}
      className="mx-auto flex w-full max-w-2xl flex-col gap-4"
    >
      {/* Mode selector + new session trigger */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          role="group"
          aria-label={t.vocab.practice.modeAria}
          className={swissSegmentedTrackClass}
        >
          {(
            [
              { id: "en_to_vi", label: t.vocab.practice.enToVi },
              { id: "vi_to_en", label: t.vocab.practice.viToEn },
              { id: "typed_recall", label: t.vocab.practice.typedRecall },
            ] as const
          ).map((opt) => {
            const active = mode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => startFreshSession(opt.id)}
                className={`inline-flex h-[32px] items-center justify-center rounded-none px-2.5 font-mono text-[11px] whitespace-nowrap transition-colors ${swissFocusRing} ${
                  active
                    ? swissActiveControlClass
                    : "text-hub-muted hover:bg-hub-surface-hover hover:text-hub-text"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => startFreshSession(mode)}
            className={`inline-flex h-[34px] items-center border border-hub-border bg-hub-bg px-3 font-mono text-[11px] text-hub-muted uppercase hover:text-hub-text ${swissFocusRing}`}
          >
            {t.vocab.practice.newSession}
          </button>
          <span
            className={`${hubMonoClass} text-xs text-hub-muted`}
            aria-live="polite"
          >
            {t.vocab.practice.progress(
              currentIndex + 1,
              session.questions.length,
            )}
          </span>
        </div>
      </div>

      {/* Question Card */}
      <div className={`${hubPanelClass} space-y-5 p-5 sm:p-6`}>
        <div className="space-y-2">
          <p className={`${hubMonoClass} text-[11px] text-hub-muted`}>
            {question.effectiveMode === "en_to_vi"
              ? t.vocab.practice.promptEnToVi
              : question.effectiveMode === "vi_to_en"
                ? t.vocab.practice.promptViToEn
                : t.vocab.practice.promptTyped}
          </p>

          <p className="text-2xl font-bold text-hub-text sm:text-3xl">
            {question.prompt}
          </p>

          {question.effectiveMode === "en_to_vi" &&
            (question.entry.partOfSpeech || question.entry.ipa) && (
              <p className="font-mono text-xs text-hub-muted">
                {[question.entry.partOfSpeech, question.entry.ipa]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}

          {question.fellBackToTyped && (
            <p className="border border-amber-500/40 bg-amber-500/10 px-3 py-2 font-mono text-[11px] text-amber-200">
              {t.vocab.practice.fallbackNotice}
            </p>
          )}
        </div>

        {question.effectiveMode === "typed_recall" ? (
          <form onSubmit={submitTypedAnswer} className="space-y-3">
            <input
              type="text"
              autoFocus
              autoComplete="off"
              spellCheck={false}
              readOnly={isAnswered}
              value={typedInput}
              onChange={(event) => setTypedInput(event.target.value)}
              placeholder={t.vocab.practice.typedPlaceholder}
              aria-label={t.vocab.practice.typedInputAria}
              className={swissInputClass}
            />
            {!isAnswered && (
              <button
                type="submit"
                disabled={!typedInput.trim()}
                className={`inline-flex min-h-[40px] items-center justify-center border border-hub-accent bg-hub-accent/15 px-4 font-mono text-xs font-semibold text-hub-accent uppercase hover:bg-hub-accent/25 disabled:cursor-not-allowed disabled:opacity-40 ${swissFocusRing}`}
              >
                {t.vocab.practice.checkAnswer}
              </button>
            )}
          </form>
        ) : (
          <div className="grid grid-cols-1 gap-2.5">
            {question.options.map((opt) => {
              const isSelected = selectedOptionId === opt.id;
              const isCorrectOption = opt.id === question.correctOptionId;

              let optClass =
                "border-hub-border bg-hub-bg text-hub-text hover:border-hub-accent/70 hover:bg-hub-surface-hover";
              if (isAnswered) {
                if (isCorrectOption) {
                  optClass =
                    "border-hub-accent bg-hub-accent/15 text-hub-accent font-semibold";
                } else if (isSelected && !isCorrectOption) {
                  optClass = "border-rose-500/70 bg-rose-500/15 text-rose-200";
                } else {
                  optClass = "border-hub-border bg-hub-bg text-hub-muted opacity-65";
                }
              }

              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isAnswered}
                  onClick={() => submitMcqOption(opt.id)}
                  className={`flex min-h-[46px] w-full items-center justify-between border px-4 py-2.5 text-left text-sm transition-colors disabled:cursor-default ${swissFocusRing} ${optClass}`}
                >
                  <span>{opt.label}</span>
                  {isAnswered && isCorrectOption && (
                    <span className="font-mono text-xs">✓</span>
                  )}
                  {isAnswered && isSelected && !isCorrectOption && (
                    <span className="font-mono text-xs">✕</span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {isAnswered && currentRecord && (
          <div
            role="status"
            aria-live="polite"
            className={`space-y-2 border p-3.5 text-sm ${
              currentRecord.isCorrect
                ? "border-hub-accent/50 bg-hub-accent/10 text-hub-accent"
                : "border-rose-500/50 bg-rose-500/10 text-rose-200"
            }`}
          >
            <p className="font-mono text-xs font-semibold uppercase">
              {currentRecord.isCorrect
                ? t.vocab.practice.correctFeedback
                : t.vocab.practice.incorrectFeedback}
            </p>
            {!currentRecord.isCorrect && (
              <p className="text-hub-text">
                <span className="text-hub-muted">
                  {t.vocab.practice.expectedAnswer}{" "}
                </span>
                <span className="font-semibold">
                  {question.effectiveMode === "en_to_vi"
                    ? question.entry.meaningVi
                    : question.entry.word}
                </span>
              </p>
            )}
            <div className="pt-1">
              <button
                type="button"
                onClick={handleAdvance}
                className={`inline-flex min-h-[38px] items-center justify-center border border-hub-text/30 bg-hub-bg px-4 font-mono text-xs text-hub-text uppercase hover:border-hub-accent hover:text-hub-accent ${swissFocusRing}`}
              >
                {currentIndex + 1 >= session.questions.length
                  ? t.vocab.practice.finishSession
                  : t.vocab.practice.nextQuestion}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
