import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { resolveMcqOptionId } from "@/lib/answers";
import { gradeExam, isQuestionCorrect } from "@/lib/grading";
import { findBuiltinBlueprint } from "@/lib/modular/blueprints";
import { compileExamFromBlueprint } from "@/lib/modular/compiler";
import { resolveOptionStyle } from "@/lib/partLayout";
import {
  buildExamHealthReport,
  compileExam,
  extractAssetManifestFromExam,
  extractSpatialAnnotations,
  FLYERS_2018_TEMPLATE,
  MOVERS_2018_TEMPLATE,
  parsePlainTextAnswerKey,
  resolveTemplateQuestionSpec,
  validateCanonicalExam,
} from "@/lib/pipeline";
import { buildAnswerReview } from "@/lib/review";
import { loadQuestionBankRegistry } from "@/lib/server/modularRuntime";
import type { ExamData, McqQuestion, UserAnswersMap } from "@/types/exam";

const ROOT = process.cwd();
const PUBLIC_ROOT = path.join(ROOT, "public");

function loadExam(relPath: string): ExamData {
  return JSON.parse(
    fs.readFileSync(path.join(ROOT, relPath), "utf8"),
  ) as ExamData;
}

function localAssetExists(objectKey: string): boolean {
  return fs.existsSync(path.join(PUBLIC_ROOT, objectKey.replace(/^\/+/, "")));
}

test("All Starters, Movers, and Flyers exams pass canonical validation and health checks", () => {
  const checks: Array<{ rel: string; templateId: string }> = [
    { rel: "data/exams/starters/st-01.json", templateId: "starters-2018" },
    { rel: "data/exams/starters/st-02.json", templateId: "starters-2018" },
    { rel: "data/exams/starters/st-03.json", templateId: "starters-2018" },
    { rel: "data/exams/movers/mv1-01.json", templateId: "movers-2018" },
    { rel: "data/exams/movers/mv1-02.json", templateId: "movers-2018" },
    { rel: "data/exams/movers/mv1-03.json", templateId: "movers-2018" },
    { rel: "data/exams/flyers/fl1-01.json", templateId: "flyers-2018" },
    { rel: "data/exams/flyers/fl1-02.json", templateId: "flyers-2018" },
    { rel: "data/exams/flyers/fl1-03.json", templateId: "flyers-2018" },
  ];

  for (const { rel, templateId } of checks) {
    const exam = loadExam(rel);
    const health = buildExamHealthReport(exam, {
      templateId,
      assetExists: localAssetExists,
    });
    assert.equal(
      health.blockerCount,
      0,
      `${rel} had blockers: ${JSON.stringify(
        health.checks.flatMap((c) => c.findings).filter((f) => f.severity === "BLOCKER"),
      )}`,
    );
  }
});

test("Movers and Flyers rw-p3 support mixed question types (Q1-5 fill_blank, Q6 mcq) and rw-p4 uses selectable MCQ options", () => {
  const moversRw3Tpl = MOVERS_2018_TEMPLATE.parts.find((p) => p.id === "rw-p3")!;
  const flyersRw3Tpl = FLYERS_2018_TEMPLATE.parts.find((p) => p.id === "rw-p3")!;

  for (const tpl of [moversRw3Tpl, flyersRw3Tpl]) {
    for (let ordinal = 1; ordinal <= 5; ordinal++) {
      assert.equal(resolveTemplateQuestionSpec(tpl, ordinal).questionType, "fill_blank");
    }
    const q6Spec = resolveTemplateQuestionSpec(tpl, 6);
    assert.equal(q6Spec.questionType, "mcq");
    assert.equal(q6Spec.mcqOptionCount, 3);
  }

  for (const rel of [
    "data/exams/movers/mv1-01.json",
    "data/exams/movers/mv1-02.json",
    "data/exams/movers/mv1-03.json",
    "data/exams/flyers/fl1-01.json",
    "data/exams/flyers/fl1-02.json",
    "data/exams/flyers/fl1-03.json",
  ]) {
    const exam = loadExam(rel);
    const rw3 = exam.parts.find((p) => p.id === "rw-p3")!;
    assert.equal(rw3.questions.length, 6);
    for (let i = 0; i < 5; i++) {
      assert.equal(rw3.questions[i].type, "fill_blank", `${rel} rw-p3 Q${i + 1}`);
      assert.equal(resolveOptionStyle(rw3.questions[i], rw3), undefined);
    }
    const q6 = rw3.questions[5];
    assert.equal(q6.type, "mcq", `${rel} rw-p3 Q6 must be mcq`);
    if (q6.type === "mcq") {
      assert.equal(q6.options.length, 3);
      assert.ok(q6.options.some((o) => o.id === q6.answer));
      assert.ok(q6.options.every((o) => o.text.trim().length > 0));
    }

    const rw4 = exam.parts.find((p) => p.id === "rw-p4")!;
    assert.equal(rw4.optionStyle, "abc_horizontal");
    for (const q of rw4.questions) {
      assert.equal(q.type, "mcq", `${rel} rw-p4 ${q.id} must be mcq`);
      assert.equal(resolveOptionStyle(q, rw4), "abc_horizontal");
      if (q.type === "mcq") {
        assert.equal(q.options.length, 3);
        assert.ok(q.options.some((o) => o.id === q.answer));
        assert.ok(q.options.every((o) => o.text.trim().length > 0));
      }
    }
  }

  // Validator rejects a Movers rw-p3 where Q6 regresses to fill_blank
  const broken = loadExam("data/exams/movers/mv1-01.json");
  const rw3 = broken.parts.find((p) => p.id === "rw-p3")!;
  rw3.questions[5] = {
    id: "rw-p3-q6",
    number: 6,
    type: "fill_blank",
    prompt: "Question 6",
    acceptedAnswers: ["Zoe helps her family"],
  };
  const report = validateCanonicalExam(broken, { templateId: "movers-2018" });
  assert.equal(report.valid, false);
  assert.ok(
    report.blockers.some(
      (b) => b.code === "QUESTION_TYPE_MISMATCH" && b.path.includes("rw-p3-q6"),
    ),
  );
});

