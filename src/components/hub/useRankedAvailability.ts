"use client";

import { useEffect, useState } from "react";
import type { RankedAvailabilityResponse } from "@/lib/types/hub";
import type { LeaderboardTarget } from "./useLeaderboard";

export type RankedAvailabilityStatus = "loading" | "ready" | "error";

export interface RankedAvailabilityState {
  status: RankedAvailabilityStatus;
  data: RankedAvailabilityResponse | null;
}

function scopeKey(target: LeaderboardTarget): string {
  return target.category === "school"
    ? `school:${target.grade}:${target.semester}`
    : `certificate:${target.level}`;
}

export function buildRankedParams(target: LeaderboardTarget): URLSearchParams {
  if (target.category === "school") {
    return new URLSearchParams({
      category: "school",
      grade: String(target.grade),
      semester: String(target.semester),
    });
  }
  return new URLSearchParams({
    category: "certificate",
    level: target.level,
  });
}

/**
 * Fetches Ranked Test availability and active Blueprint metadata for the
 * current Hub selection. Re-queries immediately whenever the Hub scope changes.
 */
export function useRankedAvailability(
  target: LeaderboardTarget,
): RankedAvailabilityState {
  const key = scopeKey(target);
  const [result, setResult] = useState<{
    key: string;
    data: RankedAvailabilityResponse | null;
    failed: boolean;
  } | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function load(requestKey: string) {
      try {
        const params = buildRankedParams(target);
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
        setResult({ key: requestKey, data: payload, failed: false });
      } catch {
        if (controller.signal.aborted) return;
        setResult({ key: requestKey, data: null, failed: true });
      }
    }

    void load(key);
    return () => controller.abort();
    // `key` uniquely encodes all fields of `target`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const current = result?.key === key ? result : null;
  if (!current) {
    return { status: "loading", data: null };
  }
  return {
    status: current.failed ? "error" : "ready",
    data: current.data,
  };
}
