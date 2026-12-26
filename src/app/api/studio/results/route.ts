import {
  requireAuthenticatedTeacher,
  studioUnauthorizedResponse,
} from "@/lib/server/studioAuth";
import { supabaseRequest } from "@/lib/server/supabase";
import { normalizeUuidList, parseJsonBody } from "@/lib/server/validation";
import type { ExamResultRow } from "@/lib/types/studio";

/** Every `exam_results` column, shared by the list and delete responses. */
const RESULT_COLUMNS =
  "id,teacher_id,client_submission_id,exam_id,exam_title,student_name,student_class,score,total_questions,percentage,duration_seconds,answers_json,submitted_at,session_mode,composition_mode,is_ranked,server_graded,generated_exam_id,blueprint_id,blueprint_version,grading_status,objective_score,objective_total,manual_score,manual_total,pending_manual_count,manual_grades_json,grading_history_json,graded_at,graded_by,sheets_synced_at,sheets_sync_count";

function badRequest(error: string): Response {
  return Response.json({ error }, { status: 400 });
}

function serverError(): Response {
  return Response.json(
    { error: "Máy chủ gặp sự cố. Vui lòng thử lại." },
    { status: 500 },
  );
}

export async function GET() {
  try {
    const teacher = await requireAuthenticatedTeacher();
    if (!teacher) return studioUnauthorizedResponse();

    const results = await supabaseRequest<ExamResultRow[]>({
      method: "GET",
      path: `exam_results?select=${RESULT_COLUMNS}&teacher_id=eq.${teacher.id}&order=submitted_at.desc`,
    });

    return Response.json({ results: results ?? [] });
  } catch (error) {
    console.error("[studio/results] GET failed:", error);
    return serverError();
  }
}

export async function DELETE(request: Request) {
  try {
    const teacher = await requireAuthenticatedTeacher();
    if (!teacher) return studioUnauthorizedResponse();

    const body = await parseJsonBody(request);
    if (!body) return badRequest("Yêu cầu không hợp lệ.");

    const ids = normalizeUuidList(body.ids);
    if (!ids) {
      return badRequest("Danh sách kết quả cần xoá không hợp lệ.");
    }

    // Both filters are applied so a teacher can never delete another's rows.
    const deleted = await supabaseRequest<{ id: string }[]>({
      method: "DELETE",
      path: `exam_results?id=in.(${ids.join(",")})&teacher_id=eq.${teacher.id}&select=id`,
      prefer: "return=representation",
    });

    return Response.json({ ok: true, deletedCount: deleted?.length ?? 0 });
  } catch (error) {
    console.error("[studio/results] DELETE failed:", error);
    return serverError();
  }
}