test("Legacy text answers on migrated MCQ questions remain compatible in grading and review", () => {
  const mv1 = loadExam("data/exams/movers/mv1-01.json");
  const rw3 = mv1.parts.find((p) => p.id === "rw-p3")!;
  const rw4 = mv1.parts.find((p) => p.id === "rw-p4")!;
  const q6 = rw3.questions[5] as McqQuestion;
  const rw4q1 = rw4.questions[0] as McqQuestion;

  // Canonical option id
  assert.equal(resolveMcqOptionId(q6, "c"), "c");
  assert.equal(isQuestionCorrect(q6, "c", rw3), true);
  assert.equal(isQuestionCorrect(q6, "a", rw3), false);

  // Legacy text answer saved before fill_blank -> mcq migration
  assert.equal(resolveMcqOptionId(q6, "Zoe helps her family"), "c");
  assert.equal(resolveMcqOptionId(q6, "  zoe helps her family "), "c");
  assert.equal(isQuestionCorrect(q6, "Zoe helps her family", rw3), true);
  assert.equal(isQuestionCorrect(rw4q1, "or", rw4), true);
  assert.equal(isQuestionCorrect(rw4q1, "because", rw4), false);

  // Review renders readable option text for both canonical and legacy answers
  const review = buildAnswerReview(mv1, {
    "rw-p3-q6": "Zoe helps her family",
    "rw-p4-q1": "b",
  });
  const q6Review = review.find((r) => r.id === "rw-p3-q6");
  const rw4q1Review = review.find((r) => r.id === "rw-p4-q1");
  assert.equal(q6Review?.isCorrect, true);
  assert.equal(q6Review?.userAnswer, "Zoe helps her family");
  assert.equal(q6Review?.correctAnswer, "Zoe helps her family");
  assert.equal(rw4q1Review?.isCorrect, true);
  assert.equal(rw4q1Review?.userAnswer, "or");
  assert.equal(rw4q1Review?.correctAnswer, "or");

  // Disambiguation edge case: Flyers fl1-02 rw-p4-q2 has options a:"The", b:"A", c:"Every" (answer "a")
  const fl2 = loadExam("data/exams/flyers/fl1-02.json");
  const fl2Rw4 = fl2.parts.find((p) => p.id === "rw-p4")!;
  const fl2Q2 = fl2Rw4.questions[1] as McqQuestion;
  assert.equal(resolveMcqOptionId(fl2Q2, "a"), "a"); // canonical option id -> "The"
  assert.equal(resolveMcqOptionId(fl2Q2, "The"), "a"); // legacy text -> "The"
  assert.equal(resolveMcqOptionId(fl2Q2, "A"), "b"); // legacy text "A" -> option b (wrong!)
  assert.equal(isQuestionCorrect(fl2Q2, "a", fl2Rw4), true);
  assert.equal(isQuestionCorrect(fl2Q2, "The", fl2Rw4), true);
  assert.equal(isQuestionCorrect(fl2Q2, "A", fl2Rw4), false);
});

