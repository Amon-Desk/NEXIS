import { createSubmissionToken } from "@/lib/server/tokens";
import { supabaseRequest } from "@/lib/server/supabase";
import { generateReportCode, isUuid } from "@/lib/server/validation";
import type {
  PublicTeacher,
  TeacherProfile,
  TeacherRow,
} from "@/lib/types/studio";

/** Columns safe to return to the browser; never includes `pin_hash` or tokens. */
export const PROFILE_COLUMNS = [
  "id",
  "name",
  "email",
  "report_code",
  "sheets_webhook_url",
  "sheets_spreadsheet_url",
  "sheets_worksheet_name",
  "sheets_last_tested_at",
  "sheets_last_test_status",
  "sheets_last_test_error",
  "pref_default_category",
  "pref_default_cert_level",
  "pref_default_school_grade",
  "pref_default_school_semester",
  "created_at",
  "updated_at",
].join(",");

/** Server-only columns including credential hash, session version and soft-delete state. */
export const AUTH_COLUMNS = `${PROFILE_COLUMNS},pin_hash,session_version,deleted_at`;

export interface TeacherAuthRow extends TeacherRow {
  session_version: number;
  deleted_at: string | null;
}

interface PublicTeacherRow {
  id: string;
  name: string;
  report_code: string;
}

export interface TeacherTarget {
  id: string;
  name: string;
  report_code: string;
  sheets_webhook_url: string | null;
  sheets_worksheet_name: string | null;
}

export interface NewTeacherInput {
  name: string;
  email: string;
  pinHash: string;
  reportCode: string;
}

