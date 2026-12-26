import { readFile } from "node:fs/promises";
import path from "node:path";
import { cacheLife, cacheTag } from "next/cache";
import { validateExamQuestions } from "@/lib/examValidate";
import { readExamOverrideData } from "@/lib/server/examOverrides";
import { readGeneratedExamFromSupabase } from "@/lib/server/modularStore";
import type { ExamData, LevelId } from "@/types/exam";

/** Exam ids are file names, so only accept a conservative character set. */
const SAFE_EXAM_ID = /^[a-z0-9][a-z0-9_-]*$/i;

/** Cache tag for one exam file; revalidated after Teacher Studio saves. */
export function examCacheTag(level: LevelId, id: string): string {
  return `exam:${level}:${id}`;
}

function examFilePath(level: LevelId, id: string): string {
  return path.join(process.cwd(), "data", "exams", level, `${id}.json`);
}

export function isExamData(value: unknown): value is ExamData {
  if (typeof value !== "object" || value === null) return false;

  const candidate = value as Partial<ExamData>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.title === "string" &&
    typeof candidate.durationMin === "number" &&
    Array.isArray(candidate.parts)
  );
}

/** Accepts parsed exam JSON only when it is valid; logs the first problem. */
function toValidExam(
  level: LevelId,
  id: string,
  value: unknown,
  source: string,
): ExamData | null {
  if (!isExamData(value)) return null;

  const errors = validateExamQuestions(value);
  if (errors.length > 0) {
    console.error(
      `[exams] Invalid exam "${level}/${id}" (${source}): ${errors[0]}`,
    );
    return null;
  }
  return value;
}

/** Reads the bundled exam JSON file; missing or malformed files give null. */
async function readBundledExam(
  level: LevelId,
  id: string,
): Promise<ExamData | null> {
  try {
    const raw = await readFile(examFilePath(level, id), "utf8");
    return toValidExam(level, id, JSON.parse(raw), "data/exams");
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "ENOENT") {
      console.error(`[exams] Could not read exam "${level}/${id}":`, error);
    }
    return null;
  }
}

/**
 * Loads one exam. Teacher Studio saves are stored in Supabase and win over the
 * bundled file, which is read-only on serverless hosts. Cached with `use cache`
 * so the exam page can prerender a static shell under cacheComponents;
 * revalidateTag(examCacheTag(...)) expires it as soon as a save succeeds.
 */
export async function getExamById(
  level: LevelId,
  id: string,
): Promise<ExamData | null> {
  "use cache";
  cacheLife("days");
  cacheTag(examCacheTag(level, id));

  if (!SAFE_EXAM_ID.test(id)) return null;

  if (id.startsWith("gen-")) {
    const generated = toValidExam(
      level,
      id,
      await readGeneratedExamFromSupabase(level, id),
      "supabase_generated",
    );
    if (generated) return generated;
  }

  const override = toValidExam(
    level,
    id,
    await readExamOverrideData(level, id),
    "exam_overrides",
  );
  if (override) return override;

  return readBundledExam(level, id);
}
