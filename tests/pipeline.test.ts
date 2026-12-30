import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { countAnswered, countQuestions, getPartProgress } from "@/lib/answers";
import { gradeExam } from "@/lib/grading";
import {
  buildExamHealthReport,
  compileExam,
  extractAssetManifestFromExam,
  extractProtectedGradingKey,
  extractSpatialAnnotations,
  FLYERS_2018_TEMPLATE,
  KET_2020_TEMPLATE,
  listGoldenTemplates,
  MOVERS_2018_TEMPLATE,
  parsePlainTextAnswerKey,
  STARTERS_2018_TEMPLATE,
  stripGradingData,
  validateCanonicalExam,
  warningKey,
  type ExamSpatialAnnotations,
} from "@/lib/pipeline";
import type { ExamData, UserAnswersMap } from "@/types/exam";

const ROOT = process.cwd();
const PUBLIC_ROOT = path.join(ROOT, "public");

function loadFixtureExam(relPath: string): ExamData {
  return JSON.parse(
    fs.readFileSync(path.join(ROOT, relPath), "utf8"),
  ) as ExamData;
}

function localAssetExists(objectKey: string): boolean {
  return fs.existsSync(path.join(PUBLIC_ROOT, objectKey.replace(/^\/+/, "")));
}

/** Builds a full correct UserAnswersMap for any ExamData to verify grading & progress. */
function buildPerfectAnswers(exam: ExamData): UserAnswersMap {
  const answers: UserAnswersMap = {};
  for (const part of exam.parts) {
    for (const q of part.questions) {
      switch (q.type) {
        case "mcq":
        case "true_false":
          answers[q.id] = q.answer;
          break;
        case "fill_blank":
          answers[q.id] =
            q.acceptedAnswers[0] ??
            (typeof q.ui?.sampleAnswer === "string"
              ? q.ui.sampleAnswer
              : "Sample answer.");
          break;
        case "matching":
          answers[q.id] = { ...q.answers };
          break;
        case "image_pin_matching": {
          const pinAns: Record<string, string> = {};
          for (const label of q.labels) {
            if (!label.isExample && q.answers[label.id]) {
              pinAns[label.id] = q.answers[label.id];
            }
          }
          answers[q.id] = pinAns;
          break;
        }
        case "image_color_drop": {
          const dropAns: Record<string, { color?: string; text?: string }> = {};
          for (const z of q.zones) {
            if (z.isExample || z.isDistractor) continue;
            dropAns[z.id] = {
              ...(z.acceptedColors?.[0] ? { color: z.acceptedColors[0] } : {}),
              ...(z.acceptedTexts?.[0] ? { text: z.acceptedTexts[0] } : {}),
            };
          }
          answers[q.id] = dropAns;
          break;
        }
      }
    }
  }
  return answers;
}

test("Golden Templates match canonical Starters, Movers, Flyers, KET, and PET specs", () => {
  const templates = listGoldenTemplates();
  assert.equal(templates.length, 5);

  assert.equal(STARTERS_2018_TEMPLATE.parts.length, 9);
  assert.equal(STARTERS_2018_TEMPLATE.totalScorableItems, 45);

  assert.equal(MOVERS_2018_TEMPLATE.parts.length, 11);
  assert.equal(MOVERS_2018_TEMPLATE.totalScorableItems, 60);

  assert.equal(FLYERS_2018_TEMPLATE.parts.length, 12);
  assert.equal(FLYERS_2018_TEMPLATE.totalScorableItems, 69);

  assert.equal(KET_2020_TEMPLATE.parts.length, 12);
  assert.equal(KET_2020_TEMPLATE.totalScorableItems, 57);

  for (const tpl of templates) {
    const sum = tpl.parts.reduce((s, p) => s + p.scorableItems, 0);
    assert.equal(
      sum,
      tpl.totalScorableItems,
      `${tpl.id} part scorableItems sum must equal totalScorableItems`,
    );
  }
});

