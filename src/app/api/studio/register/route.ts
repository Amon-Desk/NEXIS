import crypto from "node:crypto";
import { hashPin, setSessionCookie } from "@/lib/server/auth";
import { SupabaseError } from "@/lib/server/supabase";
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
  if (!body) return badRequest("Dữ liệu gửi lên không hợp lệ.");

  const name = normalizeName(body.name);
  const email = normalizeEmail(body.email);
  const pin = body.pin;
  const inviteCode =
    typeof body.inviteCode === "string" ? body.inviteCode.trim() : "";

  if (!name) return badRequest("Vui lòng nhập họ tên giáo viên.");
  if (name.length > 120) return badRequest("Họ tên giáo viên quá dài.");
  if (!email) return badRequest("Email không hợp lệ.");
  if (!isValidPin(pin)) return badRequest("Mã PIN phải gồm đúng 4 chữ số.");
  if (!isValidInviteCode(inviteCode)) {
    return Response.json(
      { error: "Mã mời không đúng. Vui lòng kiểm tra lại." },
      { status: 403 },
    );
  }

  try {
    if (await isEmailTaken(email)) {
      return Response.json(
        { error: "Email này đã được đăng ký." },
        { status: 409 },
      );
    }

    const reportCode = await generateUniqueReportCode();
    if (!reportCode) {
      return Response.json(
        { error: "Không tạo được mã báo bài, vui lòng thử lại." },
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
      return Response.json(
        { error: "Không thể tạo tài khoản. Vui lòng thử lại." },
        { status: 500 },
      );
    }

    await setSessionCookie(teacher.id);
    const payload: TeacherResponse = { teacher };
    return Response.json(payload, { status: 201 });
  } catch (error) {
    if (error instanceof SupabaseError && error.code === "23505") {
      const isReportCode = error.message.toLowerCase().includes("report_code");
      return Response.json(
        {
          error: isReportCode
            ? "Mã báo bài vừa bị trùng, vui lòng thử lại."
            : "Email này đã được đăng ký.",
        },
        { status: 409 },
      );
    }

    console.error("[studio/register] Failed:", error);
    return Response.json(
      { error: "Không thể tạo tài khoản. Vui lòng thử lại." },
      { status: 500 },
    );
  }
}
