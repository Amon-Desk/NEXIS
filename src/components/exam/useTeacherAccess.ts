"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CLIENT_SUBMISSION_CODE_REGEX,
  SUBMISSION_CODE_LENGTH,
  type CodeLookupStatus,
} from "@/lib/lobbyMode";
import type { PublicTeacher } from "@/lib/types/studio";
import { verifyTeacherCode } from "@/lib/verify";

const MAX_CLIENT_ATTEMPTS = 4;
const CLIENT_LOCKOUT_MS = 15_000;

export interface UseTeacherAccessResult {
  reportCode: string;
  setReportCode: (value: string) => void;
  status: CodeLookupStatus;
  resolvedTeacher: PublicTeacher | null;
  error: string;
  lockSeconds: number;
}

/**
 * Manages the 5-character submission code field in the Exam Lobby.
 * Automatically normalizes to uppercase and looks up the teacher via
 * `POST /api/student/verify` as soon as a valid 5-character code is entered.
 */
export function useTeacherAccess(): UseTeacherAccessResult {
  const [reportCode, setReportCodeRaw] = useState("");
  const [resolvedTeacher, setResolvedTeacher] = useState<PublicTeacher | null>(
    null,
  );
  const [lookupPhase, setLookupPhase] = useState<
    "idle" | "verifying" | "verified" | "not-found" | "error"
  >("idle");
  const [error, setError] = useState("");
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutUntil, setLockoutUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const abortRef = useRef<AbortController | null>(null);

  const remainingMs = lockoutUntil - now;
  const locked = remainingMs > 0;
  const lockSeconds = locked ? Math.ceil(remainingMs / 1000) : 0;

  useEffect(() => {
    if (lockoutUntil <= Date.now()) return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= lockoutUntil) {
        window.clearInterval(timer);
        setLockoutUntil(0);
        setFailedAttempts(0);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [lockoutUntil]);

  const normalized = reportCode.toUpperCase();
  const hasWhitespaceOrSpecial = /[^A-Z0-9]/.test(normalized);
  const isCompleteValidFormat =
    !hasWhitespaceOrSpecial &&
    normalized.length === SUBMISSION_CODE_LENGTH &&
    CLIENT_SUBMISSION_CODE_REGEX.test(normalized);

  const setReportCode = useCallback((value: string) => {
    abortRef.current?.abort();
    const next = value.toUpperCase().slice(0, SUBMISSION_CODE_LENGTH);
    setReportCodeRaw(next);
    setResolvedTeacher(null);
    setLookupPhase("idle");
    setError("");
  }, []);

  // Automatically resolve teacher once a complete valid 5-char code is entered.
  useEffect(() => {
    if (!isCompleteValidFormat || locked) return;

    const controller = new AbortController();
    abortRef.current = controller;

    const timer = window.setTimeout(async () => {
      setLookupPhase("verifying");
      setError("");

      const outcome = await verifyTeacherCode(normalized, controller.signal);
      if (controller.signal.aborted) return;

      if (outcome.ok) {
        setFailedAttempts(0);
        setLockoutUntil(0);
        setResolvedTeacher(outcome.teacher);
        setLookupPhase("verified");
        setError("");
        return;
      }

      if (!outcome.error) return;

      setResolvedTeacher(null);
      if (outcome.countsAsAttempt) {
        const nextAttempts = failedAttempts + 1;
        setFailedAttempts(nextAttempts);
        setLookupPhase("not-found");
        if (nextAttempts >= MAX_CLIENT_ATTEMPTS) {
          const until = Date.now() + CLIENT_LOCKOUT_MS;
          setNow(Date.now());
          setLockoutUntil(until);
          setError("");
        } else {
          const left = MAX_CLIENT_ATTEMPTS - nextAttempts;
          setError(`${outcome.error} Bạn còn ${left} lần thử.`);
        }
        return;
      }

      setLookupPhase("error");
      setError(outcome.error);
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [failedAttempts, isCompleteValidFormat, locked, normalized]);

  let status: CodeLookupStatus;
  if (!reportCode.trim()) {
    status = "empty";
  } else if (hasWhitespaceOrSpecial) {
    status = "invalid-format";
  } else if (normalized.length < SUBMISSION_CODE_LENGTH) {
    status = "incomplete";
  } else if (!CLIENT_SUBMISSION_CODE_REGEX.test(normalized)) {
    status = "invalid-format";
  } else if (locked) {
    status = "locked";
  } else if (lookupPhase === "verified" && resolvedTeacher) {
    status = "verified";
  } else if (lookupPhase === "not-found") {
    status = "not-found";
  } else if (lookupPhase === "error") {
    status = "error";
  } else {
    status = "verifying";
  }

  return {
    reportCode,
    setReportCode,
    status,
    resolvedTeacher,
    error,
    lockSeconds,
  };
}
