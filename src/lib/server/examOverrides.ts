import {
  isSupabaseConfigured,
  SupabaseError,
  supabaseRequest,
} from "@/lib/server/supabase";
import type { ExamData } from "@/types/exam";

/**
 * Supabase-backed overrides for exam JSON files. The bundled `data/exams`
 * files are read-only on serverless hosts, so Teacher Studio saves are stored
 * in the `exam_overrides` table. Server-only: `supabaseRequest` sends
 * `sb_secret_...` keys on the `apikey` header, which is what they require.
 */

const TABLE = "exam_overrides";
/** Detail text is logged and returned to the client, so keep it short. */
const MAX_DETAIL = 200;
const SECRET_PATTERN =
  /sb_(?:secret|publishable)_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g;

interface ExamOverrideRow {
  id?: string;
  level?: string;
  exam_id?: string;
  data: unknown;
}

export type OverrideSaveStatus = "saved" | "unconfigured" | "failed";

/** Outcome of one override upsert; `httpStatus`/`detail` explain failures. */
export interface OverrideSaveOutcome {
  status: OverrideSaveStatus;
  httpStatus?: number;
  detail?: string;
}

/** Primary key format of `exam_overrides`: `${level}:${examId}`. */
function overrideId(level: string, id: string): string {
  return `${level}:${id}`;
}

/** Message text of a Supabase/fetch failure, including the Postgres code. */
function errorText(error: unknown): string {
  if (error instanceof SupabaseError) {
    return `${error.message}${error.code ? ` (code ${error.code})` : ""}`;
  }
  if (error instanceof Error) return error.message;
  return typeof error === "string" ? error : "";
}

/** Turns any failure into one short line with credentials redacted. */
function describeFailure(error: unknown): {
  httpStatus?: number;
  detail: string;
} {
  return {
    httpStatus: error instanceof SupabaseError ? error.status : undefined,
    detail: (errorText(error) || "Unknown Supabase error.")
      .replace(SECRET_PATTERN, "[redacted]")
      .replace(/\s+/g, " ")
      .slice(0, MAX_DETAIL),
  };
}

/**
 * Reads the override row for one exam. Never throws: a missing row, missing
 * Supabase config or a failed request all return null so callers can fall back
 * to the bundled exam file. Failures are still logged with their HTTP status.
 */
export async function readExamOverrideData(
  level: string,
  id: string,
): Promise<unknown | null> {
  if (!isSupabaseConfigured()) return null;

  try {
    const rows = await supabaseRequest<ExamOverrideRow[]>({
      method: "GET",
      path: `${TABLE}?select=data&id=eq.${encodeURIComponent(overrideId(level, id))}&limit=1`,
    });
    return rows[0]?.data ?? null;
  } catch (error) {
    const { httpStatus, detail } = describeFailure(error);
    console.error(
      `[exam-overrides] Read "${overrideId(level, id)}" failed${
        httpStatus ? ` with HTTP ${httpStatus}` : ""
      }: ${detail}`,
    );
    return null;
  }
}

/**
 * Lists all exam override rows stored in Supabase. Never throws: returns an
 * empty list when Supabase is unconfigured or unreachable so callers fall back
 * to bundled files.
 */
export async function listExamOverrideRows(
  level?: string,
): Promise<{ level: string; examId: string; data: unknown }[]> {
  if (!isSupabaseConfigured()) return [];

  try {
    const filter = level ? `&level=eq.${encodeURIComponent(level)}` : "";
    const rows = await supabaseRequest<ExamOverrideRow[]>({
      method: "GET",
      path: `${TABLE}?select=level,exam_id,data${filter}&order=updated_at.desc`,
    });
    return (rows ?? [])
      .filter(
        (row): row is { level: string; exam_id: string; data: unknown } =>
          typeof row.level === "string" && typeof row.exam_id === "string",
      )
      .map((row) => ({
        level: row.level,
        examId: row.exam_id,
        data: row.data,
      }));
  } catch (error) {
    const { httpStatus, detail } = describeFailure(error);
    console.error(
      `[exam-overrides] List failed${
        httpStatus ? ` with HTTP ${httpStatus}` : ""
      }: ${detail}`,
    );
    return [];
  }
}

/**
 * Creates or replaces the override row for one exam. Non-2xx PostgREST
 * responses are never swallowed: they come back as `status: "failed"` with the
 * HTTP status and Postgres code so the save route can report them.
 */
export async function saveExamOverride(
  level: string,
  id: string,
  exam: ExamData,
): Promise<OverrideSaveOutcome> {
  if (!isSupabaseConfigured()) {
    return {
      status: "unconfigured",
      detail: "NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing.",
    };
  }

  try {
    await supabaseRequest<unknown>({
      method: "POST",
      path: `${TABLE}?on_conflict=id`,
      body: {
        id: overrideId(level, id),
        level,
        exam_id: id,
        data: exam,
        updated_at: new Date().toISOString(),
      },
      prefer: "resolution=merge-duplicates,return=minimal",
    });
    return { status: "saved" };
  } catch (error) {
    const { httpStatus, detail } = describeFailure(error);
    console.error(
      `[exam-overrides] Upsert "${overrideId(level, id)}" failed${
        httpStatus ? ` with HTTP ${httpStatus}` : ""
      }: ${detail}`,
    );
    return { status: "failed", httpStatus, detail };
  }
}
