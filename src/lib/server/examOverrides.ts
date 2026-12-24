import { isSupabaseConfigured, supabaseRequest } from "@/lib/server/supabase";
import type { ExamData } from "@/types/exam";

/**
 * Supabase-backed overrides for exam JSON files. The bundled `data/exams`
 * files are read-only on serverless hosts, so Teacher Studio saves are stored
 * in the `exam_overrides` table. Server-only.
 */

const TABLE = "exam_overrides";

interface ExamOverrideRow {
  data: unknown;
}

export type OverrideSaveOutcome =
  | { status: "saved" }
  | { status: "unconfigured" }
  | { status: "failed"; error: string };

/** Primary key format of `exam_overrides`: `${level}:${examId}`. */
function overrideId(level: string, id: string): string {
  return `${level}:${id}`;
}

/**
 * Reads the override row for one exam. Never throws: a missing row, missing
 * Supabase config or a failed request all return null so callers can fall back
 * to the bundled exam file.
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
    console.error(
      `[exam-overrides] Could not read override "${overrideId(level, id)}":`,
      error,
    );
    return null;
  }
}

/** Creates or replaces the override row for one exam. */
export async function saveExamOverride(
  level: string,
  id: string,
  exam: ExamData,
): Promise<OverrideSaveOutcome> {
  if (!isSupabaseConfigured()) {
    return { status: "unconfigured" };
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
    return {
      status: "failed",
      error: error instanceof Error ? error.message : "Unknown Supabase error.",
    };
  }
}
