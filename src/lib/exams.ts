import { readFile } from "node:fs/promises";
import path from "node:path";
import { cacheLife } from "next/cache";
import type { ExamData, LevelId } from "@/types/exam";

/** Exam ids are file names, so only accept a conservative character set. */
const SAFE_EXAM_ID = /^[a-z0-9][a-z0-9_-]*$/i;

function examFilePath(level: LevelId, id: string): string {
  return path.join(process.cwd(), "data", "exams", level, `${id}.json`);
}

function isExamData(value: unknown): value is ExamData {
  if (typeof value !== "object" || value === null) return false;

  const candidate = value as Partial<ExamData>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.title === "string" &&
    typeof candidate.durationMin === "number" &&
    Array.isArray(candidate.parts)
  );
}

/**
 * Loads one exam file. Cached with `use cache` so the exam page can prerender
 * a static shell under cacheComponents. Missing or malformed files return null.
 */
export async function getExamById(
  level: LevelId,
  id: string,
): Promise<ExamData | null> {
  "use cache";
  cacheLife("days");

  if (!SAFE_EXAM_ID.test(id)) return null;

  try {
    const raw = await readFile(examFilePath(level, id), "utf8");
    const parsed: unknown = JSON.parse(raw);
    return isExamData(parsed) ? parsed : null;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "ENOENT") {
      console.error(`[exams] Could not read exam "${level}/${id}":`, error);
    }
    return null;
  }
}
