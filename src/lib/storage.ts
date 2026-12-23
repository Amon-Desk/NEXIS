import type { LevelId } from "@/types/exam";

function draftKey(level: LevelId, id: string): string {
  return `exam_draft_${level}_${id}`;
}

function getStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Persists an exam draft. Best-effort: silently skips SSR and blocked storage. */
export function saveDraft<T>(level: LevelId, id: string, draft: T): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(draftKey(level, id), JSON.stringify(draft));
  } catch {
    // Storage full or blocked; drafts are non-critical.
  }
}

/** Loads a saved draft, or null when missing, corrupt, or unavailable. */
export function loadDraft<T>(level: LevelId, id: string): T | null {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(draftKey(level, id));
    return raw === null ? null : (JSON.parse(raw) as T);
  } catch {
    return null;
  }
}

/** Removes a saved draft; safe to call when no draft exists. */
export function clearDraft(level: LevelId, id: string): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(draftKey(level, id));
  } catch {
    // Ignore blocked storage.
  }
}

/** Reads the stored draft exactly as written, without parsing; null when absent or blocked. */
export function readRawDraft(level: LevelId, id: string): string | null {
  const storage = getStorage();
  if (!storage) return null;
  try {
    return storage.getItem(draftKey(level, id));
  } catch {
    return null;
  }
}
