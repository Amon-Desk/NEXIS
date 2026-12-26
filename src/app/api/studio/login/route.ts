import { hashPin, setSessionCookie, verifyPin } from "@/lib/server/auth";
import {
  clearLoginAttempts,
  getLoginLockRemainingMs,
  registerFailedLogin,
} from "@/lib/server/rateLimit";
import { isSchemaMismatchError } from "@/lib/server/supabase";
import { findTeacherByEmail, toTeacherProfile } from "@/lib/server/teachers";
import {
  isValidPin,
  normalizeEmail,
  parseJsonBody,
} from "@/lib/server/validation";
import type { TeacherResponse } from "@/lib/types/studio";

/** Checked for unknown emails so both branches cost one scrypt call. */
const DUMMY_PIN_HASH = hashPin("0000");
const GENERIC_ERROR = "Email hoặc mã PIN không đúng.";

function unauthorized(): Response {
  return Response.json({ error: GENERIC_ERROR }, { status: 401 });
}

export async function POST(request: Request) {
  const body = await parseJsonBody(request);
  if (!body) {
    return Response.json({ error: "Yêu cầu không hợp lệ." }, { status: 400 });
  }

  const email = normalizeEmail(body.email);
  const pin = body.pin;
  if (!email || !isValidPin(pin)) return unauthorized();

  const lockedMs = getLoginLockRemainingMs(email);
  if (lockedMs > 0) {
    const seconds = Math.ceil(lockedMs / 1000);
    return Response.json(
      {
        error: `Sai quá nhiều lần. Vui lòng thử lại sau ${seconds} giây.`,
      },
      { status: 429 },
    );
  }

  try {
    const teacher = await findTeacherByEmail(email);
    const pinMatches = verifyPin(pin, teacher?.pin_hash ?? DUMMY_PIN_HASH);

    if (!teacher || !pinMatches) {
      registerFailedLogin(email);
      return unauthorized();
    }

    clearLoginAttempts(email);
    await setSessionCookie(teacher.id, teacher.session_version ?? 1);

    const payload: TeacherResponse = { teacher: toTeacherProfile(teacher) };
    return Response.json(payload);
  } catch (error) {
    if (isSchemaMismatchError(error)) {
      console.error(
        "[studio/login] Database schema mismatch (apply supabase/migrations/20261226_teacher_account_management.sql):",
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

    console.error("[studio/login] Failed:", error);
    return Response.json(
      { error: "Không đăng nhập được. Vui lòng thử lại." },
      { status: 500 },
    );
  }
}
