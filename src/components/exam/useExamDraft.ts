"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { clearDraft, readRawDraft, saveDraft } from "@/lib/storage";
import type {
  ExamDraft,
  ExamMode,
  ExamTarget,
  LevelId,
} from "@/types/exam";

function subscribeToStorage(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

/** SSR has no localStorage, so the server snapshot is always "no draft". */
function getServerSnapshot(): string | null {
  return null;
}

/** Reads the verified teacher target of an official draft. */
function parseTarget(value: unknown): ExamTarget | null {
  if (typeof value !== "object" || value === null) return null;

  const candidate = value as Partial<ExamTarget>;
  if (
    typeof candidate.teacherId !== "string" ||
    typeof candidate.teacherName !== "string" ||
    typeof candidate.reportCode !== "string" ||
    !candidate.teacherId ||
    !candidate.reportCode
  ) {
    return null;
  }

  return {
    teacherId: candidate.teacherId,
    teacherName: candidate.teacherName,
    reportCode: candidate.reportCode,
    ...(typeof candidate.token === "string" && candidate.token
      ? { token: candidate.token }
      : {}),
  };
}

function parseDraft(raw: string | null): ExamDraft | null {
  if (raw === null) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;

    const candidate = parsed as Partial<ExamDraft>;
    const valid =
      typeof candidate.studentName === "string" &&
      typeof candidate.className === "string" &&
      typeof candidate.teacherName === "string" &&
      typeof candidate.remainingSec === "number" &&
      typeof candidate.currentPartIndex === "number" &&
      typeof candidate.answers === "object" &&
      candidate.answers !== null;

    if (!valid) return null;

    // Older drafts have no `mode`/`target`: treat them as practice tests.
    // Official drafts also require non-empty studentName and className.
    const target = parseTarget(candidate.target);
    const hasStudentIdentity =
      Boolean((candidate.studentName as string).trim()) &&
      Boolean((candidate.className as string).trim());
    const mode: ExamMode =
      candidate.mode === "official" && target && hasStudentIdentity
        ? "official"
        : "mock";

    const flaggedQuestionIds = Array.isArray(candidate.flaggedQuestionIds)
      ? candidate.flaggedQuestionIds.filter(
          (entry): entry is string => typeof entry === "string" && entry.length > 0,
        )
      : [];

    const compositionMode =
      candidate.compositionMode === "generated" ? "generated" : "fixed";
    const generatedExam =
      compositionMode === "generated" &&
      typeof candidate.generatedExam === "object" &&
      candidate.generatedExam !== null &&
      Array.isArray((candidate.generatedExam as Partial<ExamDraft["generatedExam"]>)?.parts)
        ? candidate.generatedExam
        : undefined;

    const rankedSessionToken =
      typeof candidate.rankedSessionToken === "string" &&
      candidate.rankedSessionToken.trim().length > 0
        ? candidate.rankedSessionToken.trim()
        : undefined;

    const anonymousSimulationToken =
      typeof candidate.anonymousSimulationToken === "string" &&
      candidate.anonymousSimulationToken.trim().length > 0
        ? candidate.anonymousSimulationToken.trim()
        : undefined;

    const deadlineMs =
      typeof candidate.deadlineMs === "number" &&
      Number.isFinite(candidate.deadlineMs) &&
      candidate.deadlineMs > 0
        ? candidate.deadlineMs
        : undefined;

    const startedAtMs =
      typeof candidate.startedAtMs === "number" &&
      Number.isFinite(candidate.startedAtMs) &&
      candidate.startedAtMs > 0
        ? candidate.startedAtMs
        : undefined;

    return {
      studentName: candidate.studentName as string,
      className: candidate.className as string,
      teacherName: candidate.teacherName as string,
      mode,
      target: mode === "official" ? target : null,
      answers: candidate.answers as ExamDraft["answers"],
      remainingSec: candidate.remainingSec as number,
      ...(deadlineMs !== undefined ? { deadlineMs } : {}),
      ...(startedAtMs !== undefined ? { startedAtMs } : {}),
      currentPartIndex: candidate.currentPartIndex as number,
      flaggedQuestionIds,
      compositionMode,
      ...(generatedExam ? { generatedExam } : {}),
      ...(rankedSessionToken ? { rankedSessionToken } : {}),
      ...(anonymousSimulationToken ? { anonymousSimulationToken } : {}),
    };
  } catch {
    return null;
  }
}

export interface UseExamDraftResult {
  savedDraft: ExamDraft | null;
  discardDraft: () => void;
  saveCurrentDraft: (draft: ExamDraft) => void;
  clearSavedDraft: () => void;
}

/**
 * Exposes the saved draft without hydration mismatches: the raw string snapshot
 * is referentially stable and the server snapshot is null. Pass `enabled = false`
 * once the exam is running so auto-saves never re-trigger renders.
 */
export function useExamDraft(
  level: LevelId,
  id: string,
  enabled: boolean,
): UseExamDraftResult {
  const [discarded, setDiscarded] = useState(false);

  const getSnapshot = useCallback(
    () => (enabled && !discarded ? readRawDraft(level, id) : null),
    [enabled, discarded, level, id],
  );

  const raw = useSyncExternalStore(
    subscribeToStorage,
    getSnapshot,
    getServerSnapshot,
  );
  const savedDraft = useMemo(() => parseDraft(raw), [raw]);

  const discardDraft = useCallback(() => {
    clearDraft(level, id);
    setDiscarded(true);
  }, [level, id]);

  const saveCurrentDraft = useCallback(
    (draft: ExamDraft) => saveDraft<ExamDraft>(level, id, draft),
    [level, id],
  );

  const clearSavedDraft = useCallback(() => clearDraft(level, id), [level, id]);

  return { savedDraft, discardDraft, saveCurrentDraft, clearSavedDraft };
}