/** Strips `pin_hash`, `session_version`, and `deleted_at` before sending to the browser. */
export function toTeacherProfile(
  row: TeacherAuthRow | TeacherRow | TeacherProfile,
): TeacherProfile {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    report_code: row.report_code,
    sheets_webhook_url: row.sheets_webhook_url ?? null,
    sheets_spreadsheet_url: row.sheets_spreadsheet_url ?? null,
    sheets_worksheet_name: row.sheets_worksheet_name ?? null,
    sheets_last_tested_at: row.sheets_last_tested_at ?? null,
    sheets_last_test_status: row.sheets_last_test_status ?? null,
    sheets_last_test_error: row.sheets_last_test_error ?? null,
    pref_default_category: row.pref_default_category ?? "certificate",
    pref_default_cert_level: row.pref_default_cert_level ?? "movers",
    pref_default_school_grade: row.pref_default_school_grade ?? 1,
    pref_default_school_semester: row.pref_default_school_semester ?? 1,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/**
 * Finds an active teacher by 5-character submission code and returns only
 * public display information plus an opaque signed submission token.
 */
export async function findPublicTeacherByCode(
  reportCode: string,
): Promise<PublicTeacher | null> {
  const rows = await supabaseRequest<PublicTeacherRow[]>({
    method: "GET",
    path: `teachers?select=id,name,report_code&report_code=eq.${encodeURIComponent(reportCode)}&deleted_at=is.null&limit=1`,
  });

  const row = rows?.[0];
  if (!row) return null;

  return {
    id: row.id,
    name: row.name,
    reportCode: row.report_code,
    token: createSubmissionToken(row.id, row.report_code),
  };
}

/** Resolves an active teacher target by immutable teacher ID. */
export async function findTeacherTargetById(
  teacherId: string,
): Promise<TeacherTarget | null> {
  if (!isUuid(teacherId)) return null;

  const rows = await supabaseRequest<TeacherTarget[]>({
    method: "GET",
    path: `teachers?select=id,name,report_code,sheets_webhook_url,sheets_worksheet_name&id=eq.${teacherId}&deleted_at=is.null&limit=1`,
  });

  return rows?.[0] ?? null;
}

/**
 * Fallback target resolution for in-progress drafts without a signed submission
 * token: verifies the teacher is active and owns either the current code or an
 * archived legacy/retired code in `teacher_code_history`.
 */
export async function findTeacherTargetByIdAndCode(
  teacherId: string,
  code: string,
): Promise<TeacherTarget | null> {
  if (!isUuid(teacherId)) return null;

  const teacher = await findTeacherTargetById(teacherId);
  if (!teacher) return null;

  if (teacher.report_code === code) {
    return teacher;
  }

  const historyRows = await supabaseRequest<{ code: string }[]>({
    method: "GET",
    path: `teacher_code_history?select=code&teacher_id=eq.${teacherId}&code=eq.${encodeURIComponent(code)}&code_type=in.(legacy_3char,retired)&limit=1`,
  });

  return historyRows?.[0] ? teacher : null;
}

/** Loads an active teacher profile by id without credentials. */
export async function findTeacherProfileById(
  teacherId: string,
): Promise<TeacherProfile | null> {
  if (!isUuid(teacherId)) return null;

  const rows = await supabaseRequest<TeacherProfile[]>({
    method: "GET",
    path: `teachers?select=${PROFILE_COLUMNS}&id=eq.${teacherId}&deleted_at=is.null&limit=1`,
  });

  return rows?.[0] ? toTeacherProfile(rows[0]) : null;
}

/**
 * Loads an active teacher row for an authenticated session and verifies that
 * the session version has not been revoked by a PIN change or account deletion.
 */
export async function findActiveTeacherForSession(
  teacherId: string,
  sessionVersion?: number,
): Promise<TeacherAuthRow | null> {
  if (!isUuid(teacherId)) return null;

  const rows = await supabaseRequest<TeacherAuthRow[]>({
    method: "GET",
    path: `teachers?select=${AUTH_COLUMNS}&id=eq.${teacherId}&deleted_at=is.null&limit=1`,
  });

  const row = rows?.[0];
  if (!row || row.deleted_at !== null) return null;

  const expectedVersion =
    typeof row.session_version === "number" ? row.session_version : 1;
  const tokenVersion = sessionVersion ?? 1;
  if (tokenVersion !== expectedVersion) return null;

  return row;
}

/** Loads an active teacher row by email for login, including `pin_hash`. */
export async function findTeacherByEmail(
  email: string,
): Promise<TeacherAuthRow | null> {
  const rows = await supabaseRequest<TeacherAuthRow[]>({
    method: "GET",
    path: `teachers?select=${AUTH_COLUMNS}&email=eq.${encodeURIComponent(email)}&deleted_at=is.null&limit=1`,
  });

  return rows?.[0] ?? null;
}

/** True when the email is already registered by any account. */
export async function isEmailTaken(
  email: string,
  excludeTeacherId?: string,
): Promise<boolean> {
  const exclude =
    excludeTeacherId && isUuid(excludeTeacherId)
      ? `&id=neq.${excludeTeacherId}`
      : "";

  const rows = await supabaseRequest<{ id: string }[]>({
    method: "GET",
    path: `teachers?select=id&email=eq.${encodeURIComponent(email)}${exclude}&limit=1`,
  });

  return Boolean(rows?.[0]);
}

/**
 * True when a submission code is already used by another teacher (active or
 * deleted) OR has been previously assigned/retired in `teacher_code_history`.
 */
export async function isReportCodeReserved(
  reportCode: string,
  excludeTeacherId?: string,
): Promise<boolean> {
  const exclude =
    excludeTeacherId && isUuid(excludeTeacherId)
      ? `&id=neq.${excludeTeacherId}`
      : "";

  const [teacherRows, historyRows] = await Promise.all([
    supabaseRequest<{ id: string }[]>({
      method: "GET",
      path: `teachers?select=id&report_code=eq.${encodeURIComponent(reportCode)}${exclude}&limit=1`,
    }),
    supabaseRequest<{ code: string; teacher_id: string }[]>({
      method: "GET",
      path: `teacher_code_history?select=code,teacher_id&code=eq.${encodeURIComponent(reportCode)}&limit=1`,
    }),
  ]);

  if (teacherRows?.[0]) return true;

  // Previously assigned codes cannot be reassigned to another teacher.
  const history = historyRows?.[0];
  if (history) {
    return true;
  }

  return false;
}

/** Records a teacher's previous submission code so it is never reassigned. */
export async function retireReportCode(
  teacherId: string,
  oldCode: string,
): Promise<void> {
  if (!isUuid(teacherId) || !oldCode) return;

  await supabaseRequest<unknown>({
    method: "POST",
    path: "teacher_code_history?on_conflict=code",
    prefer: "resolution=ignore-duplicates",
    body: {
      code: oldCode,
      teacher_id: teacherId,
      code_type: "retired",
    },
  });
}

/** Generates a 5-char submission code not used in `teachers` or `teacher_code_history`. */
export async function generateUniqueReportCode(
  attempts = 20,
): Promise<string | null> {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const code = generateReportCode();
    if (!(await isReportCodeReserved(code))) return code;
  }
  return null;
}

