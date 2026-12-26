import {
  isCertificateLevelId,
  parseSchoolGrade,
  parseSchoolSemester,
  resolveExamCategory,
} from "@/lib/category";
import {
  compileExamFromBlueprint,
  evaluateBlueprintFeasibility,
  resolveBlueprintReadinessState,
} from "@/lib/modular/compiler";
import {
  buildDropProfileScopeKey,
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
} from "@/lib/server/modularStore";
import {
  requireAuthenticatedTeacher,
  studioUnauthorizedResponse,
} from "@/lib/server/studioAuth";
import { asPlainObject, normalizeText, parseJsonBody } from "@/lib/server/validation";

/**
 * Disposable Teacher-Directed Test Run:
 * Compiles an ephemeral preview using the exact same blueprint, sparse teacher
 * allowlist (OFF=0, ON=1, PRIORITY=3), and compatibility rules as a real
 * Teacher-Directed Run.
 *
 * Strictly disposable: NEVER persists to `generated_exam_instances`,
 * `exam_results`, `exam_overrides`, or `data/exams`.
 */
export async function POST(request: Request) {
  const teacher = await requireAuthenticatedTeacher();
  if (!teacher) return studioUnauthorizedResponse();

  const parsed = await parseJsonBody(request);
  const body = asPlainObject(parsed);
  if (!body) {
    return Response.json(
      { ok: false, error: "Dữ liệu Test Run không hợp lệ." },
      { status: 400 },
    );
  }

  const category = body.category === "school" ? "school" : "certificate";
  let scopeKey = "";
  let grade: number | null = null;
  let semester: number | null = null;
  let level = "school";

  if (category === "school") {
    grade = parseSchoolGrade(body.grade !== undefined ? String(body.grade) : null);
    semester = parseSchoolSemester(
      body.semester !== undefined ? String(body.semester) : null,
    );
    if (!grade || !semester) {
      return Response.json(
        { ok: false, error: "Khối lớp hoặc học kỳ không hợp lệ." },
        { status: 400 },
      );
    }
    scopeKey = buildDropProfileScopeKey({
      category: "school",
      level: "school",
      grade,
      semester,
    });
  } else {
    const rawLevel = typeof body.level === "string" ? body.level : null;
    if (!isCertificateLevelId(rawLevel)) {
      return Response.json(
        { ok: false, error: "Cấp độ chứng chỉ không hợp lệ." },
        { status: 400 },
      );
    }
    level = rawLevel;
    scopeKey = buildDropProfileScopeKey({
      category: "certificate",
      level,
    });
  }

  const [blueprint, registry, savedProfile, persistenceAvailable] =
    await Promise.all([
      resolveBlueprintForScope(
        category === "school"
          ? { category: "school", level: "school", grade: grade!, semester: semester! }
          : { category: "certificate", level },
      ),
      loadQuestionBankRegistry({ publishedOnly: true }),
      readTeacherDropProfileFromSupabase(teacher.id, scopeKey),
      isGeneratedExamPersistenceAvailable(),
    ]);

  if (!blueprint) {
    return Response.json(
      {
        ok: false,
        teacherReadinessState: "DISABLED",
        error: "Chưa có khung đề (Blueprint) cho phạm vi này.",
      },
      { status: 404 },
    );
  }

  // Allow testing unsaved Controller weights or fall back to saved sparse allowlist.
  const rawWeights = asPlainObject(body.sourceWeights);
  let effectiveProfile: TeacherDropProfileConfig;
  if (rawWeights) {
    const validKeys = new Set<string>();
    for (const [key, entry] of registry.sourceExams.entries()) {
      if (resolveExamCategory(entry.exam) !== category) continue;
      if (category === "school") {
        if (entry.exam.grade === grade && entry.exam.semester === semester) {
          validKeys.add(key);
        }
      } else if (entry.exam.level === level) {
        validKeys.add(key);
      }
    }

    const sparse: Record<string, SourceWeight> = {};
    for (const [key, val] of Object.entries(rawWeights)) {
      if (!validKeys.has(key)) continue;
      if (val === 1 || val === 3) sparse[key] = val;
    }
    effectiveProfile = {
      scopeKey,
      version: savedProfile?.version ?? 0,
      sourceWeights: sparse,
    };
  } else {
    effectiveProfile = savedProfile ?? {
      scopeKey,
      version: 0,
      sourceWeights: {},
    };
  }

  const feasibility = evaluateBlueprintFeasibility(
    blueprint,
    registry,
    effectiveProfile,
  );
  const teacherReadinessState = resolveBlueprintReadinessState(
    blueprint,
    feasibility,
    { persistenceAvailable, requireVerified: true },
  );

  const seed = normalizeText(body.seed, 64) || undefined;
  const requireVerifiedOnly = body.requireVerifiedOnly !== false;
  const compiled = compileExamFromBlueprint(blueprint, registry, {
    seed,
    requireVerifiedOnly,
    dropProfile: effectiveProfile,
  });

  if (!compiled.ok) {
    return Response.json(
      {
        ok: false,
        teacherReadinessState,
        feasibility,
        errors: compiled.errors,
      },
      { status: 422 },
    );
  }

  return Response.json({
    ok: true,
    disposable: true,
    teacherReadinessState,
    feasibility,
    provenance: compiled.instance.provenance,
    resolvedExam: compiled.instance.resolvedExam,
  });
}
