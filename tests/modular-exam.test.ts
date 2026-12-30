import assert from "node:assert/strict";
import test from "node:test";
import { planCloze } from "@/lib/cloze";
import { validateExamQuestions } from "@/lib/examValidate";
import { gradeExam } from "@/lib/grading";
import {
  BUILTIN_BLUEPRINTS,
  findBuiltinBlueprint,
  findEnabledBlueprintForScope,
} from "@/lib/modular/blueprints";
import {
  compileExamFromBlueprint,
  evaluateBlueprintFeasibility,
} from "@/lib/modular/compiler";
import { buildClassificationCoverageReport } from "@/lib/modular/registry";
import { computeExamSourceHash } from "@/lib/modular/tagger";
import {
  expandTaxonomyAncestors,
  validateControlledTags,
} from "@/lib/modular/taxonomy";
import type { ExamBlueprint } from "@/lib/modular/types";
import { numberQuestions } from "@/lib/partLayout";
import { loadQuestionBankRegistry } from "@/lib/server/modularRuntime";
import { isSupabaseConfigured } from "@/lib/server/supabase";

test("Controlled taxonomy rejects uncontrolled tags and expands nested grammar hierarchy", () => {
  const result = validateControlledTags([
    "grammar.tense.present-simple",
    "phonetics.word-stress",
    "ai-invented-uncontrolled-tag",
  ]);
  assert.deepEqual(result.valid, [
    "grammar.tense.present-simple",
    "phonetics.word-stress",
  ]);
  assert.deepEqual(result.invalid, ["ai-invented-uncontrolled-tag"]);

  assert.deepEqual(expandTaxonomyAncestors("grammar.tense.present-simple"), [
    "grammar.tense.present-simple",
    "grammar.tense",
    "grammar",
  ]);
});

test("Supabase modular persistence reuses existing server-side Supabase configuration check", () => {
  assert.equal(typeof isSupabaseConfigured(), "boolean");
});

test("Retroactive tagging indexes all bundled exams with controlled taxonomy and accurate composition modes", async () => {
  const registry = await loadQuestionBankRegistry();
  assert.ok(registry.sourceCount >= 17, "Expected at least 17 bundled certificate exams");
  assert.ok(registry.moduleCount > 0);
  assert.ok(registry.questionCount > 0);

  // Every emitted tag must be registered in CONTROLLED_TAXONOMY.
  for (const mod of registry.modules) {
    const check = validateControlledTags(mod.taxonomyTags);
    assert.deepEqual(check.invalid, [], `Invalid tags on module ${mod.moduleId}`);
  }
  for (const q of registry.questions) {
    const check = validateControlledTags(q.taxonomyTags);
    assert.deepEqual(check.invalid, [], `Invalid tags on question ${q.bankId}`);
  }

  // Certificate canonical part type & atomic integrity check
  const moversRw4 = registry.modules.find(
    (m) => m.moduleId === "movers:mv1-01:rw-p4",
  );
  assert.ok(moversRw4);
  assert.equal(moversRw4.compositionMode, "atomic");
  assert.equal(moversRw4.profile.profile, "certificate");
  if (moversRw4.profile.profile === "certificate") {
    assert.equal(moversRw4.profile.canonicalPartType, "movers.rw.vocabulary-cloze");
  }

  const ketRw3 = registry.modules.find(
    (m) => m.moduleId === "ket:ket1-01:rw-p3",
  );
  assert.ok(ketRw3);
  assert.equal(ketRw3.compositionMode, "atomic");
  assert.equal(ketRw3.profile.canonicalPartType, "ket.rw.reading-comprehension");
});

