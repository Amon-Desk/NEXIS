import type { PublicTeacher, VerifyResponse } from "@/lib/types/studio";

/** Normalized result of checking a teacher name + report code pair. */
export type VerifyOutcome =
  | { ok: true; teacher: PublicTeacher }
  | {
      ok: false;
      /** Vietnamese message ready to show to the student. */
      error: string;
      /** True only for the 404 answer that counts as a wrong attempt. */
      countsAsAttempt: boolean;
    };

const WRONG_CREDENTIALS_ERROR = "Tên giáo viên hoặc mã báo bài không đúng.";
const NETWORK_ERROR =
  "Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.";
const SERVER_ERROR = "Không thể kiểm tra mã báo bài. Vui lòng thử lại.";

/** Calls `POST /api/student/verify` and normalizes the outcome for the UI. */
export async function verifyTeacher(
  teacherName: string,
  reportCode: string,
): Promise<VerifyOutcome> {
  let response: Response;
  try {
    response = await fetch("/api/student/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ teacherName, reportCode }),
    });
  } catch {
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

  if (response.status === 404) {
    return {
      ok: false,
      error: payload?.error ?? WRONG_CREDENTIALS_ERROR,
      countsAsAttempt: true,
    };
  }

  return {
    ok: false,
    error: payload?.error ?? SERVER_ERROR,
    countsAsAttempt: false,
  };
}
