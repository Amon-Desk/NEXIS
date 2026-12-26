import {
  requireAuthenticatedTeacher,
  studioUnauthorizedResponse,
} from "@/lib/server/studioAuth";
import { isReportCodeReserved } from "@/lib/server/teachers";
import { normalizeReportCode } from "@/lib/server/validation";
import type { CodeCheckResponse } from "@/lib/types/studio";

export async function GET(request: Request) {
  try {
    const teacher = await requireAuthenticatedTeacher();
    if (!teacher) return studioUnauthorizedResponse();

    const url = new URL(request.url);
    const raw = url.searchParams.get("code") ?? "";
    const normalized = raw.toUpperCase();
    const validCode = normalizeReportCode(raw);

    if (!validCode) {
      const payload: CodeCheckResponse = {
        normalized,
        valid: false,
        available: false,
        message:
          "Mã nộp bài phải gồm đúng 5 ký tự (A–Z, 0–9), có ít nhất 1 chữ cái và 1 chữ số, không có khoảng trắng hay ký tự đặc biệt.",
      };
      return Response.json(payload);
    }

    if (validCode === teacher.report_code) {
      const payload: CodeCheckResponse = {
        normalized: validCode,
        valid: true,
        available: true,
        isCurrent: true,
        message: "Đây là mã nộp bài hiện tại của bạn.",
      };
      return Response.json(payload);
    }

    const reserved = await isReportCodeReserved(validCode, teacher.id);
    const payload: CodeCheckResponse = reserved
      ? {
          normalized: validCode,
          valid: true,
          available: false,
          message:
            "Mã nộp bài này đã được sử dụng hoặc đã từng được cấp trước đó.",
        }
      : {
          normalized: validCode,
          valid: true,
          available: true,
          message: "Mã nộp bài hợp lệ và có thể sử dụng.",
        };

    return Response.json(payload);
  } catch (error) {
    console.error("[studio/account/code/check] GET failed:", error);
    return Response.json(
      { error: "Không thể kiểm tra mã nộp bài. Vui lòng thử lại." },
      { status: 500 },
    );
  }
}
