import assert from "node:assert/strict";
import test from "node:test";
import { gradeExam } from "@/lib/grading";
import { findBuiltinBlueprint } from "@/lib/modular/blueprints";
import {
  compileExamFromBlueprint,
  evaluateBlueprintFeasibility,
  resolveBlueprintReadinessState,
  validateCompiledListeningIntegrity,
} from "@/lib/modular/compiler";
import {
  deriveScopedBlueprint,
  getSupportedSkillScopesForBlueprint,
  resolveSkillScopeFromProvenance,
} from "@/lib/modular/skillScopes";
import type { RegistrySnapshot, TeacherDropProfileConfig } from "@/lib/modular/types";
import { isLeaderboardCompatibleConfig } from "@/lib/server/leaderboard";
import { loadQuestionBankRegistry } from "@/lib/server/modularRuntime";
import {
  createAnonymousSimulationToken,
  createRankedSessionToken,
  verifyAnonymousSimulationToken,
  verifyRankedSessionToken,
} from "@/lib/server/tokens";

test("1. Supported scopes: Certificate derives valid scopes excluding Speaking; School is strictly Full Test only", () => {
  const moversBp = findBuiltinBlueprint("movers-full-modular")!;
  const ketBp = findBuiltinBlueprint("ket-full-modular")!;
  const schoolBp = findBuiltinBlueprint("school-g7-hk1-standard")!;

  assert.deepEqual(getSupportedSkillScopesForBlueprint(moversBp), [
    "full",
    "listening",
    "reading_writing",
  ]);
  assert.deepEqual(getSupportedSkillScopesForBlueprint(ketBp), [
    "full",
    "listening",
    "reading_writing",
  ]);
  assert.deepEqual(getSupportedSkillScopesForBlueprint(schoolBp), ["full"]);

  // School rejects any non-full skill scope
  assert.equal(deriveScopedBlueprint(schoolBp, "listening"), null);
  assert.equal(deriveScopedBlueprint(schoolBp, "reading_writing"), null);
  assert.equal(deriveScopedBlueprint(schoolBp, "reading"), null);
  assert.equal(deriveScopedBlueprint(schoolBp, "writing"), null);

  // Movers rejects separate reading/writing (uses combined reading_writing)
  assert.equal(deriveScopedBlueprint(moversBp, "reading"), null);
  assert.equal(deriveScopedBlueprint(moversBp, "writing"), null);
});

test("2. Skill-specific compilation preserves mandatory parts, order, duration, numbering, and listening atomicity", async () => {
  const registry = await loadQuestionBankRegistry();
  const moversBp = findBuiltinBlueprint("movers-full-modular")!;
  const ketBp = findBuiltinBlueprint("ket-full-modular")!;
  const schoolBp = findBuiltinBlueprint("school-g7-hk1-standard")!;

  // Movers Listening: all 5 listening parts, 25 min, atomic paper
  const moversL = compileExamFromBlueprint(moversBp, registry, {
    seed: "movers-l-seed",
    skillScope: "listening",
    requireVerifiedOnly: false,
  });
  assert.equal(moversL.ok, true);
  if (moversL.ok) {
    assert.equal(moversL.instance.resolvedExam.durationMin, 25);
    assert.equal(moversL.instance.resolvedExam.parts.length, 5);
    assert.equal(moversL.instance.provenance.skillScope, "listening");
    assert.equal(moversL.instance.resolvedExam.parts[0].questions[0].number, 1);
    assert.deepEqual(
      validateCompiledListeningIntegrity(moversL.instance.resolvedExam, registry),
      [],
    );
  }

  // Movers Reading & Writing: all 6 R&W parts, 30 min, zero audio
  const moversRW = compileExamFromBlueprint(moversBp, registry, {
    seed: "movers-rw-seed",
    skillScope: "reading_writing",
    requireVerifiedOnly: false,
  });
  assert.equal(moversRW.ok, true);
  if (moversRW.ok) {
    assert.equal(moversRW.instance.resolvedExam.durationMin, 30);
    assert.equal(moversRW.instance.resolvedExam.parts.length, 6);
    assert.equal(moversRW.instance.resolvedExam.audioPath, undefined);
    assert.equal(moversRW.instance.provenance.skillScope, "reading_writing");
    assert.equal(moversRW.instance.resolvedExam.parts[0].questions[0].number, 1);
  }

  // KET Listening & R&W
  const ketL = compileExamFromBlueprint(ketBp, registry, {
    seed: "ket-l-seed",
    skillScope: "listening",
    requireVerifiedOnly: false,
  });
  assert.equal(ketL.ok, true);
  if (ketL.ok) {
    assert.equal(ketL.instance.resolvedExam.durationMin, 30);
    assert.equal(ketL.instance.resolvedExam.parts.length, 5);
    assert.equal(ketL.instance.provenance.skillScope, "listening");
  }

  const ketRW = compileExamFromBlueprint(ketBp, registry, {
    seed: "ket-rw-seed",
    skillScope: "reading_writing",
    requireVerifiedOnly: false,
  });
  assert.equal(ketRW.ok, true);
  if (ketRW.ok) {
    assert.equal(ketRW.instance.resolvedExam.durationMin, 60);
    assert.equal(ketRW.instance.resolvedExam.parts.length, 7);
    assert.equal(ketRW.instance.provenance.skillScope, "reading_writing");
  }

  // School non-full compilation rejected cleanly
  const schoolBad = compileExamFromBlueprint(schoolBp, registry, {
    seed: "school-bad-seed",
    skillScope: "listening",
    requireVerifiedOnly: false,
  });
  assert.equal(schoolBad.ok, false);
});

