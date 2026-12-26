import {
  isCertificateLevelId,
  parseSchoolGrade,
  parseSchoolSemester,
} from "@/lib/category";
import {
  evaluateRankedAvailability,
  type RankedScopeInput,
} from "@/lib/server/modularRuntime";

function parseScope(params: URLSearchParams): RankedScopeInput | null {
  const category = params.get("category");
  if (category === "school") {
    const grade = parseSchoolGrade(params.get("grade"));
    const semester = parseSchoolSemester(params.get("semester"));
    if (!grade || !semester) return null;
    return { category: "school", grade, semester };
  }

  const level = params.get("level");
  if (!isCertificateLevelId(level)) return null;
  return { category: "certificate", level };
}

/**
 * Evaluates whether Ranked Test is currently available for the active Hub scope.
 * Checks compatible Blueprint, `enabledForGeneration`, verified pool feasibility,
 * and Supabase persistence availability.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const scope = parseScope(params);

  if (!scope) {
    return Response.json(
      { error: "Phạm vi thi mô phỏng không hợp lệ." },
      { status: 400 },
    );
  }

  try {
    const result = await evaluateRankedAvailability(scope);
    return Response.json(result);
  } catch (error) {
    console.error("[ranked/availability] GET failed:", error);
    return Response.json(
      {
        available: false,
        reason: "Không thể kiểm tra trạng thái thi mô phỏng lúc này.",
        scopeLabel: "",
        blueprint: null,
      },
      { status: 500 },
    );
  }
}
