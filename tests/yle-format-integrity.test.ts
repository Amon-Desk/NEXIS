import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  getQuestionGradingStatus,
  getSubjectiveScoringConfig,
  gradeExam,
  isSubjectiveQuestion,
} from "@/lib/grading";
import { findBuiltinBlueprint } from "@/lib/modular/blueprints";
import { compileExamFromBlueprint } from "@/lib/modular/compiler";
import { tagExam } from "@/lib/modular/tagger";
import { formatPartTabLabel, isLongFormWritingQuestion } from "@/lib/partLayout";
import { buildExamHealthReport, validateCanonicalExam } from "@/lib/pipeline";
import { loadQuestionBankRegistry } from "@/lib/server/modularRuntime";
import {
  computeYleShieldSummary,
  percentageToYleShields,
  resolveYleQuestionSlot,
  validateYleExamFormat,
  YLE_FORMAT_REGISTRY,
} from "@/lib/yle";
import type { ExamData, UserAnswersMap } from "@/types/exam";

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

test("Canonical YLE Format Registry defines all parts and question-level slots for Starters, Movers, and Flyers", () => {
  assert.equal(YLE_FORMAT_REGISTRY.starters.totalParts, 9);
  assert.equal(YLE_FORMAT_REGISTRY.starters.totalScorableItems, 45);
  assert.equal(YLE_FORMAT_REGISTRY.movers.totalParts, 11);
  assert.equal(YLE_FORMAT_REGISTRY.movers.totalScorableItems, 60);
  assert.equal(YLE_FORMAT_REGISTRY.flyers.totalParts, 12);
  assert.equal(YLE_FORMAT_REGISTRY.flyers.totalScorableItems, 69);

  // Movers & Flyers R&W Part 3: Q1-5 fill_blank, Q6 3-option mcq title
  for (const level of ["movers", "flyers"] as const) {
    for (let q = 1; q <= 5; q++) {
      const slot = resolveYleQuestionSlot(level, "rw-p3", q);
      assert.equal(slot?.expectedType, "fill_blank");
      assert.equal(slot?.grading, "auto");
    }
    const q6 = resolveYleQuestionSlot(level, "rw-p3", 6);
    assert.equal(q6?.expectedType, "mcq");
    assert.equal(q6?.mcqOptionCount, 3);
    assert.equal(q6?.grading, "auto");
  }

  // Movers R&W Part 6: Q1-2 sentence completion, Q3-4 short answers, Q5-6 open-ended manual
  for (let q = 1; q <= 4; q++) {
    assert.equal(resolveYleQuestionSlot("movers", "rw-p6", q)?.grading, "auto");
  }
  for (const q of [5, 6]) {
    assert.equal(resolveYleQuestionSlot("movers", "rw-p6", q)?.grading, "manual");
  }

  // Movers & Flyers Listening Part 5: mixed colour + text zones
  for (const level of ["movers", "flyers"] as const) {
    const lp5 = resolveYleQuestionSlot(level, "l-p5", 1);
    assert.equal(lp5?.expectedType, "image_color_drop");
    assert.equal(lp5?.colorZoneExpectation?.requireColorZones, true);
    assert.equal(lp5?.colorZoneExpectation?.requireTextZones, true);
  }

  // Starters Listening Part 4: colour-only
  const stLp4 = resolveYleQuestionSlot("starters", "l-p4", 1);
  assert.equal(stLp4?.colorZoneExpectation?.disallowTextZones, true);

  // Flyers R&W Part 7: open-ended long-form story writing
  const flRw7 = resolveYleQuestionSlot("flyers", "rw-p7", 1);
  assert.equal(flRw7?.grading, "manual");
  assert.equal(flRw7?.isLongFormWriting, true);
  assert.equal(flRw7?.minWords, 20);
});

