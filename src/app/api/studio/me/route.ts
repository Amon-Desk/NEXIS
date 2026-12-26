import {
  isCertificateLevelId,
  isExamCategory,
  isSchoolGrade,
  isSchoolSemester,
} from "@/lib/category";
import { clearSessionCookie, verifyPin } from "@/lib/server/auth";
import {
  clearLoginAttempts,
  getLoginLockRemainingMs,
  registerFailedLogin,
} from "@/lib/server/rateLimit";
import {
  requireAuthenticatedTeacher,
  studioUnauthorizedResponse,
} from "@/lib/server/studioAuth";
import { SupabaseError } from "@/lib/server/supabase";
import {
  deleteTeacherAccountAtomic,
  isReportCodeReserved,
  retireReportCode,
  toTeacherProfile,
  updateTeacherProfile,
} from "@/lib/server/teachers";
import {
  isValidPin,
  normalizeName,
  normalizeReportCode,
  parseJsonBody,
  validateSheetsSpreadsheetUrl,
  validateSheetsWebhookUrl,
  validateWorksheetName,
} from "@/lib/server/validation";
import type { TeacherResponse } from "@/lib/types/studio";

const INVALID_WEBHOOK =
  "Liên kết Apps Script không hợp lệ. Chỉ chấp nhận link dạng https://script.google.com/.../exec.";
const INVALID_SPREADSHEET =
  "Liên kết Google Sheets không hợp lệ. Chỉ chấp nhận link dạng https://docs.google.com/spreadsheets/...";
const INVALID_WORKSHEET =
  "Tên trang tính không hợp lệ (tối đa 100 ký tự, không chứa xuống dòng).";
const INVALID_REPORT_CODE =
  "Mã nộp bài phải gồm đúng 5 ký tự (A–Z, 0–9), có ít nhất 1 chữ cái và 1 chữ số, không chứa khoảng trắng hay ký tự đặc biệt.";
const REPORT_CODE_TAKEN =
  "Mã nộp bài này đã được sử dụng hoặc đã từng được cấp trước đó. Vui lòng chọn mã khác.";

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
    const teacher = await requireAuthenticatedTeacher();
    if (!teacher) return studioUnauthorizedResponse();

    const payload: TeacherResponse = { teacher: toTeacherProfile(teacher) };
    return Response.json(payload);
  } catch (error) {
    console.error("[studio/me] GET failed:", error);
    return serverError();
  }
}

