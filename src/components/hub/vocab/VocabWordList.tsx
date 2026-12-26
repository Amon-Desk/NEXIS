"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { hubMonoClass, hubPanelClass } from "@/components/hub/hubStyles";
import { useLocale } from "@/components/shared/LocaleContext";
import { swissFocusRing, swissInputClass } from "@/components/ui/swissStyles";
import { getMediaUrl } from "@/lib/media";
import type { VocabularyEntry } from "@/lib/vocab/types";
import {
  getEntryProgress,
  type VocabLearningStatus,
  type VocabProgressMap,
} from "@/lib/vocab/vocabProgress";

interface VocabWordListProps {
  entries: readonly VocabularyEntry[];
  progressMap: VocabProgressMap;
}

function StatusBadge({
  status,
  labels,
}: {
  status: VocabLearningStatus;
  labels: { unseen: string; known: string; needsReview: string };
}) {
  if (status === "known") {
    return (
      <span className="inline-flex items-center border border-hub-accent/50 bg-hub-accent/10 px-1.5 py-0.5 font-mono text-[10px] tracking-[0.08em] text-hub-accent uppercase">
        {labels.known}
      </span>
    );
  }
  if (status === "needs_review") {
    return (
      <span className="inline-flex items-center border border-amber-500/50 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] tracking-[0.08em] text-amber-300 uppercase">
        {labels.needsReview}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center border border-hub-border px-1.5 py-0.5 font-mono text-[10px] tracking-[0.08em] text-hub-muted uppercase">
      {labels.unseen}
    </span>
  );
}

export default function VocabWordList({
  entries,
  progressMap,
}: VocabWordListProps) {
  const { t } = useLocale();
  const [search, setSearch] = useState("");
  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((entry) => {
      return (
        entry.word.toLowerCase().includes(q) ||
        entry.meaningVi.toLowerCase().includes(q) ||
        (entry.definitionEn?.toLowerCase().includes(q) ?? false) ||
        (entry.exampleSentence?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [entries, search]);

  function handleToggleAudio(entry: VocabularyEntry) {
    const resolved = getMediaUrl(entry.audioPath ?? undefined);
    if (!resolved) return;

    if (playingId === entry.id && audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
      setPlayingId(null);
      return;
    }

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }

    const audio = new Audio(resolved);
    audioRef.current = audio;
    setPlayingId(entry.id);
    audio.onended = () => {
      if (audioRef.current === audio) {
        audioRef.current = null;
        setPlayingId(null);
      }
    };
    audio.onerror = () => {
      if (audioRef.current === audio) {
        audioRef.current = null;
        setPlayingId(null);
      }
    };
    void audio.play().catch(() => {
      if (audioRef.current === audio) {
        audioRef.current = null;
        setPlayingId(null);
      }
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t.vocab.wordList.searchPlaceholder}
          aria-label={t.vocab.wordList.searchAria}
          className={`${swissInputClass} !min-h-[36px] !py-1.5 pr-8 text-xs`}
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch("")}
            aria-label={t.vocab.wordList.clearSearch}
            className={`absolute top-1/2 right-2 -translate-y-1/2 px-1 font-mono text-sm text-hub-muted hover:text-hub-text ${swissFocusRing}`}
          >
            ×
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div
          className={`${hubPanelClass} border-dashed px-4 py-8 text-center text-sm text-hub-muted`}
        >
          {entries.length === 0
            ? t.vocab.emptySetWords
            : t.vocab.wordList.noMatches}
        </div>
      ) : (
        <>
          {/* Desktop / Tablet structured table */}
          <div className={`${hubPanelClass} hidden overflow-x-auto sm:block`}>
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-hub-border bg-hub-bg/60">
                  <th
                    className={`${hubMonoClass} px-3.5 py-2.5 text-[10px] tracking-[0.12em] text-hub-muted`}
                  >
                    {t.vocab.wordList.colWord}
                  </th>
                  <th
                    className={`${hubMonoClass} px-3.5 py-2.5 text-[10px] tracking-[0.12em] text-hub-muted`}
                  >
                    {t.vocab.wordList.colMeaning}
                  </th>
                  <th
                    className={`${hubMonoClass} px-3.5 py-2.5 text-[10px] tracking-[0.12em] text-hub-muted`}
                  >
                    {t.vocab.wordList.colDetails}
                  </th>
                  <th
                    className={`${hubMonoClass} px-3.5 py-2.5 text-right text-[10px] tracking-[0.12em] text-hub-muted`}
                  >
                    {t.vocab.wordList.colStatus}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hub-border">
                {filtered.map((entry) => {
                  const prog = getEntryProgress(progressMap, entry.id);
                  const hasAudio = Boolean(getMediaUrl(entry.audioPath ?? undefined));
                  const isPlaying = playingId === entry.id;

                  return (
                    <tr key={entry.id} className="align-top hover:bg-hub-surface-hover/40">
                      <td className="px-3.5 py-3">
                        <div className="flex items-start gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-hub-text">
                              {entry.word}
                            </p>
                            {(entry.partOfSpeech || entry.ipa) && (
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-hub-muted">
                                {entry.partOfSpeech && (
                                  <span className="italic">{entry.partOfSpeech}</span>
                                )}
                                {entry.ipa && <span>{entry.ipa}</span>}
                              </div>
                            )}
                          </div>
                          {hasAudio && (
                            <button
                              type="button"
                              onClick={() => handleToggleAudio(entry)}
                              aria-label={
                                isPlaying
                                  ? t.vocab.wordList.stopAudioAria(entry.word)
                                  : t.vocab.wordList.playAudioAria(entry.word)
                              }
                              aria-pressed={isPlaying}
                              className={`ml-auto inline-flex h-7 w-7 shrink-0 items-center justify-center border border-hub-border bg-hub-bg text-hub-muted transition-colors hover:border-hub-accent hover:text-hub-accent ${swissFocusRing} ${
                                isPlaying ? "border-hub-accent text-hub-accent" : ""
                              }`}
                            >
                              {isPlaying ? "■" : "▶"}
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-3.5 py-3 text-hub-text">
                        {entry.meaningVi}
                      </td>
                      <td className="px-3.5 py-3 text-xs leading-relaxed text-hub-muted">
                        {entry.definitionEn && (
                          <p>
                            <span className="sr-only">
                              {t.vocab.wordList.definitionLabel}:{" "}
                            </span>
                            {entry.definitionEn}
                          </p>
                        )}
                        {entry.exampleSentence && (
                          <p className={entry.definitionEn ? "mt-1 italic text-hub-text/80" : "italic text-hub-text/80"}>
                            <span className="sr-only">
                              {t.vocab.wordList.exampleLabel}:{" "}
                            </span>
                            “{entry.exampleSentence}”
                          </p>
                        )}
                      </td>
                      <td className="px-3.5 py-3 text-right whitespace-nowrap">
                        <StatusBadge status={prog.status} labels={t.vocab.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile stacked list */}
          <ul className="flex flex-col gap-2.5 sm:hidden">
            {filtered.map((entry) => {
              const prog = getEntryProgress(progressMap, entry.id);
              const hasAudio = Boolean(getMediaUrl(entry.audioPath ?? undefined));
              const isPlaying = playingId === entry.id;

              return (
                <li key={entry.id} className={`${hubPanelClass} space-y-2 p-3.5`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-base font-semibold text-hub-text">
                        {entry.word}
                      </p>
                      {(entry.partOfSpeech || entry.ipa) && (
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 font-mono text-[11px] text-hub-muted">
                          {entry.partOfSpeech && (
                            <span className="italic">{entry.partOfSpeech}</span>
                          )}
                          {entry.ipa && <span>{entry.ipa}</span>}
                        </div>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {hasAudio && (
                        <button
                          type="button"
                          onClick={() => handleToggleAudio(entry)}
                          aria-label={
                            isPlaying
                              ? t.vocab.wordList.stopAudioAria(entry.word)
                              : t.vocab.wordList.playAudioAria(entry.word)
                          }
                          aria-pressed={isPlaying}
                          className={`inline-flex h-8 w-8 items-center justify-center border border-hub-border bg-hub-bg text-hub-muted ${swissFocusRing} ${
                            isPlaying ? "border-hub-accent text-hub-accent" : ""
                          }`}
                        >
                          {isPlaying ? "■" : "▶"}
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-sm text-hub-text">{entry.meaningVi}</p>
                  {entry.definitionEn && (
                    <p className="text-xs leading-relaxed text-hub-muted">
                      {entry.definitionEn}
                    </p>
                  )}
                  {entry.exampleSentence && (
                    <p className="text-xs leading-relaxed text-hub-text/80 italic">
                      “{entry.exampleSentence}”
                    </p>
                  )}
                  <div className="pt-0.5">
                    <StatusBadge status={prog.status} labels={t.vocab.status} />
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
