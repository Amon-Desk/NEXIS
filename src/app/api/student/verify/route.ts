import { parseTestModeStudentFields } from "@/lib/examLobby";
import { checkRateLimit, getClientIp } from "@/lib/server/rateLimit";
import { findPublicTeacherByCode } from "@/lib/server/teachers";
import { normalizeReportCode, parseJsonBody } from "@/lib/server/validation";
import type { VerifyResponse } from "@/lib/types/studio";

const NOT_FOUND_ERROR =
  "Mã không hợp lệ. Vui lòng kiểm tra lại. / Invalid code. Please check and try again.";
const INVALID_FORMAT_ERROR =
  "Mã không hợp lệ. Vui lòng kiểm tra lại. / Invalid code. Please check and try again.";
const INCOMPLETE_FORM_ERROR =
  "Vui lòng điền đầy đủ thông tin hoặc bỏ trống tất cả các ô. / Complete all fields or leave them all blank.";

/** Limit public lookup frequency per IP to prevent teacher-directory enumeration. */
const LOOKUP_MAX_REQUESTS = 20;
const LOOKUP_WINDOW_MS = 60_000;

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(
      `student-verify:${ip}`,
      LOOKUP_MAX_REQUESTS,
      LOOKUP_WINDOW_MS,
    );
    if (!rate.allowed) {
      const throttled: VerifyResponse = {
        valid: false,
        error: `Bạn kiểm tra quá nhanh. Vui lòng thử lại sau ${rate.retryAfterSeconds} giây.`,
      };
      return Response.json(throttled, { status: 429 });
    }

    const body = await parseJsonBody(request);
    if (!body) {
      const invalid: VerifyResponse = {
        valid: false,
        error: "Dữ liệu gửi lên không hợp lệ.",
      };
      return Response.json(invalid, { status: 400 });
    }

    // When `validateForm` is set (on Start Test), enforce the all-or-nothing
    // student form policy on the server as well as the client.
    if (body.validateForm === true) {
      const fields = parseTestModeStudentFields({
        studentName: body.studentName,
        className: body.className,
        reportCode: body.reportCode,
      });
      if (!fields) {
        const incomplete: VerifyResponse = {
          valid: false,
          error: INCOMPLETE_FORM_ERROR,
        };
        return Response.json(incomplete, { status: 400 });
      }
    }

    const reportCode = normalizeReportCode(body.reportCode);
    if (!reportCode) {
      const invalidFormat: VerifyResponse = {
        valid: false,
        error: INVALID_FORMAT_ERROR,
      };
      return Response.json(invalidFormat, { status: 400 });
    }

    const teacher = await findPublicTeacherByCode(reportCode);
    if (!teacher) {
      const notFound: VerifyResponse = {
        valid: false,
        error: NOT_FOUND_ERROR,
      };
      return Response.json(notFound, { status: 404 });
    }

    const payload: VerifyResponse = { valid: true, teacher };
    return Response.json(payload);
  } catch (error) {
    console.error("[student/verify] Failed:", error);
    const failure: VerifyResponse = {
      valid: false,
      error: "Không thể kiểm tra mã nộp bài. Vui lòng thử lại.",
    };
    return Response.json(failure, { status: 500 });
  }
}