test("3. Independent per-scope readiness: Listening can be READY while Full Test and Reading & Writing are INSUFFICIENT_CONTENT", async () => {
  const fullRegistry = await loadQuestionBankRegistry();
  const moversBp = {
    ...findBuiltinBlueprint("movers-full-modular")!,
    enabledForGeneration: true,
  };

  // Build a partial registry that ONLY has Movers Listening papers (no R&W modules)
  const listeningOnlyRegistry: RegistrySnapshot = {
    ...fullRegistry,
    modules: fullRegistry.modules.filter(
      (m) => !(m.level === "movers" && m.dependencyScope === "part"),
    ),
  };

  const fullFeas = evaluateBlueprintFeasibility(moversBp, listeningOnlyRegistry);
  assert.equal(
    resolveBlueprintReadinessState(moversBp, fullFeas, {
      persistenceAvailable: true,
      requireVerified: false,
    }),
    "INSUFFICIENT_CONTENT",
  );

  const rwScoped = deriveScopedBlueprint(moversBp, "reading_writing")!;
  const rwFeas = evaluateBlueprintFeasibility(rwScoped, listeningOnlyRegistry);
  assert.equal(
    resolveBlueprintReadinessState(rwScoped, rwFeas, {
      persistenceAvailable: true,
      requireVerified: false,
    }),
    "INSUFFICIENT_CONTENT",
  );

  const lScoped = deriveScopedBlueprint(moversBp, "listening")!;
  const lFeas = evaluateBlueprintFeasibility(lScoped, listeningOnlyRegistry);
  assert.equal(
    resolveBlueprintReadinessState(lScoped, lFeas, {
      persistenceAvailable: true,
      requireVerified: false,
    }),
    "READY",
  );
});

test("4. Teacher Controller allowlist applies identically to skill-specific Runs", async () => {
  const registry = await loadQuestionBankRegistry();
  const moversBp = findBuiltinBlueprint("movers-full-modular")!;

  const emptyProfile: TeacherDropProfileConfig = {
    scopeKey: "certificate:movers",
    version: 0,
    sourceWeights: {},
  };
  const blocked = compileExamFromBlueprint(moversBp, registry, {
    seed: "teacher-empty-l",
    skillScope: "listening",
    requireVerifiedOnly: false,
    dropProfile: emptyProfile,
  });
  assert.equal(blocked.ok, false);

  const restrictedProfile: TeacherDropProfileConfig = {
    scopeKey: "certificate:movers",
    version: 1,
    sourceWeights: { "movers:mv1-02": 3 },
  };
  const allowed = compileExamFromBlueprint(moversBp, registry, {
    seed: "teacher-only-mv2",
    skillScope: "reading_writing",
    requireVerifiedOnly: false,
    dropProfile: restrictedProfile,
  });
  assert.equal(allowed.ok, true);
  if (allowed.ok) {
    assert.deepEqual(allowed.instance.provenance.sourceExamIds, ["mv1-02"]);
    assert.equal(allowed.instance.provenance.skillScope, "reading_writing");
    // Scoring works directly via existing gradeExam
    const grade = gradeExam(allowed.instance.resolvedExam, {});
    assert.ok(grade.objectiveTotal > 0);
  }
});

test("5. Result provenance, signed tokens, and leaderboard isolation prevent cross-scope ranking", () => {
  process.env.STUDIO_SESSION_SECRET =
    process.env.STUDIO_SESSION_SECRET || "test-skill-scope-secret";

  const teacherToken = createRankedSessionToken({
    generatedId: "gen-movers-full-modular-listening-12345678",
    blueprintId: "movers-full-modular",
    blueprintVersion: 1,
    skillScope: "listening",
    teacherId: "11111111-2222-4333-8444-555555555555",
    studentName: "Student A",
    studentClass: "5A",
    sessionMode: "test",
    compositionMode: "generated",
    startedAt: new Date().toISOString(),
  });
  const verifiedTeacher = verifyRankedSessionToken(teacherToken);
  assert.equal(verifiedTeacher?.skillScope, "listening");

  const anonToken = createAnonymousSimulationToken({
    generatedId: "gen-ket-full-modular-reading-writing-12345678",
    blueprintId: "ket-full-modular",
    blueprintVersion: 1,
    skillScope: "reading_writing",
    sessionMode: "practice",
    compositionMode: "generated",
    startedAt: new Date().toISOString(),
  });
  const verifiedAnon = verifyAnonymousSimulationToken(anonToken);
  assert.equal(verifiedAnon?.skillScope, "reading_writing");

  assert.equal(resolveSkillScopeFromProvenance({ skillScope: "listening" }), "listening");
  assert.equal(resolveSkillScopeFromProvenance({}), "full");

  const fullScope = new Set(["movers:mv1-01", "movers:mv1-02", "movers:mv1-03"]);
  // Full Test with uniform weights -> leaderboard eligible
  assert.equal(
    isLeaderboardCompatibleConfig(
      {
        skillScope: "full",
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
  // Listening-only or R&W-only -> NEVER mixed into Full Test leaderboard
  assert.equal(
    isLeaderboardCompatibleConfig({ skillScope: "listening" }, fullScope),
    false,
  );
  assert.equal(
    isLeaderboardCompatibleConfig({ skillScope: "reading_writing" }, fullScope),
    false,
  );
});
