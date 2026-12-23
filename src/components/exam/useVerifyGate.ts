"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import {
  clearGate,
  MAX_VERIFY_ATTEMPTS,
  parseGateSnapshot,
  readGateSnapshot,
  registerGateFailure,
  subscribeGate,
  type VerifyGateState,
} from "@/lib/verifyGate";
import type { LevelId } from "@/types/exam";

/** Poll interval for the lockout countdown; it also clears the gate when done. */
const TICK_MS = 250;

function getServerSnapshot(): null {
  return null;
}

export interface UseVerifyGateResult {
  /** Wrong attempts still allowed before the lockout. */
  attemptsLeft: number;
  /** True while the 15 second lockout is active. */
  locked: boolean;
  /** Whole seconds left on the lockout, 0 when unlocked. */
  lockSeconds: number;
  registerFailure: () => VerifyGateState;
  reset: () => void;
}

/**
 * Persists failed `verify` attempts per exam in `localStorage`, so refreshing
 * the page cannot bypass the lockout, and exposes a live countdown.
 */
export function useVerifyGate(level: LevelId, id: string): UseVerifyGateResult {
  const [now, setNow] = useState(() => Date.now());

  const getSnapshot = useCallback(() => readGateSnapshot(level, id), [level, id]);
  const raw = useSyncExternalStore(subscribeGate, getSnapshot, getServerSnapshot);
  const state = useMemo(() => parseGateSnapshot(raw), [raw]);

  const remainingMs = state.lockoutUntil - now;
  const locked = remainingMs > 0;
  const lockSeconds = locked ? Math.ceil(remainingMs / 1000) : 0;

  // Ticks only while a lockout is running, then clears the counter.
  useEffect(() => {
    if (state.lockoutUntil <= Date.now()) return;

    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= state.lockoutUntil) {
        window.clearInterval(timer);
        clearGate(level, id);
      }
    }, TICK_MS);

    return () => window.clearInterval(timer);
  }, [state.lockoutUntil, level, id]);

  const registerFailure = useCallback(
    () => registerGateFailure(level, id),
    [level, id],
  );
  const reset = useCallback(() => clearGate(level, id), [level, id]);

  return {
    attemptsLeft: Math.max(0, MAX_VERIFY_ATTEMPTS - state.attempts),
    locked,
    lockSeconds,
    registerFailure,
    reset,
  };
}
