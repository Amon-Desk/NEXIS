"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  LeaderboardEntry,
  LeaderboardRange,
  LeaderboardResponse,
} from "@/lib/types/hub";
import type { LevelId } from "@/types/exam";

export type LeaderboardStatus = "loading" | "ready" | "error";

export interface LeaderboardState {
  status: LeaderboardStatus;
  entries: LeaderboardEntry[];
  /** Refetches the current level and range, e.g. after a failed request. */
  reload: () => void;
}

interface BoardResult {
  /** `${level}:${range}:${reloadToken}` the result belongs to. */
  key: string;
  entries: LeaderboardEntry[];
  failed: boolean;
}

/**
 * Reads the Hub leaderboard for one level and time window.
 *
 * The request key is derived from the inputs, so switching tabs shows the
 * skeleton immediately without a synchronous state reset inside the effect.
 * Previous rows stay visible while the same key refreshes (e.g. when the hub
 * returns after an exam submission).
 */
export function useLeaderboard(
  level: LevelId,
  range: LeaderboardRange,
): LeaderboardState {
  const [reloadToken, setReloadToken] = useState(0);
  const [result, setResult] = useState<BoardResult | null>(null);
  const requestKey = `${level}:${range}:${reloadToken}`;

  useEffect(() => {
    const controller = new AbortController();

    async function load(key: string) {
      try {
        const params = new URLSearchParams({ level, range });
        const response = await fetch(
          `/api/hub/leaderboard?${params.toString()}`,
          { signal: controller.signal, cache: "no-store" },
        );
        const payload = (await response
          .json()
          .catch(() => null)) as LeaderboardResponse | null;

        if (controller.signal.aborted) return;
        if (!response.ok || !payload || payload.error) {
          throw new Error(payload?.error ?? "Leaderboard request failed.");
        }

        setResult({ key, entries: payload.entries ?? [], failed: false });
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("[hub] Could not load the leaderboard:", error);
        setResult({ key, entries: [], failed: true });
      }
    }

    void load(requestKey);
    return () => controller.abort();
  }, [level, range, requestKey]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  const current = result?.key === requestKey ? result : null;
  const status: LeaderboardStatus = !current
    ? "loading"
    : current.failed
      ? "error"
      : "ready";

  return { status, entries: current?.entries ?? [], reload };
}
