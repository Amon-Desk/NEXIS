import { BUILTIN_BLUEPRINTS } from "@/lib/modular/blueprints";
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
import { loadQuestionBankRegistry } from "@/lib/server/modularRuntime";
import { isNeonConfigured, neonTransaction } from "@/lib/server/neon";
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

  const registry = await loadQuestionBankRegistry();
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

  const blueprints = BUILTIN_BLUEPRINTS.map((bp) => ({
    blueprint: bp,
    feasibility: evaluateBlueprintFeasibility(bp, registry),
  }));

  return Response.json({
    canEditMetadata,
    neonConfigured: isNeonConfigured(),
    coverage,
    taxonomy: CONTROLLED_TAXONOMY,
    questions,
    modules,
    blueprints,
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

  if (!isNeonConfigured()) {
    return Response.json(
      { error: "Neon PostgreSQL chưa được cấu hình (thiếu NEON_DATABASE_URL)." },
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

  try {
    await neonTransaction([
      {
        query: `
          UPDATE question_bank
          SET taxonomy_tags = $2,
              difficulty = $3,
              audit_status = $4,
              stale = FALSE,
              verified_by = CASE WHEN $4 = 'verified' THEN $5 ELSE verified_by END,
              verified_at = CASE WHEN $4 = 'verified' THEN NOW() ELSE verified_at END,
              updated_at = NOW()
          WHERE bank_id = $1
        `,
        params: [bankId, validTags, difficulty, auditStatus, teacher.email ?? teacher.id],
      },
      {
        query: `
          INSERT INTO metadata_audit_log (entity_type, entity_id, new_status, actor, notes)
          VALUES ('question_bank', $1, $2, $3, $4)
        `,
        params: [
          bankId,
          auditStatus,
          teacher.email ?? teacher.id,
          `Updated tags=[${validTags.join(",")}] difficulty=${difficulty}`,
        ],
      },
    ]);

    return Response.json({ ok: true, bankId, taxonomyTags: validTags, difficulty, auditStatus });
  } catch (error) {
    console.error("[studio/question-bank] PATCH failed:", error);
    return Response.json(
      { error: "Không thể lưu cập nhật metadata vào Neon." },
      { status: 500 },
    );
  }
}
