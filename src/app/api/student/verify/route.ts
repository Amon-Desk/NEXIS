import { findPublicTeacher } from "@/lib/server/teachers";
import {
  normalizeName,
  normalizeReportCode,
  parseJsonBody,
} from "@/lib/server/validation";
import type { VerifyResponse } from "@/lib/types/studio";

const NOT_FOUND_ERROR = "Tên giáo viên hoặc mã báo bài không đúng.";

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request);
    if (!body) {
      const invalid: VerifyResponse = {
        valid: false,
        error: "Dữ liệu gửi lên không hợp lệ.",
      };
      return Response.json(invalid, { status: 400 });
    }

    const teacherName = normalizeName(body.teacherName);
    const reportCode = normalizeReportCode(body.reportCode);

    const teacher =
      teacherName && reportCode
        ? await findPublicTeacher(teacherName, reportCode)
        : null;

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
      error: "Không thể kiểm tra mã báo bài. Vui lòng thử lại.",
    };
    return Response.json(failure, { status: 500 });
  }
}
