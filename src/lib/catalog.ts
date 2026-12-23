import { readFile } from "node:fs/promises";
import path from "node:path";
import { cacheLife } from "next/cache";
import type { CatalogItem, LevelId } from "@/types/exam";

export interface LevelOption {
  id: LevelId;
  label: string;
}

/** Ordered levels shown in the hub level selector. */
export const LEVELS: readonly LevelOption[] = [
  { id: "starters", label: "Starters" },
  { id: "movers", label: "Movers" },
  { id: "flyers", label: "Flyers" },
  { id: "ket", label: "KET" },
  { id: "pet", label: "PET" },
  { id: "ielts", label: "IELTS" },
];

function catalogFilePath(level: LevelId): string {
  return path.join(process.cwd(), "data", "catalog", `${level}.json`);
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

/**
 * Loads the exam catalog for one level. Cached with `use cache` so the hub
 * page can include the list in its prerendered shell under cacheComponents.
 */
export async function getCatalogByLevel(
  level: LevelId,
): Promise<CatalogItem[]> {
  "use cache";
  cacheLife("days");

  return readCatalogFile(level);
}

/** Loads the catalogs for all six levels, keyed by level id. */
export async function getAllCatalogs(): Promise<
  Record<LevelId, CatalogItem[]>
> {
  "use cache";
  cacheLife("days");

  const entries = await Promise.all(
    LEVELS.map(async ({ id }) => [id, await readCatalogFile(id)] as const),
  );

  return Object.fromEntries(entries) as Record<LevelId, CatalogItem[]>;
}
