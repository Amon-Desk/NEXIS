import {
  isCertificateLevelId,
  parseSchoolGrade,
  parseSchoolSemester,
} from "@/lib/category";
import { normalizeLobbyField, parseTestModeStudentFields } from "@/lib/examLobby";
import { stripAnswerKeysForClient } from "@/lib/modular/sanitize";
import {
  deriveScopedBlueprint,
  parseSkillScope,
} from "@/lib/modular/skillScopes";
import {
  buildDropProfileScopeKey,
  type SkillScope,
  type TeacherDropProfileConfig,
} from "@/lib/modular/types";
import {
  createAnonymousSimulationToken,
  createRankedSessionToken,
} from "@/lib/server/auth";
import {
  compileAndPersistBlueprint,
  resolveBlueprintForScope,
} from "@/lib/server/modularRuntime";
import {
  computeAttemptExpiresAt,
  fetchRecentGeneratedSourceExamIds,
  isGeneratedExamPersistenceAvailable,
  readTeacherDropProfileFromSupabase,
} from "@/lib/server/modularStore";
import { checkRateLimit, getClientIp } from "@/lib/server/rateLimit";
import { findPublicTeacherByCode } from "@/lib/server/teachers";
import {
  asPlainObject,
  normalizeReportCode,
  parseJsonBody,
} from "@/lib/server/validation";

const START_MAX_REQUESTS = 15;
const START_WINDOW_MS = 60_000;

/**
 * Starts an Exam Simulation ("Thi mô phỏng") session:
 * - Anonymous Exam Simulation: when ALL 3 student fields are empty -> uses the
 *   default verified pool without teacher preferences and never reports results
 *   to a teacher.
 * - Teacher-Associated Exam Simulation: when ALL 3 student fields are filled ->
 *   validates submission code, resolves immutable teacher ID, loads the
 *   teacher's Drop Profile for the selected scope, compiles a weighted
 *   compatible exam, and locks the persisted Exam Instance for teacher reporting.
 * - Partial input (1 or 2 fields filled): strictly rejected with HTTP 400.
 */
