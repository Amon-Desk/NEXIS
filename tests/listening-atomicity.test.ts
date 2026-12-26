import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import {
  BUILTIN_BLUEPRINTS,
  findBuiltinBlueprint,
} from "@/lib/modular/blueprints";
import {
  compileExamFromBlueprint,
  validateCompiledListeningIntegrity,
} from "@/lib/modular/compiler";
import { auditListeningDependencies } from "@/lib/modular/listeningAudit";
import { buildRegistryFromExams } from "@/lib/modular/registry";
import { isListeningOrAudioPart, tagExam } from "@/lib/modular/tagger";
import type { ExamBlueprint } from "@/lib/modular/types";
import { loadQuestionBankRegistry } from "@/lib/server/modularRuntime";
import type { ExamData } from "@/types/exam";

test("Retroactive Listening dependency audit registers complete paper bundles and passes on all bundled exams", async () => {
  const registry = await loadQuestionBankRegistry();
  const allExams = [...registry.sourceExams.values()].map((entry) => entry.exam);

  const report = auditListeningDependencies(allExams, {
    publicDir: path.join(process.cwd(), "public"),
  });

  assert.equal(
    report.passed,
    true,
    `Listening audit issues: ${report.issues.join("; ")}`,
  );
  assert.ok(
    report.auditedExams >= 13,
    `Expected at least 13 audio-dependent certificate exams, found ${report.auditedExams}`,
  );
  assert.equal(report.registeredPaperBundles, report.auditedExams);
  assert.equal(registry.paperCount, report.registeredPaperBundles);

  // Every registered Listening paper must have dependencyScope = "paper".
  for (const paper of registry.paperModules) {
    assert.equal(paper.dependencyScope, "paper");
    assert.equal(paper.paper, "listening");
    assert.ok(paper.partIds.length >= 4);
    assert.ok(
      paper.sharedAudioPath ||
        paper.mediaDependencies.audioPaths.length === paper.partIds.length,
      `Paper ${paper.paperModuleId} must have shared audio or complete per-part audio tracks`,
    );
  }
});

test("Three-level granularity (question, part, paper) and paper-level precedence block independent Listening part selection", async () => {
  const registry = await loadQuestionBankRegistry();

  // Listening part -> paper scope
  const moversL1 = registry.modules.find(
    (m) => m.moduleId === "movers:mv1-01:l-p1",
  );
  assert.ok(moversL1);
  assert.equal(moversL1.dependencyScope, "paper");
  assert.equal(moversL1.paperModuleId, "movers:mv1-01:paper:listening");

  // Certificate R&W part -> part scope
  const moversRw1 = registry.modules.find(
    (m) => m.moduleId === "movers:mv1-01:rw-p1",
  );
  assert.ok(moversRw1);
  assert.equal(moversRw1.dependencyScope, "part");
  assert.equal(moversRw1.paperModuleId, null);

  // School composable item -> question scope
  const schoolPron = registry.modules.find(
    (m) => m.moduleId === "school:g7-hk1-gs01:part-1-pronunciation",
  );
  assert.ok(schoolPron);
  assert.equal(schoolPron.dependencyScope, "question");
  assert.equal(schoolPron.paperModuleId, null);

  // Blueprint attempting to independently select Listening Parts at part-level MUST FAIL.
  const illegalPartLevelBlueprint: ExamBlueprint = {
    blueprintId: "illegal-split-listening",
    version: 1,
    title: "Illegal Split Listening Blueprint",
    description: "Attempts to independently randomize Listening Part 1.",
    category: "certificate",
    level: "movers",
    durationMin: 25,
    enabledForGeneration: false,
    parts: [
      {
        id: "l-p1",
        title: "Listening - Part 1",
        compositionMode: "atomic",
        dependencyScope: "part",
        count: 1,
        canonicalPartTypes: ["movers.listening.picture-matching"],
      },
    ],
  };

  const compiled = compileExamFromBlueprint(
    illegalPartLevelBlueprint,
    registry,
    { seed: "precedence-check" },
  );
  assert.equal(compiled.ok, false);
});

