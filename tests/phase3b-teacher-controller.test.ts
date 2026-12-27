import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { findBuiltinBlueprint } from "@/lib/modular/blueprints";
import {
  compileExamFromBlueprint,
  evaluateBlueprintFeasibility,
  resolveBlueprintReadinessState,
  resolveSourceWeight,
} from "@/lib/modular/compiler";
import {
  ASSESSMENT_ORIGIN_LABELS,
  buildDropProfileScopeKey,
  normalizeSourceWeight,
  resolveAssessmentOrigin,
  type TeacherDropProfileConfig,
} from "@/lib/modular/types";
import { isLeaderboardCompatibleConfig } from "@/lib/server/leaderboard";
import {
  createRankedSessionToken,
  verifyRankedSessionToken,
} from "@/lib/server/tokens";
import {
  evaluateTeacherReadiness,
  loadQuestionBankRegistry,
} from "@/lib/server/modularRuntime";

test("1. Default-OFF behavior & sparse weights: missing keys resolve to 0 (OFF) and weights are 0 / 1 / 3", () => {
  const emptyProfile: TeacherDropProfileConfig = {
    scopeKey: "certificate:movers",
    version: 0,
    sourceWeights: {},
  };

  assert.equal(
    resolveSourceWeight({ level: "movers", examId: "mv1-01" }, emptyProfile),
    0,
  );
  assert.equal(normalizeSourceWeight(undefined), 0);
  assert.equal(normalizeSourceWeight(0), 0);
  assert.equal(normalizeSourceWeight(1), 1);
  assert.equal(normalizeSourceWeight(3), 3);
  // Legacy weight 2 upgrades cleanly to PRIORITY (3)
  assert.equal(normalizeSourceWeight(2), 3);
});

test("2. New source examination behavior: newly published source stays OFF until explicitly enabled", async () => {
  const registry = await loadQuestionBankRegistry();
  const moversBp = findBuiltinBlueprint("movers-full-modular")!;

  // Teacher explicitly enabled only mv1-01; mv1-02 and mv1-03 act as newly published sources not in the map
  const teacherProfile: TeacherDropProfileConfig = {
    scopeKey: "certificate:movers",
    version: 1,
    sourceWeights: {
      "movers:mv1-01": 1,
    },
  };

  for (let i = 0; i < 10; i += 1) {
    const compiled = compileExamFromBlueprint(moversBp, registry, {
      seed: `new-src-${i}`,
      requireVerifiedOnly: false,
      dropProfile: teacherProfile,
    });
    assert.equal(compiled.ok, true);
    if (!compiled.ok) continue;
    assert.deepEqual(compiled.instance.provenance.sourceExamIds, ["mv1-01"]);
  }
});

test("3. Teacher isolation & allowlist enforcement: Teacher A and Teacher B draw strictly from their own enabled sets", async () => {
  const registry = await loadQuestionBankRegistry();
  const moversBp = findBuiltinBlueprint("movers-full-modular")!;

  const teacherA: TeacherDropProfileConfig = {
    scopeKey: "certificate:movers",
    version: 1,
    sourceWeights: { "movers:mv1-01": 1 },
  };
  const teacherB: TeacherDropProfileConfig = {
    scopeKey: "certificate:movers",
    version: 1,
    sourceWeights: { "movers:mv1-02": 3 },
  };

  const runA = compileExamFromBlueprint(moversBp, registry, {
    seed: "shared-seed",
    requireVerifiedOnly: false,
    dropProfile: teacherA,
  });
  const runB = compileExamFromBlueprint(moversBp, registry, {
    seed: "shared-seed",
    requireVerifiedOnly: false,
    dropProfile: teacherB,
  });

  assert.equal(runA.ok, true);
  assert.equal(runB.ok, true);
  if (runA.ok && runB.ok) {
    assert.deepEqual(runA.instance.provenance.sourceExamIds, ["mv1-01"]);
    assert.deepEqual(runB.instance.provenance.sourceExamIds, ["mv1-02"]);
  }
});

