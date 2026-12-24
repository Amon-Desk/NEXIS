import crypto from "node:crypto";
import { forwardToSheets } from "@/lib/server/sheets";
import { supabaseRequest } from "@/lib/server/supabase";
import { findTeacherTarget } from "@/lib/server/teachers";
import {
  asPlainObject,
  normalizeReportCode,
  normalizeText,
  normalizeTimestamp,
  parseJsonBody,
  toFiniteNumber,
} from "@/lib/server/validation";
import type { SubmitResponse } from "@/lib/types/studio";
import type { SubmitPayload } from "@/types/exam";

const TEACHER_MISMATCH_ERROR =
  "Không tìm thấy giáo viên hoặc mã báo bài đã thay đổi. Hỏi giáo viên mã nộp bài mới.";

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
 * Validates the graded result payload; null when the required `studentName`
 * or the structural `examId` is missing.
 */
function parseSubmission(raw: unknown): SubmissionFields | null {
  const result = asPlainObject(raw);
  if (!result) return null;

  // `studentName` is the only field the student must fill in. Class and
  // teacher name stay optional and fall back to empty strings.
  const studentName = normalizeText(result.studentName, 120);
  const examId = normalizeText(result.examId, 120);
  if (!studentName || !examId) return null;

  return {
    timestamp: normalizeTimestamp(result.timestamp) ?? new Date().toISOString(),
    studentName,
    className: normalizeText(result.className, 60),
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

/** Builds the exact JSON row the existing Google Sheet webhook expects. */
function buildSheetPayload(
  teacherName: string,
  fields: SubmissionFields,
): SubmitPayload {
  return {
    timestamp: fields.timestamp,
    teacherName,
    studentName: fields.studentName,
    className: fields.className,
    examId: fields.examId,
    examTitle: fields.examTitle,
    score: fields.score,
    total: fields.total,
    durationSec: fields.durationSec,
    wrongQuestions: fields.wrongQuestions,
  };
}

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request);
    if (!body) return invalid("Dữ liệu gửi lên không hợp lệ.");

    const fields = parseSubmission(body.result);
    if (!fields) return invalid("Dữ liệu bài làm không hợp lệ.");

    const teacherId =
      typeof body.teacherId === "string" ? body.teacherId.trim() : "";
    const reportCode = normalizeReportCode(body.reportCode);
    const teacher = reportCode
      ? await findTeacherTarget(teacherId, reportCode)
      : null;

    if (!teacher) {
      const mismatch: SubmitResponse = {
        ok: false,
        code: "TEACHER_MISMATCH",
        error: TEACHER_MISMATCH_ERROR,
      };
      return Response.json(mismatch, { status: 404 });
    }

    const percentage =
      fields.total > 0
        ? Math.round((fields.score / fields.total) * 10000) / 100
        : null;
    const overrideId = normalizeText(body.clientSubmissionId, 128);

    await supabaseRequest<unknown>({
      method: "POST",
      path: "exam_results?on_conflict=client_submission_id",
      prefer: "return=representation,resolution=ignore-duplicates",
      body: {
        teacher_id: teacher.id,
        client_submission_id: buildClientSubmissionId(
          teacher.id,
          fields,
          overrideId,
        ),
        exam_id: fields.examId,
        exam_title: fields.examTitle || null,
        student_name: fields.studentName,
        student_class: fields.className || null,
        score: fields.score,
        total_questions: Math.round(fields.total),
        percentage,
        duration_seconds: fields.durationSec,
        answers_json: fields.answers,
        submitted_at: fields.timestamp,
      },
    });

    const webhookUrl = teacher.sheets_webhook_url?.trim() ?? "";
    if (!webhookUrl) {
      const saved: SubmitResponse = {
        ok: true,
        savedToStudio: true,
        sheetsConfigured: false,
        sentToSheets: false,
      };
      return Response.json(saved);
    }

    // A Sheets failure must never discard a submission saved to Studio.
    const sheets = await forwardToSheets(
      webhookUrl,
      buildSheetPayload(teacher.name, fields),
    );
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