test("Timestamped Listening parts sharing one audio file remain strictly paper-level atomic", () => {
  const timestampedExam: ExamData = {
    id: "ts-01",
    level: "ket",
    category: "certificate",
    title: "Timestamped KET Listening Test",
    durationMin: 30,
    audioPath: "ket/ts-01/full.m4a",
    parts: [
      {
        id: "l-p1",
        title: "Listening - Part 1",
        instruction: "Listen and choose.",
        audioStartSec: 0,
        questions: [
          {
            id: "q1",
            number: 1,
            type: "mcq",
            prompt: "Q1",
            options: [{ id: "a", text: "A" }, { id: "b", text: "B" }],
            answer: "a",
          },
        ],
      },
      {
        id: "l-p2",
        title: "Listening - Part 2",
        instruction: "Listen and write.",
        audioStartSec: 320,
        questions: [
          {
            id: "q2",
            number: 2,
            type: "fill_blank",
            prompt: "Q2",
            acceptedAnswers: ["answer"],
          },
        ],
      },
    ],
  };

  const tagged = tagExam(timestampedExam);
  assert.equal(tagged.paperModules.length, 1);
  assert.equal(
    tagged.paperModules[0].mediaDependencies.audioDependencyType,
    "cross-part",
  );
  assert.deepEqual(tagged.paperModules[0].audioStartOffsets, [
    { partId: "l-p1", audioStartSec: 0 },
    { partId: "l-p2", audioStartSec: 320 },
  ]);
  for (const mod of tagged.modules) {
    assert.equal(mod.dependencyScope, "paper");
    assert.equal(mod.mediaDependencies.independentPartVerified, false);
  }
});

test("Generated Movers and KET exams preserve complete synchronized Listening papers from one source while allowing R&W composition", async () => {
  const registry = await loadQuestionBankRegistry();

  for (const bpId of ["movers-full-modular", "ket-full-modular"] as const) {
    const bp = findBuiltinBlueprint(bpId)!;
    // Certificate Ranked Test Blueprints must stay disabled until full audit & verification.
    assert.equal(bp.enabledForGeneration, false);

    const compiled = compileExamFromBlueprint(bp, registry, {
      seed: `sync-regression-${bpId}`,
    });
    assert.equal(
      compiled.ok,
      true,
      `${bpId} failed: ${compiled.ok ? "" : compiled.errors.join("; ")}`,
    );
    if (!compiled.ok) continue;

    const { instance } = compiled;
    assert.equal(instance.provenance.sourcePaperModuleIds.length, 1);

    const selectedPaperId = instance.provenance.sourcePaperModuleIds[0];
    const sourcePaper = registry.paperModules.find(
      (pm) => pm.paperModuleId === selectedPaperId,
    );
    assert.ok(sourcePaper);

    const sourceExam = registry.sourceExams.get(
      `${sourcePaper.source.level}:${sourcePaper.source.examId}`,
    )?.exam;
    assert.ok(sourceExam);

    // Exam-level shared audio must match the selected Listening source paper exactly.
    assert.equal(instance.resolvedExam.audioPath, sourceExam.audioPath);

    const generatedListeningParts = instance.resolvedExam.parts.filter((p) =>
      isListeningOrAudioPart(p),
    );
    const sourceListeningParts = sourceExam.parts.filter((p) =>
      isListeningOrAudioPart(p),
    );

    // Exact part count, exact original part order, exact original question prompts & order.
    assert.equal(generatedListeningParts.length, sourceListeningParts.length);
    for (let i = 0; i < sourceListeningParts.length; i += 1) {
      const genPart = generatedListeningParts[i];
      const srcPart = sourceListeningParts[i];
      assert.equal(genPart.id, srcPart.id);
      assert.equal(genPart.title, srcPart.title);
      assert.equal(genPart.audioPath, srcPart.audioPath);
      assert.equal(genPart.audioStartSec, srcPart.audioStartSec);
      assert.equal(genPart.imagePath, srcPart.imagePath);
      assert.deepEqual(genPart.imagePaths, srcPart.imagePaths);
      assert.equal(genPart.questions.length, srcPart.questions.length);
      for (let q = 0; q < srcPart.questions.length; q += 1) {
        assert.equal(genPart.questions[q].prompt, srcPart.questions[q].prompt);
        assert.equal(genPart.questions[q].type, srcPart.questions[q].type);
      }
    }

    // Zero Listening integrity errors.
    assert.deepEqual(
      validateCompiledListeningIntegrity(instance.resolvedExam, registry),
      [],
    );
  }

  // Ensure ALL built-in Certificate Blueprints remain disabled for generation.
  for (const bp of BUILTIN_BLUEPRINTS) {
    if (bp.category === "certificate") {
      assert.equal(bp.enabledForGeneration, false);
    }
  }
});