test("Open-ended YLE tasks (Movers rw-p6 Q5-6, Flyers rw-p7 Q1) never use exact string matching", () => {
  // Movers rw-p6 Q5-6
  for (const id of ["mv1-01", "mv1-02", "mv1-03"]) {
    const exam = loadExam(`data/exams/movers/${id}.json`);
    const rw6 = exam.parts.find((p) => p.id === "rw-p6")!;
    assert.equal(rw6.questions.length, 6);

    for (let i = 0; i < 4; i++) {
      assert.equal(isSubjectiveQuestion(rw6.questions[i], rw6), false);
    }
    for (const i of [4, 5]) {
      const q = rw6.questions[i];
      assert.equal(isSubjectiveQuestion(q, rw6), true, `${id} ${q.id} must be subjective`);
      assert.equal(
        getQuestionGradingStatus(q, "The sun is shining brightly.", { part: rw6 }),
        "pending",
      );
      assert.equal(
        getQuestionGradingStatus(q, "The sun is shining brightly.", {
          part: rw6,
          isAnonymous: true,
        }),
        "ungraded",
      );
      assert.equal(getSubjectiveScoringConfig(exam, q).max, 1);
    }

    const subExam: ExamData = { ...exam, parts: [rw6] };
    const answers: UserAnswersMap = {
      [rw6.questions[0].id]: rw6.questions[0].type === "fill_blank" ? rw6.questions[0].acceptedAnswers[0] : "",
      [rw6.questions[1].id]: rw6.questions[1].type === "fill_blank" ? rw6.questions[1].acceptedAnswers[0] : "",
      [rw6.questions[2].id]: rw6.questions[2].type === "fill_blank" ? rw6.questions[2].acceptedAnswers[0] : "",
      [rw6.questions[3].id]: rw6.questions[3].type === "fill_blank" ? rw6.questions[3].acceptedAnswers[0] : "",
      [rw6.questions[4].id]: "A completely original student sentence.",
      [rw6.questions[5].id]: "Another valid sentence about the scene.",
    };
    const graded = gradeExam(subExam, answers);
    assert.equal(graded.objectiveScore, 4);
    assert.equal(graded.objectiveTotal, 4);
    assert.equal(graded.pendingManualCount, 2);
    assert.equal(graded.wrongQuestions, "");
  }

  // Flyers rw-p7 Q1
  for (const id of ["fl1-01", "fl1-02", "fl1-03"]) {
    const exam = loadExam(`data/exams/flyers/${id}.json`);
    const rw7 = exam.parts.find((p) => p.id === "rw-p7")!;
    const q1 = rw7.questions[0];

    assert.equal(isSubjectiveQuestion(q1, rw7), true, `${id} rw-p7-q1 must be subjective`);
    assert.equal(isLongFormWritingQuestion(q1, rw7), true, `${id} rw-p7-q1 must render as long-form writing`);
    assert.equal(getSubjectiveScoringConfig(exam, q1).max, 5);
    assert.equal(
      getQuestionGradingStatus(
        q1,
        "One day a tortoise walked into a tall building and took the lift up to the roof garden to eat plants.",
        { part: rw7 },
      ),
      "pending",
    );

    const graded = gradeExam(
      { ...exam, parts: [rw7] },
      { [q1.id]: "One sunny morning, the characters went on an adventure together." },
    );
    assert.equal(graded.pendingManualCount, 1);
    assert.equal(graded.wrongQuestions, "");
  }
});

test("Validation distinguishes full official YLE exams from partial practice sets and Simulacrum tests", async () => {
  const mv1 = loadExam("data/exams/movers/mv1-01.json");
  const rw3 = mv1.parts.find((p) => p.id === "rw-p3")!;
  const rw6 = mv1.parts.find((p) => p.id === "rw-p6")!;

  const partialPractice: ExamData = {
    ...mv1,
    id: "mv1-practice-rw",
    ui: { ...mv1.ui, validationMode: "partial_practice" },
    parts: [rw3, rw6],
  };

  // Partial practice set passes partial_practice mode with 0 blockers
  const partialReport = validateCanonicalExam(partialPractice, {
    validationMode: "partial_practice",
  });
  assert.equal(partialReport.valid, true, JSON.stringify(partialReport.blockers));

  // Same 2-part exam fails full_official mode because canonical parts are missing
  const fullReport = validateCanonicalExam(partialPractice, {
    validationMode: "full_official",
  });
  assert.equal(fullReport.valid, false);
  assert.ok(
    fullReport.blockers.some(
      (b) =>
        b.code === "TEMPLATE_PART_COUNT_MISMATCH" ||
        b.code === "YLE_MISSING_CANONICAL_PART",
    ),
  );

  // Skill-scoped Simulacrum runs (listening & reading_writing) pass YLE simulacrum validation
  const registry = await loadQuestionBankRegistry();
  for (const bpId of [
    "starters-full-modular",
    "movers-full-modular",
    "flyers-full-modular",
  ]) {
    const bp = findBuiltinBlueprint(bpId)!;
    for (const skillScope of ["full", "listening", "reading_writing"] as const) {
      const outcome = compileExamFromBlueprint(bp, registry, {
        seed: `yle-audit-${bpId}-${skillScope}`,
        skillScope,
      });
      assert.equal(outcome.ok, true, `${bpId} (${skillScope}) failed: ${!outcome.ok ? outcome.errors.join("; ") : ""}`);
      if (!outcome.ok) continue;
      const yleBlockers = validateYleExamFormat(outcome.instance.resolvedExam, {
        mode: "simulacrum",
      }).filter((f) => f.severity === "BLOCKER");
      assert.deepEqual(yleBlockers, []);
    }
  }
});