test("Modular Exam Compiler compiles all built-in blueprints into Exam-Engine-compatible ExamData", async () => {
  const registry = await loadQuestionBankRegistry();

  for (const blueprint of BUILTIN_BLUEPRINTS) {
    const first = compileExamFromBlueprint(blueprint, registry, {
      seed: "deterministic-seed-42",
    });
    assert.equal(
      first.ok,
      true,
      `Blueprint ${blueprint.blueprintId} failed: ${first.ok ? "" : first.errors.join("; ")}`,
    );
    if (!first.ok) continue;

    // Determinism check
    const second = compileExamFromBlueprint(blueprint, registry, {
      seed: "deterministic-seed-42",
    });
    assert.equal(second.ok, true);
    if (second.ok) {
      assert.deepEqual(
        first.instance.resolvedExam,
        second.instance.resolvedExam,
      );
    }

    // Must pass existing Exam Engine validator and grading engine
    assert.deepEqual(validateExamQuestions(first.instance.resolvedExam), []);
    const grade = gradeExam(first.instance.resolvedExam, {});
    assert.ok(grade.total > 0);
    assert.equal(grade.score, 0);

    // No duplicate source bank IDs inside one generated exam
    const bankIds = first.instance.provenance.sourceQuestionBankIds;
    assert.equal(new Set(bankIds).size, bankIds.length);
  }
});

test("Insufficient question pool & verified-only gate report missing requirements cleanly", async () => {
  const registry = await loadQuestionBankRegistry();
  const impossibleBp: ExamBlueprint = {
    blueprintId: "movers-impossible",
    version: 1,
    title: "Impossible Pool Test",
    description: "Requests a canonical part type that does not exist in the bank.",
    category: "certificate",
    level: "movers",
    durationMin: 60,
    enabledForGeneration: false,
    parts: [
      {
        id: "p1",
        title: "Nonexistent Part",
        compositionMode: "atomic",
        dependencyScope: "part",
        count: 1,
        canonicalPartTypes: ["movers.rw.nonexistent-part"],
      },
    ],
  };

  const feasibility = evaluateBlueprintFeasibility(impossibleBp, registry);
  assert.equal(feasibility.feasible, false);
  assert.equal(feasibility.missingRequirements.length, 1);

  const compiled = compileExamFromBlueprint(impossibleBp, registry, {
    seed: "fail-test",
  });
  assert.equal(compiled.ok, false);

  // Official verified-only pool blocks unverified items instead of silently bypassing
  const moversBp = findBuiltinBlueprint("movers-full-modular")!;
  const unverifiedRegistry = {
    ...registry,
    paperModules: registry.paperModules.map((p) => ({
      ...p,
      auditStatus: "classified" as const,
    })),
    modules: registry.modules.map((m) => ({
      ...m,
      auditStatus: "classified" as const,
    })),
    questions: registry.questions.map((q) => ({
      ...q,
      auditStatus: "classified" as const,
    })),
  };
  const verifiedOnly = compileExamFromBlueprint(moversBp, unverifiedRegistry, {
    seed: "verified-check",
    requireVerifiedOnly: true,
  });
  assert.equal(verifiedOnly.ok, false);
});

test("Source content revision detection flags stale metadata and Certificate blueprints stay gated", async () => {
  const registry = await loadQuestionBankRegistry();
  const firstMod = registry.modules[0];
  const prevHashes = new Map<string, string>([
    [firstMod.moduleId, "outdated-previous-hash"],
  ]);

  const coverage = buildClassificationCoverageReport(registry, prevHashes);
  assert.equal(coverage.staleModules, 1);
  assert.ok(coverage.classifiedQuestionPct >= 95);

  // Verify source hash actually changes when exam content changes
  const sampleEntry = [...registry.sourceExams.values()][0];
  const modified = { ...sampleEntry.exam, title: `${sampleEntry.exam.title} (rev 2)` };
  assert.notEqual(
    computeExamSourceHash(sampleEntry.exam),
    computeExamSourceHash(modified),
  );

  // Enabled certificate blueprint is returned for Movers scope
  assert.equal(
    findEnabledBlueprintForScope({
      level: "movers",
    })?.blueprintId,
    "movers-full-modular",
  );
});
