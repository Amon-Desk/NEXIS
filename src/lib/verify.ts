import type { PublicTeacher, VerifyResponse } from "@/lib/types/studio";

/** Normalized result of looking up a 5-character submission code. */
export type VerifyOutcome =
  | { ok: true; teacher: PublicTeacher }
  | {
      ok: false;
      /** Vietnamese message ready to show to the student. */
      error: string;
      /** True only for a 404 answer that counts as a failed code guess. */
      countsAsAttempt: boolean;
      /** True when the lookup was aborted by a newer keystroke. */
      aborted?: boolean;
      /** True when the server rejected the code itself (400/404). */
      invalidCode?: boolean;
    };

export interface VerifySubmissionCodeOptions {
  signal?: AbortSignal;
  validateForm?: boolean;
  studentName?: string;
  className?: string;
}

const WRONG_CODE_ERROR = "Mã nộp bài không hợp lệ hoặc không còn hoạt động.";
const NETWORK_ERROR =
  "Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.";
const SERVER_ERROR = "Không thể kiểm tra mã nộp bài. Vui lòng thử lại.";

/** Calls `POST /api/student/verify` with the normalized 5-char submission code. */
export async function verifyTeacherCode(
  reportCode: string,
  signal?: AbortSignal,
): Promise<VerifyOutcome> {
  return verifySubmissionCode(reportCode, { signal });
}

/** Calls `POST /api/student/verify` and normalizes the response for lobby hooks. */
export async function verifySubmissionCode(
  reportCode: string,
  options?: VerifySubmissionCodeOptions,
): Promise<VerifyOutcome> {
  let response: Response;
  try {
    response = await fetch("/api/student/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reportCode,
        ...(options?.validateForm
          ? {
              validateForm: true,
              studentName: options.studentName,
              className: options.className,
            }
          : {}),
      }),
      signal: options?.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return {
        ok: false,
        error: "",
        countsAsAttempt: false,
        aborted: true,
      };
    }
    return { ok: false, error: NETWORK_ERROR, countsAsAttempt: false };
  }

  let payload: VerifyResponse | null = null;
  try {
    payload = (await response.json()) as VerifyResponse;
  } catch {
    payload = null;
  }

  if (response.ok && payload?.valid && payload.teacher) {
    return { ok: true, teacher: payload.teacher };
  }

  if (response.status === 404 || response.status === 400) {
    return {
      ok: false,
      error: payload?.error ?? WRONG_CODE_ERROR,
      countsAsAttempt: response.status === 404,
      invalidCode: true,
    };
  }

  return {
    ok: false,
    error: payload?.error ?? SERVER_ERROR,
    countsAsAttempt: false,
  };
}
