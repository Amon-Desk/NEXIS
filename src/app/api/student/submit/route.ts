import crypto from "node:crypto";
import { gradeExam } from "@/lib/grading";
import { resolveSkillScopeFromProvenance } from "@/lib/modular/skillScopes";
import { buildRankedAnswerReview } from "@/lib/review";
import {
  buildRankedReviewFromSnapshot,
  buildResultReviewSnapshot,
  isResultReviewSnapshot,
} from "@/lib/reviewSnapshot";
import {
  verifyRankedSessionToken,
  verifySubmissionToken,
} from "@/lib/server/auth";
import { loadAllAuthoritativeExams } from "@/lib/server/modularRuntime";
import {
  disposeGeneratedExamFromSupabase,
  readGeneratedExamRecordFromSupabase,
} from "@/lib/server/modularStore";
import { buildRankedStudentKey } from "@/lib/server/rankedIdentity";
import { forwardToSheets } from "@/lib/server/sheets";
import { supabaseRequest } from "@/lib/server/supabase";
import {
  findTeacherTargetById,
  findTeacherTargetByIdAndCode,
  type TeacherTarget,
} from "@/lib/server/teachers";
import {
  asPlainObject,
  normalizeLegacyReportCode,
  normalizeReportCode,
  normalizeText,
  normalizeTimestamp,
  parseJsonBody,
  toFiniteNumber,
} from "@/lib/server/validation";
import type {
  SubmitResponse,
  VerifiedRankedResult,
} from "@/lib/types/studio";
import type { SubmitPayload, UserAnswersMap } from "@/types/exam";

const TEACHER_MISMATCH_ERROR =
  "Không tìm thấy giáo viên hoặc tài khoản giáo viên không còn hoạt động. Hỏi giáo viên mã nộp bài mới.";
const RANKED_SESSION_ERROR =
  "Phiên thi mô phỏng không hợp lệ hoặc đã hết hạn. Vui lòng bắt đầu phiên thi mới từ trang chủ.";

/** Validated `result` object posted by the exam room. */
interface SubmissionFields {
  timestamp: string;
  studentName: string;
  className: string;
  examId: string;
  examTitle: string;
  score: number;
  total: number;
  durationSec: number;
  wrongQuestions: string;
  answers: Record<string, unknown> | null;
  providedId: string;
}

function invalid(error: string): Response {
  const payload: SubmitResponse = { ok: false, error };
  return Response.json(payload, { status: 400 });
}

/**
 * Validates the graded result payload for Test Mode; null when required
 * `studentName`, `className`, or structural `examId` is missing or whitespace-only.
 */
function parseSubmission(raw: unknown): SubmissionFields | null {
  const result = asPlainObject(raw);
  if (!result) return null;

  const studentName = normalizeText(result.studentName, 120);
  const className = normalizeText(result.className, 60);
  const examId = normalizeText(result.examId, 120);
  if (!studentName || !className || !examId) return null;

  return {
    timestamp: normalizeTimestamp(result.timestamp) ?? new Date().toISOString(),
    studentName,
    className,
    examId,
    examTitle: normalizeText(result.examTitle, 200),
    score: Math.max(0, toFiniteNumber(result.score, 0)),
    total: Math.max(0, toFiniteNumber(result.total, 0)),
    durationSec: Math.max(0, Math.round(toFiniteNumber(result.durationSec, 0))),
    wrongQuestions: normalizeText(result.wrongQuestions, 500),
    answers: asPlainObject(result.answers),
    providedId: normalizeText(result.clientSubmissionId, 128),
  };
}

/**
 * Uses the client id when provided, otherwise derives a deterministic one from
 * the payload so a retry of the same submission never inserts a second row.
 */
function buildClientSubmissionId(
  teacherId: string,
  fields: SubmissionFields,
  overrideId: string,
): string {
  if (overrideId) return overrideId;
  if (fields.providedId) return fields.providedId;

  const fingerprint = crypto
    .createHash("sha256")
    .update(
      [
        teacherId,
        fields.examId,
        fields.studentName,
        fields.className,
        fields.timestamp,
        fields.score,
        fields.total,
        fields.durationSec,
      ].join("|"),
    )
    .digest("hex")
    .slice(0, 40);

  return `auto-${fingerprint}`;
}

