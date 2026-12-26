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
} from "@/lib/modular/blueprints";
import {
  compileExamFromBlueprint,
  evaluateBlueprintFeasibility,
  resolveBlueprintReadinessState,
  type CompileOptions,
  type CompileOutcome,
} from "@/lib/modular/compiler";
import {
  buildRegistryFromExams,
  type SourceExamInput,
} from "@/lib/modular/registry";
import {
  deriveScopedBlueprint,
  getSupportedSkillScopesForBlueprint,
  SKILL_SCOPE_LABELS,
} from "@/lib/modular/skillScopes";
import {
  buildDropProfileScopeKey,
  isExamDataShape,
  type BlueprintFeasibilityReport,
  type ExamBlueprint,
  type RegistrySnapshot,
  type SimulacrumAvailabilityState,
  type SkillScope,
  type TeacherDropProfileConfig,
} from "@/lib/modular/types";
import { listExamOverrideRows } from "@/lib/server/examOverrides";
import {
  fetchBlueprintsFromSupabase,
  fetchVerifiedAuditHashesFromSupabase,
  isGeneratedExamPersistenceAvailable,
  saveGeneratedExamToSupabase,
  syncBlueprintsToSupabase,
  syncRegistryToSupabase,
  syncTaxonomyToSupabase,
  type GeneratedExamSessionLock,
  type PersistenceOutcome,
} from "@/lib/server/modularStore";
import type {
  RankedAvailabilityResponse,
  ReadinessBlockingCode,
} from "@/lib/types/hub";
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
 * Loads active exam blueprints from Supabase `exam_blueprints` (latest active
 * version per `blueprintId`), falling back to `BUILTIN_BLUEPRINTS` when
 * Supabase is unconfigured, empty, or unavailable.
 */
export async function loadActiveBlueprints(): Promise<ExamBlueprint[]> {
  const fromDb = await fetchBlueprintsFromSupabase();
  if (fromDb && fromDb.length > 0) return fromDb;
  return [...BUILTIN_BLUEPRINTS];
}

/** Resolves a single active blueprint by ID from Supabase (with code fallback). */
export async function resolveBlueprintById(
  blueprintId: string,
): Promise<ExamBlueprint | null> {
  const blueprints = await loadActiveBlueprints();
  return blueprints.find((bp) => bp.blueprintId === blueprintId) ?? null;
}

/** Resolves the active blueprint matching a Hub scope from Supabase (with code fallback). */
export async function resolveBlueprintForScope(scope: {
  category: "certificate" | "school";
  level: string;
  grade?: number;
  semester?: number;
}): Promise<ExamBlueprint | null> {
  const blueprints = await loadActiveBlueprints();
  return (
    blueprints.find((bp) => {
      if (bp.category !== scope.category || bp.level !== scope.level) {
        return false;
      }
      if (scope.category === "school") {
        return bp.grade === scope.grade && bp.semester === scope.semester;
      }
      return true;
    }) ?? null
  );
}

/**
 * Loads all valid ExamData files across bundled JSON files and Supabase
 * runtime overrides (overrides win for the same `${level}:${id}`).
 * Pass `{ publishedOnly: true }` for SIMULACRUM / Question Bank pools so draft
 * exams are strictly excluded.
 */
export async function loadAllAuthoritativeExams(options?: {
  publishedOnly?: boolean;
}): Promise<SourceExamInput[]> {
  const byKey = new Map<string, SourceExamInput>();
  const publishedOnly = options?.publishedOnly === true;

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

  const all = [...byKey.values()];
  if (!publishedOnly) return all;
  return all.filter((entry) => (entry.exam.status ?? "published") === "published");
}

/**
 * Builds the live Question Bank & Part Module registry from authoritative source
 * exams and hydrates verified audit statuses from Supabase when configured.
 * Pass `{ publishedOnly: true }` for live SIMULACRUM availability and generation
 * so draft exams are strictly excluded from student-facing pools.
 */