test("Plain-Text Answer Key Importer parses compact Movers sections and detects count errors", () => {
  const sample = `
LISTENING P2
swimming
River
bus
school
water

LISTENING P3
H
F
B
G
D
`;
  const parsed = parsePlainTextAnswerKey(sample, "movers-2018");
  assert.equal(
    parsed.findings.filter((f) => f.severity === "BLOCKER").length,
    0,
  );
  assert.deepEqual(parsed.parts["l-p2"]?.items, [
    ["swimming"],
    ["River"],
    ["bus"],
    ["school"],
    ["water"],
  ]);
  assert.deepEqual(parsed.parts["l-p3"]?.items, [
    ["h"],
    ["f"],
    ["b"],
    ["g"],
    ["d"],
  ]);

  // Invalid count and out-of-range option produce BLOCKERs
  const broken = parsePlainTextAnswerKey("LISTENING P4\nA\nZ\n", "movers-2018");
  const blockers = broken.findings.filter((f) => f.severity === "BLOCKER");
  assert.ok(blockers.some((b) => b.code === "IMPORT_COUNT_MISMATCH"));
  assert.ok(blockers.some((b) => b.code === "IMPORT_INVALID_MCQ_OPTION"));
});

test("Plain-Text Answer Key Importer parses real Flyers 1 Test 1 answer sheet format", () => {
  const flyersTest1Text = `
TEST 1
LISTENING
Part 1
Katy - flower seller under umbrella
David - man carrying shopping bag
Richard - man reading newspaper at bus stop
Paul - man with suitcases on bridge
Clare - woman washing windows

Part 2
Cledon
320
film stars
pancakes
flags

Part 3: 1G, 2E, 3C, 4F, 5H
Part 4: 1C, 2B, 3C, 4A, 5B

Part 5
Orange - planet between two large stars
SILVER - box
ALIENS - robot's tablet
Yellow - rocket in the sky
Blue - smaller rock

READING & WRITING
Part 1
factories
police stations
a pizza
a bank
a waiter
stadiums
cereal
salt
artists
honey

Part 2: 1B, 2F, 3D, 4H, 5A

Part 3
once
foggy
tried
minutes
believe
The day the whales arrived

Part 4
because
Some
like
Other
them
every
feed
there
can't
Most

Part 5
phoned / called / rang their school
ten o'clock
shoulder
three hours
biscuits / cookies
cold / wet / tired
hot chocolate

Part 6
in
been
could
so
will
`;

  const parsed = parsePlainTextAnswerKey(flyersTest1Text, "flyers-2018");
  const blockers = parsed.findings.filter((f) => f.severity === "BLOCKER");
  assert.equal(blockers.length, 0, `Unexpected blockers: ${JSON.stringify(blockers)}`);
  assert.equal(parsed.parts["l-p1"]?.pins?.length, 5);
  assert.equal(parsed.parts["l-p5"]?.colorZones?.length, 5);
  assert.equal(parsed.parts["l-p5"]?.colorZones?.[0]?.kind, "color");
  assert.deepEqual(parsed.parts["l-p5"]?.colorZones?.[0]?.acceptedColors, ["orange"]);
  assert.equal(parsed.parts["l-p5"]?.colorZones?.[1]?.kind, "text");
  assert.deepEqual(parsed.parts["l-p5"]?.colorZones?.[1]?.acceptedTexts, ["SILVER"]);
  assert.deepEqual(parsed.parts["rw-p5"]?.items?.[0], [
    "phoned",
    "called",
    "rang their school",
  ]);
  assert.deepEqual(parsed.parts["rw-p5"]?.items?.[4], ["biscuits", "cookies"]);
});

