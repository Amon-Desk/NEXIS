import { verifyPin } from "@/lib/server/auth";
import {
  clearLoginAttempts,
  getLoginLockRemainingMs,
  registerFailedLogin,
} from "@/lib/server/rateLimit";
import {
  requireAuthenticatedTeacher,
  studioUnauthorizedResponse,
} from "@/lib/server/studioAuth";
import { isEmailTaken } from "@/lib/server/teachers";
import {
  isValidPin,
  normalizeEmail,
  parseJsonBody,
} from "@/lib/server/validation";

function badRequest(error: string): Response {
  return Response.json({ error }, { status: 400 });
}

/**
 * Secure email-change endpoint.
 * Requires current PIN reauthentication, validates format & uniqueness, and
 * refuses to silently mutate login email when outbound email-verification
 * infrastructure is not configured.
 */
export async function POST(request: Request) {
  try {
    const teacher = await requireAuthenticatedTeacher();
    if (!teacher) return studioUnauthorizedResponse();

    const body = await parseJsonBody(request);
    if (!body) return badRequest("Yêu cầu không hợp lệ.");

    const newEmail = normalizeEmail(body.newEmail);
    const currentPin = body.currentPin;

    if (!newEmail) {
      return badRequest("Địa chỉ email mới không hợp lệ.");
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

    // NEXIS does not yet have an outbound transactional email service configured
    // (e.g. SMTP / Resend / Postmark) to verify ownership of the new address.
    // Never silently update login email without verifying the new inbox.
    return Response.json(
      {
        code: "EMAIL_VERIFICATION_UNAVAILABLE",
        error:
          "Hệ thống chưa cấu hình dịch vụ gửi email xác minh (SMTP/Transactional Email). Để đảm bảo an toàn tài khoản, NEXIS không cho phép đổi email đăng nhập khi chưa thể xác minh hộp thư mới. Vui lòng liên hệ quản trị viên.",
      },
      { status: 501 },
    );
  } catch (error) {
    console.error("[studio/account/email] POST failed:", error);
    return Response.json(
      { error: "Không thể xử lý yêu cầu đổi email. Vui lòng thử lại." },
      { status: 500 },
    );
  }
}
