import type { LevelId } from "@/types/exam";

/** Wrong teacher name / report code pairs allowed before the button locks. */
export const MAX_VERIFY_ATTEMPTS = 4;
/** How long the Start button stays locked after the 4th wrong attempt. */
export const VERIFY_LOCKOUT_MS = 15_000;

export interface VerifyGateState {
  /** Failed attempts since the last reset. */
  attempts: number;
  /** Unix ms deadline while locked; 0 when not locked. */
  lockoutUntil: number;
}

const EMPTY_GATE: VerifyGateState = { attempts: 0, lockoutUntil: 0 };

/** Same-tab listeners: the `storage` event only fires for other tabs. */
const listeners = new Set<() => void>();
/** Cached raw snapshots per storage key so `useSyncExternalStore` stays stable. */
const rawCache = new Map<string, string | null>();

function gateKey(level: LevelId, id: string): string {
  return `exam_verify_gate_${level}_${id}`;
}

function getStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function emitChange(): void {
  for (const listener of listeners) listener();
}

/** Subscribes to gate changes in this tab and in other tabs. */
export function subscribeGate(onChange: () => void): () => void {
  function handleStorage() {
    rawCache.clear();
    onChange();
  }
  listeners.add(onChange);
  window.addEventListener("storage", handleStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", handleStorage);
  };
}

/** Raw snapshot for this exam; cached so repeated reads are referentially equal. */
export function readGateSnapshot(level: LevelId, id: string): string | null {
  const key = gateKey(level, id);
  if (rawCache.has(key)) return rawCache.get(key) ?? null;

  let raw: string | null = null;
  try {
    raw = getStorage()?.getItem(key) ?? null;
  } catch {
    raw = null;
  }
  rawCache.set(key, raw);
  return raw;
}

/** Parses a raw snapshot; unknown or corrupt values count as "no failures". */
export function parseGateSnapshot(raw: string | null): VerifyGateState {
  if (!raw) return EMPTY_GATE;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return EMPTY_GATE;

    const candidate = parsed as Partial<VerifyGateState>;
    const attempts =
      typeof candidate.attempts === "number" && candidate.attempts > 0
        ? Math.min(Math.floor(candidate.attempts), MAX_VERIFY_ATTEMPTS)
        : 0;
    const lockoutUntil =
      typeof candidate.lockoutUntil === "number" && candidate.lockoutUntil > 0
        ? candidate.lockoutUntil
        : 0;
    return { attempts, lockoutUntil };
  } catch {
    return EMPTY_GATE;
  }
}

function writeGate(level: LevelId, id: string, state: VerifyGateState): void {
  const raw = JSON.stringify(state);
  rawCache.set(gateKey(level, id), raw);
  try {
    getStorage()?.setItem(gateKey(level, id), raw);
  } catch {
    // Storage blocked or full: the cached snapshot still applies in this tab.
  }
  emitChange();
}

/** Clears the counter and any lockout for this exam. */
export function clearGate(level: LevelId, id: string): void {
  rawCache.set(gateKey(level, id), null);
  try {
    getStorage()?.removeItem(gateKey(level, id));
  } catch {
    // Ignore blocked storage.
  }
  emitChange();
}

/**
 * Records one wrong teacher name / report code pair. An expired lockout counts
 * as cleared, so the counter restarts from 1 once the lockout is over.
 */
export function registerGateFailure(
  level: LevelId,
  id: string,
): VerifyGateState {
  const current = parseGateSnapshot(readGateSnapshot(level, id));
  const now = Date.now();
  const expired = current.lockoutUntil > 0 && current.lockoutUntil <= now;
  const attempts = (expired ? 0 : current.attempts) + 1;
  const next: VerifyGateState = {
    attempts,
    lockoutUntil: attempts >= MAX_VERIFY_ATTEMPTS ? now + VERIFY_LOCKOUT_MS : 0,
  };
  writeGate(level, id, next);
  return next;
}