test("Exam Compiler compiles isolated fixture cleanly without fabricating coordinates", () => {
  const fixture = loadFixtureExam("data/exams/movers/mv1-01.json");
  const manifest = extractAssetManifestFromExam(fixture);

  // Calibrated isolated sample annotations (non-collinear, valid percentages)
  const calibratedAnnotations: ExamSpatialAnnotations = {
    "l-p1": [
      { id: "t1", type: "point", x: 15, y: 32, note: "Peter" },
      { id: "t2", type: "point", x: 35, y: 61, note: "Jim" },
      { id: "t3", type: "point", x: 52, y: 40, note: "Daisy" },
      { id: "t4", type: "point", x: 70, y: 74, note: "Jane" },
      { id: "t5", type: "point", x: 84, y: 28, note: "Sally" },
    ],
    "l-p5": [
      { id: "z1", type: "region", x: 10, y: 20, w: 12, h: 12, kind: "color" },
      { id: "z2", type: "region", x: 30, y: 45, w: 14, h: 10, kind: "color" },
      { id: "z3", type: "text_region", x: 50, y: 18, w: 15, h: 12, kind: "text" },
      { id: "z4", type: "region", x: 65, y: 60, w: 12, h: 14, kind: "color" },
      { id: "z5", type: "region", x: 80, y: 30, w: 10, h: 12, kind: "color" },
    ],
  };

  // Recompile with existing fixture + calibrated annotations
  const compiled = compileExam({
    id: fixture.id,
    level: fixture.level,
    title: fixture.title,
    templateId: "movers-2018",
    existingExam: fixture,
    assets: manifest,
    annotations: calibratedAnnotations,
  });

  // Preserve answer keys from fixture onto the calibrated regions
  const l5 = compiled.exam.parts.find((p) => p.id === "l-p5")?.questions[0];
  assert.equal(l5?.type, "image_color_drop");

  // Recompile with explicit imported answer key for l-p5
  const imported = parsePlainTextAnswerKey(
    `
LISTENING P5
Red - roof
Blue - window
SUN - sign
Green - door
Yellow - car
`,
    "movers-2018",
  );

  const compiled2 = compileExam({
    id: fixture.id,
    level: fixture.level,
    title: fixture.title,
    templateId: "movers-2018",
    existingExam: fixture,
    assets: manifest,
    annotations: calibratedAnnotations,
    answerKey: imported.parts,
    status: "published",
  });

  assert.equal(compiled2.validation.valid, true);
  assert.equal(compiled2.validation.blockers.length, 0);
  assert.equal(compiled2.exam.status, "published");
  assert.equal(compiled2.gradingKey.examId, "mv1-01");
  assert.ok(Object.keys(compiled2.gradingKey.answers).length > 0);

  // Compiling without annotations and without existingExam never fabricates coords
  const noCoords = compileExam({
    id: "mv-draft-01",
    level: "movers",
    title: "Movers Draft",
    templateId: "movers-2018",
    status: "published",
  });
  assert.equal(noCoords.exam.status, "draft");
  assert.ok(noCoords.validation.blockers.length > 0);
  const pinQ = noCoords.exam.parts[0]?.questions[0];
  assert.equal(pinQ?.type, "image_pin_matching");
  if (pinQ?.type === "image_pin_matching") {
    assert.equal(pinQ.targets.length, 0);
  }
});

test("Regression fixture: Movers 1 Test 1 (mv1-01) health report, interactions, progress & grading", () => {
  const exam = loadFixtureExam("data/exams/movers/mv1-01.json");
  const health = buildExamHealthReport(exam, {
    templateId: "movers-2018",
    assetExists: localAssetExists,
  });

  assert.equal(health.blockerCount, 0);
  const assetCheck = health.checks.find((c) => c.id === "asset_availability");
  assert.ok(
    assetCheck &&
      assetCheck.findings.every((f) => f.severity !== "BLOCKER"),
    "KET image assets must all exist with zero blockers",
  );
  assert.equal(
    health.checks.find((c) => c.id === "question_counts")?.status,
    "pass",
  );

  // Full interaction + grading regression
  assert.equal(countQuestions(exam), 60);
  const perfect = buildPerfectAnswers(exam);
  assert.equal(countAnswered(exam, perfect), 60);
  for (const part of exam.parts) {
    assert.equal(getPartProgress(part, perfect).complete, true);
  }
  const graded = gradeExam(exam, perfect);
  // 58 objective questions auto-graded + 2 guided writing sentences (rw-p6-q5, rw-p6-q6) pending manual grading
  assert.equal(graded.objectiveScore, 58);
  assert.equal(graded.objectiveTotal, 58);
  assert.equal(graded.pendingManualCount, 2);
  assert.equal(graded.hasPendingManual, true);
  assert.equal(graded.wrongQuestions, "");

  // Protected grading key extraction & student payload stripping
  const key = extractProtectedGradingKey(exam, "movers-2018");
  assert.ok(Object.keys(key.answers).length > 0);
  const studentPayload = stripGradingData(exam);
  const strippedGrade = gradeExam(studentPayload, perfect);
  assert.ok(strippedGrade.score < graded.score);
});

