import type { SubmitPayload } from "@/types/exam";

/**
 * Shared types for Teacher Studio and student teacher-code verification.
 * Safe to import from both server and client code.
 */

/** Teacher row returned to the browser; never includes `pin_hash`. */
export interface TeacherProfile {
  id: string;
  name: string;
  email: string;
  report_code: string;
  sheets_webhook_url: string | null;
  created_at: string;
  updated_at: string;
}

/** Teacher row as stored in Supabase. Server-only: contains `pin_hash`. */
export interface TeacherRow extends TeacherProfile {
  pin_hash: string;
}

/** Teacher columns exposed to students on verification. */
export interface PublicTeacher {
  id: string;
  name: string;
  reportCode: string;
}

/** Row shape of `public.exam_results`. */
export interface ExamResultRow {
  id: string;
  teacher_id: string;
  client_submission_id: string | null;
  exam_id: string;
  exam_title: string | null;
  student_name: string;
  student_class: string | null;
  score: number;
  total_questions: number;
  percentage: number | null;
  duration_seconds: number | null;
  answers_json: unknown;
  submitted_at: string;
}

/** Response of the studio auth and profile endpoints. */
export interface TeacherResponse {
  teacher: TeacherProfile;
}

/** Response of `POST /api/student/verify`. */
export interface VerifyResponse {
  valid: boolean;
  teacher?: PublicTeacher;
  error?: string;
}

/** Graded result posted by the exam room; mirrors `SubmitPayload`. */
export interface ExamSubmissionResult extends SubmitPayload {
  /** Optional raw answers map stored in `exam_results.answers_json`. */
  answers?: unknown;
  /** Optional stable id so client retries never create duplicate rows. */
  clientSubmissionId?: string;
}

/** Response of `POST /api/student/submit`. */
export interface SubmitResponse {
  ok: boolean;
  code?: "TEACHER_MISMATCH";
  error?: string;
  savedToStudio?: boolean;
  sheetsConfigured?: boolean;
  sentToSheets?: boolean;
  sheetsError?: string;
}
