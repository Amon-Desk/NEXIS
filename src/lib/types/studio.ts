import type { ManualGradeHistoryEntry, ManualGradesMap } from "@/lib/grading";
import type { RankedQuestionReview } from "@/lib/review";
import type { SkillScope } from "@/lib/modular/types";
import type {
  CertificateLevelId,
  ExamCategory,
  SchoolGrade,
  SchoolSemester,
  SubmitPayload,
} from "@/types/exam";

/**
 * Shared types for Teacher Studio and student submission-code verification.
 * Safe to import from both server and client code.
 */

export type SheetsConnectionStatus = "connected" | "error";

/** Teacher row returned to the browser; never includes `pin_hash` or tokens. */
export interface TeacherProfile {
  id: string;
  name: string;
  email: string;
  report_code: string;
  sheets_webhook_url: string | null;
  sheets_spreadsheet_url: string | null;
  sheets_worksheet_name: string | null;
  sheets_last_tested_at: string | null;
  sheets_last_test_status: SheetsConnectionStatus | null;
  sheets_last_test_error: string | null;
  pref_default_category: ExamCategory;
  pref_default_cert_level: CertificateLevelId;
  pref_default_school_grade: SchoolGrade;
  pref_default_school_semester: SchoolSemester;
  created_at: string;
  updated_at: string;
}

/** Teacher row as stored in Supabase. Server-only: contains `pin_hash`. */
export interface TeacherRow extends TeacherProfile {
  pin_hash: string;
}

/**
 * Minimal teacher info exposed to students on submission-code lookup.
 * Never includes email, PIN hash, Google Sheets URL or account preferences.
 */
export interface PublicTeacher {
  id: string;
  name: string;
  reportCode: string;
  /** Opaque signed token binding the active exam session to `id`. */
  token: string;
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
  session_mode?: "practice" | "test";
  composition_mode?: "fixed" | "generated";
  is_ranked?: boolean;
  server_graded?: boolean;
  generated_exam_id?: string | null;
  blueprint_id?: string | null;
  blueprint_version?: number | null;
  provenance?: unknown;
  grading_status?: "finalized" | "pending_manual";
  objective_score?: number | null;
  objective_total?: number | null;
  manual_score?: number | null;
  manual_total?: number | null;
  pending_manual_count?: number;
  manual_grades_json?: ManualGradesMap | null;
  grading_history_json?: ManualGradeHistoryEntry[] | null;
  /** Minimal self-contained question-level review snapshot retained after temporary exam disposal. */
  review_snapshot_json?: unknown;
  graded_at?: string | null;
  graded_by?: string | null;
  sheets_synced_at?: string | null;
  sheets_sync_count?: number;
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

/** Response of `GET /api/studio/account/code/check`. */
export interface CodeCheckResponse {
  normalized: string;
  valid: boolean;
  available: boolean;
  isCurrent?: boolean;
  message: string;
}

/** Response of `POST /api/studio/sheets/test`. */
export interface SheetsTestResponse {
  ok: boolean;
  connected: boolean;
  message: string;
  testedAt: string;
  teacher?: TeacherProfile;
}

/** Graded result posted by the exam room; mirrors `SubmitPayload`. */
export interface ExamSubmissionResult extends SubmitPayload {
  /** Optional raw answers map stored in `exam_results.answers_json`. */
  answers?: unknown;
  /** Optional stable id so client retries never create duplicate rows. */
  clientSubmissionId?: string;
}

/** Server-verified grading summary returned after a teacher-associated Exam Simulation submission. */
export interface VerifiedRankedResult {
  generatedId: string;
  blueprintId: string;
  blueprintVersion: number;
  /** Authoritative skill scope resolved from the submitted attempt's provenance. */
  skillScope?: SkillScope;
  score: number;
  total: number;
  objectiveScore?: number;
  objectiveTotal?: number;
  pendingManualCount?: number;
  gradingStatus?: "finalized" | "pending_manual";
  percentage: number;
  durationSec: number;
  submittedAt: string;
  rankedEligible: boolean;
  /** Policy-filtered per-question review (student response + status only; no keys/explanations). */
  review?: RankedQuestionReview[];
}

/** Response of `POST /api/student/submit`. */
export interface SubmitResponse {
  ok: boolean;
  code?: "TEACHER_MISMATCH" | "RANKED_SESSION_INVALID";
  error?: string;
  savedToStudio?: boolean;
  sheetsConfigured?: boolean;
  sentToSheets?: boolean;
  sheetsError?: string;
  verifiedResult?: VerifiedRankedResult;
}
