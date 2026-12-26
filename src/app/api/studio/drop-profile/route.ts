import {
  CERTIFICATE_LEVELS,
  formatSchoolScope,
  isCertificateLevelId,
  parseSchoolGrade,
  parseSchoolSemester,
  resolveExamCategory,
} from "@/lib/category";
import {
  evaluateBlueprintFeasibility,
  resolveBlueprintReadinessState,
} from "@/lib/modular/compiler";
import {
  getSupportedSkillScopesForBlueprint,
  SKILL_SCOPE_LABELS,
} from "@/lib/modular/skillScopes";
import {
  buildDropProfileScopeKey,
  normalizeSourceWeight,
  type SimulacrumAvailabilityState,
  type SourceWeight,
  type TeacherDropProfileConfig,
} from "@/lib/modular/types";
import {
  loadQuestionBankRegistry,
  resolveBlueprintForScope,
} from "@/lib/server/modularRuntime";
import {
  isGeneratedExamPersistenceAvailable,
  readTeacherDropProfileFromSupabase,
  resetTeacherDropProfileInSupabase,
  saveTeacherDropProfileToSupabase,
} from "@/lib/server/modularStore";
import {
  requireAuthenticatedTeacher,
  studioUnauthorizedResponse,
} from "@/lib/server/studioAuth";
import { isSupabaseConfigured } from "@/lib/server/supabase";
import { asPlainObject, parseJsonBody } from "@/lib/server/validation";
import type {
  CertificateLevelId,
  SchoolGrade,
  SchoolSemester,
} from "@/types/exam";

type DropScope =
  | { category: "certificate"; level: CertificateLevelId; grade: null; semester: null }
  | { category: "school"; level: "school"; grade: SchoolGrade; semester: SchoolSemester };

function parseScopeFromParams(params: URLSearchParams): DropScope | null {
  const category = params.get("category");
  if (category === "school") {
    const grade = parseSchoolGrade(params.get("grade"));
    const semester = parseSchoolSemester(params.get("semester"));
    if (!grade || !semester) return null;
    return { category: "school", level: "school", grade, semester };
  }
  const level = params.get("level");
  if (!isCertificateLevelId(level)) return null;
  return { category: "certificate", level, grade: null, semester: null };
}

function parseScopeFromBody(body: Record<string, unknown>): DropScope | null {
  const category = body.category;
  if (category === "school") {
    const grade = parseSchoolGrade(
      body.grade !== undefined ? String(body.grade) : null,
    );
    const semester = parseSchoolSemester(
      body.semester !== undefined ? String(body.semester) : null,
    );
    if (!grade || !semester) return null;
    return { category: "school", level: "school", grade, semester };
  }
  const level = typeof body.level === "string" ? body.level : null;
  if (!isCertificateLevelId(level)) return null;
  return { category: "certificate", level, grade: null, semester: null };
}

function formatScopeLabel(scope: DropScope): string {
  if (scope.category === "school") {
    return formatSchoolScope(scope.grade, scope.semester);
  }
  return (
    CERTIFICATE_LEVELS.find((item) => item.id === scope.level)?.label ??
    scope.level.toUpperCase()
  );
}

async function buildDropProfilePayload(
  teacherId: string,
  scope: DropScope,
) {
  const scopeKey = buildDropProfileScopeKey(scope);
  const [registry, savedProfile, persistenceAvailable] = await Promise.all([
    loadQuestionBankRegistry({ publishedOnly: true }),
    readTeacherDropProfileFromSupabase(teacherId, scopeKey),
    isGeneratedExamPersistenceAvailable(),
  ]);

  // Strict default-OFF sparse allowlist: missing profile means 0 enabled sources.
  const effectiveProfile: TeacherDropProfileConfig = savedProfile ?? {
    scopeKey,
    version: 0,
    sourceWeights: {},
  };

  const compatibleSources: Array<{
    sourceKey: string;
    examId: string;
    level: string;
    title: string;
    moduleCount: number;
    verifiedModuleCount: number;
    questionCount: number;
    verifiedQuestionCount: number;
    weight: SourceWeight;
  }> = [];

  for (const [sourceKey, entry] of registry.sourceExams.entries()) {
    const examCategory = resolveExamCategory(entry.exam);
    if (examCategory !== scope.category) continue;
    if (scope.category === "school") {
      if (
        entry.exam.grade !== scope.grade ||
        entry.exam.semester !== scope.semester
      ) {
        continue;
      }
    } else if (entry.exam.level !== scope.level) {
      continue;
    }

    const sourceModules = registry.modules.filter(
      (m) => m.source.level === entry.exam.level && m.source.examId === entry.exam.id,
    );
    const sourceQuestions = registry.questions.filter(
      (q) => q.source.level === entry.exam.level && q.source.examId === entry.exam.id,
    );

    const weight: SourceWeight = normalizeSourceWeight(
      effectiveProfile.sourceWeights[sourceKey],
    );

    compatibleSources.push({
      sourceKey,
      examId: entry.exam.id,
      level: entry.exam.level,
      title: entry.exam.title,
      moduleCount: sourceModules.length,
      verifiedModuleCount: sourceModules.filter((m) => m.auditStatus === "verified").length,
      questionCount: sourceQuestions.length,
      verifiedQuestionCount: sourceQuestions.filter((q) => q.auditStatus === "verified").length,
      weight,
    });
  }

  compatibleSources.sort((a, b) => a.examId.localeCompare(b.examId));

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

  const feasibility = blueprint
    ? evaluateBlueprintFeasibility(blueprint, registry, effectiveProfile)
    : null;
  const teacherReadinessState: SimulacrumAvailabilityState =
    blueprint && feasibility
      ? resolveBlueprintReadinessState(blueprint, feasibility, {
          persistenceAvailable,
          requireVerified: true,
        })
      : "DISABLED";

  const supportedSkillScopes = blueprint
    ? getSupportedSkillScopesForBlueprint(blueprint).map((id) => ({
        id,
        label: SKILL_SCOPE_LABELS[id],
      }))
    : [{ id: "full" as const, label: SKILL_SCOPE_LABELS.full }];

  return {
    scopeKey,
    scopeLabel: formatScopeLabel(scope),
    version: savedProfile?.version ?? 0,
    hasCustomProfile: Boolean(savedProfile),
    supabaseConfigured: isSupabaseConfigured(),
    sources: compatibleSources,
    blueprint: blueprint
      ? {
          blueprintId: blueprint.blueprintId,
          version: blueprint.version,
          title: blueprint.title,
          enabledForGeneration: blueprint.enabledForGeneration,
        }
      : null,
    supportedSkillScopes,
    feasibility,
    teacherReadinessState,
  };
}

