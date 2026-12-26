import { cleanupExpiredGeneratedAttemptsFromSupabase } from "@/lib/server/modularStore";
import {
  requireAuthenticatedTeacher,
  studioUnauthorizedResponse,
} from "@/lib/server/studioAuth";

function isCuratorEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const raw = process.env.STUDIO_CURATOR_EMAILS?.trim();
  if (!raw) return false;
  const allowed = raw
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(email.trim().toLowerCase());
}

function hasValidCronSecret(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const authHeader = request.headers.get("authorization")?.trim() ?? "";
  return authHeader === `Bearer ${secret}`;
}

/**
 * Vercel Cron entrypoint (`GET /api/studio/simulacrum/cleanup`).
 * Strictly requires `Authorization: Bearer <CRON_SECRET>`.
 */
export async function GET(request: Request) {
  if (!hasValidCronSecret(request)) {
    return Response.json(
      { ok: false, error: "Unauthorized cron cleanup request." },
      { status: 401 },
    );
  }

  const outcome = await cleanupExpiredGeneratedAttemptsFromSupabase();
  if (!outcome.ok) {
    return Response.json(
      { ok: false, error: outcome.detail ?? "Không thể dọn dẹp phiên thi tạm." },
      { status: 500 },
    );
  }

  return Response.json({
    ok: true,
    deleted: outcome.deleted ?? 0,
  });
}

/**
 * Manual/webhook cleanup entrypoint (`POST /api/studio/simulacrum/cleanup`).
 * Authorized either via `Authorization: Bearer <CRON_SECRET>` or an
 * authenticated curator session (`STUDIO_CURATOR_EMAILS`).
 * Never touches source exams, question bank tables, `exam_results`, or R2 media.
 */
export async function POST(request: Request) {
  const cronAuthorized = hasValidCronSecret(request);
  if (!cronAuthorized) {
    const teacher = await requireAuthenticatedTeacher();
    if (!teacher) return studioUnauthorizedResponse();
    if (!isCuratorEmail(teacher.email)) {
      return Response.json(
        { error: "Chỉ quản trị viên (curator) mới được chạy dọn dẹp phiên thi tạm." },
        { status: 403 },
      );
    }
  }

  const outcome = await cleanupExpiredGeneratedAttemptsFromSupabase();
  if (!outcome.ok) {
    return Response.json(
      { ok: false, error: outcome.detail ?? "Không thể dọn dẹp phiên thi tạm." },
      { status: 500 },
    );
  }

  return Response.json({
    ok: true,
    deleted: outcome.deleted ?? 0,
  });
}
