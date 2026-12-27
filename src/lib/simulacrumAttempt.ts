import type { SkillScope } from "@/lib/modular/types";
import type { QuestionReview } from "@/lib/review";
import type { SubmitStatus } from "@/lib/submit";
import type { VerifiedRankedResult } from "@/lib/types/studio";
import type {
  ExamData,
  ExamTarget,
  LevelId,
  UserAnswersMap,
} from "@/types/exam";

export type SimulacrumScope =
  | { category: "certificate"; level: LevelId }
  | { category: "school"; grade: number; semester: number };

export interface AnonymousSimulationResultPayload {
  generatedId: string;
  blueprintId: string;
  blueprintVersion: number;
  skillScope?: SkillScope;
  score: number;
  total: number;
  percentage: number;
  durationSec: number;
  wrongQuestions: string;
  subjectiveCount: number;
  review: QuestionReview[];
}

export interface SimulacrumActiveAttempt {
  status: "active";
  attemptId: string;
  scope: SimulacrumScope;
  scopeKey: string;
  skillScope: SkillScope;
  simulationMode: "anonymous" | "teacher";
  generatedId: string;
  blueprintId: string;
  blueprintVersion: number;
  exam: ExamData;
  answers: UserAnswersMap;
  deadlineMs: number;
  remainingSec: number;
  currentPartIndex: number;
  flaggedQuestionIds: string[];
  studentName: string;
  className: string;
  teacherName: string;
  target: ExamTarget | null;
  rankedSessionToken: string;
  anonymousSimulationToken: string;
  startedAtMs: number;
  updatedAtMs: number;
}

export interface SimulacrumCompletedSnapshot {
  status: "completed";
  attemptId: string;
  scope: SimulacrumScope;
  scopeKey: string;
  skillScope: SkillScope;
  simulationMode: "anonymous" | "teacher";
  generatedId: string;
  blueprintId: string;
  blueprintVersion: number;
  exam: ExamData;
  studentName: string;
  className: string;
  teacherName: string;
  submitStatus: SubmitStatus;
  submitMessage: string | null;
  verifiedResult: VerifiedRankedResult | null;
  anonymousResult: AnonymousSimulationResultPayload | null;
  completedAtMs: number;
}

const ATTEMPT_PREFIX = "nexis:simulacrum:attempt:";
const UNFINISHED_PREFIX = "nexis:simulacrum:unfinished:";
const RESULT_PREFIX = "nexis:simulacrum:result:";
const COMPLETED_HISTORY_KEY = "nexis:simulacrum:completed:v1";
const MAX_COMPLETED_HISTORY = 15;

export function buildSimulacrumScopeKey(
  scope: SimulacrumScope,
  skillScope: SkillScope = "full",
): string {
  if (scope.category === "school") {
    return `school:g${scope.grade}:s${scope.semester}:full`;
  }
  return `certificate:${scope.level}:${skillScope}`;
}

export function createSimulacrumAttemptId(): string {
  if (
    typeof globalThis.crypto !== "undefined" &&
    typeof globalThis.crypto.randomUUID === "function"
  ) {
    return `att_${globalThis.crypto.randomUUID()}`;
  }
  const rand = Math.random().toString(36).slice(2, 12);
  return `att_${Date.now().toString(36)}_${rand}`;
}

