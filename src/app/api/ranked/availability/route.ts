import {
  isCertificateLevelId,
  parseSchoolGrade,
  parseSchoolSemester,
} from "@/lib/category";
import { parseSkillScope } from "@/lib/modular/skillScopes";
import { buildDropProfileScopeKey } from "@/lib/modular/types";
import {
  evaluateRankedAvailability,
  evaluateTeacherReadiness,
  type RankedScopeInput,
} from "@/lib/server/modularRuntime";
import { readTeacherDropProfileFromSupabase } from "@/lib/server/modularStore";
import { checkRateLimit, getClientIp } from "@/lib/server/rateLimit";
import { findPublicTeacherByCode } from "@/lib/server/teachers";
import { normalizeReportCode } from "@/lib/server/validation";

const CODE_CHECK_MAX_REQUESTS = 20;
const CODE_CHECK_WINDOW_MS = 60_000;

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
 * Evaluates SIMULACRUM availability for the active Hub scope.
 * - Without `reportCode`: evaluates global readiness (4-state machine).
 * - With `reportCode`: resolves the teacher and evaluates teacher-specific
 *   readiness against their sparse allowlist (default-OFF).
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
    const skillScope =
      scope.category === "school"
        ? "full"
        : parseSkillScope(params.get("skillScope"));
    const applyTeacherBias = params.get("applyTeacherBias") === "true";
    const globalResult = await evaluateRankedAvailability(scope, skillScope);
    const rawCode = params.get("reportCode")?.trim() ?? "";

    if (!rawCode) {
      if (applyTeacherBias) {
        return Response.json(
          {
            ...globalResult,
            available: false,
            state: "DISABLED",
            generationPolicy: "teacher_controlled",
            reason:
              "Vui lòng nhập mã giáo viên hợp lệ để áp dụng cấu hình đề của giáo viên.",
          },
          { status: 400 },
        );
      }
      return Response.json({
        ...globalResult,
        generationPolicy: "default",
      });
    }

    const ip = getClientIp(request);
    const rate = checkRateLimit(
      `ranked-availability-code:${ip}`,
      CODE_CHECK_MAX_REQUESTS,
      CODE_CHECK_WINDOW_MS,
    );
    if (!rate.allowed) {
      return Response.json(
        {
          ...globalResult,
          available: false,
          reason: `Bạn kiểm tra quá nhanh. Vui lòng thử lại sau ${rate.retryAfterSeconds} giây.`,
        },
        { status: 429 },
      );
    }

    const code = normalizeReportCode(rawCode);
    if (!code) {
      return Response.json(
        {
          ...globalResult,
          available: false,
          state: "DISABLED",
          reason: "Mã nộp bài không hợp lệ.",
        },
        { status: 400 },
      );
    }

    const teacher = await findPublicTeacherByCode(code);
    if (!teacher) {
      return Response.json(
        {
          ...globalResult,
          available: false,
          state: "DISABLED",
          reason: "Không tìm thấy giáo viên với mã nộp bài này.",
        },
        { status: 404 },
      );
    }

    // Decoupled policy: when Teacher Bias is NOT explicitly enabled, an empty
    // teacher Controller must NOT block a Teacher-Reported Run.
    if (!applyTeacherBias) {
      return Response.json({
        ...globalResult,
        generationPolicy: "default",
      });
    }

    const scopeKey = buildDropProfileScopeKey(
      scope.category === "school"
        ? {
            category: "school",
            level: "school",
            grade: scope.grade,
            semester: scope.semester,
          }
        : { category: "certificate", level: scope.level },
    );
    const savedProfile = await readTeacherDropProfileFromSupabase(
      teacher.id,
      scopeKey,
    );
    const teacherReadiness = await evaluateTeacherReadiness(
      scope,
      savedProfile,
      { skillScope },
    );

    return Response.json({
      ...globalResult,
      available: teacherReadiness.available,
      state: teacherReadiness.state,
      generationPolicy: "teacher_controlled",
      reason: teacherReadiness.reason,
      missingRequirements: teacherReadiness.missingRequirements,
      teacherReadiness: {
        teacherName: teacher.name,
        enabledCount: teacherReadiness.enabledCount,
        priorityCount: teacherReadiness.priorityCount,
        state: teacherReadiness.state,
      },
    });
  } catch (error) {
    console.error("[ranked/availability] GET failed:", error);
    return Response.json(
      {
        available: false,
        state: "DISABLED",
        reason: "Không thể kiểm tra trạng thái thi mô phỏng lúc này.",
        scopeLabel: "",
        blueprint: null,
      },
      { status: 500 },
    );
  }
}