/** Builds the JSON row the teacher's Google Sheet webhook expects. */
function buildSheetPayload(
  teacher: TeacherTarget,
  fields: SubmissionFields,
  clientSubmissionId?: string,
): SubmitPayload {
  return {
    timestamp: fields.timestamp,
    teacherName: teacher.name,
    studentName: fields.studentName,
    className: fields.className,
    examId: fields.examId,
    examTitle: fields.examTitle,
    score: fields.score,
    total: fields.total,
    durationSec: fields.durationSec,
    wrongQuestions: fields.wrongQuestions,
    ...(clientSubmissionId ? { clientSubmissionId } : {}),
    gradingStatus: "finalized",
    action: "upsert_result",
    ...(teacher.sheets_worksheet_name
      ? { sheetName: teacher.sheets_worksheet_name }
      : {}),
  };
}

/**
 * Resolves the authoritative active teacher target:
 * 1. Primary: verified signed `submissionToken` -> immutable `teacherId`
 *    (remains valid even if the teacher renamed themselves or rotated their code mid-exam).
 * 2. Fallback: in-progress legacy drafts without a token -> `teacherId` + current
 *    5-char code or archived legacy/retired code in `teacher_code_history`.
 * Never resolves deleted accounts and never reroutes to another teacher.
 */
async function resolveSubmissionTeacher(
  body: Record<string, unknown>,
): Promise<TeacherTarget | null> {
  const tokenRaw =
    typeof body.submissionToken === "string" ? body.submissionToken.trim() : "";
  if (tokenRaw) {
    const tokenPayload = verifySubmissionToken(tokenRaw);
    if (!tokenPayload) return null;
    return findTeacherTargetById(tokenPayload.teacherId);
  }

  const teacherId =
    typeof body.teacherId === "string" ? body.teacherId.trim() : "";
  const code =
    normalizeReportCode(body.reportCode) ??
    normalizeLegacyReportCode(body.reportCode);
  if (!teacherId || !code) return null;

  return findTeacherTargetByIdAndCode(teacherId, code);
}

interface ExistingRankedRow {
  id: string;
  score: number;
  total_questions: number;
  percentage: number | null;
  duration_seconds: number | null;
  submitted_at: string;
  blueprint_id: string | null;
  blueprint_version: number | null;
  provenance?: unknown;
  answers_json: unknown;
  review_snapshot_json?: unknown;
  grading_status?: "finalized" | "pending_manual" | null;
  objective_score?: number | null;
  objective_total?: number | null;
  pending_manual_count?: number | null;
}

