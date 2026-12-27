import { gradeExam } from "@/lib/grading";
import type {
  ExamSubmissionResult,
  SubmitResponse,
  VerifiedRankedResult,
} from "@/lib/types/studio";
import type { ExamData, SubmitPayload, UserAnswersMap } from "@/types/exam";

/**
 * Lifecycle of sending a graded result to Teacher Studio.
 * - `saved-with-sheets`: stored in Studio and forwarded to the teacher's Sheet.
 * - `saved-no-sheets`: stored in Studio, the teacher has no Sheet linked.
 * - `sheets-failed`: stored in Studio, Sheets push failed (score is still safe).
 * - `teacher-mismatch`: name/code pair no longer matches a teacher.
 * - `error`: retryable failure (network, 5xx, unexpected body).
 */
export type SubmitStatus =
  | "idle"
  | "sending"
  | "saved-with-sheets"
  | "saved-no-sheets"
  | "sheets-failed"
  | "teacher-mismatch"
  | "error";

/** Final status of one submission attempt plus any API message to show. */
export interface SubmitOutcome {
  status: Exclude<SubmitStatus, "idle" | "sending">;
  message?: string;
  verifiedResult?: VerifiedRankedResult;
}

/** Input for an official submission: who to credit and what was graded. */
export interface OfficialSubmitInput {
  teacherId: string;
  reportCode: string;
  /** Signed session token locked when Test Mode started. */
  submissionToken?: string;
  /** Signed ranked session token for server-side graded Ranked Tests. */
  rankedSessionToken?: string;
  result: ExamSubmissionResult;
}

export interface SubmitPayloadInput {
  exam: ExamData;
  answers: UserAnswersMap;
  studentName: string;
  className: string;
  teacherName: string;
  durationSec: number;
}

/** Builds the row sent to the Google Sheet, grading the exam client-side. */
export function buildSubmitPayload({
  exam,
  answers,
  studentName,
  className,
  teacherName,
  durationSec,
}: SubmitPayloadInput): SubmitPayload {
  const grade = gradeExam(exam, answers);

  return {
    timestamp: new Date().toISOString(),
    teacherName,
    studentName,
    className,
    examId: exam.id,
    examTitle: exam.title,
    score: grade.score,
    total: grade.total,
    durationSec,
    wrongQuestions: grade.wrongQuestions,
  };
}

/** Stable id per exam attempt so retries never insert a duplicate Studio row. */
export function createSubmissionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const random = Math.random().toString(36).slice(2, 12);
  return `sub-${Date.now().toString(36)}-${random}`;
}

const MISMATCH_FALLBACK =
  "Không tìm thấy giáo viên hoặc tài khoản giáo viên không còn hoạt động. Hỏi giáo viên mã nộp bài mới.";
const TIMEOUT_FALLBACK =
  "Yêu cầu nộp bài quá thời gian phản hồi. Vui lòng kiểm tra kết nối mạng và thử lại.";
export const DEFAULT_SUBMIT_TIMEOUT_MS = 25_000;

/**
 * Posts the graded result to `POST /api/student/submit`. The route stores the
 * row in Teacher Studio and forwards it to the teacher's Google Sheet itself,
 * so the browser never talks to a webhook directly.
 */
export async function submitOfficialResult(
  input: OfficialSubmitInput,
  options?: { timeoutMs?: number },
): Promise<SubmitOutcome> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_SUBMIT_TIMEOUT_MS;
  const controller = new AbortController();
  let timedOut = false;
  const timer =
    timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : null;

  let response: Response;
  try {
    response = await fetch("/api/student/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      signal: controller.signal,
    });
  } catch {
    return timedOut
      ? { status: "error", message: TIMEOUT_FALLBACK }
      : { status: "error" };
  } finally {
    if (timer !== null) clearTimeout(timer);
  }

  let payload: SubmitResponse | null = null;
  try {
    payload = (await response.json()) as SubmitResponse;
  } catch {
    payload = null;
  }

  if (response.status === 404 && payload?.code === "TEACHER_MISMATCH") {
    return {
      status: "teacher-mismatch",
      message: payload.error ?? MISMATCH_FALLBACK,
    };
  }

  if (!response.ok || !payload?.ok || !payload.savedToStudio) {
    return {
      status: "error",
      ...(payload?.error ? { message: payload.error } : {}),
    };
  }

  if (!payload.sheetsConfigured) {
    return {
      status: "saved-no-sheets",
      ...(payload.verifiedResult
        ? { verifiedResult: payload.verifiedResult }
        : {}),
    };
  }

  return {
    status: payload.sentToSheets ? "saved-with-sheets" : "sheets-failed",
    ...(payload.verifiedResult
      ? { verifiedResult: payload.verifiedResult }
      : {}),
  };
}
