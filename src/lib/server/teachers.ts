import { supabaseRequest } from "@/lib/server/supabase";
import {
  generateReportCode,
  isUuid,
  nameKey,
} from "@/lib/server/validation";
import type {
  PublicTeacher,
  TeacherProfile,
  TeacherRow,
} from "@/lib/types/studio";

/** Columns safe to return to the browser; never includes `pin_hash`. */
export const PROFILE_COLUMNS =
  "id,name,email,report_code,sheets_webhook_url,created_at,updated_at";

/** Columns needed to verify a login, including the PIN hash. */
export const ROW_COLUMNS = `${PROFILE_COLUMNS},pin_hash`;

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
}

export interface NewTeacherInput {
  name: string;
  email: string;
  pinHash: string;
  reportCode: string;
}

/** Strips `pin_hash` so a row can be sent to the browser safely. */
export function toTeacherProfile(row: TeacherRow | TeacherProfile): TeacherProfile {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    report_code: row.report_code,
    sheets_webhook_url: row.sheets_webhook_url,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/** Finds a teacher by report code, then matches the name case-insensitively. */
export async function findPublicTeacher(
  teacherName: string,
  reportCode: string,
): Promise<PublicTeacher | null> {
  const rows = await supabaseRequest<PublicTeacherRow[]>({
    method: "GET",
    path: `teachers?select=id,name,report_code&report_code=eq.${encodeURIComponent(reportCode)}&limit=1`,
  });

  const row = rows?.[0];
  if (!row || nameKey(row.name) !== nameKey(teacherName)) return null;

  return { id: row.id, name: row.name, reportCode: row.report_code };
}

/** Verifies a student's teacher id + report code and returns the target row. */
export async function findTeacherTarget(
  teacherId: string,
  reportCode: string,
): Promise<TeacherTarget | null> {
  if (!isUuid(teacherId)) return null;

  const rows = await supabaseRequest<TeacherTarget[]>({
    method: "GET",
    path: `teachers?select=id,name,report_code,sheets_webhook_url&id=eq.${teacherId}&report_code=eq.${encodeURIComponent(reportCode)}&limit=1`,
  });

  return rows?.[0] ?? null;
}

/** Loads a teacher profile by id without the PIN hash. */
export async function findTeacherProfileById(
  teacherId: string,
): Promise<TeacherProfile | null> {
  if (!isUuid(teacherId)) return null;

  const rows = await supabaseRequest<TeacherProfile[]>({
    method: "GET",
    path: `teachers?select=${PROFILE_COLUMNS}&id=eq.${teacherId}&limit=1`,
  });

  return rows?.[0] ?? null;
}

/** Loads a teacher row by email for login, including `pin_hash`. */
export async function findTeacherByEmail(
  email: string,
): Promise<TeacherRow | null> {
  const rows = await supabaseRequest<TeacherRow[]>({
    method: "GET",
    path: `teachers?select=${ROW_COLUMNS}&email=eq.${encodeURIComponent(email)}&limit=1`,
  });

  return rows?.[0] ?? null;
}

/** True when the email is already registered. */
export async function isEmailTaken(email: string): Promise<boolean> {
  const rows = await supabaseRequest<{ id: string }[]>({
    method: "GET",
    path: `teachers?select=id&email=eq.${encodeURIComponent(email)}&limit=1`,
  });

  return Boolean(rows?.[0]);
}

/** True when another teacher already uses this report code. */
export async function isReportCodeTaken(
  reportCode: string,
  excludeTeacherId?: string,
): Promise<boolean> {
  const exclude =
    excludeTeacherId && isUuid(excludeTeacherId)
      ? `&id=neq.${excludeTeacherId}`
      : "";

  const rows = await supabaseRequest<{ id: string }[]>({
    method: "GET",
    path: `teachers?select=id&report_code=eq.${encodeURIComponent(reportCode)}${exclude}&limit=1`,
  });

  return Boolean(rows?.[0]);
}

/** Generates a report code that no teacher uses, or null after 10 tries. */
export async function generateUniqueReportCode(
  attempts = 10,
): Promise<string | null> {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const code = generateReportCode();
    if (!(await isReportCodeTaken(code))) return code;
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

  return rows?.[0] ?? null;
}

/** Updates only the authenticated teacher's row and returns its profile. */
export async function updateTeacherProfile(
  teacherId: string,
  patch: Record<string, string | null>,
): Promise<TeacherProfile | null> {
  const rows = await supabaseRequest<TeacherProfile[]>({
    method: "PATCH",
    path: `teachers?id=eq.${teacherId}&select=${PROFILE_COLUMNS}`,
    prefer: "return=representation",
    body: patch,
  });

  return rows?.[0] ?? null;
}

/** Deletes the teacher row; `exam_results` rows cascade in the database. */
export async function deleteTeacher(teacherId: string): Promise<void> {
  await supabaseRequest<void>({
    method: "DELETE",
    path: `teachers?id=eq.${teacherId}`,
  });
}
