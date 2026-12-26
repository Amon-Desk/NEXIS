"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  LeaderboardEntry,
  LeaderboardRange,
  LeaderboardResponse,
} from "@/lib/types/hub";
import type {
  CertificateLevelId,
  SchoolGrade,
  SchoolSemester,
} from "@/types/exam";

export type LeaderboardStatus = "loading" | "ready" | "error";

export type LeaderboardTarget =
  | { category: "certificate"; level: CertificateLevelId }
  | { category: "school"; grade: SchoolGrade; semester: SchoolSemester };

export interface LeaderboardState {
  status: LeaderboardStatus;
  entries: LeaderboardEntry[];
  /** Refetches the current scope and range, e.g. after a failed request. */
  reload: () => void;
}

interface BoardResult {
  /** Stable request key the result belongs to. */
  key: string;
  entries: LeaderboardEntry[];
  failed: boolean;
}

function targetKey(target: LeaderboardTarget): string {
  return target.category === "school"
    ? `school:${target.grade}:${target.semester}`
    : `certificate:${target.level}`;
}

function targetParams(
  target: LeaderboardTarget,
  range: LeaderboardRange,
): URLSearchParams {
  if (target.category === "school") {
    return new URLSearchParams({
      category: "school",
      grade: String(target.grade),
      semester: String(target.semester),
      range,
    });
  }
  return new URLSearchParams({
    category: "certificate",
    level: target.level,
    range,
  });
}

/**
 * Reads the Hub leaderboard for one category scope (certificate level or
 * school grade + semester) and time window.
 */
export function useLeaderboard(
  target: LeaderboardTarget,
  range: LeaderboardRange,
): LeaderboardState {
  const [reloadToken, setReloadToken] = useState(0);
  const [result, setResult] = useState<BoardResult | null>(null);
  const scope = targetKey(target);
  const requestKey = `${scope}:${range}:${reloadToken}`;

  useEffect(() => {
    const controller = new AbortController();

    async function load(key: string) {
      try {
        const params = targetParams(target, range);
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
    // `scope` uniquely encodes `target` fields.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, range, requestKey]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  const current = result?.key === requestKey ? result : null;
  const status: LeaderboardStatus = !current
    ? "loading"
    : current.failed
      ? "error"
      : "ready";

  return { status, entries: current?.entries ?? [], reload };
}
