import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { cacheLife, cacheTag } from "next/cache";
import { countQuestions } from "@/lib/answers";
import {
  CERTIFICATE_LEVELS,
  isSchoolGrade,
  isSchoolSemester,
  resolveExamCategory,
  type CertificateLevelOption,
} from "@/lib/category";
import { isExamData } from "@/lib/exams";
import { listExamOverrideRows } from "@/lib/server/examOverrides";
import type {
  CatalogItem,
  CertificateLevelId,
  ExamData,
  LevelId,
} from "@/types/exam";

export type LevelOption = CertificateLevelOption;

/** Ordered certificate levels shown in the hub & studio level selector. */
export const LEVELS: readonly LevelOption[] = CERTIFICATE_LEVELS;

/** Shared cache tag invalidated whenever Studio creates or saves an exam. */
export const CATALOG_CACHE_TAG = "catalog:all";

function catalogFilePath(level: LevelId): string {
  return path.join(process.cwd(), "data", "catalog", `${level}.json`);
}

function examToCatalogItem(exam: ExamData, existing?: CatalogItem): CatalogItem {
  const category = resolveExamCategory(exam);
  const hasAudio =
    Boolean(exam.audioPath) || exam.parts.some((part) => Boolean(part.audioPath));

  const item: CatalogItem = {
    id: exam.id,
    level: exam.level,
    category,
    title: exam.title,
    durationMin: exam.durationMin,
    questionCount: countQuestions(exam),
    hasAudio,
  };

  if (category === "school") {
    if (isSchoolGrade(exam.grade)) item.grade = exam.grade;
    if (isSchoolSemester(exam.semester)) item.semester = exam.semester;
  }

  if (existing?.tags && existing.tags.length > 0) {
    item.tags = existing.tags;
  }

  return item;
}

/** Reads one catalog file; missing or malformed files fall back to an empty list. */
async function readCatalogFile(level: LevelId): Promise<CatalogItem[]> {
  try {
    const raw = await readFile(catalogFilePath(level), "utf8");
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CatalogItem[]) : [];
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "ENOENT") {
      console.error(`[catalog] Could not read catalog for "${level}":`, error);
    }
    return [];
  }
}

/** Reads bundled school exams directly when data/catalog/school.json has not been generated yet. */
async function readBundledSchoolExams(): Promise<CatalogItem[]> {
  const dir = path.join(process.cwd(), "data", "exams", "school");
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    const files = entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
      .map((entry) => entry.name)
      .sort();

    const items: CatalogItem[] = [];
    for (const fileName of files) {
      try {
        const raw = await readFile(path.join(dir, fileName), "utf8");
        const parsed: unknown = JSON.parse(raw);
        if (!isExamData(parsed)) continue;
        if (parsed.status === "draft") continue;
        items.push(examToCatalogItem(parsed));
      } catch {
        // Skip unreadable exam files.
      }
    }
    return items;
  } catch {
    return [];
  }
}

/** Merges published Supabase override exams into a level's catalog items. */
async function mergeOverrides(
  level: LevelId,
  baseItems: CatalogItem[],
): Promise<CatalogItem[]> {
  const overrides = await listExamOverrideRows(level);
  if (overrides.length === 0) return baseItems;

  const byId = new Map<string, CatalogItem>(
    baseItems.map((item) => [item.id, item]),
  );

  for (const row of overrides) {
    if (!isExamData(row.data)) continue;
    const exam = row.data;
    if (exam.status === "draft") {
      // Draft overrides remain hidden from the public Hub catalog.
      continue;
    }
    const existing = byId.get(exam.id);
    byId.set(exam.id, examToCatalogItem(exam, existing));
  }

  return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * Loads the exam catalog for one level. Cached with `use cache` so the hub
 * page can include the list in its prerendered shell under cacheComponents.
 */
export async function getCatalogByLevel(
  level: LevelId,
): Promise<CatalogItem[]> {
  "use cache";
  cacheLife("days");
  cacheTag(CATALOG_CACHE_TAG);

  const base = await readCatalogFile(level);
  return mergeOverrides(level, base);
}

/** Loads the catalogs for all six certificate levels, keyed by level id. */
export async function getAllCatalogs(): Promise<
  Record<CertificateLevelId, CatalogItem[]>
> {
  "use cache";
  cacheLife("days");
  cacheTag(CATALOG_CACHE_TAG);

  const entries = await Promise.all(
    LEVELS.map(async ({ id }) => {
      const base = await readCatalogFile(id);
      return [id, await mergeOverrides(id, base)] as const;
    }),
  );

  return Object.fromEntries(entries) as Record<
    CertificateLevelId,
    CatalogItem[]
  >;
}

/** Loads all published School exams (catalog file, disk folder, and overrides). */
export async function getSchoolCatalog(): Promise<CatalogItem[]> {
  "use cache";
  cacheLife("days");
  cacheTag(CATALOG_CACHE_TAG);

  const fromCatalog = await readCatalogFile("school");
  const fromDisk = fromCatalog.length > 0 ? [] : await readBundledSchoolExams();
  const base = fromCatalog.length > 0 ? fromCatalog : fromDisk;
  return mergeOverrides("school", base);
}
