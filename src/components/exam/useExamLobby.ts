"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  type CodeCheckStatus,
  evaluateExamLobby,
  type ExamLobbyEvaluation,
  isValidSubmissionCodeFormat,
  normalizeSubmissionCode,
} from "@/lib/examLobby";
import type { PublicTeacher } from "@/lib/types/studio";
import { verifySubmissionCode } from "@/lib/verify";

const VERIFY_DEBOUNCE_MS = 250;
const PARTIAL_INVALID_DEBOUNCE_MS = 600;
const PARTIAL_ALNUM_PATTERN = /^[A-Z0-9]{1,4}$/;

interface CodeLookupResult {
  code: string;
  status: "valid" | "invalid";
  teacher: PublicTeacher | null;
  error: string;
}

export interface UseExamLobbyResult {
  studentName: string;
  className: string;
  submissionCode: string;
  setStudentName: (value: string) => void;
  setClassName: (value: string) => void;
  setSubmissionCode: (value: string) => void;
  handleSubmissionCodeBlur: () => void;
  clearAll: () => void;
  evaluation: ExamLobbyEvaluation;
  resolvedTeacher: PublicTeacher | null;
  /** True while confirming Test Mode on the server after clicking Start Test. */
  starting: boolean;
  /** Transient network/server error when verification could not complete. */
  serverError: string;
  /**
   * Server-side confirmation right before starting Test Mode. Returns the
   * freshly verified teacher (with locked session token) or null on failure.
   */
  confirmTestStart: () => Promise<PublicTeacher | null>;
}

/**
 * Owns the 3-field Exam Lobby form state (`Họ và tên`, `Lớp`, `Mã nộp bài`),
 * live debounced submission-code resolution, and all-or-nothing mode policy.
 */
export function useExamLobby(): UseExamLobbyResult {
  const [studentName, setStudentNameRaw] = useState("");
  const [className, setClassNameRaw] = useState("");
  const [submissionCode, setSubmissionCodeRaw] = useState("");
  const [lookup, setLookup] = useState<CodeLookupResult | null>(null);
  const [blurredCode, setBlurredCode] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [starting, setStarting] = useState(false);

  const trimmedCode = normalizeSubmissionCode(submissionCode);
  const hasValidFormat = Boolean(
    trimmedCode && isValidSubmissionCodeFormat(trimmedCode),
  );
  const isPartialAlnum = Boolean(
    trimmedCode && !hasValidFormat && PARTIAL_ALNUM_PATTERN.test(trimmedCode),
  );

  // Asynchronous lookup for valid 5-char codes, or delayed invalid flag for
  // 1–4 char partial inputs. Never calls setState synchronously in the body.
  useEffect(() => {
    if (!trimmedCode) return;

    if (!hasValidFormat) {
      if (!isPartialAlnum) return;

      const timer = window.setTimeout(() => {
        setLookup({
          code: trimmedCode,
          status: "invalid",
          teacher: null,
          error: "",
        });
      }, PARTIAL_INVALID_DEBOUNCE_MS);
      return () => window.clearTimeout(timer);
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      const outcome = await verifySubmissionCode(trimmedCode, {
        signal: controller.signal,
      });

      if (controller.signal.aborted || (!outcome.ok && outcome.aborted)) {
        return;
      }

      if (outcome.ok) {
        setLookup({
          code: trimmedCode,
          status: "valid",
          teacher: outcome.teacher,
          error: "",
        });
        return;
      }

      setLookup({
        code: trimmedCode,
        status: "invalid",
        teacher: null,
        error: outcome.invalidCode ? "" : outcome.error,
      });
    }, VERIFY_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [trimmedCode, hasValidFormat, isPartialAlnum]);

  const matchingLookup =
    lookup && lookup.code === trimmedCode ? lookup : null;

  let codeStatus: CodeCheckStatus;
  let resolvedTeacher: PublicTeacher | null = null;
  let lookupError = "";

  if (!trimmedCode) {
    codeStatus = "empty";
  } else if (!hasValidFormat) {
    if (
      !isPartialAlnum ||
      blurredCode === trimmedCode ||
      matchingLookup?.status === "invalid"
    ) {
      codeStatus = "invalid";
    } else {
      codeStatus = "empty";
    }
  } else if (matchingLookup) {
    codeStatus = matchingLookup.status;
    resolvedTeacher = matchingLookup.teacher;
    lookupError = matchingLookup.error;
  } else {
    codeStatus = "checking";
  }

  const serverError = submitError || lookupError;

  const setStudentName = useCallback((value: string) => {
    setStudentNameRaw(value);
    setSubmitError("");
  }, []);

  const setClassName = useCallback((value: string) => {
    setClassNameRaw(value);
    setSubmitError("");
  }, []);

  const setSubmissionCode = useCallback((value: string) => {
    setSubmissionCodeRaw(value.toUpperCase());
    setSubmitError("");
  }, []);

  const handleSubmissionCodeBlur = useCallback(() => {
    if (trimmedCode && !hasValidFormat) {
      setBlurredCode(trimmedCode);
    }
  }, [trimmedCode, hasValidFormat]);

  const clearAll = useCallback(() => {
    setStudentNameRaw("");
    setClassNameRaw("");
    setSubmissionCodeRaw("");
    setLookup(null);
    setBlurredCode("");
    setSubmitError("");
  }, []);

  const evaluation = useMemo(
    () =>
      evaluateExamLobby({
        studentName,
        className,
        submissionCode,
        codeStatus,
        resolvedTeacher,
      }),
    [studentName, className, submissionCode, codeStatus, resolvedTeacher],
  );

  const confirmTestStart = useCallback(async (): Promise<PublicTeacher | null> => {
    if (evaluation.mode !== "test" || !evaluation.canStart) {
      return null;
    }

    setStarting(true);
    setSubmitError("");
    try {
      const outcome = await verifySubmissionCode(evaluation.trimmedCode, {
        validateForm: true,
        studentName: evaluation.trimmedName,
        className: evaluation.trimmedClass,
      });

      if (outcome.ok) {
        setLookup({
          code: evaluation.trimmedCode,
          status: "valid",
          teacher: outcome.teacher,
          error: "",
        });
        return outcome.teacher;
      }

      if (outcome.invalidCode) {
        setLookup({
          code: evaluation.trimmedCode,
          status: "invalid",
          teacher: null,
          error: "",
        });
      } else if (!outcome.aborted) {
        setSubmitError(outcome.error);
      }
      return null;
    } finally {
      setStarting(false);
    }
  }, [evaluation]);

  return {
    studentName,
    className,
    submissionCode,
    setStudentName,
    setClassName,
    setSubmissionCode,
    handleSubmissionCodeBlur,
    clearAll,
    evaluation,
    resolvedTeacher,
    starting,
    serverError,
    confirmTestStart,
  };
}