export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(
      `ranked-start:${ip}`,
      START_MAX_REQUESTS,
      START_WINDOW_MS,
    );
    if (!rate.allowed) {
      return Response.json(
        {
          ok: false,
          error: `Bạn thao tác quá nhanh. Vui lòng thử lại sau ${rate.retryAfterSeconds} giây.`,
        },
        { status: 429 },
      );
    }

    const parsed = await parseJsonBody(request);
    const body = asPlainObject(parsed);
    if (!body) {
      return Response.json(
        { ok: false, error: "Dữ liệu khởi tạo bài thi mô phỏng không hợp lệ." },
        { status: 400 },
      );
    }

    const rawName =
      typeof body.studentName === "string"
        ? normalizeLobbyField(body.studentName)
        : "";
    const rawClass =
      typeof body.className === "string"
        ? normalizeLobbyField(body.className)
        : "";
    const rawCode =
      typeof body.reportCode === "string"
        ? normalizeLobbyField(body.reportCode)
        : "";

    const isAnonymous = !rawName && !rawClass && !rawCode;

    // Resolve strict Blueprint scope — never generate outside active Hub selection.
    const category = body.category === "school" ? "school" : "certificate";
    let blueprint = null;
    let scopeKey = "";
    if (category === "school") {
      const grade = parseSchoolGrade(
        body.grade !== undefined ? String(body.grade) : null,
      );
      const semester = parseSchoolSemester(
        body.semester !== undefined ? String(body.semester) : null,
      );
      if (!grade || !semester) {
        return Response.json(
          { ok: false, error: "Khối lớp hoặc học kỳ không hợp lệ." },
          { status: 400 },
        );
      }
      blueprint = await resolveBlueprintForScope({
        category: "school",
        level: "school",
        grade,
        semester,
      });
      scopeKey = buildDropProfileScopeKey({
        category: "school",
        level: "school",
        grade,
        semester,
      });
    } else {
      const level = typeof body.level === "string" ? body.level : null;
      if (!isCertificateLevelId(level)) {
        return Response.json(
          { ok: false, error: "Cấp độ chứng chỉ không hợp lệ." },
          { status: 400 },
        );
      }
      blueprint = await resolveBlueprintForScope({
        category: "certificate",
        level,
      });
      scopeKey = buildDropProfileScopeKey({
        category: "certificate",
        level,
      });
    }

    if (!blueprint || !blueprint.enabledForGeneration) {
      return Response.json(
        {
          ok: false,
          error: "Chưa mở thi mô phỏng cho phạm vi đã chọn.",
        },
        { status: 409 },
      );
    }

    const skillScope: SkillScope =
      category === "school" ? "full" : parseSkillScope(body.skillScope);
    const scopedBlueprint = deriveScopedBlueprint(blueprint, skillScope);
    if (!scopedBlueprint) {
      return Response.json(
        {
          ok: false,
          error: "Phạm vi kỹ năng này không được hỗ trợ cho khung đề đã chọn.",
        },
        { status: 400 },
      );
    }

    const persistenceReady = await isGeneratedExamPersistenceAvailable();
    if (!persistenceReady) {
      return Response.json(
        {
          ok: false,
          error:
            "Không thể khởi tạo bài thi mô phỏng: hệ thống lưu trữ chưa sẵn sàng.",
        },
        { status: 503 },
      );
    }

    const startedAt = new Date().toISOString();
    const expiresAt = computeAttemptExpiresAt(
      startedAt,
      scopedBlueprint.durationMin,
    );

    // Branch A: Anonymous Exam Simulation (all 3 fields empty)
    if (isAnonymous) {
      const recentSourceExamIds = await fetchRecentGeneratedSourceExamIds(
        blueprint.blueprintId,
        null,
        2,
      );
      const compiled = await compileAndPersistBlueprint(blueprint.blueprintId, {
        persist: true,
        requireVerifiedOnly: true,
        skillScope,
        recentSourceExamIds,
        sessionLock: {
          sessionMode: "practice",
          compositionMode: "generated",
          teacherId: null,
          studentName: null,
          studentClass: null,
          startedAt,
          expiresAt,
        },
      });

      if (!compiled.ok) {
        return Response.json(
          {
            ok: false,
            error:
              "Ngân hàng câu hỏi đã xác minh chưa đủ để tạo đề thi mô phỏng lúc này.",
            details: compiled.errors,
          },
          { status: 422 },
        );
      }

      if (compiled.persistence.status !== "saved") {
        return Response.json(
          {
            ok: false,
            error:
              "Không thể lưu đề thi mô phỏng lên máy chủ. Vui lòng thử lại sau.",
          },
          { status: 503 },
        );
      }

      const { instance } = compiled.outcome;
      const anonymousSimulationToken = createAnonymousSimulationToken({
        generatedId: instance.generatedId,
        blueprintId: instance.blueprintId,
        blueprintVersion: instance.blueprintVersion,
        skillScope,
        sessionMode: "practice",
        compositionMode: "generated",
        startedAt,
      });

      return Response.json({
        ok: true,
        simulationMode: "anonymous",
        skillScope,
        generatedId: instance.generatedId,
        blueprintId: instance.blueprintId,
        blueprintVersion: instance.blueprintVersion,
        anonymousSimulationToken,
        exam: stripAnswerKeysForClient(instance.resolvedExam),
      });
    }

    // Branch B: Teacher-Associated Exam Simulation (all 3 fields required)
    const studentFields = parseTestModeStudentFields({
      studentName: body.studentName,
      className: body.className,
      reportCode: body.reportCode,
    });
    if (!studentFields) {
      return Response.json(
        {
          ok: false,
          error:
            "Vui lòng điền đầy đủ Họ và tên, Lớp và Mã nộp bài để nộp kết quả cho giáo viên, hoặc bỏ trống cả 3 ô để thi mô phỏng tự luyện.",
        },
        { status: 400 },
      );
    }

    const reportCode = normalizeReportCode(studentFields.reportCode);
    if (!reportCode) {
      return Response.json(
        {
          ok: false,
          error:
            "Mã không hợp lệ. Vui lòng kiểm tra lại. / Invalid code. Please check and try again.",
        },
        { status: 400 },
      );
    }

    const teacher = await findPublicTeacherByCode(reportCode);
    if (!teacher) {
      return Response.json(
        {
          ok: false,
          error:
            "Mã không hợp lệ. Vui lòng kiểm tra lại. / Invalid code. Please check and try again.",
        },
        { status: 404 },
      );
    }

    const [savedDropProfile, recentSourceExamIds]: [
      TeacherDropProfileConfig | null,
      string[],
    ] = await Promise.all([
      readTeacherDropProfileFromSupabase(teacher.id, scopeKey),
      fetchRecentGeneratedSourceExamIds(blueprint.blueprintId, teacher.id, 3),
    ]);

    // Strict Teacher-Directed allowlist: missing profile means ALL sources OFF (weight 0).
    // Never fall back to globally available sources when a teacher has no enabled sources.
    const dropProfile: TeacherDropProfileConfig = savedDropProfile ?? {
      scopeKey,
      version: 0,
      sourceWeights: {},
    };

    const compiled = await compileAndPersistBlueprint(blueprint.blueprintId, {
      persist: true,
      requireVerifiedOnly: true,
      skillScope,
      dropProfile,
      recentSourceExamIds,
      sessionLock: {
        sessionMode: "test",
        compositionMode: "generated",
        teacherId: teacher.id,
        studentName: studentFields.studentName,
        studentClass: studentFields.className,
        startedAt,
        expiresAt,
        dropProfile,
      },
    });

    if (!compiled.ok) {
      const enabledCount = Object.values(dropProfile.sourceWeights).filter(
        (w) => w === 1 || w === 3,
      ).length;
      return Response.json(
        {
          ok: false,
          code: "INSUFFICIENT_CONTENT",
          error:
            enabledCount === 0
              ? "Giáo viên chưa bật đề nguồn nào trong Bộ điều khiển SIMULACRUM cho phạm vi này. Vui lòng báo giáo viên bật nguồn đề."
              : "Phạm vi sinh đề của giáo viên hiện không đủ nguồn câu hỏi hợp lệ để tạo đề theo khung đề chuẩn. Vui lòng báo giáo viên điều chỉnh Bộ điều khiển SIMULACRUM.",
          details: compiled.errors,
        },
        { status: 422 },
      );
    }

    if (compiled.persistence.status !== "saved") {
      return Response.json(
        {
          ok: false,
          error:
            "Không thể lưu đề thi mô phỏng lên máy chủ. Vui lòng thử lại sau.",
        },
        { status: 503 },
      );
    }

    const { instance } = compiled.outcome;
    const rankedSessionToken = createRankedSessionToken({
      generatedId: instance.generatedId,
      blueprintId: instance.blueprintId,
      blueprintVersion: instance.blueprintVersion,
      skillScope,
      teacherId: teacher.id,
      studentName: studentFields.studentName,
      studentClass: studentFields.className,
      sessionMode: "test",
      compositionMode: "generated",
      startedAt,
    });

    return Response.json({
      ok: true,
      simulationMode: "teacher",
      skillScope,
      generatedId: instance.generatedId,
      blueprintId: instance.blueprintId,
      blueprintVersion: instance.blueprintVersion,
      rankedSessionToken,
      teacher,
      exam: stripAnswerKeysForClient(instance.resolvedExam),
    });
  } catch (error) {
    console.error("[ranked/start] POST failed:", error);
    return Response.json(
      {
        ok: false,
        error: "Không thể khởi tạo bài thi mô phỏng. Vui lòng thử lại.",
      },
      { status: 500 },
    );
  }
}
