import { hashPin, setSessionCookie, verifyPin } from "@/lib/server/auth";
import {
  clearLoginAttempts,
  getLoginLockRemainingMs,
  registerFailedLogin,
} from "@/lib/server/rateLimit";
import {
  requireAuthenticatedTeacher,
  studioUnauthorizedResponse,
} from "@/lib/server/studioAuth";
import { toTeacherProfile, updateTeacherPin } from "@/lib/server/teachers";
import { isValidPin, parseJsonBody } from "@/lib/server/validation";

function badRequest(error: string): Response {
  return Response.json({ error }, { status: 400 });
}

export async function POST(request: Request) {
  try {
    const teacher = await requireAuthenticatedTeacher();
    if (!teacher) return studioUnauthorizedResponse();

    const body = await parseJsonBody(request);
    if (!body) return badRequest("Yêu cầu không hợp lệ.");

    const { currentPin, newPin, confirmPin } = body;
    if (!isValidPin(currentPin)) {
      return badRequest("Mã PIN hiện tại phải gồm đúng 4 chữ số.");
    }
    if (!isValidPin(newPin)) {
      return badRequest("Mã PIN mới phải gồm đúng 4 chữ số.");
    }
    if (newPin !== confirmPin) {
      return badRequest("Xác nhận mã PIN mới không khớp.");
    }
    if (newPin === currentPin) {
      return badRequest("Mã PIN mới phải khác mã PIN hiện tại.");
    }

    const throttleKey = `pin-change:${teacher.id}`;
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

    const nextVersion = (teacher.session_version ?? 1) + 1;
    const updated = await updateTeacherPin(
      teacher.id,
      hashPin(newPin),
      nextVersion,
    );
    if (!updated) return studioUnauthorizedResponse();

    // Re-issue cookie for this browser so all other active sessions are revoked.
    await setSessionCookie(updated.id, updated.session_version ?? nextVersion);

    return Response.json({
      ok: true,
      teacher: toTeacherProfile(updated),
      message: "Đã đổi mã PIN thành công. Các phiên đăng nhập khác đã được đăng xuất.",
    });
  } catch (error) {
    console.error("[studio/account/pin] POST failed:", error);
    return Response.json(
      { error: "Không thể đổi mã PIN. Vui lòng thử lại." },
      { status: 500 },
    );
  }
}
