import { loadAllAuthoritativeExams } from "@/lib/server/modularRuntime";
import { approveSourceExamForSimulacrumInSupabase } from "@/lib/server/modularStore";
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
 * Exam-level curator approval for SIMULACRUM.
 * Approves or revokes all modules & questions of one published source exam
 * in a single action — strictly rejecting draft exams.
 */
export async function POST(request: Request) {
  const teacher = await requireAuthenticatedTeacher();
  if (!teacher) return studioUnauthorizedResponse();

  if (!isQuestionBankCurator(teacher.email)) {
    return Response.json(
      {
        error:
          "Chỉ quản trị nội dung (curator) mới được duyệt đề nguồn cho SIMULACRUM.",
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

  const sourceKey = normalizeText(body.sourceKey, 160);
  if (!sourceKey || typeof body.approved !== "boolean") {
    return Response.json(
      { error: "Thiếu sourceKey hoặc trạng thái approved hợp lệ." },
      { status: 400 },
    );
  }

  const allExams = await loadAllAuthoritativeExams({ publishedOnly: false });
  const matched = allExams.find(
    (entry) => `${entry.exam.level}:${entry.exam.id}` === sourceKey,
  );
  if (!matched) {
    return Response.json(
      { error: `Không tìm thấy đề nguồn "${sourceKey}".` },
      { status: 404 },
    );
  }

  const status = matched.exam.status ?? "published";
  if (body.approved && status !== "published") {
    return Response.json(
      {
        error:
          "Không thể duyệt đề nháp (draft) cho SIMULACRUM. Vui lòng xuất bản (publish) đề thi trước.",
      },
      { status: 400 },
    );
  }

  const outcome = await approveSourceExamForSimulacrumInSupabase({
    sourceKey,
    approved: body.approved,
    actor: teacher.email ?? teacher.id,
  });

  if (outcome.status !== "saved") {
    return Response.json(
      { error: outcome.detail ?? "Không thể cập nhật trạng thái duyệt đề nguồn." },
      { status: 500 },
    );
  }

  return Response.json({
    ok: true,
    sourceKey,
    approved: body.approved,
  });
}
