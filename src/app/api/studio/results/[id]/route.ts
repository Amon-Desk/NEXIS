import { isResultReviewSnapshot } from "@/lib/reviewSnapshot";
import { loadAllAuthoritativeExams } from "@/lib/server/modularRuntime";
import { readGeneratedExamRecordFromSupabase } from "@/lib/server/modularStore";
import {
  requireAuthenticatedTeacher,
  studioUnauthorizedResponse,
} from "@/lib/server/studioAuth";
import { supabaseRequest } from "@/lib/server/supabase";
import { isUuid } from "@/lib/server/validation";
import type { ExamResultRow } from "@/lib/types/studio";
import type { ExamData } from "@/types/exam";

const RESULT_COLUMNS =
  "id,teacher_id,client_submission_id,exam_id,exam_title,student_name,student_class,score,total_questions,percentage,duration_seconds,answers_json,review_snapshot_json,submitted_at,session_mode,composition_mode,is_ranked,server_graded,generated_exam_id,blueprint_id,blueprint_version,provenance,grading_status,objective_score,objective_total,manual_score,manual_total,pending_manual_count,manual_grades_json,grading_history_json,graded_at,graded_by,sheets_synced_at,sheets_sync_count";

async function resolveExamForResult(row: ExamResultRow): Promise<ExamData | null> {
  const generatedId =
    row.generated_exam_id ||
    (row.exam_id.startsWith("gen-") ? row.exam_id : null);
  if (generatedId) {
    const record = await readGeneratedExamRecordFromSupabase(generatedId);
    if (record) return record.resolved_exam;
  }

  const all = await loadAllAuthoritativeExams();
  const exact = all.find(
    (entry) =>
      entry.exam.id === row.exam_id ||
      `${entry.exam.level}/${entry.exam.id}` === row.exam_id ||
      `${entry.exam.level}:${entry.exam.id}` === row.exam_id,
  );
  return exact?.exam ?? null;
}

/**
 * Returns one student submission row and its resolved authoritative ExamData
 * (supporting both fixed exams and persisted generated Exam Simulation instances).
 * Strictly scoped to the authenticated teacher's own submissions.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const teacher = await requireAuthenticatedTeacher();
  if (!teacher) return studioUnauthorizedResponse();

  const { id } = await context.params;
  if (!isUuid(id)) {
    return Response.json({ error: "Mã bài nộp không hợp lệ." }, { status: 400 });
  }

  try {
    const rows = await supabaseRequest<ExamResultRow[]>({
      method: "GET",
      path: `exam_results?select=${RESULT_COLUMNS}&id=eq.${encodeURIComponent(id)}&teacher_id=eq.${encodeURIComponent(teacher.id)}&limit=1`,
    });
    const row = rows?.[0];
    if (!row) {
      return Response.json(
        { error: "Không tìm thấy bài nộp hoặc bạn không có quyền truy cập." },
        { status: 404 },
      );
    }

    const reviewSnapshot = isResultReviewSnapshot(row.review_snapshot_json)
      ? row.review_snapshot_json
      : null;
    const exam = reviewSnapshot ? null : await resolveExamForResult(row);
    return Response.json({ row, exam, reviewSnapshot });
  } catch (error) {
    console.error("[studio/results/[id]] GET failed:", error);
    return Response.json(
      { error: "Không tải được chi tiết bài nộp." },
      { status: 500 },
    );
  }
}
