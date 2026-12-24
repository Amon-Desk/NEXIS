import { access, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { LEVELS } from "@/lib/catalog";
import { isExamData } from "@/lib/exams";
import {
  readExamOverrideData,
  saveExamOverride,
  type OverrideSaveOutcome,
  type OverrideSaveStatus,
} from "@/lib/server/examOverrides";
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
  /** Outcome of the Supabase override upsert; set on the failure path. */
  overrideStatus?: OverrideSaveStatus;
  overrideHttpStatus?: number;
  overrideDetail?: string;
}

/** One-line label for an override outcome, reused in logs and JSON bodies. */
function describeOverride(outcome: OverrideSaveOutcome): string {
  const parts = [`status=${outcome.status}`];
  if (outcome.httpStatus !== undefined) {
    parts.push(`httpStatus=${outcome.httpStatus}`);
  }
  if (outcome.detail) parts.push(`detail=${outcome.detail}`);
  return parts.join(" ");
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

/** True when the bundled exam JSON file exists on disk. */
async function examFileExists(level: LevelId, id: string): Promise<boolean> {
  try {
    await access(examFilePath(level, id));
    return true;
  } catch {
    return false;
  }
}

/** Reads the Supabase override row for one exam, if it holds valid data. */
async function readOverride(
  level: LevelId,
  id: string,
): Promise<ExamData | null> {
  const data = await readExamOverrideData(level, id);
  return isExamData(data) ? data : null;
}

/** Reads the bundled exam JSON file from disk. */
async function readBundledExam(
  level: LevelId,
  id: string,
): Promise<ExamData | null> {
  try {
    const raw = await readFile(examFilePath(level, id), "utf8");
    const parsed: unknown = JSON.parse(raw);
    return isExamData(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Writes the bundled exam JSON file; false when the disk is read-only. */
async function writeBundledExam(
  level: LevelId,
  id: string,
  exam: ExamData,
): Promise<boolean> {
  try {
    await writeFile(
      examFilePath(level, id),
      `${JSON.stringify(exam, null, 2)}\n`,
      "utf8",
    );
    return true;
  } catch (error) {
    console.warn(
      `[studio/exams] Disk write skipped for "${level}/${id}" (read-only filesystem?):`,
      error,
    );
    return false;
  }
}

/** Reads one exam for the Teacher Studio editor; overrides win over disk. */
export async function readExamFile(
  level: string,
  id: string,
): Promise<ExamData | null> {
  if (!isLevelId(level) || !isSafeExamId(id)) return null;

  const override = await readOverride(level, id);
  if (override) return override;

  return readBundledExam(level, id);
}

/**
 * Saves an edited exam; never creates new exams. Local dev writes the JSON file
 * on disk while read-only hosts (Vercel) keep the edit in Supabase. The
 * override is written even when the disk write succeeds because readers check
 * Supabase first, so every deployment serves the same version.
 */
export async function writeExamFile(
  level: string,
  id: string,
  exam: ExamData,
): Promise<WriteExamResult> {
  if (!isLevelId(level) || !isSafeExamId(id)) {
    return { ok: false, error: "Invalid exam path." };
  }

  const hasFile = await examFileExists(level, id);
  if (!hasFile && !(await readOverride(level, id))) {
    return { ok: false, error: "Exam file not found." };
  }

  const diskSaved = hasFile ? await writeBundledExam(level, id, exam) : false;
  const override = await saveExamOverride(level, id, exam);

  if (diskSaved || override.status === "saved") {
    if (diskSaved && override.status !== "saved") {
      console.warn(
        `[studio/exams] Saved "${level}/${id}" to disk but the Supabase override was not written (${describeOverride(override)}).`,
      );
    }
    return { ok: true };
  }

  // Both targets failed: keep the HTTP status and detail so production saves
  // can be diagnosed from the response body or the function logs.
  console.error(
    `[studio/exams] Could not save "${level}/${id}": ${describeOverride(override)}`,
  );
  return {
    ok: false,
    error:
      "Could not save the exam: the server filesystem is read-only and the Supabase override could not be written. Please try again or use the Copy JSON button.",
    overrideStatus: override.status,
    overrideHttpStatus: override.httpStatus,
    overrideDetail: override.detail,
  };
}
