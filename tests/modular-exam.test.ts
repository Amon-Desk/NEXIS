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
import { NeonError, resolveNeonHttpEndpoint } from "@/lib/server/neon";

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

test("Neon HTTP endpoint resolver validates connection URLs and guards missing config", () => {
  const resolved = resolveNeonHttpEndpoint(
    "postgresql://user:secret@ep-cool-river-123456.us-east-2.aws.neon.tech/neondb?sslmode=require",
  );
  assert.equal(
    resolved.endpointUrl,
    "https://ep-cool-river-123456.us-east-2.aws.neon.tech/sql",
  );

  assert.throws(
    () => resolveNeonHttpEndpoint(""),
    (err: unknown) => err instanceof NeonError && err.code === "NEON_UNCONFIGURED",
  );
  assert.throws(
    () => resolveNeonHttpEndpoint("http://not-postgres.example.com/db"),
    (err: unknown) => err instanceof NeonError && err.code === "NEON_INVALID_URL",
  );
});

test("Retroactive tagging indexes all bundled exams with controlled taxonomy and accurate composition modes", async () => {
  const registry = await loadQuestionBankRegistry();
  assert.ok(registry.sourceCount >= 30, "Expected at least 30 bundled exams");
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
  if (ketRw3.profile.profile === "certificate") {
    assert.equal(ketRw3.profile.canonicalPartType, "ket.rw.reading-comprehension");
  }

  // School composable vs atomic classification & derived grade/semester
  const schoolPron = registry.modules.find(
    (m) => m.moduleId === "school:g7-hk1-gs01:part-1-pronunciation",
  );
  assert.ok(schoolPron);
  assert.equal(schoolPron.compositionMode, "composable");
  assert.equal(schoolPron.grade, 7);
  assert.equal(schoolPron.semester, 1);
  if (schoolPron.profile.profile === "school") {
    assert.equal(schoolPron.profile.curriculum, "Global Success");
    assert.equal(schoolPron.profile.unit, null); // Never guessed
  }

  const schoolCloze = registry.modules.find(
    (m) => m.moduleId === "school:g7-hk1-gs01:part-6-cloze-reading",
  );
  assert.ok(schoolCloze);
  assert.equal(schoolCloze.compositionMode, "atomic");
  assert.equal(schoolCloze.mediaDependencies.hasPassage, true);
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
  }

  // School hybrid blueprint preserves passages on atomic reading parts
  const schoolBp = findBuiltinBlueprint("school-g7-hk1-standard")!;
  const compiled = compileExamFromBlueprint(schoolBp, registry, {
    seed: "school-check",
  });
  assert.equal(compiled.ok, true);
  if (compiled.ok) {
    const cloze = compiled.instance.resolvedExam.parts.find(
      (p) => p.id === "part-6-cloze-reading",
    );
    assert.ok(cloze?.passage && cloze.passage.length > 50);

    // No duplicate source bank IDs inside one generated exam
    const bankIds = compiled.instance.provenance.sourceQuestionBankIds;
    assert.equal(new Set(bankIds).size, bankIds.length);
  }
});

test("Inline cloze remapping keeps planCloze bound when atomic cloze part shifts question numbers", async () => {
  const registry = await loadQuestionBankRegistry();
  const shiftedBlueprint: ExamBlueprint = {
    blueprintId: "school-g7-hk1-shifted-cloze",
    version: 1,
    title: "Shifted Cloze Verification",
    description: "Places 2 pronunciation questions before Cloze Reading so gaps shift from (23-27) to (3-7).",
    category: "school",
    level: "school",
    grade: 7,
    semester: 1,
    durationMin: 20,
    enabledForGeneration: false,
    parts: [
      {
        id: "p1-pron",
        title: "Part 1: Pronunciation",
        compositionMode: "composable",
        count: 2,
        compatibilityKeys: ["school:g7:s1:pronunciation:mcq"],
      },
      {
        id: "p2-cloze",
        title: "Part 2: Cloze Reading",
        compositionMode: "atomic",
        count: 1,
        compatibilityKeys: ["school:g7:s1:cloze-reading:atomic"],
      },
    ],
  };

  const result = compileExamFromBlueprint(shiftedBlueprint, registry, {
    seed: "cloze-shift-1",
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;

  const clozePart = result.instance.resolvedExam.parts[1];
  assert.equal(clozePart.questions[0].number, 3);
  assert.equal(clozePart.questions[4].number, 7);
  assert.ok(clozePart.passage?.includes("(3)"));
  assert.ok(clozePart.passage?.includes("(7)"));

  const plan = planCloze(clozePart, numberQuestions(clozePart.questions));
  assert.ok(plan, "Expected planCloze to bind all remapped gaps");
  assert.equal(plan.gaps.size, 5);
});

test("Insufficient question pool & verified-only gate report missing requirements cleanly", async () => {
  const registry = await loadQuestionBankRegistry();
  const impossibleBp: ExamBlueprint = {
    blueprintId: "school-impossible",
    version: 1,
    title: "Impossible Pool Test",
    description: "Requests more questions than exist in the bank.",
    category: "school",
    level: "school",
    grade: 7,
    semester: 1,
    durationMin: 60,
    enabledForGeneration: false,
    parts: [
      {
        id: "p1",
        title: "Part 1: Pronunciation",
        compositionMode: "composable",
        count: 999,
        compatibilityKeys: ["school:g7:s1:pronunciation:mcq"],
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
  const g7Bp = findBuiltinBlueprint("school-g7-hk1-standard")!;
  const verifiedOnly = compileExamFromBlueprint(g7Bp, registry, {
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
  assert.equal(coverage.classifiedQuestionPct, 100);

  // Verify source hash actually changes when exam content changes
  const sampleEntry = [...registry.sourceExams.values()][0];
  const modified = { ...sampleEntry.exam, title: `${sampleEntry.exam.title} (rev 2)` };
  assert.notEqual(
    computeExamSourceHash(sampleEntry.exam),
    computeExamSourceHash(modified),
  );

  // School G7 HK1/HK2 are enabled; Certificate blueprints remain disabled until format verification
  assert.ok(
    findEnabledBlueprintForScope({
      category: "school",
      level: "school",
      grade: 7,
      semester: 1,
    }),
  );
  assert.equal(
    findEnabledBlueprintForScope({
      category: "certificate",
      level: "movers",
    }),
    null,
  );
});
