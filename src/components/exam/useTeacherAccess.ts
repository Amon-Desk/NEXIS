"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { useVerifyGate } from "@/components/exam/useVerifyGate";
import type { PublicTeacher } from "@/lib/types/studio";
import { verifyTeacher } from "@/lib/verify";
import { MAX_VERIFY_ATTEMPTS } from "@/lib/verifyGate";
import type { LevelId } from "@/types/exam";

/** Report code length accepted by `/api/student/verify`. */
const REPORT_CODE_LENGTH = 3;

const PARTIAL_HINT =
  "Vui lòng nhập đủ Tên giáo viên và Mã báo bài, hoặc để trống cả hai để làm bài luyện tập.";
const INVALID_CODE_HINT = "Mã báo bài gồm đúng 3 ký tự chữ hoặc số.";

/** Where the Start button stands, derived from the inputs and the gate. */
export type TeacherAccessState =
  | "mock"
  | "partial"
  | "invalid-code"
  | "locked"
  | "verifying"
  | "ready";

export interface UseTeacherAccessResult {
  teacherName: string;
  reportCode: string;
  setTeacherName: (value: string) => void;
  setReportCode: (value: string) => void;
  /** Derived state that drives the hints and the Start button. */
  state: TeacherAccessState;
  /** True when the Start button may be pressed. */
  canStart: boolean;
  /** Short Vietnamese hint for partial input or an invalid code; else empty. */
  hint: string;
  /** Vietnamese error from the last verification attempt; empty when none. */
  error: string;
  /** Whole seconds left on the lockout, 0 when unlocked. */
  lockSeconds: number;
  /** Verifies the pair; resolves the teacher or null when it failed. */
  verify: () => Promise<PublicTeacher | null>;
}

/** Uppercases the code, drops other symbols and caps it at three characters. */
export function normalizeReportCodeInput(value: string): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, REPORT_CODE_LENGTH);
}

/** The query string is not a subscribed store, so this never fires. */
function subscribeToQuery(): () => void {
  return () => {};
}

/** Client snapshot: the optional `?teacher=` query value, trimmed. */
function readTeacherFromUrl(): string {
  const value = new URLSearchParams(window.location.search).get("teacher");
  return value?.trim() ?? "";
}

/** Server snapshot: the query string is unknown during prerender. */
function getServerTeacher(): string {
  return "";
}

/**
 * Owns the "Tên giáo viên" + "Mã báo bài" pair: empty pair means a mock test,
 * a complete pair is verified against the server before the exam can start.
 */
export function useTeacherAccess(
  level: LevelId,
  examId: string,
  hasSavedDraft: boolean,
): UseTeacherAccessResult {
  // `null` means untouched, so the `?teacher=` prefill still applies.
  const [teacherInput, setTeacherInput] = useState<string | null>(null);
  const [codeInput, setCodeInput] = useState("");
  const [error, setError] = useState("");
  const [verifying, setVerifying] = useState(false);
  const { locked, lockSeconds, registerFailure, reset: resetGate } =
    useVerifyGate(level, examId);

  const urlTeacher = useSyncExternalStore(
    subscribeToQuery,
    readTeacherFromUrl,
    getServerTeacher,
  );
  const teacherName = teacherInput ?? (hasSavedDraft ? "" : urlTeacher);
  const trimmedTeacher = teacherName.trim();

  let state: TeacherAccessState;
  if (!trimmedTeacher && !codeInput) state = "mock";
  else if (!trimmedTeacher || !codeInput) state = "partial";
  else if (codeInput.length !== REPORT_CODE_LENGTH) state = "invalid-code";
  else if (locked) state = "locked";
  else if (verifying) state = "verifying";
  else state = "ready";

  const hint =
    state === "partial"
      ? PARTIAL_HINT
      : state === "invalid-code"
        ? INVALID_CODE_HINT
        : "";

  const setTeacherName = useCallback((value: string) => {
    setTeacherInput(value);
    setError("");
  }, []);

  const setReportCode = useCallback((value: string) => {
    setCodeInput(normalizeReportCodeInput(value));
    setError("");
  }, []);

  const verify = useCallback(async (): Promise<PublicTeacher | null> => {
    setError("");
    setVerifying(true);
    try {
      const outcome = await verifyTeacher(trimmedTeacher, codeInput);
      if (outcome.ok) {
        resetGate();
        return outcome.teacher;
      }
      if (outcome.countsAsAttempt) {
        const next = registerFailure();
        // A fresh lockout is announced by the countdown instead.
        if (next.lockoutUntil === 0) {
          const left = MAX_VERIFY_ATTEMPTS - next.attempts;
          setError(`${outcome.error} Bạn còn ${left} lần thử.`);
        }
        return null;
      }
      setError(outcome.error);
      return null;
    } finally {
      setVerifying(false);
    }
  }, [trimmedTeacher, codeInput, registerFailure, resetGate]);

  return {
    teacherName,
    reportCode: codeInput,
    setTeacherName,
    setReportCode,
    state,
    canStart: state === "mock" || state === "ready",
    hint,
    error,
    lockSeconds,
    verify,
  };
}
