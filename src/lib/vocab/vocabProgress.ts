"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { VocabularyEntry } from "./types";

export const VOCAB_PROGRESS_STORAGE_KEY = "nexis:vocab-progress:v1";

export type VocabLearningStatus = "unseen" | "known" | "needs_review";

export interface VocabEntryProgress {
  status: VocabLearningStatus;
  correctCount: number;
  incorrectCount: number;
  lastPracticedAt: string | null;
}

export type VocabProgressMap = Record<string, VocabEntryProgress>;

export interface VocabSetProgressSummary {
  total: number;
  known: number;
  needsReview: number;
  unseen: number;
}

const EMPTY_PROGRESS: VocabProgressMap = {};
const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cachedParsed: VocabProgressMap = EMPTY_PROGRESS;

function normalizeProgressEntry(raw: unknown): VocabEntryProgress | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const status: VocabLearningStatus =
    obj.status === "known"
      ? "known"
      : obj.status === "needs_review"
        ? "needs_review"
        : "unseen";
  const correctCount =
    typeof obj.correctCount === "number" && Number.isFinite(obj.correctCount) && obj.correctCount >= 0
      ? Math.trunc(obj.correctCount)
      : 0;
  const incorrectCount =
    typeof obj.incorrectCount === "number" && Number.isFinite(obj.incorrectCount) && obj.incorrectCount >= 0
      ? Math.trunc(obj.incorrectCount)
      : 0;
  const lastPracticedAt =
    typeof obj.lastPracticedAt === "string" ? obj.lastPracticedAt : null;

  return { status, correctCount, incorrectCount, lastPracticedAt };
}

export function parseVocabProgressJson(raw: string | null): VocabProgressMap {
  if (!raw) return EMPTY_PROGRESS;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return EMPTY_PROGRESS;
    }
    const result: VocabProgressMap = {};
    for (const [entryId, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!entryId) continue;
      const normalized = normalizeProgressEntry(value);
      if (normalized) result[entryId] = normalized;
    }
    return result;
  } catch {
    return EMPTY_PROGRESS;
  }
}

function getDefaultEntryProgress(): VocabEntryProgress {
  return {
    status: "unseen",
    correctCount: 0,
    incorrectCount: 0,
    lastPracticedAt: null,
  };
}

export function getEntryProgress(
  map: VocabProgressMap,
  entryId: string,
): VocabEntryProgress {
  return map[entryId] ?? getDefaultEntryProgress();
}

export function markEntryFlashcardStatus(
  map: VocabProgressMap,
  entryId: string,
  status: "known" | "needs_review",
  nowIso: string = new Date().toISOString(),
): VocabProgressMap {
  const prev = getEntryProgress(map, entryId);
  return {
    ...map,
    [entryId]: {
      ...prev,
      status,
      lastPracticedAt: nowIso,
    },
  };
}

export function recordPracticeAnswer(
  map: VocabProgressMap,
  entryId: string,
  isCorrect: boolean,
  nowIso: string = new Date().toISOString(),
): VocabProgressMap {
  const prev = getEntryProgress(map, entryId);
  return {
    ...map,
    [entryId]: {
      status: isCorrect ? prev.status : "needs_review",
      correctCount: prev.correctCount + (isCorrect ? 1 : 0),
      incorrectCount: prev.incorrectCount + (isCorrect ? 0 : 1),
      lastPracticedAt: nowIso,
    },
  };
}

export function summarizeSetProgress(
  entries: readonly Pick<VocabularyEntry, "id">[],
  map: VocabProgressMap,
): VocabSetProgressSummary {
  let known = 0;
  let needsReview = 0;
  let unseen = 0;
  for (const entry of entries) {
    const status = map[entry.id]?.status ?? "unseen";
    if (status === "known") known += 1;
    else if (status === "needs_review") needsReview += 1;
    else unseen += 1;
  }
  return {
    total: entries.length,
    known,
    needsReview,
    unseen,
  };
}

export function filterReviewEntries<T extends Pick<VocabularyEntry, "id">>(
  entries: readonly T[],
  map: VocabProgressMap,
  includeKnown: boolean,
): T[] {
  return entries.filter((entry) => {
    const prog = map[entry.id];
    if (!prog) return false;
    if (includeKnown && prog.status === "known") return true;
    return (
      prog.status === "needs_review" ||
      prog.incorrectCount > 0 ||
      (prog.status === "unseen" && prog.correctCount > 0)
    );
  });
}

function readBrowserProgress(): VocabProgressMap {
  if (typeof window === "undefined") return EMPTY_PROGRESS;
  try {
    const raw = window.localStorage.getItem(VOCAB_PROGRESS_STORAGE_KEY);
    if (raw === cachedRaw) return cachedParsed;
    cachedRaw = raw;
    cachedParsed = parseVocabProgressJson(raw);
    return cachedParsed;
  } catch {
    return EMPTY_PROGRESS;
  }
}

function writeBrowserProgress(next: VocabProgressMap): void {
  if (typeof window === "undefined") return;
  try {
    const raw = JSON.stringify(next);
    window.localStorage.setItem(VOCAB_PROGRESS_STORAGE_KEY, raw);
    cachedRaw = raw;
    cachedParsed = next;
  } catch {
    // Ignore storage quota or private browsing errors
  }
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const handleStorage = (event: StorageEvent) => {
    if (event.key === VOCAB_PROGRESS_STORAGE_KEY || event.key === null) {
      cachedRaw = null;
      listener();
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleStorage);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorage);
    }
  };
}

function getServerSnapshot(): VocabProgressMap {
  return EMPTY_PROGRESS;
}

export function useVocabProgress() {
  const progressMap = useSyncExternalStore(
    subscribe,
    readBrowserProgress,
    getServerSnapshot,
  );

  const setFlashcardStatus = useCallback(
    (entryId: string, status: "known" | "needs_review") => {
      const current = readBrowserProgress();
      writeBrowserProgress(markEntryFlashcardStatus(current, entryId, status));
    },
    [],
  );

  const recordAnswer = useCallback((entryId: string, isCorrect: boolean) => {
    const current = readBrowserProgress();
    writeBrowserProgress(recordPracticeAnswer(current, entryId, isCorrect));
  }, []);

  return {
    progressMap,
    setFlashcardStatus,
    recordAnswer,
  };
}