export function createSimulacrumLaunchNonce(): string {
  return `ln_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function getLocalStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function getSessionStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function safeParse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function isExamShape(value: unknown): value is ExamData {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as ExamData).id === "string" &&
    Array.isArray((value as ExamData).parts)
  );
}

function isValidActiveRecord(
  value: unknown,
): value is SimulacrumActiveAttempt {
  if (typeof value !== "object" || value === null) return false;
  const r = value as Partial<SimulacrumActiveAttempt>;
  return (
    r.status === "active" &&
    typeof r.attemptId === "string" &&
    r.attemptId.length > 0 &&
    typeof r.scopeKey === "string" &&
    r.scopeKey.length > 0 &&
    typeof r.deadlineMs === "number" &&
    Number.isFinite(r.deadlineMs) &&
    typeof r.currentPartIndex === "number" &&
    typeof r.answers === "object" &&
    r.answers !== null &&
    isExamShape(r.exam) &&
    ((r.simulationMode === "anonymous" &&
      typeof r.anonymousSimulationToken === "string" &&
      r.anonymousSimulationToken.length > 0) ||
      (r.simulationMode === "teacher" &&
        typeof r.rankedSessionToken === "string" &&
        r.rankedSessionToken.length > 0 &&
        Boolean(r.target)))
  );
}

function isValidCompletedSnapshot(
  value: unknown,
): value is SimulacrumCompletedSnapshot {
  if (typeof value !== "object" || value === null) return false;
  const r = value as Partial<SimulacrumCompletedSnapshot>;
  return (
    r.status === "completed" &&
    typeof r.attemptId === "string" &&
    r.attemptId.length > 0 &&
    typeof r.scopeKey === "string" &&
    r.scopeKey.length > 0 &&
    isExamShape(r.exam) &&
    typeof r.completedAtMs === "number" &&
    Number.isFinite(r.completedAtMs)
  );
}

function clearUnfinishedPointerIfMatching(
  scopeKey: string,
  attemptId?: string,
  storage: Storage | null = getLocalStorage(),
): void {
  if (!storage) return;
  const key = `${UNFINISHED_PREFIX}${scopeKey}`;
  try {
    if (!attemptId) {
      storage.removeItem(key);
      return;
    }
    const ptr = safeParse<{ attemptId?: string }>(storage.getItem(key));
    if (!ptr || !ptr.attemptId || ptr.attemptId === attemptId) {
      storage.removeItem(key);
    }
  } catch {
    // Ignore blocked storage.
  }
}

export function saveActiveSimulacrumAttempt(
  record: SimulacrumActiveAttempt,
  options?: { local?: Storage | null },
): void {
  const local = options?.local ?? getLocalStorage();
  if (!local) return;
  try {
    local.setItem(`${ATTEMPT_PREFIX}${record.attemptId}`, JSON.stringify(record));
    local.setItem(
      `${UNFINISHED_PREFIX}${record.scopeKey}`,
      JSON.stringify({ attemptId: record.attemptId, updatedAt: record.updatedAtMs }),
    );
  } catch {
    // Ignore storage quota or privacy errors.
  }
}

export function readActiveSimulacrumAttempt(
  attemptId: string,
  nowMs: number = Date.now(),
  options?: { local?: Storage | null; includeExpired?: boolean },
): SimulacrumActiveAttempt | null {
  const local = options?.local ?? getLocalStorage();
  if (!local || !attemptId) return null;
  try {
    const parsed = safeParse<unknown>(local.getItem(`${ATTEMPT_PREFIX}${attemptId}`));
    if (!isValidActiveRecord(parsed)) return null;

    const liveRemainingSec = Math.max(
      0,
      Math.ceil((parsed.deadlineMs - nowMs) / 1000),
    );
    if (liveRemainingSec <= 0 && !options?.includeExpired) {
      clearUnfinishedPointerIfMatching(parsed.scopeKey, attemptId, local);
      return null;
    }

    return {
      ...parsed,
      remainingSec: liveRemainingSec,
    };
  } catch {
    return null;
  }
}

export function readUnfinishedAttemptForScope(
  scopeKey: string,
  nowMs: number = Date.now(),
  options?: { local?: Storage | null },
): SimulacrumActiveAttempt | null {
  const local = options?.local ?? getLocalStorage();
  if (!local || !scopeKey) return null;
  try {
    const ptr = safeParse<{ attemptId?: string }>(
      local.getItem(`${UNFINISHED_PREFIX}${scopeKey}`),
    );
    if (!ptr?.attemptId) return null;

    const active = readActiveSimulacrumAttempt(ptr.attemptId, nowMs, { local });
    if (!active || active.scopeKey !== scopeKey) {
      clearUnfinishedPointerIfMatching(scopeKey, ptr.attemptId, local);
      return null;
    }
    return active;
  } catch {
    return null;
  }
}

export function discardSimulacrumAttempt(
  attemptId: string,
  scopeKey: string,
  options?: { local?: Storage | null },
): void {
  const local = options?.local ?? getLocalStorage();
  if (!local) return;
  try {
    if (attemptId) {
      local.removeItem(`${ATTEMPT_PREFIX}${attemptId}`);
    }
    clearUnfinishedPointerIfMatching(scopeKey, attemptId || undefined, local);
  } catch {
    // Ignore blocked storage.
  }
}

function readCompletedHistoryMap(
  local: Storage,
): Record<string, SimulacrumCompletedSnapshot> {
  const parsed = safeParse<Record<string, unknown>>(
    local.getItem(COMPLETED_HISTORY_KEY),
  );
  if (!parsed || typeof parsed !== "object") return {};
  const valid: Record<string, SimulacrumCompletedSnapshot> = {};
  for (const [id, entry] of Object.entries(parsed)) {
    if (isValidCompletedSnapshot(entry)) {
      valid[id] = entry;
    }
  }
  return valid;
}

export function completeSimulacrumAttempt(
  snapshot: SimulacrumCompletedSnapshot,
  options?: { local?: Storage | null; session?: Storage | null },
): void {
  const local = options?.local ?? getLocalStorage();
  const session = options?.session ?? getSessionStorage();

  // Remove the active record and unfinished pointer immediately so the next
  // HUB launch never restores this completed attempt.
  if (local) {
    try {
      local.removeItem(`${ATTEMPT_PREFIX}${snapshot.attemptId}`);
      clearUnfinishedPointerIfMatching(
        snapshot.scopeKey,
        snapshot.attemptId,
        local,
      );
    } catch {
      // Ignore blocked storage.
    }
  }

  // Persist immutable result snapshot for F5 refreshes and history views.
  if (session) {
    try {
      session.setItem(
        `${RESULT_PREFIX}${snapshot.attemptId}`,
        JSON.stringify(snapshot),
      );
    } catch {
      // Ignore quota errors on large reviews.
    }
  }

  if (local) {
    try {
      const history = readCompletedHistoryMap(local);
      history[snapshot.attemptId] = snapshot;
      const entries = Object.values(history)
        .sort((a, b) => b.completedAtMs - a.completedAtMs)
        .slice(0, MAX_COMPLETED_HISTORY);
      const bounded = Object.fromEntries(entries.map((e) => [e.attemptId, e]));
      local.setItem(COMPLETED_HISTORY_KEY, JSON.stringify(bounded));
    } catch {
      // Storage full: sessionStorage still holds the active tab's snapshot.
    }
  }
}

export function readCompletedSimulacrumSnapshot(
  attemptId: string,
  options?: { local?: Storage | null; session?: Storage | null },
): SimulacrumCompletedSnapshot | null {
  if (!attemptId) return null;
  const session = options?.session ?? getSessionStorage();
  const local = options?.local ?? getLocalStorage();

  if (session) {
    try {
      const fromSession = safeParse<unknown>(
        session.getItem(`${RESULT_PREFIX}${attemptId}`),
      );
      if (isValidCompletedSnapshot(fromSession)) {
        return fromSession;
      }
    } catch {
      // Ignore blocked sessionStorage.
    }
  }

  if (local) {
    try {
      const history = readCompletedHistoryMap(local);
      return history[attemptId] ?? null;
    } catch {
      return null;
    }
  }

  return null;
}

export function listCompletedSimulacrumHistory(
  options?: { local?: Storage | null },
): SimulacrumCompletedSnapshot[] {
  const local = options?.local ?? getLocalStorage();
  if (!local) return [];
  try {
    return Object.values(readCompletedHistoryMap(local)).sort(
      (a, b) => b.completedAtMs - a.completedAtMs,
    );
  } catch {
    return [];
  }
}
