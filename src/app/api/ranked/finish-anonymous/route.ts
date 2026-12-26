import { gradeExam } from "@/lib/grading";
import { resolveSkillScopeFromProvenance } from "@/lib/modular/skillScopes";
import { buildAnswerReview } from "@/lib/review";
import { verifyAnonymousSimulationToken } from "@/lib/server/auth";
import {
  disposeGeneratedExamFromSupabase,
  readGeneratedExamRecordFromSupabase,
} from "@/lib/server/modularStore";
import { asPlainObject, parseJsonBody } from "@/lib/server/validation";
import type { UserAnswersMap } from "@/types/exam";

/**
 * Grades an Anonymous Exam Simulation (`sessionMode: "practice"`,
 * `compositionMode: "generated"`) against its persisted Exam Instance.
 *
 * - Never writes to `exam_results` and never reports to any teacher.
 * - Returns objective score, full post-submission answer review, and verified
 *   explanations where available.
 * - Marks subjective writing responses as `ungraded` (not awaiting a teacher).
 */
export async function POST(request: Request) {
  try {
    const parsed = await parseJsonBody(request);
    const body = asPlainObject(parsed);
    if (!body) {
      return Response.json(
        { ok: false, error: "Dữ liệu nộp bài mô phỏng không hợp lệ." },
        { status: 400 },
      );
    }

    const tokenRaw =
      typeof body.anonymousSimulationToken === "string"
        ? body.anonymousSimulationToken.trim()
        : "";
    const token = verifyAnonymousSimulationToken(tokenRaw);
    if (
      !token ||
      token.sessionMode !== "practice" ||
      token.compositionMode !== "generated"
    ) {
      return Response.json(
        {
          ok: false,
          error:
            "Phiên thi mô phỏng không hợp lệ hoặc đã hết hạn. Vui lòng bắt đầu lại từ trang chủ.",
        },
        { status: 403 },
      );
    }

    const record = await readGeneratedExamRecordFromSupabase(token.generatedId);
    if (!record || record.teacher_id !== null || record.session_mode !== "practice") {
      return Response.json(
        {
          ok: false,
          error: "Không tìm thấy đề thi mô phỏng cho phiên làm bài này hoặc phiên đã kết thúc.",
        },
        { status: 404 },
      );
    }

    // Single-use & TTL enforcement: completed, expired, or abandoned attempts cannot be reused.
    const expiresAtMs = record.expires_at ? Date.parse(record.expires_at) : Number.NaN;
    if (
      record.attempt_status &&
      record.attempt_status !== "active"
    ) {
      return Response.json(
        {
          ok: false,
          error: "Phiên thi mô phỏng này đã kết thúc và không thể nộp lại.",
        },
        { status: 409 },
      );
    }
    if (Number.isFinite(expiresAtMs) && Date.now() > expiresAtMs) {
      await disposeGeneratedExamFromSupabase(record.generated_id);
      return Response.json(
        {
          ok: false,
          error: "Phiên thi mô phỏng đã hết hạn. Vui lòng bắt đầu một lượt thi mới.",
        },
        { status: 410 },
      );
    }

    const answers = (asPlainObject(body.answers) ?? {}) as UserAnswersMap;
    const grade = gradeExam(record.resolved_exam, answers);
    const review = buildAnswerReview(record.resolved_exam, answers, {
      isAnonymous: true,
    });

    const submittedAtMs = Date.now();
    const startedAtMs = Date.parse(record.started_at ?? token.startedAt);
    const maxDurationSec = Math.max(1, record.resolved_exam.durationMin * 60);
    const durationSec = Number.isFinite(startedAtMs)
      ? Math.min(
          maxDurationSec,
          Math.max(0, Math.round((submittedAtMs - startedAtMs) / 1000)),
        )
      : maxDurationSec;

    const percentage =
      grade.objectiveTotal > 0
        ? Math.round((grade.objectiveScore / grade.objectiveTotal) * 10000) / 100
        : 0;

    const authoritativeSkillScope =
      token.skillScope ?? resolveSkillScopeFromProvenance(record.provenance);

    // Disposable lifecycle: immediately dispose of the temporary server-side
    // exam payload once grading and session-only review construction finish.
    await disposeGeneratedExamFromSupabase(record.generated_id);

    return Response.json({
      ok: true,
      result: {
        generatedId: record.generated_id,
        blueprintId: record.blueprint_id,
        blueprintVersion: record.blueprint_version,
        skillScope: authoritativeSkillScope,
        score: grade.objectiveScore,
        total: grade.objectiveTotal,
        percentage,
        durationSec,
        wrongQuestions: grade.wrongQuestions,
        subjectiveCount: grade.subjectiveCount,
        review,
      },
    });
  } catch (error) {
    console.error("[ranked/finish-anonymous] POST failed:", error);
    return Response.json(
      { ok: false, error: "Không thể chấm bài thi mô phỏng lúc này." },
      { status: 500 },
    );
  }
}