export async function GET(request: Request) {
  const teacher = await requireAuthenticatedTeacher();
  if (!teacher) return studioUnauthorizedResponse();

  const scope = parseScopeFromParams(new URL(request.url).searchParams);
  if (!scope) {
    return Response.json(
      { error: "Phạm vi cấu hình không hợp lệ." },
      { status: 400 },
    );
  }

  try {
    const payload = await buildDropProfilePayload(teacher.id, scope);
    return Response.json(payload);
  } catch (error) {
    console.error("[studio/drop-profile] GET failed:", error);
    return Response.json(
      { error: "Không tải được cấu hình Phạm vi sinh đề." },
      { status: 500 },
    );
  }
}

export async function PUT(request: Request) {
  const teacher = await requireAuthenticatedTeacher();
  if (!teacher) return studioUnauthorizedResponse();

  const parsed = await parseJsonBody(request);
  const body = asPlainObject(parsed);
  if (!body) {
    return Response.json({ error: "Dữ liệu không hợp lệ." }, { status: 400 });
  }

  const scope = parseScopeFromBody(body);
  if (!scope) {
    return Response.json(
      { error: "Phạm vi cấu hình không hợp lệ." },
      { status: 400 },
    );
  }

  const rawWeights = asPlainObject(body.sourceWeights);
  if (!rawWeights) {
    return Response.json(
      { error: "Thiếu danh sách trọng số nguồn đề." },
      { status: 400 },
    );
  }

  const [registry, persistenceAvailable] = await Promise.all([
    loadQuestionBankRegistry({ publishedOnly: true }),
    isGeneratedExamPersistenceAvailable(),
  ]);
  const validSourceKeys = new Set<string>();
  for (const [sourceKey, entry] of registry.sourceExams.entries()) {
    const examCategory = resolveExamCategory(entry.exam);
    if (examCategory !== scope.category) continue;
    if (scope.category === "school") {
      if (
        entry.exam.grade === scope.grade &&
        entry.exam.semester === scope.semester
      ) {
        validSourceKeys.add(sourceKey);
      }
    } else if (entry.exam.level === scope.level) {
      validSourceKeys.add(sourceKey);
    }
  }

  // Sparse allowlist persistence: accept only 0 (OFF), 1 (ON), 3 (PRIORITY).
  // Omit 0 entries so missing keys always mean OFF.
  const sourceWeights: Record<string, SourceWeight> = {};
  for (const [key, value] of Object.entries(rawWeights)) {
    if (!validSourceKeys.has(key)) continue;
    if (value !== 0 && value !== 1 && value !== 3) {
      return Response.json(
        { error: `Trọng số không hợp lệ cho nguồn "${key}" (chỉ chấp nhận 0, 1 hoặc 3).` },
        { status: 400 },
      );
    }
    if (value === 1 || value === 3) {
      sourceWeights[key] = value;
    }
  }

  const scopeKey = buildDropProfileScopeKey(scope);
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

  const previewConfig: TeacherDropProfileConfig = {
    scopeKey,
    version: 1,
    sourceWeights,
  };
  const feasibility = blueprint
    ? evaluateBlueprintFeasibility(blueprint, registry, previewConfig)
    : null;
  const teacherReadinessState: SimulacrumAvailabilityState =
    blueprint && feasibility
      ? resolveBlueprintReadinessState(blueprint, feasibility, {
          persistenceAvailable,
          requireVerified: true,
        })
      : "DISABLED";

  const saved = await saveTeacherDropProfileToSupabase({
    teacherId: teacher.id,
    scopeKey,
    category: scope.category,
    level: scope.level,
    grade: scope.grade,
    semester: scope.semester,
    sourceWeights,
  });

  if (!saved.ok) {
    return Response.json(
      { error: saved.detail || "Không thể lưu Phạm vi sinh đề." },
      { status: 500 },
    );
  }

  return Response.json({
    ok: true,
    profile: saved.profile,
    feasibility,
    teacherReadinessState,
  });
}

export async function DELETE(request: Request) {
  const teacher = await requireAuthenticatedTeacher();
  if (!teacher) return studioUnauthorizedResponse();

  const scope = parseScopeFromParams(new URL(request.url).searchParams);
  if (!scope) {
    return Response.json(
      { error: "Phạm vi cấu hình không hợp lệ." },
      { status: 400 },
    );
  }

  const scopeKey = buildDropProfileScopeKey(scope);
  const outcome = await resetTeacherDropProfileInSupabase(teacher.id, scopeKey);
  if (outcome.status === "failed") {
    return Response.json(
      { error: outcome.detail ?? "Không thể đặt lại cấu hình mặc định." },
      { status: 500 },
    );
  }

  const payload = await buildDropProfilePayload(teacher.id, scope);
  return Response.json({ ok: true, ...payload });
}
