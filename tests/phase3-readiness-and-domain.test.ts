import assert from "node:assert/strict";
import test from "node:test";
import { findBuiltinBlueprint } from "@/lib/modular/blueprints";
import {
  evaluateBlueprintFeasibility,
  resolveBlueprintReadinessState,
  validateBlueprintConfiguration,
} from "@/lib/modular/compiler";
import { tagExam } from "@/lib/modular/tagger";
import type { ExamBlueprint, RegistrySnapshot } from "@/lib/modular/types";
import { loadQuestionBankRegistry } from "@/lib/server/modularRuntime";
import type { ExamData } from "@/types/exam";

const EMPTY_REGISTRY: RegistrySnapshot = {
  sourceCount: 0,
  paperCount: 0,
  moduleCount: 0,
  questionCount: 0,
  paperModules: [],
  modules: [],
  questions: [],
  sourceExams: new Map(),
};

test("validateBlueprintConfiguration catches malformed rules and unknown taxonomy tags", () => {
  const broken: ExamBlueprint = {
    blueprintId: "broken-bp",
    version: 0,
    title: "Broken",
    description: "",
    category: "certificate",
    level: "movers",
    durationMin: 0,
    enabledForGeneration: true,
    parts: [
      {
        id: "dup",
        title: "Part A",
        compositionMode: "composable",
        count: 0,
        compatibilityKeys: [],
        requiredTaxonomyPrefixes: ["not.a.real.tag"],
      },
      {
        id: "dup",
        title: "Part B",
        compositionMode: "atomic",
        count: 1,
      },
    ],
  };

  const errors = validateBlueprintConfiguration(broken);
  assert.ok(errors.some((e) => e.includes("invalid version")));
  assert.ok(errors.some((e) => e.includes("invalid durationMin")));
  assert.ok(errors.some((e) => e.includes("duplicate part rule id")));
  assert.ok(errors.some((e) => e.includes("count >= 1")));
  assert.ok(errors.some((e) => e.includes("compatibilityKey")));
  assert.ok(errors.some((e) => e.includes("unknown required taxonomy tag")));
  assert.ok(errors.some((e) => e.includes("canonicalPartTypes or compatibilityKeys")));
});

test("resolveBlueprintReadinessState enforces 4-state precedence: DISABLED > INVALID_CONFIGURATION > INSUFFICIENT_CONTENT > READY", () => {
  const validBp = {
    ...findBuiltinBlueprint("movers-full-modular")!,
    enabledForGeneration: true,
  };

  // 1. DISABLED wins even when configuration is invalid
  const disabledInvalid: ExamBlueprint = {
    ...validBp,
    enabledForGeneration: false,
    parts: [],
  };
  const disabledFeas = evaluateBlueprintFeasibility(disabledInvalid, EMPTY_REGISTRY);
  assert.equal(
    resolveBlueprintReadinessState(disabledInvalid, disabledFeas),
    "DISABLED",
  );

  // 2. INVALID_CONFIGURATION wins when enabled with bad config
  const enabledInvalid: ExamBlueprint = {
    ...validBp,
    enabledForGeneration: true,
    parts: [],
  };
  const invalidFeas = evaluateBlueprintFeasibility(enabledInvalid, EMPTY_REGISTRY);
  assert.equal(invalidFeas.technicalState, "INVALID_CONFIGURATION");
  assert.equal(
    resolveBlueprintReadinessState(enabledInvalid, invalidFeas),
    "INVALID_CONFIGURATION",
  );

  // 3. INSUFFICIENT_CONTENT when enabled + valid config but empty pool
  const emptyFeas = evaluateBlueprintFeasibility(validBp, EMPTY_REGISTRY);
  assert.equal(emptyFeas.technicalState, "INSUFFICIENT_CONTENT");
  assert.equal(
    resolveBlueprintReadinessState(validBp, emptyFeas, {
      persistenceAvailable: true,
      requireVerified: true,
    }),
    "INSUFFICIENT_CONTENT",
  );

  // 4. READY when enabled + valid config + verified pool + persistence available
  const readyFeas = {
    ...emptyFeas,
    feasible: true,
    verifiedPoolFeasible: true,
    technicalState: "READY" as const,
  };
  assert.equal(
    resolveBlueprintReadinessState(validBp, readyFeas, {
      persistenceAvailable: true,
      requireVerified: true,
    }),
    "READY",
  );
  assert.equal(
    resolveBlueprintReadinessState(validBp, readyFeas, {
      persistenceAvailable: false,
      requireVerified: true,
    }),
    "INSUFFICIENT_CONTENT",
  );
});

test("PET and IELTS canonical mappings classify parts cleanly without needs_review fallback", async () => {
  const registry = await loadQuestionBankRegistry();
  const ieltsModules = registry.modules.filter((m) => m.level === "ielts");
  assert.ok(ieltsModules.length > 0, "Expected bundled IELTS modules");
  for (const mod of ieltsModules) {
    assert.equal(
      mod.auditStatus,
      "classified",
      `Expected ${mod.moduleId} to be classified, got ${mod.auditStatus}`,
    );
  }

  const syntheticPet: ExamData = {
    id: "pet-sample-01",
    level: "pet",
    title: "PET Sample",
    durationMin: 90,
    parts: [
      {
        id: "r-p1",
        title: "Reading Part 1",
        instruction: "Choose the correct answer.",
        questions: [
          {
            id: "q1",
            number: 1,
            type: "mcq",
            prompt: "Sign 1",
            options: [
              { id: "A", text: "One" },
              { id: "B", text: "Two" },
            ],
            answer: "A",
          },
        ],
      },
      {
        id: "w-p1",
        title: "Writing Part 1",
        instruction: "Write an email.",
        optionStyle: "long_form_writing",
        questions: [
          {
            id: "q2",
            number: 2,
            type: "fill_blank",
            prompt: "Write 100 words.",
            acceptedAnswers: [],
            ui: { manualGrading: true },
          },
        ],
      },
    ],
  };

  const tagged = tagExam(syntheticPet);
  assert.equal(tagged.modules[0].auditStatus, "classified");
  assert.equal(tagged.modules[1].auditStatus, "classified");
  assert.equal(
    tagged.modules[0].profile.profile === "certificate"
      ? tagged.modules[0].profile.canonicalPartType
      : "",
    "pet.reading.notice-sign-mcq",
  );
});
