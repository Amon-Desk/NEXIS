import { findBuiltinBlueprint } from "@/lib/modular/blueprints";
import {
  compileExamFromBlueprint,
  evaluateBlueprintFeasibility,
} from "@/lib/modular/compiler";
import type { ExamBlueprint } from "@/lib/modular/types";
import { loadQuestionBankRegistry } from "@/lib/server/modularRuntime";
import {
  requireAuthenticatedTeacher,
  studioUnauthorizedResponse,
} from "@/lib/server/studioAuth";
import { asPlainObject, normalizeText, parseJsonBody } from "@/lib/server/validation";

/**
 * Dry-run blueprint preview for Teacher Studio.
 * Never persists to Supabase and never modifies source JSON files.
 */
export async function POST(request: Request) {
  const teacher = await requireAuthenticatedTeacher();
  if (!teacher) return studioUnauthorizedResponse();

  const parsed = await parseJsonBody(request);
  const body = asPlainObject(parsed);
  if (!body) {
    return Response.json({ ok: false, errors: ["Dữ liệu không hợp lệ."] }, { status: 400 });
  }

  const blueprintId = normalizeText(body.blueprintId, 120);
  const baseBlueprint = findBuiltinBlueprint(blueprintId);
  if (!baseBlueprint) {
    return Response.json(
      { ok: false, errors: [`Không tìm thấy blueprint "${blueprintId}".`] },
      { status: 404 },
    );
  }

  const partCountOverrides = asPlainObject(body.partCounts);
  const effectiveBlueprint: ExamBlueprint = {
    ...baseBlueprint,
    parts: baseBlueprint.parts.map((rule) => {
      if (rule.compositionMode === "atomic" || !partCountOverrides) return rule;
      const override = partCountOverrides[rule.id];
      if (typeof override === "number" && Number.isInteger(override) && override >= 1 && override <= 50) {
        return { ...rule, count: override };
      }
      return rule;
    }),
  };

  const registry = await loadQuestionBankRegistry();
  const feasibility = evaluateBlueprintFeasibility(effectiveBlueprint, registry);
  const seed = normalizeText(body.seed, 64) || undefined;
  const compiled = compileExamFromBlueprint(effectiveBlueprint, registry, { seed });

  if (!compiled.ok) {
    return Response.json(
      { ok: false, feasibility, errors: compiled.errors },
      { status: 422 },
    );
  }

  return Response.json({
    ok: true,
    feasibility,
    provenance: compiled.instance.provenance,
    resolvedExam: compiled.instance.resolvedExam,
  });
}
