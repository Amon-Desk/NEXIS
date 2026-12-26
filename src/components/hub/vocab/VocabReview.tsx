"use client";

import { useMemo, useState } from "react";
import { hubMonoClass, hubPanelClass } from "@/components/hub/hubStyles";
import { useLocale } from "@/components/shared/LocaleContext";
import { swissFocusRing } from "@/components/ui/swissStyles";
import type { VocabularyEntry } from "@/lib/vocab/types";
import {
  filterReviewEntries,
  getEntryProgress,
  type VocabProgressMap,
} from "@/lib/vocab/vocabProgress";

interface VocabReviewProps {
  entries: readonly VocabularyEntry[];
  progressMap: VocabProgressMap;
  onStartFlashcards: (subset: VocabularyEntry[]) => void;
  onStartPractice: (subset: VocabularyEntry[]) => void;
}

export default function VocabReview({
  entries,
  progressMap,
  onStartFlashcards,
  onStartPractice,
}: VocabReviewProps) {
  const { t } = useLocale();
  const [showKnown, setShowKnown] = useState(false);

  const reviewEntries = useMemo(
    () => filterReviewEntries(entries, progressMap, showKnown),
    [entries, progressMap, showKnown],
  );

  const allKnown = useMemo(
    () =>
      entries.length > 0 &&
      entries.every((e) => progressMap[e.id]?.status === "known"),
    [entries, progressMap],
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <h3
          className={`${hubMonoClass} text-[11px] tracking-[0.14em] text-hub-muted`}
        >
          {t.vocab.review.heading} ({reviewEntries.length})
        </h3>
        <label className="flex cursor-pointer items-center gap-2 font-mono text-[11px] text-hub-muted">
          <input
            type="checkbox"
            checked={showKnown}
            onChange={(event) => setShowKnown(event.target.checked)}
            className="accent-hub-accent"
          />
          {t.vocab.review.showKnown}
        </label>
      </div>

      {reviewEntries.length === 0 ? (
        <div
          className={`${hubPanelClass} border-dashed px-5 py-10 text-center text-sm text-hub-muted`}
        >
          {allKnown
            ? t.vocab.review.emptyAllKnown
            : t.vocab.review.emptyNeedReview}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onStartFlashcards(reviewEntries)}
              className={`inline-flex min-h-[38px] items-center border border-hub-accent bg-hub-accent/15 px-3.5 font-mono text-xs font-semibold text-hub-accent uppercase hover:bg-hub-accent/25 ${swissFocusRing}`}
            >
              {t.vocab.review.studyFlashcards}
            </button>
            <button
              type="button"
              onClick={() => onStartPractice(reviewEntries)}
              className={`inline-flex min-h-[38px] items-center border border-hub-border bg-hub-bg px-3.5 font-mono text-xs text-hub-text uppercase hover:border-hub-accent hover:text-hub-accent ${swissFocusRing}`}
            >
              {t.vocab.review.startPractice}
            </button>
          </div>

          <ul className={`${hubPanelClass} divide-y divide-hub-border`}>
            {reviewEntries.map((entry) => {
              const prog = getEntryProgress(progressMap, entry.id);
              const isKnown = prog.status === "known";
              return (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-hub-text">{entry.word}</p>
                    <p className="text-xs text-hub-muted">{entry.meaningVi}</p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-[11px] text-hub-muted">
                      {t.vocab.review.statsLabel(
                        prog.correctCount,
                        prog.incorrectCount,
                      )}
                    </span>
                    <span
                      className={`border px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                        isKnown
                          ? "border-hub-accent/50 bg-hub-accent/10 text-hub-accent"
                          : "border-amber-500/50 bg-amber-500/10 text-amber-300"
                      }`}
                    >
                      {isKnown
                        ? t.vocab.status.known
                        : t.vocab.status.needsReview}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
