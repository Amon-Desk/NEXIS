import type { LocalBestAttempt } from "@/lib/types/hub";
import type { LevelId } from "@/types/exam";

/**
 * Best local attempt per exam, kept in `localStorage` so the Hub can show a
 * student their own best score even when no leaderboard row matches them.
 * Storage access is SSR-safe and every read falls back to an empty map.
 */

/** `localStorage` key holding every exam's best attempt, keyed `level:id`. */
const STORAGE_KEY = "nexis_hub_best";

/** Map of `${level}:${examId}` -> best attempt read on this device. */
export type LocalBestMap = Record<string, LocalBestAttempt>;

/** Stable empty snapshot, shared by SSR and browsers without storage. */
export const EMPTY_LOCAL_BEST: LocalBestMap = Object.freeze({});

let cachedRaw: string | null = null;
let cachedMap: LocalBestMap = EMPTY_LOCAL_BEST;

function getStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function entryKey(level: LevelId, id: string): string {
  return `${level}:${id}`;
}

/** Map key of one exam inside `LocalBestMap`, e.g. `starters:st-01`. */
export function localBestKey(level: LevelId, id: string): string {
  return entryKey(level, id);
}

function isAttempt(value: unknown): value is LocalBestAttempt {
  if (typeof value !== "object" || value === null) return false;

  const candidate = value as Partial<LocalBestAttempt>;
  return (
    typeof candidate.score === "number" &&
    Number.isFinite(candidate.score) &&
    typeof candidate.total === "number" &&
    Number.isFinite(candidate.total) &&
    typeof candidate.at === "number"
  );
}

/** Parses the stored JSON into a clean map, dropping malformed entries. */
function parseMap(raw: string | null): LocalBestMap {
  if (!raw) return EMPTY_LOCAL_BEST;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return EMPTY_LOCAL_BEST;

    const entries = Object.entries(parsed as Record<string, unknown>).filter(
      (pair): pair is [string, LocalBestAttempt] => isAttempt(pair[1]),
    );
    return entries.length > 0 ? Object.fromEntries(entries) : EMPTY_LOCAL_BEST;
  } catch {
    return EMPTY_LOCAL_BEST;
  }
}

/**
 * Every stored best attempt. The parsed map is cached by raw string so
 * `useSyncExternalStore` gets a referentially stable snapshot.
 */
export function readLocalBestMap(): LocalBestMap {
  const storage = getStorage();
  if (!storage) return EMPTY_LOCAL_BEST;

  let raw: string | null = null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return EMPTY_LOCAL_BEST;
  }

  if (raw === cachedRaw) return cachedMap;
  cachedRaw = raw;
  cachedMap = parseMap(raw);
  return cachedMap;
}

/** Best stored attempt for one exam, or null when this device has none. */
export function readLocalBest(
  level: LevelId,
  id: string,
): LocalBestAttempt | null {
  return readLocalBestMap()[entryKey(level, id)] ?? null;
}

/** True when the attempt beats what this device already remembers. */
function isBetter(next: LocalBestAttempt, current: LocalBestAttempt | undefined): boolean {
  if (!current) return true;
  const nextRate = next.total > 0 ? next.score / next.total : 0;
  const currentRate = current.total > 0 ? current.score / current.total : 0;
  return nextRate > currentRate;
}

/**
 * Stores a new best attempt for one exam, only when it beats the stored one.
 * Called by the exam room result screen so hub cards can show a best score.
 */
export function saveLocalBest(
  level: LevelId,
  id: string,
  attempt: LocalBestAttempt,
): void {
  const storage = getStorage();
  if (!storage || !isAttempt(attempt)) return;

  const key = entryKey(level, id);
  const next = { ...readLocalBestMap() };
  if (!isBetter(attempt, next[key])) return;
  next[key] = attempt;

  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked; local best scores are non-critical.
  }
}

/** Re-runs the snapshot reader when another tab rewrites the stored attempts. */
export function subscribeLocalBest(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}
