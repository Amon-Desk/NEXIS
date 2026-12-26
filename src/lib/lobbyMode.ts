/**
 * Strict Exam Lobby entry-mode state machine:
 * - Practice mode activates ONLY when all 3 fields are empty after trimming.
 * - If ANY field has a value, the student is entering Test Mode and all 3 fields
 *   plus a verified 5-character submission code are required.
 */

export const SUBMISSION_CODE_LENGTH = 5;
export const CLIENT_SUBMISSION_CODE_REGEX = /^(?=.*[A-Z])(?=.*[0-9])[A-Z0-9]{5}$/;

export type CodeLookupStatus =
  | "empty"
  | "incomplete"
  | "invalid-format"
  | "verifying"
  | "verified"
  | "not-found"
  | "locked"
  | "error";

export interface LobbyEntryInput {
  studentName: string;
  className: string;
  reportCode: string;
  codeStatus: CodeLookupStatus;
}

export type LobbyEntryMode = "practice" | "incomplete" | "test";

export interface LobbyEntryEvaluation {
  mode: LobbyEntryMode;
  canStart: boolean;
  buttonLabel: string;
  missingFields: Array<"studentName" | "className" | "reportCode">;
  validationHint: string;
}

/** Evaluates whether the Exam Lobby is in Practice Mode, Incomplete Test Mode, or Ready Test Mode. */
export function evaluateLobbyEntry(
  input: LobbyEntryInput,
): LobbyEntryEvaluation {
  const name = input.studentName.trim();
  const klass = input.className.trim();
  const code = input.reportCode.trim();

  // 1. Practice Mode: ONLY when ALL three fields are empty after trimming.
  if (!name && !klass && !code) {
    return {
      mode: "practice",
      canStart: true,
      buttonLabel: "Bắt đầu luyện tập",
      missingFields: [],
      validationHint: "",
    };
  }

  // 2. Any field filled -> Test Mode intent: all three fields + verified code required.
  const missingFields: Array<"studentName" | "className" | "reportCode"> = [];
  if (!name) missingFields.push("studentName");
  if (!klass) missingFields.push("className");
  if (!code) missingFields.push("reportCode");

  if (missingFields.length > 0) {
    const labels = missingFields.map((field) =>
      field === "studentName"
        ? "Họ và tên"
        : field === "className"
          ? "Lớp"
          : "Mã nộp bài",
    );
    return {
      mode: "incomplete",
      canStart: false,
      buttonLabel: "Bắt đầu làm bài",
      missingFields,
      validationHint: `Để làm bài nộp giáo viên, vui lòng nhập đầy đủ: ${labels.join(", ")} (hoặc xóa trống cả 3 ô để luyện tập).`,
    };
  }

  if (input.codeStatus === "verifying") {
    return {
      mode: "incomplete",
      canStart: false,
      buttonLabel: "Đang kiểm tra mã nộp bài...",
      missingFields: [],
      validationHint: "",
    };
  }

  if (input.codeStatus === "verified") {
    return {
      mode: "test",
      canStart: true,
      buttonLabel: "Bắt đầu làm bài",
      missingFields: [],
      validationHint: "",
    };
  }

  let validationHint = "";
  if (input.codeStatus === "incomplete") {
    validationHint =
      "Mã nộp bài cần đúng 5 ký tự (A–Z, 0–9), gồm ít nhất 1 chữ cái và 1 chữ số.";
  } else if (input.codeStatus === "invalid-format") {
    validationHint =
      "Mã nộp bài không hợp lệ: chỉ gồm chữ cái A–Z và chữ số 0–9, có ít nhất 1 chữ cái và 1 chữ số, không chứa khoảng trắng hay ký tự đặc biệt.";
  }

  return {
    mode: "incomplete",
    canStart: false,
    buttonLabel: "Bắt đầu làm bài",
    missingFields: [],
    validationHint,
  };
}

/**
 * Practice Mode is strictly an anonymous session with no verified teacher target
 * and no student/class/teacher identity. Never infer Practice Mode from `mode === "mock"` alone.
 */
export function isAnonymousPracticeSession(session: {
  mode: string;
  target: unknown;
  studentName: string;
  className: string;
  teacherName: string;
}): boolean {
  return (
    session.mode === "mock" &&
    session.target === null &&
    !session.studentName.trim() &&
    !session.className.trim() &&
    !session.teacherName.trim()
  );
}