test("4. Weighted source selection: PRIORITY (weight 3) dominates ON (weight 1) probabilistically while OFF (0) is never picked", async () => {
  const registry = await loadQuestionBankRegistry();
  const moversBp = findBuiltinBlueprint("movers-full-modular")!;

  const profile: TeacherDropProfileConfig = {
    scopeKey: "certificate:movers",
    version: 1,
    sourceWeights: {
      "movers:mv1-01": 1,
      "movers:mv1-02": 3,
      // mv1-03 omitted -> OFF (0)
    },
  };

  let onCount = 0;
  let priorityCount = 0;
  const trials = 160;

  for (let i = 0; i < trials; i += 1) {
    const compiled = compileExamFromBlueprint(moversBp, registry, {
      seed: `weight3-trial-${i}`,
      requireVerifiedOnly: false,
      dropProfile: profile,
    });
    assert.equal(compiled.ok, true);
    if (!compiled.ok) continue;

    const paperId = compiled.instance.provenance.sourcePaperModuleIds[0];
    assert.equal(paperId.includes("mv1-03"), false, "OFF source must never be picked");
    if (paperId.includes("mv1-01")) onCount += 1;
    if (paperId.includes("mv1-02")) priorityCount += 1;
  }

  assert.equal(onCount + priorityCount, trials);
  // With 3:1 ratio (~120 vs ~40), priorityCount must significantly exceed onCount while both remain > 0
  assert.ok(priorityCount > onCount * 1.8, `Expected PRIORITY (${priorityCount}) >> ON (${onCount})`);
  assert.ok(onCount > 0, "Expected ON source to still be selected probabilistically");
});

test("5. Anonymous vs Teacher-Directed generation & teacher-specific INSUFFICIENT_CONTENT", async () => {
  const registry = await loadQuestionBankRegistry();
  const g7Bp = findBuiltinBlueprint("school-g7-hk1-standard")!;

  // Anonymous Run (no dropProfile) uses globally eligible pool -> succeeds
  const anonFeas = evaluateBlueprintFeasibility(g7Bp, registry, null);
  assert.equal(anonFeas.feasible, true);

  // Teacher with 0 enabled sources -> INSUFFICIENT_CONTENT even when global pool is sufficient
  const emptyTeacherProfile: TeacherDropProfileConfig = {
    scopeKey: buildDropProfileScopeKey({
      category: "school",
      level: "school",
      grade: 7,
      semester: 1,
    }),
    version: 0,
    sourceWeights: {},
  };
  const teacherFeas = evaluateBlueprintFeasibility(g7Bp, registry, emptyTeacherProfile);
  assert.equal(teacherFeas.feasible, false);
  assert.ok(teacherFeas.missingRequirements.length > 0);
  assert.equal(
    resolveBlueprintReadinessState(g7Bp, teacherFeas, {
      persistenceAvailable: true,
      requireVerified: false,
    }),
    "INSUFFICIENT_CONTENT",
  );

  const readiness = await evaluateTeacherReadiness(
    { category: "school", grade: 7, semester: 1 },
    emptyTeacherProfile,
    { requireVerified: false },
  );
  assert.equal(readiness.state, "INSUFFICIENT_CONTENT");
  assert.equal(readiness.enabledCount, 0);
});

test("6. Controller changes during an active Run do not mutate the frozen Run snapshot or provenance", async () => {
  const registry = await loadQuestionBankRegistry();
  const moversBp = findBuiltinBlueprint("movers-full-modular")!;

  const teacherProfile: TeacherDropProfileConfig = {
    scopeKey: "certificate:movers",
    version: 1,
    sourceWeights: { "movers:mv1-01": 3 },
  };

  const compiled = compileExamFromBlueprint(moversBp, registry, {
    seed: "frozen-run-seed",
    requireVerifiedOnly: false,
    dropProfile: teacherProfile,
  });
  assert.equal(compiled.ok, true);
  if (!compiled.ok) return;

  // Mutate teacher profile after Run creation
  teacherProfile.version = 2;
  teacherProfile.sourceWeights["movers:mv1-01"] = 0;
  teacherProfile.sourceWeights["movers:mv1-02"] = 3;

  // Frozen Run provenance remains untouched
  assert.equal(compiled.instance.provenance.dropProfile?.version, 1);
  assert.equal(
    compiled.instance.provenance.dropProfile?.sourceWeights["movers:mv1-01"],
    3,
  );
  assert.deepEqual(compiled.instance.provenance.sourceExamIds, ["mv1-01"]);
});

