import {
  isCertificateLevelId,
  parseSchoolGrade,
  parseSchoolSemester,
} from "@/lib/category";
import { parseTestModeStudentFields } from "@/lib/examLobby";
import { findBlueprintForScope } from "@/lib/modular/blueprints";
import { stripAnswerKeysForClient } from "@/lib/modular/sanitize";
import { createRankedSessionToken } from "@/lib/server/auth";
import { compileAndPersistBlueprint } from "@/lib/server/modularRuntime";
import { isGeneratedExamPersistenceAvailable } from "@/lib/server/modularStore";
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
 * Starts a dedicated Ranked Test session:
 * 1. Validates required student fields (Full name, Class, Submission code).
 * 2. Resolves active teacher from submission code.
 * 3. Resolves and verifies the active Blueprint for the Hub scope.
 * 4. Compiles a unique Exam Instance from verified-only Question Bank modules.
 * 5. Persists the immutable Exam Instance with locked session/teacher metadata.
 * 6. Strips all answer keys & explanations before returning ExamData to client.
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
        { ok: false, error: "Dữ liệu khởi tạo bài thi không hợp lệ." },
        { status: 400 },
      );
    }

    // Strictly require all 3 fields; never allow anonymous ranked sessions.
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
            "Vui lòng điền đầy đủ Họ và tên, Lớp và Mã nộp bài để bắt đầu thi xếp hạng.",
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

    // Resolve strict Blueprint scope — never generate outside active selection.
    const category = body.category === "school" ? "school" : "certificate";
    let blueprint = null;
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
      blueprint = findBlueprintForScope({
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
      blueprint = findBlueprintForScope({
        category: "certificate",
        level,
      });
    }

    if (!blueprint || !blueprint.enabledForGeneration) {
      return Response.json(
        {
          ok: false,
          error: "Chưa mở thi xếp hạng cho phạm vi đã chọn.",
        },
        { status: 409 },
      );
    }

    const persistenceReady = await isGeneratedExamPersistenceAvailable();
    if (!persistenceReady) {
      return Response.json(
        {
          ok: false,
          error:
            "Không thể khởi tạo bài thi xếp hạng: hệ thống lưu trữ chưa sẵn sàng.",
        },
        { status: 503 },
      );
    }

    const startedAt = new Date().toISOString();
    const compiled = await compileAndPersistBlueprint(blueprint.blueprintId, {
      persist: true,
      requireVerifiedOnly: true,
      sessionLock: {
        sessionMode: "test",
        compositionMode: "generated",
        teacherId: teacher.id,
        studentName: studentFields.studentName,
        studentClass: studentFields.className,
        startedAt,
      },
    });

    if (!compiled.ok) {
      return Response.json(
        {
          ok: false,
          error:
            "Ngân hàng câu hỏi đã xác minh chưa đủ để tạo đề thi xếp hạng lúc này.",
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
            "Không thể lưu đề thi xếp hạng lên máy chủ. Vui lòng thử lại sau.",
        },
        { status: 503 },
      );
    }

    const { instance } = compiled.outcome;
    const rankedSessionToken = createRankedSessionToken({
      generatedId: instance.generatedId,
      blueprintId: instance.blueprintId,
      blueprintVersion: instance.blueprintVersion,
      teacherId: teacher.id,
      studentName: studentFields.studentName,
      studentClass: studentFields.className,
      sessionMode: "test",
      compositionMode: "generated",
      startedAt,
    });

    // Remove all answer keys & explanations before delivering ExamData to client.
    const sanitizedExam = stripAnswerKeysForClient(instance.resolvedExam);

    return Response.json({
      ok: true,
      generatedId: instance.generatedId,
      blueprintId: instance.blueprintId,
      blueprintVersion: instance.blueprintVersion,
      rankedSessionToken,
      teacher,
      exam: sanitizedExam,
    });
  } catch (error) {
    console.error("[ranked/start] POST failed:", error);
    return Response.json(
      {
        ok: false,
        error: "Không thể khởi tạo bài thi xếp hạng. Vui lòng thử lại.",
      },
      { status: 500 },
    );
  }
}
