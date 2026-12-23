import { clearSessionCookie, getSession } from "@/lib/server/auth";
import { SupabaseError } from "@/lib/server/supabase";
import {
  deleteTeacher,
  findTeacherProfileById,
  isReportCodeTaken,
  updateTeacherProfile,
} from "@/lib/server/teachers";
import {
  normalizeName,
  normalizeReportCode,
  parseJsonBody,
  validateSheetsWebhookUrl,
} from "@/lib/server/validation";
import type { TeacherResponse } from "@/lib/types/studio";

const SESSION_EXPIRED = "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
const INVALID_WEBHOOK =
  "Đường dẫn Google Sheets không hợp lệ. Chỉ chấp nhận liên kết https://script.google.com/.../exec.";

function unauthorized(): Response {
  return Response.json({ error: SESSION_EXPIRED }, { status: 401 });
}

function badRequest(error: string): Response {
  return Response.json({ error }, { status: 400 });
}

function serverError(): Response {
  return Response.json(
    { error: "Máy chủ gặp sự cố. Vui lòng thử lại." },
    { status: 500 },
  );
}

export async function GET() {
  try {
    const session = await getSession();
    if (!session) return unauthorized();

    const teacher = await findTeacherProfileById(session.teacherId);
    if (!teacher) {
      await clearSessionCookie();
      return unauthorized();
    }

    const payload: TeacherResponse = { teacher };
    return Response.json(payload);
  } catch (error) {
    console.error("[studio/me] GET failed:", error);
    return serverError();
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await getSession();
    if (!session) return unauthorized();

    const body = await parseJsonBody(request);
    if (!body) return badRequest("Dữ liệu gửi lên không hợp lệ.");

    const patch: Record<string, string | null> = {};

    if ("name" in body) {
      const name = normalizeName(body.name);
      if (!name) return badRequest("Tên giáo viên không được để trống.");
      if (name.length > 120) return badRequest("Tên giáo viên quá dài.");
      patch.name = name;
    }

    if ("reportCode" in body) {
      const reportCode = normalizeReportCode(body.reportCode);
      if (!reportCode) {
        return badRequest("Mã báo bài phải gồm đúng 3 ký tự chữ hoặc số.");
      }
      if (await isReportCodeTaken(reportCode, session.teacherId)) {
        return Response.json(
          { error: "Mã báo bài này đã có giáo viên khác dùng." },
          { status: 409 },
        );
      }
      patch.report_code = reportCode;
    }

    if ("sheetsWebhookUrl" in body) {
      const webhook = validateSheetsWebhookUrl(body.sheetsWebhookUrl);
      if (!webhook.ok) return badRequest(INVALID_WEBHOOK);
      patch.sheets_webhook_url = webhook.value;
    }

    if (Object.keys(patch).length === 0) {
      return badRequest("Không có thông tin nào để cập nhật.");
    }

    const teacher = await updateTeacherProfile(session.teacherId, patch);
    if (!teacher) {
      await clearSessionCookie();
      return unauthorized();
    }

    const payload: TeacherResponse = { teacher };
    return Response.json(payload);
  } catch (error) {
    if (error instanceof SupabaseError && error.code === "23505") {
      return Response.json(
        { error: "Mã báo bài này đã có giáo viên khác dùng." },
        { status: 409 },
      );
    }

    console.error("[studio/me] PATCH failed:", error);
    return serverError();
  }
}

export async function DELETE() {
  try {
    const session = await getSession();
    if (!session) return unauthorized();

    await deleteTeacher(session.teacherId);
    await clearSessionCookie();
    return Response.json({ ok: true });
  } catch (error) {
    console.error("[studio/me] DELETE failed:", error);
    return serverError();
  }
}
