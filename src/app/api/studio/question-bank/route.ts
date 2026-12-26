import { evaluateBlueprintFeasibility } from "@/lib/modular/compiler";
import { buildClassificationCoverageReport } from "@/lib/modular/registry";
import {
  CONTROLLED_TAXONOMY,
  validateControlledTags,
} from "@/lib/modular/taxonomy";
import type {
  EditorialDifficulty,
  MetadataAuditStatus,
} from "@/lib/modular/types";
import {
  loadActiveBlueprints,
  loadQuestionBankRegistry,
} from "@/lib/server/modularRuntime";
import { updateQuestionMetadataInSupabase } from "@/lib/server/modularStore";
import { isSupabaseConfigured } from "@/lib/server/supabase";
import {
  requireAuthenticatedTeacher,
  studioUnauthorizedResponse,
} from "@/lib/server/studioAuth";
import { asPlainObject, normalizeText, parseJsonBody } from "@/lib/server/validation";

/**
 * Only explicitly configured curator emails may mutate global Question Bank
 * metadata. Ordinary teacher accounts retain read-only browse & preview access.
 */
function isQuestionBankCurator(email: string | null | undefined): boolean {
  if (!email) return false;
  const raw = process.env.STUDIO_CURATOR_EMAILS?.trim();
  if (!raw) return false;
  const allowed = raw
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(email.trim().toLowerCase());
}

const VALID_DIFFICULTIES = new Set<EditorialDifficulty>([
  "easy",
  "medium",
  "hard",
  "unclassified",
]);

const VALID_STATUSES = new Set<MetadataAuditStatus>([
  "unclassified",
  "classified",
  "needs_review",
  "verified",
]);

export async function GET() {
  const teacher = await requireAuthenticatedTeacher();
  if (!teacher) return studioUnauthorizedResponse();

  const [registry, activeBlueprints] = await Promise.all([
    loadQuestionBankRegistry(),
    loadActiveBlueprints(),
  ]);
  const coverage = buildClassificationCoverageReport(registry);
  const canEditMetadata = isQuestionBankCurator(teacher.email);

  const questions = registry.questions.map((record) => {
    const sourceKey = `${record.source.level}:${record.source.examId}`;
    const sourceExam = registry.sourceExams.get(sourceKey)?.exam;
    const sourcePart = sourceExam?.parts.find(
      (p) => p.id === record.source.partId,
    );
    const sourceQuestion = sourcePart?.questions.find(
      (q) => q.id === record.source.questionId,
    );

    return {
      ...record,
      examTitle: sourceExam?.title ?? record.source.examId,
      partTitle: sourcePart?.title ?? record.source.partId,
      promptPreview: sourceQuestion?.prompt ?? "",
    };
  });

  const modules = registry.modules.map((mod) => {
    const sourceKey = `${mod.source.level}:${mod.source.examId}`;
    const sourceExam = registry.sourceExams.get(sourceKey)?.exam;
    const sourcePart = sourceExam?.parts.find((p) => p.id === mod.source.partId);

    return {
      ...mod,
      examTitle: sourceExam?.title ?? mod.source.examId,
      instructionPreview: sourcePart?.instruction ?? "",
      passagePreview: sourcePart?.passage
        ? sourcePart.passage.slice(0, 260)
        : null,
    };
  });

  const blueprints = activeBlueprints.map((bp) => ({
    blueprint: bp,
    feasibility: evaluateBlueprintFeasibility(bp, registry),
  }));

  const sources = [...registry.sourceExams.entries()]
    .map(([sourceKey, entry]) => {
      const mods = registry.modules.filter(
        (m) =>
          m.source.level === entry.exam.level && m.source.examId === entry.exam.id,
      );
      const qs = registry.questions.filter(
        (q) =>
          q.source.level === entry.exam.level && q.source.examId === entry.exam.id,
      );
      const verifiedModuleCount = mods.filter(
        (m) => m.auditStatus === "verified",
      ).length;
      const verifiedQuestionCount = qs.filter(
        (q) => q.auditStatus === "verified",
      ).length;
      const status = entry.exam.status ?? "published";
      return {
        sourceKey,
        examId: entry.exam.id,
        level: entry.exam.level,
        category: entry.exam.category ?? (entry.exam.level === "school" ? "school" : "certificate"),
        grade: entry.exam.grade ?? null,
        semester: entry.exam.semester ?? null,
        title: entry.exam.title,
        status,
        moduleCount: mods.length,
        verifiedModuleCount,
        questionCount: qs.length,
        verifiedQuestionCount,
        fullyApproved:
          status === "published" &&
          mods.length > 0 &&
          verifiedModuleCount === mods.length &&
          verifiedQuestionCount === qs.length,
      };
    })
    .sort((a, b) => a.sourceKey.localeCompare(b.sourceKey));

  return Response.json({
    canEditMetadata,
    supabaseConfigured: isSupabaseConfigured(),
    coverage,
    taxonomy: CONTROLLED_TAXONOMY,
    questions,
    modules,
    blueprints,
    sources,
  });
}

export async function PATCH(request: Request) {
  const teacher = await requireAuthenticatedTeacher();
  if (!teacher) return studioUnauthorizedResponse();

  if (!isQuestionBankCurator(teacher.email)) {
    return Response.json(
      {
        error:
          "Tài khoản giáo viên chỉ có quyền xem. Chỉ quản trị nội dung (curator) mới được chỉnh sửa metadata ngân hàng câu hỏi.",
      },
      { status: 403 },
    );
  }

  if (!isSupabaseConfigured()) {
    return Response.json(
      { error: "Supabase chưa được cấu hình." },
      { status: 503 },
    );
  }

  const parsed = await parseJsonBody(request);
  const body = asPlainObject(parsed);
  if (!body) {
    return Response.json({ error: "Dữ liệu không hợp lệ." }, { status: 400 });
  }

  const bankId = normalizeText(body.bankId, 200);
  if (!bankId) {
    return Response.json({ error: "Thiếu bankId." }, { status: 400 });
  }

  const rawTags = Array.isArray(body.taxonomyTags)
    ? body.taxonomyTags.filter((t): t is string => typeof t === "string")
    : [];
  const { valid: validTags, invalid: invalidTags } = validateControlledTags(rawTags);
  if (invalidTags.length > 0) {
    return Response.json(
      { error: `Tag không nằm trong taxonomy chuẩn: ${invalidTags.join(", ")}` },
      { status: 400 },
    );
  }

  const difficulty = normalizeText(body.difficulty, 32) as EditorialDifficulty;
  if (!VALID_DIFFICULTIES.has(difficulty)) {
    return Response.json({ error: "Độ khó không hợp lệ." }, { status: 400 });
  }

  const auditStatus = normalizeText(body.auditStatus, 32) as MetadataAuditStatus;
  if (!VALID_STATUSES.has(auditStatus)) {
    return Response.json(
      { error: "Trạng thái phân loại không hợp lệ." },
      { status: 400 },
    );
  }

  const outcome = await updateQuestionMetadataInSupabase({
    bankId,
    taxonomyTags: validTags,
    difficulty,
    auditStatus,
    actor: teacher.email ?? teacher.id,
  });

  if (outcome.status !== "saved") {
    return Response.json(
      { error: outcome.detail ?? "Không thể lưu cập nhật metadata vào Supabase." },
      { status: 500 },
    );
  }

  return Response.json({
    ok: true,
    bankId,
    taxonomyTags: validTags,
    difficulty,
    auditStatus,
  });
}
