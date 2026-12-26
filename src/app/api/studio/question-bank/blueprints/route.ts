import { resolveBlueprintById } from "@/lib/server/modularRuntime";
import { updateBlueprintEnabledInSupabase } from "@/lib/server/modularStore";
import {
  requireAuthenticatedTeacher,
  studioUnauthorizedResponse,
} from "@/lib/server/studioAuth";
import { isSupabaseConfigured } from "@/lib/server/supabase";
import { asPlainObject, normalizeText, parseJsonBody } from "@/lib/server/validation";

function isQuestionBankCurator(email: string | null | undefined): boolean {
  if (!email) return false;
  const raw = process.env.STUDIO_CURATOR_EMAILS?.trim();
  if (!raw) return false;
  const allowed = raw
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(email.trim().toLowerCase());
}

/**
 * Curator-only administrative toggle for `exam_blueprints.enabled_for_generation`.
 * Distinct from technical readiness (which is computed from blueprint validity
 * and verified published pool capacity).
 */
export async function PATCH(request: Request) {
  const teacher = await requireAuthenticatedTeacher();
  if (!teacher) return studioUnauthorizedResponse();

  if (!isQuestionBankCurator(teacher.email)) {
    return Response.json(
      {
        error:
          "Chỉ quản trị nội dung (curator) mới được bật/tắt trạng thái mở thi của khung đề.",
      },
      { status: 403 },
    );
  }

  if (!isSupabaseConfigured()) {
    return Response.json(
      { error: "Supabase chưa được cấu hình." },
      { status: 503 },
    );
  }

  const parsed = await parseJsonBody(request);
  const body = asPlainObject(parsed);
  if (!body) {
    return Response.json({ error: "Dữ liệu không hợp lệ." }, { status: 400 });
  }

  const blueprintId = normalizeText(body.blueprintId, 120);
  if (!blueprintId || typeof body.enabled !== "boolean") {
    return Response.json(
      { error: "Thiếu blueprintId hoặc trạng thái enabled hợp lệ." },
      { status: 400 },
    );
  }

  const blueprint = await resolveBlueprintById(blueprintId);
  if (!blueprint) {
    return Response.json(
      { error: `Không tìm thấy blueprint "${blueprintId}".` },
      { status: 404 },
    );
  }

  const outcome = await updateBlueprintEnabledInSupabase({
    blueprint,
    enabled: body.enabled,
    actor: teacher.email ?? teacher.id,
  });

  if (outcome.status !== "saved") {
    return Response.json(
      { error: outcome.detail ?? "Không thể cập nhật trạng thái blueprint." },
      { status: 500 },
    );
  }

  return Response.json({
    ok: true,
    blueprintId: blueprint.blueprintId,
    version: blueprint.version,
    enabledForGeneration: body.enabled,
  });
}
