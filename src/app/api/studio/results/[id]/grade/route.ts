import {
  getSubjectiveScoringConfig,
  gradeExam,
  isSubjectiveQuestion,
  type ManualGradeHistoryEntry,
  type ManualGradesMap,
  type SubjectiveScoringConfig,
} from "@/lib/grading";
import {
  isResultReviewSnapshot,
  recalculateGradesFromSnapshot,
} from "@/lib/reviewSnapshot";
import { loadAllAuthoritativeExams } from "@/lib/server/modularRuntime";
import { readGeneratedExamRecordFromSupabase } from "@/lib/server/modularStore";
import { forwardToSheets } from "@/lib/server/sheets";
import {
  requireAuthenticatedTeacher,
  studioUnauthorizedResponse,
} from "@/lib/server/studioAuth";
import { supabaseRequest } from "@/lib/server/supabase";
import {
  asPlainObject,
  isUuid,
  normalizeText,
  parseJsonBody,
} from "@/lib/server/validation";
import type { ExamResultRow } from "@/lib/types/studio";
import type { ExamData, SubmitPayload, UserAnswersMap } from "@/types/exam";

const RESULT_COLUMNS =
  "id,teacher_id,client_submission_id,exam_id,exam_title,student_name,student_class,score,total_questions,percentage,duration_seconds,answers_json,review_snapshot_json,submitted_at,session_mode,composition_mode,is_ranked,server_graded,generated_exam_id,blueprint_id,blueprint_version,grading_status,objective_score,objective_total,manual_score,manual_total,pending_manual_count,manual_grades_json,grading_history_json,graded_at,graded_by,sheets_synced_at,sheets_sync_count";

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
 * Records a teacher's manual grade for a subjective question on a student
 * submission, preserves original student answers and grading history,
 * finalizes the submission when all required manual tasks are graded, and
 * synchronizes the finalized result with Google Sheets without duplicates.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const teacher = await requireAuthenticatedTeacher();
  if (!teacher) return studioUnauthorizedResponse();

  const { id } = await context.params;
  if (!isUuid(id)) {
    return Response.json({ error: "Mã bài nộp không hợp lệ." }, { status: 400 });
  }

  const parsed = await parseJsonBody(request);
  const body = asPlainObject(parsed);
  if (!body) {
    return Response.json(
      { error: "Dữ liệu chấm bài không hợp lệ." },
      { status: 400 },
    );
  }

  const questionId = normalizeText(body.questionId, 160);
  const rawScore =
    typeof body.score === "number"
      ? body.score
      : typeof body.score === "string" && body.score.trim() !== ""
        ? Number(body.score)
        : Number.NaN;
  const feedback = normalizeText(body.feedback, 2000);

  if (!questionId || !Number.isFinite(rawScore)) {
    return Response.json(
      { error: "Thiếu mã câu hỏi hoặc điểm chấm không hợp lệ." },
      { status: 400 },
    );
  }

  try {
    // Strictly authorize against row.teacher_id === teacher.id
    const rows = await supabaseRequest<ExamResultRow[]>({
      method: "GET",
      path: `exam_results?select=${RESULT_COLUMNS}&id=eq.${encodeURIComponent(id)}&teacher_id=eq.${encodeURIComponent(teacher.id)}&limit=1`,
    });
    const row = rows?.[0];
    if (!row) {
      return Response.json(
        { error: "Không tìm thấy bài nộp hoặc bạn không có quyền chấm bài này." },
        { status: 404 },
      );
    }

    const reviewSnapshot = isResultReviewSnapshot(row.review_snapshot_json)
      ? row.review_snapshot_json
      : null;

    let config: SubjectiveScoringConfig;
    let questionNumber: number;
    let exam: ExamData | null = null;

    if (reviewSnapshot) {
      const snapItem = reviewSnapshot.items.find((item) => item.id === questionId);
      if (!snapItem || !snapItem.isSubjective) {
        return Response.json(
          { error: "Câu hỏi này không thuộc loại cần chấm thủ công." },
          { status: 400 },
        );
      }
      questionNumber = snapItem.number;
      config = snapItem.scoringConfig ?? {
        scoringFormat: reviewSnapshot.isIelts ? "ielts_band" : "points",
        min: 0,
        max: reviewSnapshot.isIelts ? 9 : 10,
        step: 0.5,
        label: reviewSnapshot.isIelts ? "Band (0–9)" : "Điểm (0–10)",
      };
    } else {
      exam = await resolveExamForResult(row);
      if (!exam) {
        return Response.json(
          { error: "Không thể tải đề thi gốc để xác thực điểm chấm." },
          { status: 404 },
        );
      }

      let targetQuestion = null;
      let targetPart = null;
      for (const part of exam.parts) {
        const found = part.questions.find((q) => q.id === questionId);
        if (found) {
          targetQuestion = found;
          targetPart = part;
          break;
        }
      }

      if (!targetQuestion || !targetPart || !isSubjectiveQuestion(targetQuestion, targetPart)) {
        return Response.json(
          { error: "Câu hỏi này không thuộc loại cần chấm thủ công." },
          { status: 400 },
        );
      }
      questionNumber = targetQuestion.number;
      config = getSubjectiveScoringConfig(exam, targetQuestion);
    }

    const roundedScore = Math.round(rawScore * 2) / 2;
    if (
      roundedScore < config.min ||
      roundedScore > config.max ||
      Math.abs(rawScore - roundedScore) > 0.001
    ) {
      return Response.json(
        {
          error: `Điểm không hợp lệ. Giá trị hợp lệ cho câu này là từ ${config.min} đến ${config.max} (bước ${config.step}).`,
        },
        { status: 400 },
      );
    }

    const now = new Date().toISOString();
    const existingGrades: ManualGradesMap =
      typeof row.manual_grades_json === "object" &&
      row.manual_grades_json !== null &&
      !Array.isArray(row.manual_grades_json)
        ? { ...row.manual_grades_json }
        : {};

    existingGrades[questionId] = {
      score: roundedScore,
      maxScore: config.max,
      scoringFormat: config.scoringFormat,
      ...(feedback ? { feedback } : {}),
      gradedAt: now,
      gradedBy: teacher.id,
    };

    const existingHistory: ManualGradeHistoryEntry[] = Array.isArray(
      row.grading_history_json,
    )
      ? [...row.grading_history_json]
      : [];
    existingHistory.push({
      questionId,
      questionNumber,
      score: roundedScore,
      maxScore: config.max,
      scoringFormat: config.scoringFormat,
      ...(feedback ? { feedback } : {}),
      gradedAt: now,
      gradedBy: teacher.id,
    });

    const recalculated = reviewSnapshot
      ? recalculateGradesFromSnapshot(reviewSnapshot, existingGrades)
      : gradeExam(
          exam!,
          (asPlainObject(row.answers_json) ?? {}) as UserAnswersMap,
          existingGrades,
        );
    const finalized = !recalculated.hasPendingManual;
    const percentage =
      recalculated.total > 0
        ? Math.round((recalculated.score / recalculated.total) * 10000) / 100
        : null;

    const patchBody: Record<string, unknown> = {
      score: recalculated.score,
      total_questions: Math.round(recalculated.total),
      percentage,
      grading_status: finalized ? "finalized" : "pending_manual",
      objective_score: recalculated.objectiveScore,
      objective_total: recalculated.objectiveTotal,
      manual_score: recalculated.manualScore,
      manual_total: recalculated.manualTotal,
      pending_manual_count: recalculated.pendingManualCount,
      manual_grades_json: existingGrades,
      grading_history_json: existingHistory,
      graded_at: now,
      graded_by: teacher.id,
    };

    const updatedRows = await supabaseRequest<ExamResultRow[]>({
      method: "PATCH",
      path: `exam_results?id=eq.${encodeURIComponent(id)}&teacher_id=eq.${encodeURIComponent(teacher.id)}&select=${RESULT_COLUMNS}`,
      prefer: "return=representation",
      body: patchBody,
    });

    let updatedRow = updatedRows?.[0] ?? { ...row, ...patchBody };

    // Synchronize finalized result with Google Sheets using stable clientSubmissionId
    // and upsert action so repeated grading saves or retries never create duplicates.
    const webhookUrl = teacher.sheets_webhook_url?.trim() ?? "";
    const sheetsConfigured = Boolean(webhookUrl);
    let sentToSheets = false;
    let sheetsError: string | undefined;

    if (finalized && webhookUrl) {
      const sheetPayload: SubmitPayload = {
        timestamp: row.submitted_at,
        teacherName: teacher.name,
        studentName: row.student_name,
        className: row.student_class ?? "",
        examId: row.exam_id,
        examTitle: row.exam_title ?? exam?.title ?? row.exam_id,
        score: recalculated.score,
        total: Math.round(recalculated.total),
        durationSec: row.duration_seconds ?? 0,
        wrongQuestions: recalculated.wrongQuestions,
        clientSubmissionId: row.client_submission_id ?? row.id,
        gradingStatus: "finalized",
        manualScore: recalculated.manualScore,
        manualTotal: recalculated.manualTotal,
        action: "upsert_result",
        ...(teacher.sheets_worksheet_name
          ? { sheetName: teacher.sheets_worksheet_name }
          : {}),
      };

      const sheets = await forwardToSheets(webhookUrl, sheetPayload);
      sentToSheets = sheets.sent;
      sheetsError = sheets.error;

      if (sheets.sent) {
        const syncedAt = new Date().toISOString();
        const nextCount = (Number(row.sheets_sync_count) || 0) + 1;
        const syncedRows = await supabaseRequest<ExamResultRow[]>({
          method: "PATCH",
          path: `exam_results?id=eq.${encodeURIComponent(id)}&teacher_id=eq.${encodeURIComponent(teacher.id)}&select=${RESULT_COLUMNS}`,
          prefer: "return=representation",
          body: {
            sheets_synced_at: syncedAt,
            sheets_sync_count: nextCount,
          },
        });
        if (syncedRows?.[0]) {
          updatedRow = syncedRows[0];
        }
      }
    }

    return Response.json({
      ok: true,
      finalized,
      row: updatedRow,
      sheetsConfigured,
      sentToSheets,
      ...(sheetsError ? { sheetsError } : {}),
    });
  } catch (error) {
    console.error("[studio/results/[id]/grade] POST failed:", error);
    return Response.json(
      { error: "Không thể lưu điểm chấm. Vui lòng thử lại." },
      { status: 500 },
    );
  }
}