export async function PATCH(request: Request) {
  try {
    const current = await requireAuthenticatedTeacher();
    if (!current) return studioUnauthorizedResponse();

    const body = await parseJsonBody(request);
    if (!body) return badRequest("Yêu cầu không hợp lệ.");

    const patch: Record<string, string | number | null> = {};
    let retiringOldCode: string | null = null;

    if ("name" in body) {
      const name = normalizeName(body.name);
      if (!name) return badRequest("Vui lòng nhập họ tên giáo viên.");
      if (name.length > 120) return badRequest("Họ tên giáo viên quá dài.");
      patch.name = name;
    }

    if ("reportCode" in body) {
      const reportCode = normalizeReportCode(body.reportCode);
      if (!reportCode) {
        return badRequest(INVALID_REPORT_CODE);
      }
      if (reportCode !== current.report_code) {
        if (await isReportCodeReserved(reportCode, current.id)) {
          return Response.json({ error: REPORT_CODE_TAKEN }, { status: 409 });
        }
        patch.report_code = reportCode;
        retiringOldCode = current.report_code;
      }
    }

    let sheetsConfigChanged = false;

    if ("sheetsWebhookUrl" in body) {
      const webhook = validateSheetsWebhookUrl(body.sheetsWebhookUrl);
      if (!webhook.ok) return badRequest(INVALID_WEBHOOK);
      if (webhook.value !== current.sheets_webhook_url) {
        patch.sheets_webhook_url = webhook.value;
        sheetsConfigChanged = true;
      }
    }

    if ("sheetsSpreadsheetUrl" in body) {
      const spreadsheet = validateSheetsSpreadsheetUrl(
        body.sheetsSpreadsheetUrl,
      );
      if (!spreadsheet.ok) return badRequest(INVALID_SPREADSHEET);
      if (spreadsheet.value !== current.sheets_spreadsheet_url) {
        patch.sheets_spreadsheet_url = spreadsheet.value;
        sheetsConfigChanged = true;
      }
    }

    if ("sheetsWorksheetName" in body) {
      const worksheet = validateWorksheetName(body.sheetsWorksheetName);
      if (!worksheet.ok) return badRequest(INVALID_WORKSHEET);
      if (worksheet.value !== current.sheets_worksheet_name) {
        patch.sheets_worksheet_name = worksheet.value;
        sheetsConfigChanged = true;
      }
    }

    if (sheetsConfigChanged) {
      patch.sheets_last_tested_at = null;
      patch.sheets_last_test_status = null;
      patch.sheets_last_test_error = null;
    }

    if ("prefDefaultCategory" in body) {
      if (!isExamCategory(body.prefDefaultCategory)) {
        return badRequest("Không gian làm việc mặc định không hợp lệ.");
      }
      patch.pref_default_category = body.prefDefaultCategory;
    }

    if ("prefDefaultCertLevel" in body) {
      if (!isCertificateLevelId(body.prefDefaultCertLevel)) {
        return badRequest("Cấp độ chứng chỉ mặc định không hợp lệ.");
      }
      patch.pref_default_cert_level = body.prefDefaultCertLevel;
    }

    if ("prefDefaultSchoolGrade" in body) {
      if (!isSchoolGrade(body.prefDefaultSchoolGrade)) {
        return badRequest("Khối lớp mặc định không hợp lệ (1–12).");
      }
      patch.pref_default_school_grade = body.prefDefaultSchoolGrade;
    }

    if ("prefDefaultSchoolSemester" in body) {
      if (!isSchoolSemester(body.prefDefaultSchoolSemester)) {
        return badRequest("Học kỳ mặc định không hợp lệ (HK1 hoặc HK2).");
      }
      patch.pref_default_school_semester = body.prefDefaultSchoolSemester;
    }

    if (Object.keys(patch).length === 0) {
      const payload: TeacherResponse = { teacher: toTeacherProfile(current) };
      return Response.json(payload);
    }

    const updated = await updateTeacherProfile(current.id, patch);
    if (!updated) {
      await clearSessionCookie();
      return studioUnauthorizedResponse();
    }

    // Retire the previous code so it is preserved for audit/in-progress sessions
    // and can never be reassigned to another teacher.
    if (retiringOldCode) {
      await retireReportCode(current.id, retiringOldCode);
    }

    const payload: TeacherResponse = { teacher: updated };
    return Response.json(payload);
  } catch (error) {
    if (error instanceof SupabaseError && error.code === "23505") {
      return Response.json({ error: REPORT_CODE_TAKEN }, { status: 409 });
    }

    console.error("[studio/me] PATCH failed:", error);
    return serverError();
  }
}

export async function DELETE(request: Request) {
  try {
    const teacher = await requireAuthenticatedTeacher();
    if (!teacher) return studioUnauthorizedResponse();

    const body = await parseJsonBody(request);
    if (!body) {
      return badRequest("Vui lòng xác nhận mã PIN và nhập DELETE để xóa tài khoản.");
    }

    const pin = body.pin;
    const confirmation =
      typeof body.confirmation === "string" ? body.confirmation.trim() : "";

    if (confirmation !== "DELETE") {
      return badRequest('Vui lòng nhập chính xác "DELETE" để xác nhận xóa tài khoản.');
    }

    if (!isValidPin(pin)) {
      return badRequest("Mã PIN hiện tại phải gồm đúng 4 chữ số.");
    }

    const throttleKey = `delete:${teacher.id}`;
    const lockedMs = getLoginLockRemainingMs(throttleKey);
    if (lockedMs > 0) {
      const seconds = Math.ceil(lockedMs / 1000);
      return Response.json(
        { error: `Sai PIN quá nhiều lần. Vui lòng thử lại sau ${seconds} giây.` },
        { status: 429 },
      );
    }

    if (!verifyPin(pin, teacher.pin_hash)) {
      registerFailedLogin(throttleKey);
      return Response.json(
        { error: "Mã PIN hiện tại không đúng." },
        { status: 401 },
      );
    }

    clearLoginAttempts(throttleKey);

    const deleted = await deleteTeacherAccountAtomic(teacher.id);
    if (!deleted) {
      await clearSessionCookie();
      return Response.json(
        { error: "Tài khoản này đã được xóa trước đó." },
        { status: 409 },
      );
    }

    await clearSessionCookie();
    return Response.json({ ok: true });
  } catch (error) {
    console.error("[studio/me] DELETE failed:", error);
    return serverError();
  }
}