test("Studio Plain-Text Answer Key Importer & Exam Compiler resolve mixed rw-p3 and rw-p4 text or letter keys", () => {
  const existing = loadExam("data/exams/movers/mv1-01.json");
  const textKey = `
READING & WRITING
Part 3
drove
long
clouds
glasses
listening
Zoe helps her family

Part 4
or
them
their
at
find
`;
  const parsed = parsePlainTextAnswerKey(textKey, "movers-2018");
  const blockers = parsed.findings.filter((f) => f.severity === "BLOCKER");
  assert.equal(blockers.length, 0, JSON.stringify(blockers));

  const compiled = compileExam({
    id: existing.id,
    level: existing.level,
    title: existing.title,
    templateId: "movers-2018",
    existingExam: existing,
    assets: extractAssetManifestFromExam(existing),
    answerKey: parsed.parts,
  });

  assert.equal(
    compiled.validation.valid,
    true,
    JSON.stringify(compiled.validation.blockers),
  );
  const compiledRw3 = compiled.exam.parts.find((p) => p.id === "rw-p3")!;
  const compiledQ6 = compiledRw3.questions[5];
  assert.equal(compiledQ6.type, "mcq");
  if (compiledQ6.type === "mcq") {
    assert.equal(compiledQ6.answer, "c");
    assert.equal(compiledQ6.options[2]?.text, "Zoe helps her family");
  }

  const compiledRw4 = compiled.exam.parts.find((p) => p.id === "rw-p4")!;
  assert.deepEqual(
    compiledRw4.questions.map((q) => (q.type === "mcq" ? q.answer : "")),
    ["b", "c", "b", "b", "a"],
  );

  // Also verify letter-based Studio import for rw-p3 Q6 and rw-p4
  const letterKey = `
READING & WRITING
Part 3
drove
long
clouds
glasses
listening
C

Part 4
B
C
B
B
A
`;
  const parsedLetters = parsePlainTextAnswerKey(letterKey, "movers-2018");
  assert.equal(
    parsedLetters.findings.filter((f) => f.severity === "BLOCKER").length,
    0,
  );
  const compiledLetters = compileExam({
    id: existing.id,
    level: existing.level,
    title: existing.title,
    templateId: "movers-2018",
    existingExam: existing,
    assets: extractAssetManifestFromExam(existing),
    answerKey: parsedLetters.parts,
  });
  assert.equal(
    compiledLetters.validation.valid,
    true,
    JSON.stringify(compiledLetters.validation.blockers),
  );
  const q6Letters = compiledLetters.exam.parts.find((p) => p.id === "rw-p3")!
    .questions[5];
  assert.equal(q6Letters.type === "mcq" ? q6Letters.answer : "", "c");
});

test("Simulacrum modular registry and compiler preserve mixed question types in Movers and Flyers", async () => {
  const registry = await loadQuestionBankRegistry();

  const moversRw3Mod = registry.modules.find(
    (m) => m.moduleId === "movers:mv1-01:rw-p3",
  );
  assert.ok(moversRw3Mod);
  assert.deepEqual(
    [...moversRw3Mod.questionTypes].sort(),
    ["fill_blank", "mcq"],
  );

  const moversRw4Mod = registry.modules.find(
    (m) => m.moduleId === "movers:mv1-01:rw-p4",
  );
  assert.ok(moversRw4Mod);
  assert.deepEqual(moversRw4Mod.questionTypes, ["mcq"]);

  for (const bpId of ["movers-full-modular", "flyers-full-modular"]) {
    const bp = findBuiltinBlueprint(bpId)!;
    const outcome = compileExamFromBlueprint(bp, registry, {
      seed: "mixed-type-regression-seed",
    });
    assert.equal(outcome.ok, true);
    if (!outcome.ok) continue;

    const rw3 = outcome.instance.resolvedExam.parts.find((p) => p.id === "rw-p3")!;
    assert.equal(rw3.questions.slice(0, 5).every((q) => q.type === "fill_blank"), true);
    const q6 = rw3.questions[5];
    assert.equal(q6.type, "mcq");
    if (q6.type === "mcq") {
      assert.equal(q6.options.length, 3);
    }

    const rw4 = outcome.instance.resolvedExam.parts.find((p) => p.id === "rw-p4")!;
    assert.equal(rw4.questions.every((q) => q.type === "mcq"), true);

    // Grade rw-p3 and rw-p4 on compiled exam
    const answers: UserAnswersMap = {};
    for (const q of [...rw3.questions, ...rw4.questions]) {
      if (q.type === "mcq") answers[q.id] = q.answer;
      else if (q.type === "fill_blank") answers[q.id] = q.acceptedAnswers[0];
    }
    const subExam: ExamData = {
      ...outcome.instance.resolvedExam,
      parts: [rw3, rw4],
    };
    const graded = gradeExam(subExam, answers);
    assert.equal(graded.score, rw3.questions.length + rw4.questions.length);
    assert.equal(graded.wrongQuestions, "");
  }
});
