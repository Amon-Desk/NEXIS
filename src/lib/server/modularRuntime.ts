import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import {
  CERTIFICATE_LEVELS,
  formatSchoolScope,
  isLevelId,
} from "@/lib/category";
import { validateExamQuestions } from "@/lib/examValidate";
import {
  BUILTIN_BLUEPRINTS,
  estimateBlueprintQuestionCount,
  findBlueprintForScope,
  findBuiltinBlueprint,
} from "@/lib/modular/blueprints";
import {
  compileExamFromBlueprint,
  evaluateBlueprintFeasibility,
  type CompileOptions,
  type CompileOutcome,
} from "@/lib/modular/compiler";
import {
  buildRegistryFromExams,
  type SourceExamInput,
} from "@/lib/modular/registry";
import { isExamDataShape, type RegistrySnapshot } from "@/lib/modular/types";
import { listExamOverrideRows } from "@/lib/server/examOverrides";
import {
  fetchVerifiedAuditHashesFromSupabase,
  isGeneratedExamPersistenceAvailable,
  saveGeneratedExamToSupabase,
  syncBlueprintsToSupabase,
  syncRegistryToSupabase,
  syncTaxonomyToSupabase,
  type GeneratedExamSessionLock,
  type PersistenceOutcome,
} from "@/lib/server/modularStore";
import type { RankedAvailabilityResponse } from "@/lib/types/hub";
import type {
  CertificateLevelId,
  ExamData,
  LevelId,
  SchoolGrade,
  SchoolSemester,
} from "@/types/exam";

const ALL_LEVEL_IDS: readonly LevelId[] = [
  ...CERTIFICATE_LEVELS.map((l) => l.id),
  "school",
];

function examsRoot(): string {
  return path.join(process.cwd(), "data", "exams");
}

/**
 * Loads all valid ExamData files across bundled JSON files and Supabase
 * runtime overrides (overrides win for the same `${level}:${id}`).
 */
export async function loadAllAuthoritativeExams(): Promise<SourceExamInput[]> {
  const byKey = new Map<string, SourceExamInput>();

  // 1. Bundled JSON files
  for (const level of ALL_LEVEL_IDS) {
    let fileNames: string[];
    try {
      const entries = await readdir(path.join(examsRoot(), level), {
        withFileTypes: true,
      });
      fileNames = entries
        .filter((e) => e.isFile() && e.name.endsWith(".json"))
        .map((e) => e.name)
        .sort();
    } catch {
      continue;
    }

    for (const fileName of fileNames) {
      try {
        const raw = await readFile(
          path.join(examsRoot(), level, fileName),
          "utf8",
        );
        const parsed: unknown = JSON.parse(raw);
        if (!isExamDataShape(parsed)) continue;
        if (validateExamQuestions(parsed).length > 0) continue;
        const exam: ExamData = { ...parsed, level };
        byKey.set(`${level}:${exam.id}`, { exam, origin: "bundled" });
      } catch {
        continue;
      }
    }
  }

  // 2. Runtime overrides from Supabase (if configured)
  const overrides = await listExamOverrideRows();
  for (const row of overrides) {
    if (!isLevelId(row.level)) continue;
    if (!isExamDataShape(row.data)) continue;
    if (validateExamQuestions(row.data).length > 0) continue;
    const exam: ExamData = { ...row.data, level: row.level };
    byKey.set(`${row.level}:${exam.id}`, { exam, origin: "override" });
  }

  return [...byKey.values()];
}

/**
 * Builds the live Question Bank & Part Module registry from all source exams
 * and hydrates verified audit statuses from Supabase when configured.
 */
export async function loadQuestionBankRegistry(): Promise<RegistrySnapshot> {
  const [sources, verified] = await Promise.all([
    loadAllAuthoritativeExams(),
    fetchVerifiedAuditHashesFromSupabase(),
  ]);
  const snapshot = buildRegistryFromExams(sources);

  if (verified.verifiedModules.size > 0 || verified.verifiedQuestions.size > 0) {
    for (const mod of snapshot.modules) {
      const verifiedHash = verified.verifiedModules.get(mod.moduleId);
      if (verifiedHash && verifiedHash === mod.source.sourceHash) {
        mod.auditStatus = "verified";
      }
    }
    for (const q of snapshot.questions) {
      const verifiedHash = verified.verifiedQuestions.get(q.bankId);
      if (verifiedHash && verifiedHash === q.source.sourceHash) {
        q.auditStatus = "verified";
      }
    }
    const modById = new Map(snapshot.modules.map((m) => [m.moduleId, m]));
    for (const paper of snapshot.paperModules) {
      const allPartsVerified =
        paper.partModuleIds.length > 0 &&
        paper.partModuleIds.every(
          (id) => modById.get(id)?.auditStatus === "verified",
        );
      if (allPartsVerified) {
        paper.auditStatus = "verified";
      }
    }
  }

  return snapshot;
}

export type RankedScopeInput =
  | { category: "certificate"; level: CertificateLevelId }
  | { category: "school"; grade: SchoolGrade; semester: SchoolSemester };

