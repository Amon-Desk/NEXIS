import type { PublicTeacher } from "@/lib/types/studio";

/**
 * Canonical 5-character submission code rule (client & server parity):
 * - Exactly 5 characters
 * - Allowed: A-Z and 0-9
 * - At least one letter and one digit
 */
export const SUBMISSION_CODE_PATTERN = /^(?=.*[A-Z])(?=.*[0-9])[A-Z0-9]{5}$/;

export type LobbyMode = "practice" | "incomplete" | "test";
export type CodeCheckStatus = "empty" | "checking" | "valid" | "invalid";

export const LOBBY_BUTTON_LABELS: Record<LobbyMode, string> = {
  practice: "Bắt đầu luyện tập / Start Practice",
  test: "Bắt đầu làm bài thi / Start Test",
  incomplete: "Bắt đầu / Start",
};

export const LOBBY_FEEDBACK = {
  incompleteVi: "Vui lòng điền đầy đủ thông tin hoặc bỏ trống tất cả các ô.",
  incompleteEn: "Complete all fields or leave them all blank.",
  invalidCodeVi: "Mã không hợp lệ. Vui lòng kiểm tra lại.",
  invalidCodeEn: "Invalid code. Please check and try again.",
  teacherPrefix: "Giáo viên / Teacher:",
} as const;

export interface ExamLobbyInput {
  studentName: string;
  className: string;
  submissionCode: string;
  codeStatus: CodeCheckStatus;
  resolvedTeacher: PublicTeacher | null;
}

export interface ExamLobbyEvaluation {
  mode: LobbyMode;
  canStart: boolean;
  buttonLabel: string;
  trimmedName: string;
  trimmedClass: string;
  trimmedCode: string;
  hasAnyInput: boolean;
  isFormIncomplete: boolean;
  isCodeValid: boolean;
  isCodeInvalid: boolean;
  isCheckingCode: boolean;
  resolvedTeacherName: string | null;
}

/** Treats whitespace-only strings as empty. */
export function normalizeLobbyField(value: string): string {
  return value.trim();
}

/** Trims surrounding whitespace and uppercases a submission code. */
export function normalizeSubmissionCode(value: string): string {
  return value.trim().toUpperCase();
}

/** True when a trimmed submission code matches the canonical 5-char pattern. */
export function isValidSubmissionCodeFormat(value: string): boolean {
  return SUBMISSION_CODE_PATTERN.test(normalizeSubmissionCode(value));
}

/**
 * Server- and client-shared validation for Test Mode student fields.
 * Treats whitespace-only values as empty and returns null if any field is empty.
 */
export function parseTestModeStudentFields(raw: {
  studentName?: unknown;
  className?: unknown;
  reportCode?: unknown;
}): { studentName: string; className: string; reportCode: string } | null {
  const studentName =
    typeof raw.studentName === "string"
      ? normalizeLobbyField(raw.studentName).slice(0, 120)
      : "";
  const className =
    typeof raw.className === "string"
      ? normalizeLobbyField(raw.className).slice(0, 60)
      : "";
  const reportCode =
    typeof raw.reportCode === "string"
      ? normalizeSubmissionCode(raw.reportCode).slice(0, 32)
      : "";

  if (!studentName || !className || !reportCode) return null;
  return { studentName, className, reportCode };
}

/**
 * Evaluates the Exam Lobby all-or-nothing input policy:
 * - All 3 fields empty (whitespace-only counts as empty) -> Practice Mode
 * - 1 or 2 fields filled -> Incomplete State (Start disabled)
 * - All 3 fields filled + code resolved to a valid teacher -> Test Mode
 * - All 3 fields filled + invalid/unresolved/checking code -> Incomplete State (Start disabled)
 */
export function evaluateExamLobby(input: ExamLobbyInput): ExamLobbyEvaluation {
  const trimmedName = normalizeLobbyField(input.studentName);
  const trimmedClass = normalizeLobbyField(input.className);
  const trimmedCode = normalizeSubmissionCode(input.submissionCode);

  const filledCount =
    Number(Boolean(trimmedName)) +
    Number(Boolean(trimmedClass)) +
    Number(Boolean(trimmedCode));

  const hasAnyInput = filledCount > 0;
  const isFormIncomplete = filledCount > 0 && filledCount < 3;

  const teacherMatchesCode = Boolean(
    trimmedCode &&
      input.codeStatus === "valid" &&
      input.resolvedTeacher &&
      input.resolvedTeacher.reportCode === trimmedCode,
  );

  const isCodeValid = teacherMatchesCode;
  const isCheckingCode = Boolean(trimmedCode && input.codeStatus === "checking");
  const isCodeInvalid = Boolean(trimmedCode && input.codeStatus === "invalid");
  const resolvedTeacherName = teacherMatchesCode
    ? input.resolvedTeacher!.name
    : null;

  let mode: LobbyMode;
  let canStart: boolean;

  if (filledCount === 0) {
    mode = "practice";
    canStart = true;
  } else if (filledCount === 3 && teacherMatchesCode) {
    mode = "test";
    canStart = true;
  } else {
    mode = "incomplete";
    canStart = false;
  }

  return {
    mode,
    canStart,
    buttonLabel: LOBBY_BUTTON_LABELS[mode],
    trimmedName,
    trimmedClass,
    trimmedCode,
    hasAnyInput,
    isFormIncomplete,
    isCodeValid,
    isCodeInvalid,
    isCheckingCode,
    resolvedTeacherName,
  };
}
