"use client";

import { useCallback, useEffect, useState } from "react";
import type { SkillScope } from "@/lib/modular/types";
import type { RankedAvailabilityResponse } from "@/lib/types/hub";
import type { LeaderboardTarget } from "./useLeaderboard";

export type RankedAvailabilityStatus = "loading" | "ready" | "error";

export interface RankedAvailabilityState {
  status: RankedAvailabilityStatus;
  data: RankedAvailabilityResponse | null;
  retry: () => void;
}

function scopeKey(target: LeaderboardTarget, skillScope: SkillScope): string {
  return target.category === "school"
    ? `school:${target.grade}:${target.semester}:full`
    : `certificate:${target.level}:${skillScope}`;
}

export function buildRankedParams(
  target: LeaderboardTarget,
  skillScope: SkillScope = "full",
): URLSearchParams {
  if (target.category === "school") {
    return new URLSearchParams({
      category: "school",
      grade: String(target.grade),
      semester: String(target.semester),
    });
  }
  const params = new URLSearchParams({
    category: "certificate",
    level: target.level,
  });
  if (skillScope !== "full") {
    params.set("skillScope", skillScope);
  }
  return params;
}

/**
 * Fetches Ranked Test availability and active Blueprint metadata for the
 * current Hub selection (and Certificate skill scope). Re-queries immediately
 * whenever the Hub scope or skill scope changes.
 */
export function useRankedAvailability(
  target: LeaderboardTarget,
  skillScope: SkillScope = "full",
): RankedAvailabilityState {
  const effectiveSkillScope: SkillScope =
    target.category === "school" ? "full" : skillScope;
  const key = scopeKey(target, effectiveSkillScope);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    attempt: number;
    data: RankedAvailabilityResponse | null;
    failed: boolean;
  } | null>(null);

  const retry = useCallback(() => {
    setAttempt((prev) => prev + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function load(requestKey: string, requestAttempt: number) {
      try {
        const params = buildRankedParams(target, effectiveSkillScope);
        const res = await fetch(`/api/ranked/availability?${params.toString()}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        const payload = (await res
          .json()
          .catch(() => null)) as RankedAvailabilityResponse | null;

        if (controller.signal.aborted) return;
        if (!res.ok || !payload) {
          throw new Error("Failed to check ranked availability.");
        }
        setResult({
          key: requestKey,
          attempt: requestAttempt,
          data: payload,
          failed: false,
        });
      } catch {
        if (controller.signal.aborted) return;
        setResult({
          key: requestKey,
          attempt: requestAttempt,
          data: null,
          failed: true,
        });
      }
    }

    void load(key, attempt);
    return () => controller.abort();
    // `key` uniquely encodes all fields of `target`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);

  const current =
    result?.key === key && result.attempt === attempt ? result : null;
  if (!current) {
    return { status: "loading", data: null, retry };
  }
  return {
    status: current.failed ? "error" : "ready",
    data: current.data,
    retry,
  };
}
