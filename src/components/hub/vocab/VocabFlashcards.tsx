"use client";

import { useCallback, useEffect, useState } from "react";
import { hubMonoClass, hubPanelClass } from "@/components/hub/hubStyles";
import { useLocale } from "@/components/shared/LocaleContext";
import {
  swissActiveControlClass,
  swissFocusRing,
  swissSegmentedTrackClass,
} from "@/components/ui/swissStyles";
import type { VocabularyEntry } from "@/lib/vocab/types";
import {
  getEntryProgress,
  type VocabProgressMap,
} from "@/lib/vocab/vocabProgress";

type FlashcardDirection = "en_to_vi" | "vi_to_en";

interface VocabFlashcardsProps {
  entries: readonly VocabularyEntry[];
  progressMap: VocabProgressMap;
  onMarkStatus: (entryId: string, status: "known" | "needs_review") => void;
}

function shuffleOrder(count: number): number[] {
  const arr = Array.from({ length: count }, (_, i) => i);
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export default function VocabFlashcards({
  entries,
  progressMap,
  onMarkStatus,
}: VocabFlashcardsProps) {
  const { t } = useLocale();
  const [direction, setDirection] = useState<FlashcardDirection>("en_to_vi");
  const [shuffled, setShuffled] = useState(false);
  const [order, setOrder] = useState<number[]>(() =>
    Array.from({ length: entries.length }, (_, i) => i),
  );
  const [position, setPosition] = useState(0);
  const [revealed, setRevealed] = useState(false);

  const safeOrder =
    order.length === entries.length
      ? order
      : Array.from({ length: entries.length }, (_, i) => i);
  const safePosition = Math.min(Math.max(0, position), Math.max(0, entries.length - 1));
  const currentEntry = entries[safeOrder[safePosition]];
  const currentProgress = currentEntry
    ? getEntryProgress(progressMap, currentEntry.id)
    : null;

  const goPrev = useCallback(() => {
    setPosition((prev) => Math.max(0, prev - 1));
    setRevealed(false);
  }, []);

  const goNext = useCallback(() => {
    setPosition((prev) => Math.min(Math.max(0, entries.length - 1), prev + 1));
    setRevealed(false);
  }, [entries.length]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        goPrev();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        goNext();
      } else if (event.key === " ") {
        if (target?.tagName === "BUTTON") return;
        event.preventDefault();
        setRevealed((prev) => !prev);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [goPrev, goNext]);

  if (entries.length === 0 || !currentEntry) {
    return (
      <div
        className={`${hubPanelClass} border-dashed px-5 py-10 text-center text-sm text-hub-muted`}
      >
        {t.vocab.emptySetWords}
      </div>
    );
  }

  function handleDirectionChange(nextDir: FlashcardDirection) {
    setDirection(nextDir);
    setRevealed(false);
  }

  function handleToggleShuffle() {
    const nextShuffled = !shuffled;
    setShuffled(nextShuffled);
    setOrder(
      nextShuffled
        ? shuffleOrder(entries.length)
        : Array.from({ length: entries.length }, (_, i) => i),
    );
    setPosition(0);
    setRevealed(false);
  }

  function handleRestart() {
    setOrder(
      shuffled
        ? shuffleOrder(entries.length)
        : Array.from({ length: entries.length }, (_, i) => i),
    );
    setPosition(0);
    setRevealed(false);
  }

  function handleMark(status: "known" | "needs_review") {
    onMarkStatus(currentEntry.id, status);
  }

  const promptText =
    direction === "en_to_vi" ? currentEntry.word : currentEntry.meaningVi;
  const answerText =
    direction === "en_to_vi" ? currentEntry.meaningVi : currentEntry.word;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      {/* Compact control bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          role="group"
          aria-label={t.vocab.flashcards.directionAria}
          className={swissSegmentedTrackClass}
        >
          {(
            [
              { id: "en_to_vi", label: t.vocab.flashcards.enToVi },
              { id: "vi_to_en", label: t.vocab.flashcards.viToEn },
            ] as const
          ).map((opt) => {
            const active = direction === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleDirectionChange(opt.id)}
                className={`inline-flex h-[32px] items-center justify-center rounded-none px-3 font-mono text-[11px] whitespace-nowrap transition-colors ${swissFocusRing} ${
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

        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-pressed={shuffled}
            onClick={handleToggleShuffle}
            className={`inline-flex h-[34px] items-center border px-3 font-mono text-[11px] uppercase transition-colors ${swissFocusRing} ${
              shuffled
                ? "border-hub-accent bg-hub-accent/15 text-hub-accent"
                : "border-hub-border bg-hub-bg text-hub-muted hover:text-hub-text"
            }`}
          >
            {shuffled
              ? t.vocab.flashcards.shuffled
              : t.vocab.flashcards.shuffle}
          </button>
          <button
            type="button"
            onClick={handleRestart}
            className={`inline-flex h-[34px] items-center border border-hub-border bg-hub-bg px-3 font-mono text-[11px] text-hub-muted uppercase hover:text-hub-text ${swissFocusRing}`}
          >
            {t.vocab.flashcards.restart}
          </button>
          <span
            className={`${hubMonoClass} ml-1 text-xs text-hub-muted`}
            aria-live="polite"
          >
            {t.vocab.flashcards.cardProgress(safePosition + 1, entries.length)}
          </span>
        </div>
      </div>

      {/* Interactive card surface — instant reveal without slow flip animations */}
      <button
        type="button"
        onClick={() => setRevealed((prev) => !prev)}
        aria-expanded={revealed}
        className={`${hubPanelClass} flex min-h-[240px] w-full cursor-pointer flex-col items-center justify-center gap-4 border px-6 py-10 text-center transition-colors hover:border-hub-accent/60 sm:min-h-[280px] ${swissFocusRing}`}
      >
        <span
          className={`${hubMonoClass} text-[10px] tracking-[0.16em] text-hub-muted`}
        >
          {revealed
            ? t.vocab.flashcards.answerSideLabel
            : t.vocab.flashcards.promptSideLabel}
        </span>

        {!revealed ? (
          <div className="space-y-2">
            <p className="text-2xl font-bold text-hub-text sm:text-3xl">
              {promptText}
            </p>
            {direction === "en_to_vi" &&
              (currentEntry.partOfSpeech || currentEntry.ipa) && (
                <p className="font-mono text-xs text-hub-muted">
                  {[currentEntry.partOfSpeech, currentEntry.ipa]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
          </div>
        ) : (
          <div className="max-w-lg space-y-3">
            <p className="text-2xl font-bold text-hub-accent sm:text-3xl">
              {answerText}
            </p>
            <p className="text-sm text-hub-muted">{promptText}</p>
            {(currentEntry.partOfSpeech || currentEntry.ipa) && (
              <p className="font-mono text-xs text-hub-muted">
                {[currentEntry.partOfSpeech, currentEntry.ipa]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
            {currentEntry.definitionEn && (
              <p className="text-sm leading-relaxed text-hub-text/90">
                {currentEntry.definitionEn}
              </p>
            )}
            {currentEntry.exampleSentence && (
              <p className="text-xs leading-relaxed text-hub-muted italic">
                “{currentEntry.exampleSentence}”
              </p>
            )}
          </div>
        )}

        <span className="mt-2 font-mono text-[11px] text-hub-muted">
          {revealed
            ? t.vocab.flashcards.tapToHide
            : t.vocab.flashcards.tapToReveal}
        </span>
      </button>

      {/* Progress status actions (independent of navigation & reveal state) */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          aria-pressed={currentProgress?.status === "needs_review"}
          onClick={() => handleMark("needs_review")}
          className={`inline-flex min-h-[42px] items-center justify-center border px-4 font-mono text-xs tracking-[0.08em] uppercase transition-colors ${swissFocusRing} ${
            currentProgress?.status === "needs_review"
              ? "border-amber-400 bg-amber-500/15 font-semibold text-amber-300"
              : "border-hub-border bg-hub-bg text-hub-text hover:border-amber-400/70 hover:text-amber-300"
          }`}
        >
          {t.vocab.flashcards.needsReview}
        </button>
        <button
          type="button"
          aria-pressed={currentProgress?.status === "known"}
          onClick={() => handleMark("known")}
          className={`inline-flex min-h-[42px] items-center justify-center border px-4 font-mono text-xs tracking-[0.08em] uppercase transition-colors ${swissFocusRing} ${
            currentProgress?.status === "known"
              ? "border-hub-accent bg-hub-accent/15 font-semibold text-hub-accent"
              : "border-hub-border bg-hub-bg text-hub-text hover:border-hub-accent/70 hover:text-hub-accent"
          }`}
        >
          {t.vocab.flashcards.known}
        </button>
      </div>

      {/* Independent card navigation */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={safePosition <= 0}
          onClick={goPrev}
          className={`inline-flex min-h-[40px] items-center justify-center border border-hub-border bg-hub-bg px-4 font-mono text-xs text-hub-text uppercase transition-colors hover:border-hub-accent disabled:cursor-not-allowed disabled:opacity-40 ${swissFocusRing}`}
        >
          ‹ {t.vocab.flashcards.previous}
        </button>

        <span className="hidden font-mono text-[10px] text-hub-muted sm:inline">
          {t.vocab.flashcards.keyboardHint}
        </span>

        <button
          type="button"
          disabled={safePosition >= entries.length - 1}
          onClick={goNext}
          className={`inline-flex min-h-[40px] items-center justify-center border border-hub-border bg-hub-bg px-4 font-mono text-xs text-hub-text uppercase transition-colors hover:border-hub-accent disabled:cursor-not-allowed disabled:opacity-40 ${swissFocusRing}`}
        >
          {t.vocab.flashcards.next} ›
        </button>
      </div>
    </div>
  );
}