test("Validator and Question Bank tagger catch format regressions on YLE parts", () => {
  // Regression 1: Movers rw-p6 Q5 reverts to exact-match fill_blank
  const mvBroken = loadExam("data/exams/movers/mv1-01.json");
  const rw6 = mvBroken.parts.find((p) => p.id === "rw-p6")!;
  rw6.questions[4] = {
    id: "rw-p6-q5",
    number: 5,
    type: "fill_blank",
    prompt: "Question 5",
    acceptedAnswers: ["A pirate is sleeping."],
  };
  const mvReport = validateCanonicalExam(mvBroken);
  assert.equal(mvReport.valid, false);
  assert.ok(
    mvReport.blockers.some((b) => b.code === "YLE_OPEN_ENDED_EXACT_MATCH"),
  );

  const tagged = tagExam(mvBroken, "bundled");
  const rw6Mod = tagged.modules.find((m) => m.moduleId === "movers:mv1-01:rw-p6");
  assert.equal(rw6Mod?.auditStatus, "needs_review");

  // Regression 2: Flyers l-p5 drops text zones (colour-only instead of mixed)
  const flBroken = loadExam("data/exams/flyers/fl1-01.json");
  const lp5 = flBroken.parts.find((p) => p.id === "l-p5")!;
  const q5 = lp5.questions[0];
  if (q5.type === "image_color_drop") {
    for (const z of q5.zones) {
      z.kind = "color";
      z.acceptedColors = ["red"];
      delete z.acceptedTexts;
    }
  }
  const flReport = buildExamHealthReport(flBroken, {
    assetExists: localAssetExists,
  });
  assert.ok(flReport.blockerCount > 0);
  const flBlockers = flReport.checks
    .flatMap((c) => c.findings)
    .filter((f) => f.severity === "BLOCKER");
  assert.ok(
    flBlockers.some((b) => b.code === "YLE_COLOR_ZONE_MISSING_TEXT"),
  );
});

test("formatPartTabLabel clearly distinguishes skills across YLE, KET, PET, IELTS, and School exams", () => {
  assert.equal(formatPartTabLabel({ id: "rw-p6", title: "Reading & Writing - Part 6" }, "Part 6"), "R&W P6");
  assert.equal(formatPartTabLabel({ id: "l-p1", title: "Listening - Part 1" }, "Part 8"), "L P1");
  assert.equal(formatPartTabLabel({ id: "r-p2", title: "Reading - Passage 2" }, "Part 6"), "R P2");
  assert.equal(formatPartTabLabel({ id: "w-t1", title: "Writing - Task 1" }, "Part 8"), "W T1");
  assert.equal(formatPartTabLabel({ id: "part-1-pronunciation", title: "Part 1: Pronunciation" }, "Part 1"), "Part 1");
});

test("computeYleShieldSummary computes per-skill 1-5 shields for YLE and returns null for non-YLE", () => {
  assert.equal(percentageToYleShields(0.9), 5);
  assert.equal(percentageToYleShields(0.72), 4);
  assert.equal(percentageToYleShields(0.55), 3);
  assert.equal(percentageToYleShields(0.4), 2);
  assert.equal(percentageToYleShields(0.1), 1);

  const mv1 = loadExam("data/exams/movers/mv1-01.json");
  const shields = computeYleShieldSummary(mv1, {});
  assert.ok(shields);
  assert.equal(shields.length, 2);
  assert.equal(shields[0].section, "listening");
  assert.equal(shields[1].section, "reading_writing");
  assert.equal(shields[0].shields, 1);

  const ket1 = loadExam("data/exams/ket/ket1-01.json");
  assert.equal(computeYleShieldSummary(ket1, {}), null);
});
