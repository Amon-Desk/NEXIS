import {
  isCertificateLevelId,
  parseSchoolGrade,
  parseSchoolSemester,
} from "@/lib/category";
import { getWeeklyLeaderboardCycle } from "@/lib/leaderboardCycle";
import { parseSkillScope } from "@/lib/modular/skillScopes";
import type { SkillScope } from "@/lib/modular/types";
import {
  fetchLeaderboard,
  type LeaderboardFilter,
} from "@/lib/server/leaderboard";
import { isSupabaseConfigured } from "@/lib/server/supabase";
import type { LeaderboardRange, LeaderboardResponse } from "@/lib/types/hub";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

/** Only these two windows exist; anything else falls back to the full list. */
function parseRange(value: string | null): LeaderboardRange {
  return value === "week" ? "week" : "all";
}

function parseFilter(params: URLSearchParams): LeaderboardFilter | null {
  const category = params.get("category");
  if (category === "school") {
    const grade = parseSchoolGrade(params.get("grade"));
    const semester = parseSchoolSemester(params.get("semester"));
    if (!grade || !semester) return null;
    return { category: "school", grade, semester };
  }

  // Default to certificate mode (also supports legacy `?level=starters`).
  const level = params.get("level");
  if (!isCertificateLevelId(level)) return null;
  return { category: "certificate", level };
}

function failed(error: string, status: number): Response {
  const body: LeaderboardResponse = { entries: [], error };
  return Response.json(body, { status, headers: NO_STORE_HEADERS });
}

/**
 * Public Hub leaderboard:
 * - Certificate: `GET /api/hub/leaderboard?category=certificate&level=starters&range=week`
 * - School: `GET /api/hub/leaderboard?category=school&grade=9&semester=1&range=all`
 * Reads `exam_results` server-side with the service-role key, so the browser
 * never touches Supabase and no RLS policy is required.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const filter = parseFilter(params);

  if (!filter) {
    return failed("Phạm vi bảng xếp hạng không hợp lệ.", 400);
  }

  if (!isSupabaseConfigured()) {
    return failed("Bảng xếp hạng chưa được cấu hình.", 503);
  }

  try {
    const now = Date.now();
    const cycle = getWeeklyLeaderboardCycle(now);
    const skillScope: SkillScope =
      filter.category === "school"
        ? "full"
        : parseSkillScope(params.get("skillScope"));
    const entries = await fetchLeaderboard(
      filter,
      parseRange(params.get("range")),
      now,
      skillScope,
    );
    const body: LeaderboardResponse = {
      entries,
      skillScope,
      cycle: {
        cycleId: cycle.cycleId,
        startsAt: cycle.startsAt,
        endsAt: cycle.endsAt,
      },
    };
    return Response.json(body, { headers: NO_STORE_HEADERS });
  } catch (error) {
    console.error("[hub/leaderboard] GET failed:", error);
    return failed("Không tải được bảng xếp hạng. Vui lòng thử lại.", 500);
  }
}