/** Inserts a teacher and returns the profile columns only. */
export async function insertTeacher(
  input: NewTeacherInput,
): Promise<TeacherProfile | null> {
  const rows = await supabaseRequest<TeacherProfile[]>({
    method: "POST",
    path: `teachers?select=${PROFILE_COLUMNS}`,
    prefer: "return=representation",
    body: {
      name: input.name,
      email: input.email,
      pin_hash: input.pinHash,
      report_code: input.reportCode,
    },
  });

  return rows?.[0] ? toTeacherProfile(rows[0]) : null;
}

/** Updates only the authenticated active teacher's row and returns its profile. */
export async function updateTeacherProfile(
  teacherId: string,
  patch: Record<string, string | number | null>,
): Promise<TeacherProfile | null> {
  const rows = await supabaseRequest<TeacherProfile[]>({
    method: "PATCH",
    path: `teachers?id=eq.${teacherId}&deleted_at=is.null&select=${PROFILE_COLUMNS}`,
    prefer: "return=representation",
    body: patch,
  });

  return rows?.[0] ? toTeacherProfile(rows[0]) : null;
}

/** Updates PIN hash and increments session_version to revoke older sessions. */
export async function updateTeacherPin(
  teacherId: string,
  pinHash: string,
  nextSessionVersion: number,
): Promise<TeacherAuthRow | null> {
  const rows = await supabaseRequest<TeacherAuthRow[]>({
    method: "PATCH",
    path: `teachers?id=eq.${teacherId}&deleted_at=is.null&select=${AUTH_COLUMNS}`,
    prefer: "return=representation",
    body: {
      pin_hash: pinHash,
      session_version: nextSessionVersion,
    },
  });

  return rows?.[0] ?? null;
}

/** Updates login email and increments session_version to revoke older sessions. */
export async function updateTeacherEmail(
  teacherId: string,
  email: string,
  nextSessionVersion: number,
): Promise<TeacherAuthRow | null> {
  const rows = await supabaseRequest<TeacherAuthRow[]>({
    method: "PATCH",
    path: `teachers?id=eq.${teacherId}&deleted_at=is.null&select=${AUTH_COLUMNS}`,
    prefer: "return=representation",
    body: {
      email,
      session_version: nextSessionVersion,
    },
  });

  return rows?.[0] ?? null;
}

/**
 * Atomically soft-deletes a teacher account via `public.delete_teacher_account`:
 * scrubs PII, disconnects Google Sheets, permanently retires the submission code,
 * increments `session_version` to revoke all sessions, and preserves historical
 * `exam_results` without broken foreign keys.
 */
export async function deleteTeacherAccountAtomic(
  teacherId: string,
): Promise<boolean> {
  if (!isUuid(teacherId)) return false;

  const result = await supabaseRequest<boolean>({
    method: "POST",
    path: "rpc/delete_teacher_account",
    body: { p_teacher_id: teacherId },
  });

  return result === true;
}
