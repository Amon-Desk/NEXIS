import { hashPin, setSessionCookie, verifyPin } from "@/lib/server/auth";
import {
  clearLoginAttempts,
  getLoginLockRemainingMs,
  registerFailedLogin,
} from "@/lib/server/rateLimit";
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
    return Response.json(
      { error: "Dữ liệu gửi lên không hợp lệ." },
      { status: 400 },
    );
  }

  const email = normalizeEmail(body.email);
  const pin = body.pin;
  if (!email || !isValidPin(pin)) return unauthorized();

  const lockedMs = getLoginLockRemainingMs(email);
  if (lockedMs > 0) {
    const seconds = Math.ceil(lockedMs / 1000);
    return Response.json(
      {
        error: `Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau ${seconds} giây.`,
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
    await setSessionCookie(teacher.id);

    const payload: TeacherResponse = { teacher: toTeacherProfile(teacher) };
    return Response.json(payload);
  } catch (error) {
    console.error("[studio/login] Failed:", error);
    return Response.json(
      { error: "Không thể đăng nhập. Vui lòng thử lại." },
      { status: 500 },
    );
  }
}