export async function loadQuestionBankRegistry(options?: {
  publishedOnly?: boolean;
}): Promise<RegistrySnapshot> {
  const [sources, verified] = await Promise.all([
    loadAllAuthoritativeExams({ publishedOnly: options?.publishedOnly === true }),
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
  requestedSkillScope: SkillScope = "full",
): Promise<RankedAvailabilityResponse> {
  const scopeLabel = scopeDisplayLabel(scope);
  const effectiveSkillScope: SkillScope =
    scope.category === "school" ? "full" : requestedSkillScope;
  const blueprint = await resolveBlueprintForScope(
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
      state: "DISABLED",
      blockingCode: "NO_BLUEPRINT",
      skillScope: effectiveSkillScope,
      supportedSkillScopes: [{ id: "full", label: SKILL_SCOPE_LABELS.full }],
      reason: "Chưa cấu hình khung đề (Blueprint) SIMULACRUM cho phạm vi này.",
      scopeLabel,
      blueprint: null,
    };
  }

  const supportedIds = getSupportedSkillScopesForBlueprint(blueprint);
  const supportedSkillScopes = supportedIds.map((id) => ({
    id,
    label: SKILL_SCOPE_LABELS[id],
  }));
  const scopedBlueprint = deriveScopedBlueprint(blueprint, effectiveSkillScope);
  if (!scopedBlueprint) {
    return {
      available: false,
      state: "INVALID_CONFIGURATION",
      blockingCode: "INVALID_CONFIGURATION",
      skillScope: effectiveSkillScope,
      supportedSkillScopes,
      reason: `Phạm vi kỹ năng "${SKILL_SCOPE_LABELS[effectiveSkillScope]}" chưa được hỗ trợ cho khung đề này.`,
      scopeLabel,
      blueprint: null,
    };
  }

  const [registry, persistenceAvailable] = await Promise.all([
    loadQuestionBankRegistry({ publishedOnly: true }),
    isGeneratedExamPersistenceAvailable(),
  ]);

  const questionCount = estimateBlueprintQuestionCount(
    scopedBlueprint,
    registry.modules,
    registry.paperModules,
  );
  const blueprintSummary = {
    blueprintId: scopedBlueprint.blueprintId,
    version: scopedBlueprint.version,
    title: scopedBlueprint.title,
    category: scopedBlueprint.category,
    level: scopedBlueprint.level,
    grade: scopedBlueprint.grade ?? null,
    semester: scopedBlueprint.semester ?? null,
    curriculum: scopedBlueprint.curriculum ?? null,
    durationMin: scopedBlueprint.durationMin,
    questionCount,
    enabledForGeneration: scopedBlueprint.enabledForGeneration,
  };

  const feasibility = evaluateBlueprintFeasibility(scopedBlueprint, registry);
  const state = resolveBlueprintReadinessState(scopedBlueprint, feasibility, {
    persistenceAvailable,
    requireVerified: true,
  });

  if (state === "DISABLED") {
    return {
      available: false,
      state,
      blockingCode: "ADMIN_DISABLED",
      skillScope: effectiveSkillScope,
      supportedSkillScopes,
      reason: "Khung đề SIMULACRUM cho phạm vi này đang tắt ở cấp quản trị (enabled_for_generation = false).",
      scopeLabel,
      blueprint: blueprintSummary,
    };
  }

  if (state === "INVALID_CONFIGURATION") {
    return {
      available: false,
      state,
      blockingCode: "INVALID_CONFIGURATION",
      skillScope: effectiveSkillScope,
      supportedSkillScopes,
      reason: "Cấu hình khung đề thi mô phỏng không hợp lệ.",
      missingRequirements: feasibility.configurationErrors,
      scopeLabel,
      blueprint: blueprintSummary,
    };
  }

  if (state === "INSUFFICIENT_CONTENT") {
    const publishedInScope = [...registry.sourceExams.values()].filter((entry) => {
      if (scope.category === "school") {
        return (
          entry.exam.level === "school" &&
          entry.exam.grade === scope.grade &&
          entry.exam.semester === scope.semester
        );
      }
      return entry.exam.level === scope.level;
    }).length;

    let blockingCode: ReadinessBlockingCode;
    let reason: string;
    if (!persistenceAvailable) {
      blockingCode = "PERSISTENCE_UNAVAILABLE";
      reason = "Hệ thống lưu trữ phiên thi tạm chưa sẵn sàng.";
    } else if (publishedInScope === 0) {
      blockingCode = "NO_PUBLISHED_SOURCES";
      reason =
        "Chưa có đề nguồn nào ở trạng thái đã xuất bản (published) trong phạm vi này.";
    } else if (feasibility.feasible && !feasibility.verifiedPoolFeasible) {
      blockingCode = "AWAITING_EXAM_APPROVAL";
      reason = `Đã có ${publishedInScope} đề nguồn xuất bản đáp ứng khung đề nhưng chưa được curator duyệt cho SIMULACRUM.`;
    } else {
      blockingCode = "MISSING_BLUEPRINT_SLOTS";
      reason =
        "Nguồn đề đã xuất bản hiện chưa đáp ứng đủ các phần bắt buộc của khung đề.";
    }

    return {
      available: false,
      state,
      blockingCode,
      skillScope: effectiveSkillScope,
      supportedSkillScopes,
      reason,
      missingRequirements: feasibility.missingRequirements,
      scopeLabel,
      blueprint: blueprintSummary,
    };
  }

  return {
    available: true,
    state: "READY",
    skillScope: effectiveSkillScope,
    supportedSkillScopes,
    scopeLabel,
    blueprint: blueprintSummary,
  };
}

export interface TeacherReadinessResult {
  scopeLabel: string;
  state: SimulacrumAvailabilityState;
  available: boolean;
  enabledCount: number;
  priorityCount: number;
  reason?: string;
  missingRequirements: string[];
  feasibility: BlueprintFeasibilityReport | null;
}

/**
 * Evaluates SIMULACRUM readiness for a specific teacher's sparse allowlist.
 * Global READY never implies teacher-level READY: a teacher with 0 enabled
 * sources always receives INSUFFICIENT_CONTENT.
 */
export async function evaluateTeacherReadiness(
  scope: RankedScopeInput,
  teacherProfile: TeacherDropProfileConfig | null,
  options: { requireVerified?: boolean; skillScope?: SkillScope } = {},
): Promise<TeacherReadinessResult> {
  const scopeLabel = scopeDisplayLabel(scope);
  const effectiveSkillScope: SkillScope =
    scope.category === "school" ? "full" : (options.skillScope ?? "full");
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

  const effectiveProfile: TeacherDropProfileConfig = teacherProfile ?? {
    scopeKey,
    version: 0,
    sourceWeights: {},
  };

  let enabledCount = 0;
  let priorityCount = 0;
  for (const w of Object.values(effectiveProfile.sourceWeights)) {
    if (w === 1) enabledCount += 1;
    else if (w === 3) {
      enabledCount += 1;
      priorityCount += 1;
    }
  }

  const blueprint = await resolveBlueprintForScope(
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
      scopeLabel,
      state: "DISABLED",
      available: false,
      enabledCount,
      priorityCount,
      reason: "Chưa có khung đề SIMULACRUM cho phạm vi này.",
      missingRequirements: [],
      feasibility: null,
    };
  }

  const scopedBlueprint = deriveScopedBlueprint(blueprint, effectiveSkillScope);
  if (!scopedBlueprint) {
    return {
      scopeLabel,
      state: "INVALID_CONFIGURATION",
      available: false,
      enabledCount,
      priorityCount,
      reason: `Phạm vi kỹ năng "${SKILL_SCOPE_LABELS[effectiveSkillScope]}" chưa được hỗ trợ cho khung đề này.`,
      missingRequirements: [],
      feasibility: null,
    };
  }

  const [registry, persistenceAvailable] = await Promise.all([
    loadQuestionBankRegistry({ publishedOnly: true }),
    isGeneratedExamPersistenceAvailable(),
  ]);

  const feasibility = evaluateBlueprintFeasibility(
    scopedBlueprint,
    registry,
    effectiveProfile,
  );
  const state = resolveBlueprintReadinessState(scopedBlueprint, feasibility, {
    persistenceAvailable,
    requireVerified: options.requireVerified ?? true,
  });

  return {
    scopeLabel,
    state,
    available: state === "READY",
    enabledCount,
    priorityCount,
    ...(state === "DISABLED"
      ? { reason: "Khung đề SIMULACRUM cho phạm vi này chưa được mở." }
      : state === "INVALID_CONFIGURATION"
        ? { reason: "Cấu hình khung đề không hợp lệ." }
        : state === "INSUFFICIENT_CONTENT"
          ? {
              reason:
                enabledCount === 0
                  ? "Chưa có đề nguồn nào được bật (OFF mặc định)."
                  : "Nguồn đề giáo viên đã bật chưa đủ đáp ứng khung đề.",
            }
          : {}),
    missingRequirements:
      state === "INVALID_CONFIGURATION"
        ? (feasibility.configurationErrors ?? [])
        : feasibility.missingRequirements,
    feasibility,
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
  const blueprint = await resolveBlueprintById(blueprintId);
  if (!blueprint) {
    return {
      ok: false,
      errors: [`Unknown blueprint "${blueprintId}".`],
    };
  }

  const registry = await loadQuestionBankRegistry({ publishedOnly: true });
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