test("Regression fixture: Flyers 1 Test 1 (fl1-01) health report, warning gate, interactions & grading", () => {
  const exam = loadFixtureExam("data/exams/flyers/fl1-01.json");
  const health = buildExamHealthReport(exam, {
    templateId: "flyers-2018",
    assetExists: localAssetExists,
  });

  assert.equal(health.blockerCount, 0);
  const assetCheck = health.checks.find((c) => c.id === "asset_availability");
  assert.ok(
    assetCheck &&
      assetCheck.findings.every((f) => f.severity !== "BLOCKER"),
    "KET image assets must all exist with zero blockers",
  );

  // Acknowledging all warnings unlocks publication gate when blockers === 0
  const allWarningKeys = health.unacknowledgedWarnings.map(warningKey);
  const ackedHealth = buildExamHealthReport(
    { ...exam, acknowledgedWarnings: allWarningKeys },
    { templateId: "flyers-2018", assetExists: localAssetExists },
  );
  assert.equal(ackedHealth.canPublish, true);

  // Full interaction + grading regression (69 scorable items including colour + text cards)
  assert.equal(countQuestions(exam), 69);
  const perfect = buildPerfectAnswers(exam);
  assert.equal(countAnswered(exam, perfect), 69);
  const graded = gradeExam(exam, perfect);
  // 68 objective questions auto-graded + 1 story writing task (rw-p7-q1) pending manual grading
  assert.equal(graded.objectiveScore, 68);
  assert.equal(graded.objectiveTotal, 68);
  assert.equal(graded.pendingManualCount, 1);
  assert.equal(graded.hasPendingManual, true);
  assert.equal(graded.wrongQuestions, "");

  // Round-trip spatial annotation extraction
  const extracted = extractSpatialAnnotations(exam);
  assert.equal(extracted["l-p1"]?.length, 5);
  assert.equal(extracted["l-p5"]?.length, 5);
});

test("Regression fixture: KET 1 (2020) Test 1 (ket1-01) health report, progress & grading", () => {
  const exam = loadFixtureExam("data/exams/ket/ket1-01.json");
  const health = buildExamHealthReport(exam, {
    templateId: "ket-2020",
    assetExists: localAssetExists,
  });

  assert.equal(health.blockerCount, 0);
  const assetCheck = health.checks.find((c) => c.id === "asset_availability");
  assert.ok(
    assetCheck &&
      assetCheck.findings.every((f) => f.severity !== "BLOCKER"),
    "KET image assets must all exist with zero blockers",
  );
  assert.equal(
    health.checks.find((c) => c.id === "question_counts")?.status,
    "pass",
  );

  assert.equal(countQuestions(exam), 57);
  const perfect = buildPerfectAnswers(exam);
  assert.equal(countAnswered(exam, perfect), 57);
  const graded = gradeExam(exam, perfect);
  // 55 objective questions auto-graded + 2 writing tasks (rw-p6-q1, rw-p7-q1) pending manual grading
  assert.equal(graded.objectiveScore, 55);
  assert.equal(graded.objectiveTotal, 55);
  assert.equal(graded.pendingManualCount, 2);
  assert.equal(graded.hasPendingManual, true);
  assert.equal(graded.wrongQuestions, "");
});