function scopeDisplayLabel(scope: RankedScopeInput): string {
  if (scope.category === "school") {
    return formatSchoolScope(scope.grade, scope.semester);
  }
  const found = CERTIFICATE_LEVELS.find((l) => l.id === scope.level);
  return found?.label ?? scope.level.toUpperCase();
}

/**
 * Evaluates all four strict Ranked Test availability gates (Section 7):
 * 1. A compatible Blueprint exists for the active Hub scope.
 * 2. The Blueprint is enabled for generation (`enabledForGeneration === true`).
 * 3. The verified Question Bank pool satisfies every Blueprint requirement.
 * 4. Generated Exam Instance persistence in Supabase is available.
 *
 * Never falls back to fixed exams, unverified modules, or other pools.
 */
export async function evaluateRankedAvailability(
  scope: RankedScopeInput,
): Promise<RankedAvailabilityResponse> {
  const scopeLabel = scopeDisplayLabel(scope);
  const blueprint = findBlueprintForScope(
    scope.category === "school"
      ? {
          category: "school",
          level: "school",
          grade: scope.grade,
          semester: scope.semester,
        }
      : { category: "certificate", level: scope.level },
  );

  if (!blueprint) {
    return {
      available: false,
      reason: "Chưa có khung đề thi mô phỏng cho phạm vi này.",
      scopeLabel,
      blueprint: null,
    };
  }

  const [registry, persistenceAvailable] = await Promise.all([
    loadQuestionBankRegistry(),
    isGeneratedExamPersistenceAvailable(),
  ]);

  const questionCount = estimateBlueprintQuestionCount(
    blueprint,
    registry.modules,
    registry.paperModules,
  );
  const blueprintSummary = {
    blueprintId: blueprint.blueprintId,
    version: blueprint.version,
    title: blueprint.title,
    category: blueprint.category,
    level: blueprint.level,
    grade: blueprint.grade ?? null,
    semester: blueprint.semester ?? null,
    curriculum: blueprint.curriculum ?? null,
    durationMin: blueprint.durationMin,
    questionCount,
    enabledForGeneration: blueprint.enabledForGeneration,
  };

  if (!blueprint.enabledForGeneration) {
    return {
      available: false,
      reason: "Khung đề thi mô phỏng cho phạm vi này chưa được mở.",
      scopeLabel,
      blueprint: blueprintSummary,
    };
  }

  if (!persistenceAvailable) {
    return {
      available: false,
      reason: "Hệ thống lưu trữ đề thi mô phỏng chưa sẵn sàng.",
      scopeLabel,
      blueprint: blueprintSummary,
    };
  }

  const feasibility = evaluateBlueprintFeasibility(blueprint, registry);
  if (!feasibility.verifiedPoolFeasible) {
    return {
      available: false,
      reason: "Ngân hàng câu hỏi đã xác minh chưa đủ để tổ hợp đề thi.",
      scopeLabel,
      blueprint: blueprintSummary,
    };
  }

  return {
    available: true,
    scopeLabel,
    blueprint: blueprintSummary,
  };
}

/** Syncs controlled taxonomy, blueprints, and source metadata into Supabase. */
export async function syncModularCatalogToSupabase(): Promise<{
  taxonomy: PersistenceOutcome;
  blueprints: PersistenceOutcome;
  registry: PersistenceOutcome;
  summary: { sources: number; modules: number; questions: number };
}> {
  const snapshot = await loadQuestionBankRegistry();
  const taxonomy = await syncTaxonomyToSupabase();
  const blueprints = await syncBlueprintsToSupabase(BUILTIN_BLUEPRINTS);
  const registry = await syncRegistryToSupabase(snapshot);

  return {
    taxonomy,
    blueprints,
    registry,
    summary: {
      sources: snapshot.sourceCount,
      modules: snapshot.moduleCount,
      questions: snapshot.questionCount,
    },
  };
}

/** Compiles a built-in blueprint and optionally persists the snapshot to Supabase. */
export async function compileAndPersistBlueprint(
  blueprintId: string,
  options: CompileOptions & {
    persist?: boolean;
    sessionLock?: GeneratedExamSessionLock;
  } = {},
): Promise<
  | {
      ok: true;
      outcome: Extract<CompileOutcome, { ok: true }>;
      persistence: PersistenceOutcome;
    }
  | { ok: false; errors: string[] }
> {
  const blueprint = findBuiltinBlueprint(blueprintId);
  if (!blueprint) {
    return {
      ok: false,
      errors: [`Unknown blueprint "${blueprintId}".`],
    };
  }

  const registry = await loadQuestionBankRegistry();
  const compiled = compileExamFromBlueprint(blueprint, registry, options);
  if (!compiled.ok) {
    return compiled;
  }

  const persistence: PersistenceOutcome =
    options.persist === false
      ? { status: "unconfigured", detail: "Persistence skipped by request." }
      : await saveGeneratedExamToSupabase(
          compiled.instance,
          options.sessionLock,
        );

  return {
    ok: true,
    outcome: compiled,
    persistence,
  };
}
