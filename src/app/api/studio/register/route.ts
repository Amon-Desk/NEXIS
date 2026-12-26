import crypto from "node:crypto";
import { hashPin, setSessionCookie } from "@/lib/server/auth";
import { isSchemaMismatchError, SupabaseError } from "@/lib/server/supabase";
import {
  generateUniqueReportCode,
  insertTeacher,
  isEmailTaken,
} from "@/lib/server/teachers";
import {
  isValidPin,
  normalizeEmail,
  normalizeName,
  parseJsonBody,
} from "@/lib/server/validation";
import type { TeacherResponse } from "@/lib/types/studio";

const EMAIL_TAKEN = "Email này đã được đăng ký.";
const CREATE_FAILED = "Không tạo được tài khoản. Vui lòng thử lại.";

/** Compares the invite code case-insensitively in constant time. */
function isValidInviteCode(inviteCode: string): boolean {
  const expected = process.env.TEACHER_INVITE_CODE?.trim() ?? "";
  if (!expected) return false;

  const given = Buffer.from(inviteCode.toLowerCase(), "utf8");
  const wanted = Buffer.from(expected.toLowerCase(), "utf8");
  if (given.length !== wanted.length) return false;

  return crypto.timingSafeEqual(given, wanted);
}

function badRequest(error: string): Response {
  return Response.json({ error }, { status: 400 });
}

export async function POST(request: Request) {
  const body = await parseJsonBody(request);
  if (!body) return badRequest("Yêu cầu không hợp lệ.");

  const name = normalizeName(body.name);
  const email = normalizeEmail(body.email);
  const pin = body.pin;
  const inviteCode =
    typeof body.inviteCode === "string" ? body.inviteCode.trim() : "";

  if (!name) return badRequest("Vui lòng nhập họ tên của bạn.");
  if (name.length > 120) return badRequest("Họ tên giáo viên quá dài.");
  if (!email) return badRequest("Email không hợp lệ.");
  if (!isValidPin(pin)) return badRequest("Mã PIN phải gồm đúng 4 chữ số.");
  if (!isValidInviteCode(inviteCode)) {
    return Response.json(
      { error: "Mã mời không đúng. Vui lòng kiểm tra và thử lại." },
      { status: 403 },
    );
  }

  try {
    if (await isEmailTaken(email)) {
      return Response.json({ error: EMAIL_TAKEN }, { status: 409 });
    }

    const reportCode = await generateUniqueReportCode();
    if (!reportCode) {
      return Response.json(
        { error: "Không tạo được mã nộp bài. Vui lòng thử lại." },
        { status: 500 },
      );
    }

    const teacher = await insertTeacher({
      name,
      email,
      pinHash: hashPin(pin),
      reportCode,
    });
    if (!teacher) {
      return Response.json({ error: CREATE_FAILED }, { status: 500 });
    }

    await setSessionCookie(teacher.id, 1);
    const payload: TeacherResponse = { teacher };
    return Response.json(payload, { status: 201 });
  } catch (error) {
    if (error instanceof SupabaseError && error.code === "23505") {
      const isReportCode = error.message.toLowerCase().includes("report_code");
      return Response.json(
        {
          error: isReportCode
            ? "Mã nộp bài vừa bị trùng. Vui lòng thử lại."
            : EMAIL_TAKEN,
        },
        { status: 409 },
      );
    }

    if (isSchemaMismatchError(error)) {
      console.error(
        "[studio/register] Database schema mismatch (apply supabase/migrations/20261226_teacher_account_management.sql):",
        error.code,
        error.message,
      );
      return Response.json(
        {
          code: "SCHEMA_MIGRATION_REQUIRED",
          error:
            "Cơ sở dữ liệu chưa áp dụng migration quản lý tài khoản (20261226_teacher_account_management.sql). Vui lòng liên hệ quản trị viên.",
        },
        { status: 503 },
      );
    }

    console.error("[studio/register] Failed:", error);
    return Response.json({ error: CREATE_FAILED }, { status: 500 });
  }
}
