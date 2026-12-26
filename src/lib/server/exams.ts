import { access, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { countQuestions } from "@/lib/answers";
import {
  CERTIFICATE_LEVELS,
  isLevelId as isValidLevelId,
  isSchoolGrade,
  isSchoolSemester,
  resolveExamCategory,
} from "@/lib/category";
import { isExamData } from "@/lib/exams";
import {
  listExamOverrideRows,
  readExamOverrideData,
  saveExamOverride,
  type OverrideSaveOutcome,
  type OverrideSaveStatus,
} from "@/lib/server/examOverrides";
import type {
  ExamCategory,
  ExamData,
  LevelId,
  SchoolGrade,
  SchoolSemester,
} from "@/types/exam";

const SAFE_EXAM_ID = /^[a-z0-9][a-z0-9_-]*$/i;
const ALL_LEVEL_IDS: readonly LevelId[] = [
  ...CERTIFICATE_LEVELS.map((level) => level.id),
  "school",
];

export interface ExamFileEntry {
  level: LevelId;
  id: string;
  title: string;
  category: ExamCategory;
  grade?: SchoolGrade;
  semester?: SchoolSemester;
  durationMin: number;
  questionCount: number;
  hasAudio: boolean;
  status?: "draft" | "published";
}

function toSummary(level: LevelId, exam: ExamData): ExamFileEntry {
  const category = resolveExamCategory({
    category: exam.category,
    level,
  });
  const hasAudio =
    Boolean(exam.audioPath) || exam.parts.some((part) => Boolean(part.audioPath));

  return {
    level,
    id: exam.id,
    title: exam.title || exam.id,
    category,
    grade:
      category === "school" && isSchoolGrade(exam.grade)
        ? exam.grade
        : undefined,
    semester:
      category === "school" && isSchoolSemester(exam.semester)
        ? exam.semester
        : undefined,
    durationMin: exam.durationMin,
    questionCount: countQuestions(exam),
    hasAudio,
    status: exam.status ?? "published",
  };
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
  return isValidLevelId(value);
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

/** Lists every readable exam across bundled files and Supabase overrides. */
export async function listExamFiles(): Promise<ExamFileEntry[]> {
  const byKey = new Map<string, ExamFileEntry>();

  for (const level of ALL_LEVEL_IDS) {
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
        byKey.set(`${level}:${id}`, toSummary(level, parsed));
      } catch {
        // Skip unreadable files so one bad exam never breaks the list.
      }
    }
  }

  // Merge Supabase overrides (covers edits and newly created exams on read-only hosts).
  const overrides = await listExamOverrideRows();
  for (const row of overrides) {
    if (!isLevelId(row.level) || !isSafeExamId(row.examId)) continue;
    if (!isExamData(row.data)) continue;
    byKey.set(`${row.level}:${row.examId}`, toSummary(row.level, row.data));
  }

  return [...byKey.values()];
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
    await mkdir(path.join(examsRoot(), level), { recursive: true });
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

/**
 * Creates a brand-new exam in local storage (when writable) and Supabase
 * overrides. Fails with a clear message if an exam with the same level & id
 * already exists.
 */
export async function createExamFile(exam: ExamData): Promise<WriteExamResult> {
  if (!isLevelId(exam.level) || !isSafeExamId(exam.id)) {
    return { ok: false, error: "Đường dẫn hoặc mã đề không hợp lệ." };
  }

  const existsOnDisk = await examFileExists(exam.level, exam.id);
  const existsInOverride = Boolean(await readOverride(exam.level, exam.id));
  if (existsOnDisk || existsInOverride) {
    return { ok: false, error: "Mã đề này đã tồn tại." };
  }

  const diskSaved = await writeBundledExam(exam.level, exam.id, exam);
  const override = await saveExamOverride(exam.level, exam.id, exam);

  if (diskSaved || override.status === "saved") {
    return { ok: true };
  }

  console.error(
    `[studio/exams] Could not create "${exam.level}/${exam.id}": ${describeOverride(override)}`,
  );
  return {
    ok: false,
    error:
      "Không tạo được đề mới: hệ thống tệp chỉ đọc và không lưu được trên Supabase.",
    overrideStatus: override.status,
    overrideHttpStatus: override.httpStatus,
    overrideDetail: override.detail,
  };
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
    return { ok: false, error: "Đường dẫn đề không hợp lệ." };
  }

  const hasFile = await examFileExists(level, id);
  if (!hasFile && !(await readOverride(level, id))) {
    return { ok: false, error: "Không tìm thấy tệp đề." };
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
      "Không lưu được đề: hệ thống tệp của máy chủ chỉ đọc và không ghi được bản ghi đè trên Supabase. Vui lòng thử lại hoặc dùng nút Sao chép JSON.",
    overrideStatus: override.status,
    overrideHttpStatus: override.httpStatus,
    overrideDetail: override.detail,
  };
}