test("7. SIMULACRUM result identity distinguishes Standard, Anonymous, and Teacher-Directed runs", () => {
  assert.equal(
    resolveAssessmentOrigin({
      composition_mode: "fixed",
      session_mode: "test",
      is_ranked: false,
      exam_id: "mv1-01",
    }),
    "standard",
  );
  assert.equal(
    resolveAssessmentOrigin({
      composition_mode: "generated",
      session_mode: "practice",
      is_ranked: false,
      exam_id: "gen-school-g7-hk1-standard-12345678",
    }),
    "simulacrum_anonymous",
  );
  assert.equal(
    resolveAssessmentOrigin({
      composition_mode: "generated",
      session_mode: "test",
      is_ranked: true,
      exam_id: "gen-school-g7-hk1-standard-12345678",
      provenance: { generationPolicy: "default" },
    }),
    "simulacrum_reported",
  );
  assert.equal(
    resolveAssessmentOrigin({
      composition_mode: "generated",
      session_mode: "test",
      is_ranked: true,
      exam_id: "gen-school-g7-hk1-standard-12345678",
      provenance: { generationPolicy: "teacher_controlled" },
    }),
    "simulacrum_teacher",
  );
  assert.equal(ASSESSMENT_ORIGIN_LABELS.simulacrum_reported, "SIMULACRUM · Tiêu chuẩn");
  assert.equal(ASSESSMENT_ORIGIN_LABELS.simulacrum_teacher, "SIMULACRUM · Giáo viên");
});

test("8. Teacher result attribution, Test Run isolation, and concurrent submission/disposal safety", () => {
  process.env.STUDIO_SESSION_SECRET =
    process.env.STUDIO_SESSION_SECRET || "test-secret-phase3b";

  const teacherUuid = "11111111-2222-4333-8444-555555555555";
  const token = createRankedSessionToken({
    generatedId: "gen-school-g7-hk1-standard-abcdef12",
    blueprintId: "school-g7-hk1-standard",
    blueprintVersion: 1,
    teacherId: teacherUuid,
    studentName: "Nguyen Van A",
    studentClass: "7A",
    sessionMode: "test",
    compositionMode: "generated",
    startedAt: new Date().toISOString(),
  });
  const verified = verifyRankedSessionToken(token);
  assert.ok(verified);
  assert.equal(verified.teacherId, teacherUuid);

  // Test Run API must never persist to generated_exam_instances or exam_results
  const testRunRoute = fs.readFileSync(
    path.join(process.cwd(), "src", "app", "api", "studio", "drop-profile", "test-run", "route.ts"),
    "utf8",
  );
  assert.doesNotMatch(testRunRoute, /saveGeneratedExamToSupabase/);
  assert.doesNotMatch(testRunRoute, /supabaseRequest/);

  // Submission route uses atomic client_submission_id idempotency + immediate disposal
  const submitRoute = fs.readFileSync(
    path.join(process.cwd(), "src", "app", "api", "student", "submit", "route.ts"),
    "utf8",
  );
  assert.match(submitRoute, /on_conflict=client_submission_id/);
  assert.match(submitRoute, /resolution=ignore-duplicates/);
  assert.match(submitRoute, /disposeGeneratedExamFromSupabase\(record\.generated_id\)/);
});

test("9. Leaderboard admits both default weights and teacher-defined weights while isolating non-full skill scopes", () => {
  const fullScope = new Set(["movers:mv1-01", "movers:mv1-02", "movers:mv1-03"]);

  // Legacy global run (no dropProfile) -> eligible
  assert.equal(isLeaderboardCompatibleConfig({}, fullScope), true);

  // Full uniform ON (1) across every eligible source -> eligible
  assert.equal(
    isLeaderboardCompatibleConfig(
      {
        dropProfile: {
          scopeKey: "certificate:movers",
          version: 1,
          sourceWeights: {
            "movers:mv1-01": 1,
            "movers:mv1-02": 1,
            "movers:mv1-03": 1,
          },
        },
      },
      fullScope,
    ),
    true,
  );

  // Subset allowlist (mv1-03 omitted/OFF) -> eligible for Full Exam leaderboard
  assert.equal(
    isLeaderboardCompatibleConfig(
      {
        dropProfile: {
          scopeKey: "certificate:movers",
          version: 1,
          sourceWeights: {
            "movers:mv1-01": 1,
            "movers:mv1-02": 1,
          },
        },
      },
      fullScope,
    ),
    true,
  );

  // Priority-skewed (weight 3) -> eligible for Full Exam leaderboard
  assert.equal(
    isLeaderboardCompatibleConfig(
      {
        dropProfile: {
          scopeKey: "certificate:movers",
          version: 1,
          sourceWeights: {
            "movers:mv1-01": 3,
            "movers:mv1-02": 1,
            "movers:mv1-03": 1,
          },
        },
      },
      fullScope,
    ),
    true,
  );

  // Non-full skill scope remains strictly excluded
  assert.equal(
    isLeaderboardCompatibleConfig(
      {
        skillScope: "listening",
        dropProfile: {
          scopeKey: "certificate:movers",
          version: 1,
          sourceWeights: { "movers:mv1-01": 3 },
        },
      },
      fullScope,
    ),
    false,
  );
});
