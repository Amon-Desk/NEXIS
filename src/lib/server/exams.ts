import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { LEVELS } from "@/lib/catalog";
import { isExamData } from "@/lib/exams";
import type { ExamData, LevelId } from "@/types/exam";

const SAFE_EXAM_ID = /^[a-z0-9][a-z0-9_-]*$/i;
const LEVEL_IDS: ReadonlySet<string> = new Set(LEVELS.map((level) => level.id));

export interface ExamFileEntry {
  level: LevelId;
  id: string;
  title: string;
}

export interface WriteExamResult {
  ok: boolean;
  error?: string;
}

export function isLevelId(value: string): value is LevelId {
  return LEVEL_IDS.has(value);
}

export function isSafeExamId(value: string): boolean {
  return SAFE_EXAM_ID.test(value);
}

function examsRoot(): string {
  return path.join(process.cwd(), "data", "exams");
}

function examFilePath(level: string, id: string): string {
  return path.join(examsRoot(), level, `${id}.json`);
}

/** Lists every readable exam file across the known levels. */
export async function listExamFiles(): Promise<ExamFileEntry[]> {
  const entries: ExamFileEntry[] = [];

  for (const level of LEVELS.map((item) => item.id)) {
    let fileNames: string[];
    try {
      const dirEntries = await readdir(path.join(examsRoot(), level), {
        withFileTypes: true,
      });
      fileNames = dirEntries
        .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
        .map((entry) => entry.name)
        .sort();
    } catch {
      continue;
    }

    for (const fileName of fileNames) {
      const id = fileName.slice(0, -".json".length);
      if (!isSafeExamId(id)) continue;
      try {
        const raw = await readFile(path.join(examsRoot(), level, fileName), "utf8");
        const parsed: unknown = JSON.parse(raw);
        if (!isExamData(parsed)) continue;
        entries.push({ level, id, title: parsed.title || id });
      } catch {
        // Skip unreadable files so one bad exam never breaks the list.
      }
    }
  }

  return entries;
}

/** Reads one exam file for the Teacher Studio editor. */
export async function readExamFile(
  level: string,
  id: string,
): Promise<ExamData | null> {
  if (!isLevelId(level) || !isSafeExamId(id)) return null;
  try {
    const raw = await readFile(examFilePath(level, id), "utf8");
    const parsed: unknown = JSON.parse(raw);
    return isExamData(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Overwrites an existing exam file; never creates new exams. */
export async function writeExamFile(
  level: string,
  id: string,
  exam: ExamData,
): Promise<WriteExamResult> {
  if (!isLevelId(level) || !isSafeExamId(id)) {
    return { ok: false, error: "Invalid exam path." };
  }

  const filePath = examFilePath(level, id);
  try {
    await readFile(filePath, "utf8");
  } catch {
    return { ok: false, error: "Exam file not found." };
  }

  try {
    await writeFile(filePath, `${JSON.stringify(exam, null, 2)}\n`, "utf8");
    return { ok: true };
  } catch (error) {
    console.error(`[studio/exams] Could not write "${level}/${id}":`, error);
    return {
      ok: false,
      error:
        "Could not write the exam file (the server may be read-only). Use the Copy JSON button instead.",
    };
  }
}