test("validateCompiledListeningIntegrity rejects mixed sources, missing audio, broken timestamps, split order, incomplete bundles, and mismatched assets", async () => {
  const registry = await loadQuestionBankRegistry();
  const bp = findBuiltinBlueprint("movers-full-modular")!;
  const compiled = compileExamFromBlueprint(bp, registry, {
    seed: "tamper-base",
  });
  assert.equal(compiled.ok, true);
  if (!compiled.ok) return;

  const clone = (): ExamData =>
    JSON.parse(JSON.stringify(compiled.instance.resolvedExam)) as ExamData;

  // 1. Mixed Listening sources
  const mixed = clone();
  mixed.parts[1].ui = { ...(mixed.parts[1].ui ?? {}), sourceExamId: "mv1-99" };
  assert.ok(
    validateCompiledListeningIntegrity(mixed, registry).some((e) =>
      e.includes("Incompatible Listening parts mixed"),
    ),
  );

  // 2. Missing shared audio
  const noAudio = clone();
  delete noAudio.audioPath;
  for (const p of noAudio.parts) delete p.audioPath;
  assert.ok(
    validateCompiledListeningIntegrity(noAudio, registry).some((e) =>
      e.includes("Missing shared audio"),
    ),
  );

  // 3. Broken timestamps (negative & regressing)
  const badTs = clone();
  badTs.parts[0].audioStartSec = 300;
  badTs.parts[1].audioStartSec = 100;
  assert.ok(
    validateCompiledListeningIntegrity(badTs, registry).some((e) =>
      e.includes("Broken timestamp order"),
    ),
  );

  // 4. Split / non-contiguous Listening part ordering
  const split = clone();
  const rwPart = split.parts.pop()!;
  split.parts.splice(2, 0, rwPart);
  assert.ok(
    validateCompiledListeningIntegrity(split, registry).some((e) =>
      e.includes("not contiguous"),
    ),
  );

  // 5. Incomplete Listening dependency bundle (drop l-p5)
  const incomplete = clone();
  incomplete.parts = incomplete.parts.filter((p) => p.id !== "l-p5");
  assert.ok(
    validateCompiledListeningIntegrity(incomplete, registry).some((e) =>
      e.includes("Incomplete Listening dependency bundle"),
    ),
  );

  // 6. Mismatched audio and visual assets
  const mismatched = clone();
  mismatched.parts[0].imagePath = "movers/mv1-99/wrong-scene.png";
  assert.ok(
    validateCompiledListeningIntegrity(mismatched, registry).some((e) =>
      e.includes("Mismatched audio and visual assets"),
    ),
  );

  // 7. Uncertain audio exam is never selected by compiler
  const uncertainExam: ExamData = {
    id: "mv-uncertain",
    level: "movers",
    category: "certificate",
    title: "Uncertain Audio Movers",
    durationMin: 25,
    parts: [
      {
        id: "l-p1",
        title: "Listening - Part 1",
        instruction: "Listen.",
        questions: [
          {
            id: "q1",
            number: 1,
            type: "mcq",
            prompt: "Q1",
            options: [{ id: "a", text: "A" }, { id: "b", text: "B" }],
            answer: "a",
          },
        ],
      },
    ],
  };
  const uncertainRegistry = buildRegistryFromExams([
    { exam: uncertainExam, origin: "bundled" },
  ]);
  const singlePaperBp: ExamBlueprint = {
    blueprintId: "uncertain-test",
    version: 1,
    title: "Uncertain Test",
    description: "Should reject uncertain audio paper.",
    category: "certificate",
    level: "movers",
    durationMin: 25,
    enabledForGeneration: false,
    parts: [
      {
        id: "listening-paper",
        title: "Listening Paper",
        compositionMode: "atomic",
        dependencyScope: "paper",
        count: 1,
        canonicalPaperTypes: ["movers.listening.full-paper"],
      },
    ],
  };
  assert.equal(
    compileExamFromBlueprint(singlePaperBp, uncertainRegistry).ok,
    false,
  );
});
