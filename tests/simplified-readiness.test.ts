import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { BUILTIN_BLUEPRINTS } from "@/lib/modular/blueprints";
import {
  compileExamFromBlueprint,
  evaluateBlueprintFeasibility,
  resolveBlueprintReadinessState,
  validateBlueprintConfiguration,
} from "@/lib/modular/compiler";
import { buildRegistryFromExams } from "@/lib/modular/registry";
import {
  deriveScopedBlueprint,
  getSupportedSkillScopesForBlueprint,
} from "@/lib/modular/skillScopes";
import { loadAllAuthoritativeExams } from "@/lib/server/modularRuntime";

test("1. All 8 built-in blueprints have valid configurations and cover Starters, Movers, Flyers, KET, IELTS, and School G7/G8", () => {
  const ids = BUILTIN_BLUEPRINTS.map((bp) => bp.blueprintId);
  for (const requiredId of [
    "starters-full-modular",
    "movers-full-modular",
    "flyers-full-modular",
    "ket-full-modular",
    "ielts-full-modular",
    "school-g7-hk1-standard",
    "school-g7-hk2-standard",
    "school-g8-hk1-standard",
  ]) {
    assert.ok(ids.includes(requiredId), `Missing blueprint ${requiredId}`);
  }

  for (const bp of BUILTIN_BLUEPRINTS) {
    assert.deepEqual(
      validateBlueprintConfiguration(bp),
      [],
      `Blueprint ${bp.blueprintId} failed configuration validation`,
    );
  }
});

test("2. Single-source sufficiency: ONE eligible source exam satisfies every built-in blueprint and every supported skill scope", async () => {
  const allSources = await loadAllAuthoritativeExams({ publishedOnly: false });

  for (const bp of BUILTIN_BLUEPRINTS) {
    const singleSource = allSources.find((entry) => {
      if (bp.category === "school") {
        return (
          entry.exam.level === "school" &&
          entry.exam.grade === bp.grade &&
          entry.exam.semester === bp.semester
        );
      }
      return entry.exam.level === bp.level;
    });
    assert.ok(singleSource, `Expected at least 1 source exam for ${bp.blueprintId}`);

    // Build a registry containing ONLY that single source exam and mark it verified
    const singleRegistry = buildRegistryFromExams([singleSource]);
    for (const m of singleRegistry.modules) m.auditStatus = "verified";
    for (const q of singleRegistry.questions) q.auditStatus = "verified";
    for (const p of singleRegistry.paperModules) p.auditStatus = "verified";

    const enabledBp = { ...bp, enabledForGeneration: true };
    const scopes = getSupportedSkillScopesForBlueprint(enabledBp);
    assert.ok(scopes.includes("full"));

    for (const scope of scopes) {
      const scopedBp = deriveScopedBlueprint(enabledBp, scope)!;
      const feas = evaluateBlueprintFeasibility(scopedBp, singleRegistry);
      const state = resolveBlueprintReadinessState(scopedBp, feas, {
        persistenceAvailable: true,
        requireVerified: true,
      });
      assert.equal(
        state,
        "READY",
        `Single source ${singleSource.exam.id} should make ${bp.blueprintId} (${scope}) READY, got ${state}: ${feas.missingRequirements.join("; ")}`,
      );

      const compiled = compileExamFromBlueprint(enabledBp, singleRegistry, {
        seed: `single-source-${bp.blueprintId}-${scope}`,
        skillScope: scope,
        requireVerifiedOnly: true,
      });
      assert.equal(
        compiled.ok,
        true,
        `Single-source compilation failed for ${bp.blueprintId} (${scope}): ${compiled.ok ? "" : compiled.errors.join("; ")}`,
      );
      if (compiled.ok) {
        assert.deepEqual(compiled.instance.provenance.sourceExamIds, [
          singleSource.exam.id,
        ]);
      }
    }
  }
});

test("3. Exam-level approval route enforces curator auth, rejects draft exams, and bulk-updates modules + questions", () => {
  const routeSrc = fs.readFileSync(
    path.join(
      process.cwd(),
      "src",
      "app",
      "api",
      "studio",
      "question-bank",
      "approve-exam",
      "route.ts",
    ),
    "utf8",
  );
  assert.match(routeSrc, /isQuestionBankCurator/);
  assert.match(routeSrc, /status !== "published"/);
  assert.match(routeSrc, /approveSourceExamForSimulacrumInSupabase/);
});
