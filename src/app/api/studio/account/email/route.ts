import { setSessionCookie, verifyPin } from "@/lib/server/auth";
import {
  clearLoginAttempts,
  getLoginLockRemainingMs,
  registerFailedLogin,
} from "@/lib/server/rateLimit";
import {
  requireAuthenticatedTeacher,
  studioUnauthorizedResponse,
} from "@/lib/server/studioAuth";
import {
  isEmailTaken,
  toTeacherProfile,
  updateTeacherEmail,
} from "@/lib/server/teachers";
import {
  isValidPin,
  normalizeEmail,
  parseJsonBody,
} from "@/lib/server/validation";

function badRequest(error: string): Response {
  return Response.json({ error }, { status: 400 });
}

/**
 * Direct email-change endpoint for internal/small-team studio accounts.
 * Requires current PIN reauthentication, confirmed new email, uniqueness check,
 * and increments session_version to revoke other active sessions.
 */
export async function POST(request: Request) {
  try {
    const teacher = await requireAuthenticatedTeacher();
    if (!teacher) return studioUnauthorizedResponse();

    const body = await parseJsonBody(request);
    if (!body) return badRequest("Yêu cầu không hợp lệ.");

    const newEmail = normalizeEmail(body.newEmail);
    const confirmEmail = normalizeEmail(body.confirmEmail);
    const currentPin = body.currentPin;

    if (!newEmail) {
      return badRequest("Địa chỉ email mới không hợp lệ.");
    }
    if (!confirmEmail || confirmEmail !== newEmail) {
      return badRequest("Xác nhận email mới không khớp.");
    }
    if (newEmail === teacher.email.toLowerCase()) {
      return badRequest("Email mới trùng với email đăng nhập hiện tại.");
    }
    if (!isValidPin(currentPin)) {
      return badRequest("Vui lòng nhập mã PIN hiện tại (4 chữ số) để xác thực.");
    }

    const throttleKey = `email-change:${teacher.id}`;
    const lockedMs = getLoginLockRemainingMs(throttleKey);
    if (lockedMs > 0) {
      const seconds = Math.ceil(lockedMs / 1000);
      return Response.json(
        { error: `Sai PIN quá nhiều lần. Vui lòng thử lại sau ${seconds} giây.` },
        { status: 429 },
      );
    }

    if (!verifyPin(currentPin, teacher.pin_hash)) {
      registerFailedLogin(throttleKey);
      return Response.json(
        { error: "Mã PIN hiện tại không đúng." },
        { status: 401 },
      );
    }

    clearLoginAttempts(throttleKey);

    if (await isEmailTaken(newEmail, teacher.id)) {
      return Response.json(
        { error: "Email này đã được sử dụng bởi một tài khoản khác." },
        { status: 409 },
      );
    }

    const nextVersion = (teacher.session_version ?? 1) + 1;
    let updated;
    try {
      updated = await updateTeacherEmail(teacher.id, newEmail, nextVersion);
    } catch (error) {
      const msg = error instanceof Error ? error.message : "";
      if (msg.includes("23505") || msg.includes("409")) {
        return Response.json(
          { error: "Email này đã được sử dụng bởi một tài khoản khác." },
          { status: 409 },
        );
      }
      throw error;
    }

    if (!updated) return studioUnauthorizedResponse();

    // Re-issue cookie for this browser so all other active sessions are revoked.
    await setSessionCookie(updated.id, updated.session_version ?? nextVersion);

    return Response.json({
      ok: true,
      teacher: toTeacherProfile(updated),
      message:
        "Đã đổi email đăng nhập thành công. Các phiên đăng nhập khác đã được đăng xuất.",
    });
  } catch (error) {
    console.error("[studio/account/email] POST failed:", error);
    return Response.json(
      { error: "Không thể đổi email đăng nhập. Vui lòng thử lại." },
      { status: 500 },
    );
  }
}
