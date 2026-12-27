"use client";

import { useCallback, useEffect, useState } from "react";
import type { SkillScope } from "@/lib/modular/types";
import type {
  LeaderboardCycleMeta,
  LeaderboardEntry,
  LeaderboardRange,
  LeaderboardResponse,
} from "@/lib/types/hub";
import type {
  CertificateLevelId,
  SchoolGrade,
  SchoolSemester,
} from "@/types/exam";

const LEADERBOARD_UPDATED_EVENT = "nexis:leaderboard-updated";
const LEADERBOARD_UPDATED_STORAGE_KEY = "nexis:leaderboard:updatedAt";

/**
 * Broadcasts that an eligible SIMULACRUM attempt was just finalized so any
 * mounted or preserved Hub `LeaderboardPanel` refetches immediately.
 */
export function notifyLeaderboardUpdated(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      LEADERBOARD_UPDATED_STORAGE_KEY,
      String(Date.now()),
    );
  } catch {
    // Ignore blocked storage.
  }
  window.dispatchEvent(new CustomEvent(LEADERBOARD_UPDATED_EVENT));
}

export type LeaderboardStatus = "loading" | "ready" | "error";

export type LeaderboardTarget =
  | { category: "certificate"; level: CertificateLevelId }
  | { category: "school"; grade: SchoolGrade; semester: SchoolSemester };

export interface LeaderboardState {
  status: LeaderboardStatus;
  entries: LeaderboardEntry[];
  cycle: LeaderboardCycleMeta | null;
  /** Refetches the current scope and range, e.g. after a failed request. */
  reload: () => void;
}

interface BoardResult {
  /** Stable request key the result belongs to. */
  key: string;
  entries: LeaderboardEntry[];
  cycle: LeaderboardCycleMeta | null;
  failed: boolean;
}

function targetKey(target: LeaderboardTarget, skillScope: SkillScope): string {
  return target.category === "school"
    ? `school:${target.grade}:${target.semester}:full`
    : `certificate:${target.level}:${skillScope}`;
}

function targetParams(
  target: LeaderboardTarget,
  range: LeaderboardRange,
  skillScope: SkillScope,
): URLSearchParams {
  if (target.category === "school") {
    return new URLSearchParams({
      category: "school",
      grade: String(target.grade),
      semester: String(target.semester),
      range,
    });
  }
  const params = new URLSearchParams({
    category: "certificate",
    level: target.level,
    range,
  });
  if (skillScope !== "full") {
    params.set("skillScope", skillScope);
  }
  return params;
}

/**
 * Reads the Hub leaderboard for one category scope (certificate level + skill
 * scope, or school grade + semester) and time window.
 */
export function useLeaderboard(
  target: LeaderboardTarget,
  range: LeaderboardRange,
  skillScope: SkillScope = "full",
): LeaderboardState {
  const [reloadToken, setReloadToken] = useState(0);
  const [result, setResult] = useState<BoardResult | null>(null);
  const effectiveSkillScope: SkillScope =
    target.category === "school" ? "full" : skillScope;
  const scope = targetKey(target, effectiveSkillScope);
  const requestKey = `${scope}:${range}:${reloadToken}`;

  useEffect(() => {
    const controller = new AbortController();

    async function load(key: string) {
      try {
        const params = targetParams(target, range, effectiveSkillScope);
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

        setResult({
          key,
          entries: payload.entries ?? [],
          cycle: payload.cycle ?? null,
          failed: false,
        });
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("[hub] Could not load the leaderboard:", error);
        setResult({ key, entries: [], cycle: null, failed: true });
      }
    }

    void load(requestKey);
    return () => controller.abort();
    // `scope` uniquely encodes `target` fields.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, range, requestKey]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  // Immediately refresh when a SIMULACRUM submission completes (same tab or another tab)
  // or when the user returns to the Hub tab / preserved route.
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleUpdated = () => reload();
    const handleStorage = (event: StorageEvent) => {
      if (event.key === LEADERBOARD_UPDATED_STORAGE_KEY) {
        reload();
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        reload();
      }
    };

    window.addEventListener(LEADERBOARD_UPDATED_EVENT, handleUpdated);
    window.addEventListener("storage", handleStorage);
    window.addEventListener("focus", handleUpdated);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.removeEventListener(LEADERBOARD_UPDATED_EVENT, handleUpdated);
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("focus", handleUpdated);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [reload]);

  const current = result?.key === requestKey ? result : null;
  const status: LeaderboardStatus = !current
    ? "loading"
    : current.failed
      ? "error"
      : "ready";

  return {
    status,
    entries: current?.entries ?? [],
    cycle: current?.cycle ?? null,
    reload,
  };
}