async function handleRankedSubmission(
  body: Record<string, unknown>,
  rankedTokenRaw: string,
): Promise<Response> {
  const token = verifyRankedSessionToken(rankedTokenRaw);
  if (
    !token ||
    token.sessionMode !== "test" ||
    token.compositionMode !== "generated"
  ) {
    const resp: SubmitResponse = {
      ok: false,
      code: "RANKED_SESSION_INVALID",
      error: RANKED_SESSION_ERROR,
    };
    return Response.json(resp, { status: 403 });
  }

  const teacher = await findTeacherTargetById(token.teacherId);
  if (!teacher) {
    const mismatch: SubmitResponse = {
      ok: false,
      code: "TEACHER_MISMATCH",
      error: TEACHER_MISMATCH_ERROR,
    };
    return Response.json(mismatch, { status: 404 });
  }

  // Idempotency & immutability: check `exam_results` BEFORE reading temporary
  // `generated_exam_instances`, because completed attempts are disposed immediately.
  const clientSubmissionId = `ranked-${token.generatedId}`;
  const existingRows = await supabaseRequest<ExistingRankedRow[]>({
    method: "GET",
    path: `exam_results?select=id,score,total_questions,percentage,duration_seconds,submitted_at,blueprint_id,blueprint_version,provenance,answers_json,review_snapshot_json,grading_status,objective_score,objective_total,pending_manual_count&client_submission_id=eq.${encodeURIComponent(clientSubmissionId)}&limit=1`,
  });
  const existing = existingRows?.[0];
  if (existing) {
    const total = Number(existing.total_questions) || 0;
    const score = Number(existing.score) || 0;
    const percentage =
      existing.percentage !== null && existing.percentage !== undefined
        ? Number(existing.percentage)
        : total > 0
          ? Math.round((score / total) * 10000) / 100
          : 0;
    const existingPendingCount = Number(existing.pending_manual_count) || 0;
    const existingStatus =
      existing.grading_status === "pending_manual" || existingPendingCount > 0
        ? "pending_manual"
        : "finalized";

    let review;
    if (isResultReviewSnapshot(existing.review_snapshot_json)) {
      review = buildRankedReviewFromSnapshot(existing.review_snapshot_json);
    } else {
      const legacyRecord = await readGeneratedExamRecordFromSupabase(token.generatedId);
      if (legacyRecord) {
        const storedAnswers = (asPlainObject(existing.answers_json) ??
          {}) as UserAnswersMap;
        review = buildRankedAnswerReview(legacyRecord.resolved_exam, storedAnswers);
      }
    }

    const existingSkillScope =
      token.skillScope ?? resolveSkillScopeFromProvenance(existing.provenance);

    const verifiedResult: VerifiedRankedResult = {
      generatedId: token.generatedId,
      blueprintId: existing.blueprint_id ?? token.blueprintId,
      blueprintVersion: existing.blueprint_version ?? token.blueprintVersion,
      skillScope: existingSkillScope,
      score,
      total,
      objectiveScore:
        existing.objective_score !== null && existing.objective_score !== undefined
          ? Number(existing.objective_score)
          : score,
      objectiveTotal:
        existing.objective_total !== null && existing.objective_total !== undefined
          ? Number(existing.objective_total)
          : total,
      pendingManualCount: existingPendingCount,
      gradingStatus: existingStatus,
      percentage,
      durationSec: Number(existing.duration_seconds) || 0,
      submittedAt: existing.submitted_at,
      rankedEligible:
        existingStatus === "finalized" && existingSkillScope === "full",
      ...(review ? { review } : {}),
    };
    const webhookUrl = teacher.sheets_webhook_url?.trim() ?? "";
    const resp: SubmitResponse = {
      ok: true,
      savedToStudio: true,
      sheetsConfigured: Boolean(webhookUrl),
      sentToSheets: Boolean(webhookUrl) && existingStatus === "finalized",
      verifiedResult,
    };
    return Response.json(resp);
  }

  const record = await readGeneratedExamRecordFromSupabase(token.generatedId);
  if (!record) {
    const resp: SubmitResponse = {
      ok: false,
      code: "RANKED_SESSION_INVALID",
      error: RANKED_SESSION_ERROR,
    };
    return Response.json(resp, { status: 404 });
  }

  if (record.teacher_id && record.teacher_id !== token.teacherId) {
    const resp: SubmitResponse = {
      ok: false,
      code: "RANKED_SESSION_INVALID",
      error: RANKED_SESSION_ERROR,
    };
    return Response.json(resp, { status: 403 });
  }

  const expiresAtMs = record.expires_at ? Date.parse(record.expires_at) : Number.NaN;
  if (
    (record.attempt_status && record.attempt_status !== "active") ||
    (Number.isFinite(expiresAtMs) && Date.now() > expiresAtMs)
  ) {
    await disposeGeneratedExamFromSupabase(record.generated_id);
    const resp: SubmitResponse = {
      ok: false,
      code: "RANKED_SESSION_INVALID",
      error: RANKED_SESSION_ERROR,
    };
    return Response.json(resp, { status: 410 });
  }

  // Server-side grading against the temporary authoritative ExamData.
  // Never trust client-provided score, total, percentage, or duration.
  const rawResult = asPlainObject(body.result);
  const rawAnswers = asPlainObject(rawResult?.answers) ?? {};
  const answers = rawAnswers as UserAnswersMap;
  const grade = gradeExam(record.resolved_exam, answers);
  const reviewSnapshot = buildResultReviewSnapshot(record.resolved_exam, answers);

  const submittedAtMs = Date.now();
  const submittedAt = new Date(submittedAtMs).toISOString();
  const startedAtMs = Date.parse(record.started_at ?? token.startedAt);
  const maxDurationSec = Math.max(1, record.resolved_exam.durationMin * 60);
  const elapsedSec = Number.isFinite(startedAtMs)
    ? Math.min(
        maxDurationSec,
        Math.max(0, Math.round((submittedAtMs - startedAtMs) / 1000)),
      )
    : maxDurationSec;

  const percentage =
    grade.total > 0
      ? Math.round((grade.score / grade.total) * 10000) / 100
      : 0;

  const rankedStudentKey = buildRankedStudentKey({
    teacherId: teacher.id,
    studentName: token.studentName,
    studentClass: token.studentClass,
  });

  const gradingStatus = grade.hasPendingManual ? "pending_manual" : "finalized";
  const inserted = await supabaseRequest<ExistingRankedRow[]>({
    method: "POST",
    path: "exam_results?on_conflict=client_submission_id",
    prefer: "return=representation,resolution=ignore-duplicates",
    body: {
      teacher_id: teacher.id,
      client_submission_id: clientSubmissionId,
      exam_id: record.generated_id,
      exam_title: record.resolved_exam.title || null,
      student_name: token.studentName,
      student_class: token.studentClass,
      score: grade.score,
      total_questions: Math.round(grade.total),
      percentage,
      duration_seconds: elapsedSec,
      answers_json: answers,
      review_snapshot_json: reviewSnapshot,
      submitted_at: submittedAt,
      session_mode: "test",
      composition_mode: "generated",
      is_ranked: true,
      server_graded: true,
      generated_exam_id: record.generated_id,
      blueprint_id: record.blueprint_id,
      blueprint_version: record.blueprint_version,
      provenance: record.provenance ?? null,
      ranked_student_key: rankedStudentKey,
      grading_status: gradingStatus,
      objective_score: grade.objectiveScore,
      objective_total: grade.objectiveTotal,
      pending_manual_count: grade.pendingManualCount,
      manual_grades_json: {},
      grading_history_json: [],
    },
  });

  const persistedRow = inserted?.[0] ?? null;

  // Disposable lifecycle: once `exam_results` (with minimal `review_snapshot_json`)
  // is persisted, immediately dispose of the temporary `generated_exam_instances` row.
  // (`exam_results.generated_exam_id` uses ON DELETE SET NULL; `exam_id` keeps the attempt ID.)
  await disposeGeneratedExamFromSupabase(record.generated_id);

  const authoritativeSkillScope =
    token.skillScope ?? resolveSkillScopeFromProvenance(record.provenance);

  const verifiedResult: VerifiedRankedResult = {
    generatedId: record.generated_id,
    blueprintId: record.blueprint_id,
    blueprintVersion: record.blueprint_version,
    skillScope: authoritativeSkillScope,
    score: grade.score,
    total: Math.round(grade.total),
    objectiveScore: grade.objectiveScore,
    objectiveTotal: grade.objectiveTotal,
    pendingManualCount: grade.pendingManualCount,
    gradingStatus,
    percentage,
    durationSec: elapsedSec,
    submittedAt,
    rankedEligible:
      gradingStatus === "finalized" && authoritativeSkillScope === "full",
    review: buildRankedAnswerReview(record.resolved_exam, answers),
  };

  const sheetFields: SubmissionFields = {
    timestamp: submittedAt,
    studentName: token.studentName,
    className: token.studentClass,
    examId: record.generated_id,
    examTitle: record.resolved_exam.title,
    score: grade.score,
    total: Math.round(grade.total),
    durationSec: elapsedSec,
    wrongQuestions: grade.wrongQuestions,
    answers,
    providedId: clientSubmissionId,
  };

  const webhookUrl = teacher.sheets_webhook_url?.trim() ?? "";
  // Defer Sheets sync while subjective tasks are pending manual grading so
  // Sheets receives only the finalized result without duplicate rows.
  if (!webhookUrl || gradingStatus === "pending_manual") {
    const saved: SubmitResponse = {
      ok: true,
      savedToStudio: true,
      sheetsConfigured: Boolean(webhookUrl),
      sentToSheets: false,
      verifiedResult,
    };
    return Response.json(saved);
  }

  const sheets = await forwardToSheets(
    webhookUrl,
    buildSheetPayload(teacher, sheetFields, clientSubmissionId),
  );
  if (sheets.sent && persistedRow?.id) {
    await supabaseRequest({
      method: "PATCH",
      path: `exam_results?id=eq.${encodeURIComponent(persistedRow.id)}`,
      prefer: "return=minimal",
      body: {
        sheets_synced_at: new Date().toISOString(),
        sheets_sync_count: 1,
      },
    }).catch(() => {});
  }
  const response: SubmitResponse = {
    ok: true,
    savedToStudio: true,
    sheetsConfigured: true,
    sentToSheets: sheets.sent,
    ...(sheets.error ? { sheetsError: sheets.error } : {}),
    verifiedResult,
  };
  return Response.json(response);
}

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request);
    if (!body) return invalid("Dữ liệu gửi lên không hợp lệ.");

    // Dedicated Ranked Test path: server-side grading against persisted instance.
    const rankedTokenRaw =
      typeof body.rankedSessionToken === "string"
        ? body.rankedSessionToken.trim()
        : "";
    if (rankedTokenRaw) {
      return await handleRankedSubmission(body, rankedTokenRaw);
    }

    const fields = parseSubmission(body.result);
    if (!fields) return invalid("Dữ liệu bài làm không hợp lệ.");

    const teacher = await resolveSubmissionTeacher(body);
    if (!teacher) {
      const mismatch: SubmitResponse = {
        ok: false,
        code: "TEACHER_MISMATCH",
        error: TEACHER_MISMATCH_ERROR,
      };
      return Response.json(mismatch, { status: 404 });
    }

    // Check authoritative fixed exam for subjective tasks when available so
    // pending manual grading states are recorded accurately on fixed submissions too.
    let fixedGradingStatus: "finalized" | "pending_manual" = "finalized";
    let fixedObjectiveScore = fields.score;
    let fixedObjectiveTotal = Math.round(fields.total);
    let fixedPendingCount = 0;
    let fixedWrongQuestions = fields.wrongQuestions;

    if (fields.answers) {
      try {
        const allExams = await loadAllAuthoritativeExams();
        const matched = allExams.find(
          (entry) =>
            entry.exam.id === fields.examId ||
            `${entry.exam.level}/${entry.exam.id}` === fields.examId,
        );
        if (matched) {
          const computed = gradeExam(
            matched.exam,
            fields.answers as UserAnswersMap,
          );
          fixedObjectiveScore = computed.objectiveScore;
          fixedObjectiveTotal = Math.round(computed.objectiveTotal);
          fixedPendingCount = computed.pendingManualCount;
          fixedGradingStatus = computed.hasPendingManual
            ? "pending_manual"
            : "finalized";
          fixedWrongQuestions = computed.wrongQuestions;
        }
      } catch {
        // Non-fatal: fall back to posted objective counts.
      }
    }

    const effectiveScore = fixedObjectiveScore;
    const effectiveTotal = fixedObjectiveTotal;
    const percentage =
      effectiveTotal > 0
        ? Math.round((effectiveScore / effectiveTotal) * 10000) / 100
        : null;
    const overrideId = normalizeText(body.clientSubmissionId, 128);
    const clientSubmissionId = buildClientSubmissionId(
      teacher.id,
      fields,
      overrideId,
    );

    const insertedFixed = await supabaseRequest<Array<{ id: string }>>({
      method: "POST",
      path: "exam_results?on_conflict=client_submission_id",
      prefer: "return=representation,resolution=ignore-duplicates",
      body: {
        teacher_id: teacher.id,
        client_submission_id: clientSubmissionId,
        exam_id: fields.examId,
        exam_title: fields.examTitle || null,
        student_name: fields.studentName,
        student_class: fields.className || null,
        score: effectiveScore,
        total_questions: effectiveTotal,
        percentage,
        duration_seconds: fields.durationSec,
        answers_json: fields.answers,
        submitted_at: fields.timestamp,
        grading_status: fixedGradingStatus,
        objective_score: fixedObjectiveScore,
        objective_total: fixedObjectiveTotal,
        pending_manual_count: fixedPendingCount,
        manual_grades_json: {},
        grading_history_json: [],
      },
    });

    const webhookUrl = teacher.sheets_webhook_url?.trim() ?? "";
    if (!webhookUrl || fixedGradingStatus === "pending_manual") {
      const saved: SubmitResponse = {
        ok: true,
        savedToStudio: true,
        sheetsConfigured: Boolean(webhookUrl),
        sentToSheets: false,
      };
      return Response.json(saved);
    }

    // A Sheets failure must never discard a submission saved to Studio.
    const sheets = await forwardToSheets(
      webhookUrl,
      buildSheetPayload(
        teacher,
        {
          ...fields,
          score: effectiveScore,
          total: effectiveTotal,
          wrongQuestions: fixedWrongQuestions,
        },
        clientSubmissionId,
      ),
    );
    if (sheets.sent && insertedFixed?.[0]?.id) {
      await supabaseRequest({
        method: "PATCH",
        path: `exam_results?id=eq.${encodeURIComponent(insertedFixed[0].id)}`,
        prefer: "return=minimal",
        body: {
          sheets_synced_at: new Date().toISOString(),
          sheets_sync_count: 1,
        },
      }).catch(() => {});
    }
    const response: SubmitResponse = {
      ok: true,
      savedToStudio: true,
      sheetsConfigured: true,
      sentToSheets: sheets.sent,
      ...(sheets.error ? { sheetsError: sheets.error } : {}),
    };
    return Response.json(response);
  } catch (error) {
    console.error("[student/submit] Failed:", error);
    const failure: SubmitResponse = {
      ok: false,
      error: "Không thể lưu bài làm. Vui lòng thử lại.",
    };
    return Response.json(failure, { status: 500 });
  }
}
