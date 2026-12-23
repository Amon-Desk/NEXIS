import { getSession } from "@/lib/server/auth";
import { supabaseRequest } from "@/lib/server/supabase";
import { normalizeUuidList, parseJsonBody } from "@/lib/server/validation";
import type { ExamResultRow } from "@/lib/types/studio";

/** Every `exam_results` column, shared by the list and delete responses. */
const RESULT_COLUMNS =
  "id,teacher_id,client_submission_id,exam_id,exam_title,student_name,student_class,score,total_questions,percentage,duration_seconds,answers_json,submitted_at";

function unauthorized(): Response {
  return Response.json(
    { error: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." },
    { status: 401 },
  );
}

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
    const session = await getSession();
    if (!session) return unauthorized();

    const results = await supabaseRequest<ExamResultRow[]>({
      method: "GET",
      path: `exam_results?select=${RESULT_COLUMNS}&teacher_id=eq.${session.teacherId}&order=submitted_at.desc`,
    });

    return Response.json({ results: results ?? [] });
  } catch (error) {
    console.error("[studio/results] GET failed:", error);
    return serverError();
  }
}

export async function DELETE(request: Request) {
  try {
    const session = await getSession();
    if (!session) return unauthorized();

    const body = await parseJsonBody(request);
    if (!body) return badRequest("Dữ liệu gửi lên không hợp lệ.");

    const ids = normalizeUuidList(body.ids);
    if (!ids) {
      return badRequest("Danh sách kết quả cần xóa không hợp lệ.");
    }

    // Both filters are applied so a teacher can never delete another's rows.
    const deleted = await supabaseRequest<{ id: string }[]>({
      method: "DELETE",
      path: `exam_results?id=in.(${ids.join(",")})&teacher_id=eq.${session.teacherId}&select=id`,
      prefer: "return=representation",
    });

    return Response.json({ ok: true, deletedCount: deleted?.length ?? 0 });
  } catch (error) {
    console.error("[studio/results] DELETE failed:", error);
    return serverError();
  }
}
