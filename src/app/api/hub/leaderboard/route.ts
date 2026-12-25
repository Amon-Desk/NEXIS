import { LEVELS } from "@/lib/catalog";
import { fetchLeaderboard } from "@/lib/server/leaderboard";
import { isSupabaseConfigured } from "@/lib/server/supabase";
import type { LeaderboardRange, LeaderboardResponse } from "@/lib/types/hub";
import type { LevelId } from "@/types/exam";

/** Only these two windows exist; anything else falls back to the full list. */
function parseRange(value: string | null): LeaderboardRange {
  return value === "week" ? "week" : "all";
}

function parseLevel(value: string | null): LevelId | null {
  return LEVELS.find((level) => level.id === value)?.id ?? null;
}

function failed(error: string, status: number): Response {
  const body: LeaderboardResponse = { entries: [], error };
  return Response.json(body, { status });
}

/**
 * Public Hub leaderboard: `GET /api/hub/leaderboard?level=starters&range=week`.
 * Reads `exam_results` server-side with the service-role key, so the browser
 * never touches Supabase and no RLS policy is required.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const level = parseLevel(params.get("level"));

  if (!level) {
    return failed("Cấp độ không hợp lệ.", 400);
  }

  if (!isSupabaseConfigured()) {
    return failed("Bảng xếp hạng chưa được cấu hình.", 503);
  }

  try {
    const entries = await fetchLeaderboard(level, parseRange(params.get("range")));
    const body: LeaderboardResponse = { entries };
    return Response.json(body);
  } catch (error) {
    console.error("[hub/leaderboard] GET failed:", error);
    return failed("Không tải được bảng xếp hạng. Vui lòng thử lại.", 500);
  }
}
