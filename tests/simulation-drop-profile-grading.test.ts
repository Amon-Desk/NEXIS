import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  countWords,
  getQuestionGradingStatus,
  getSubjectiveScoringConfig,
  gradeExam,
  GRADING_STATUS_LABELS,
  isIeltsExam,
  isSubjectiveQuestion,
} from "@/lib/grading";
import { findBuiltinBlueprint } from "@/lib/modular/blueprints";
import {
  compileExamFromBlueprint,
  evaluateBlueprintFeasibility,
  validateCompiledListeningIntegrity,
} from "@/lib/modular/compiler";
import {
  buildDropProfileScopeKey,
  type TeacherDropProfileConfig,
} from "@/lib/modular/types";
import { buildAnswerReview, buildRankedAnswerReview } from "@/lib/review";
import { loadQuestionBankRegistry } from "@/lib/server/modularRuntime";
import {
  createAnonymousSimulationToken,
  createRankedSessionToken,
  verifyAnonymousSimulationToken,
  verifyRankedSessionToken,
} from "@/lib/server/tokens";
import type { ExamData } from "@/types/exam";

process.env.STUDIO_SESSION_SECRET =
  process.env.STUDIO_SESSION_SECRET || "test-secret-for-nexis-simulation";

function loadJsonExam(relPath: string): ExamData {
  const full = path.join(process.cwd(), relPath);
  return JSON.parse(fs.readFileSync(full, "utf8")) as ExamData;
}

test("Anonymous and teacher simulation session tokens remain strictly independent", () => {
  const startedAt = new Date().toISOString();
  const anonToken = createAnonymousSimulationToken({
    generatedId: "gen-school-g7-hk1-standard-11223344",
    blueprintId: "school-g7-hk1-standard",
    blueprintVersion: 1,
    sessionMode: "practice",
    compositionMode: "generated",
    startedAt,
  });

  const parsedAnon = verifyAnonymousSimulationToken(anonToken);
  assert.ok(parsedAnon);
  assert.equal(parsedAnon.sessionMode, "practice");
  assert.equal(parsedAnon.compositionMode, "generated");

  // Anonymous token MUST NOT validate as a teacher-associated ranked session token.
  assert.equal(verifyRankedSessionToken(anonToken), null);

  const teacherToken = createRankedSessionToken({
    generatedId: "gen-school-g7-hk1-standard-55667788",
    blueprintId: "school-g7-hk1-standard",
    blueprintVersion: 1,
    teacherId: "11111111-1111-4111-8111-111111111111",
    studentName: "Nguyễn An",
    studentClass: "7A1",
    sessionMode: "test",
    compositionMode: "generated",
    startedAt,
  });

  // Teacher token MUST NOT validate as an anonymous simulation token.
  assert.equal(verifyAnonymousSimulationToken(teacherToken), null);
  assert.ok(verifyRankedSessionToken(teacherToken));
});

test("Teacher Drop Profile strictly excludes weight-0 sources and never silently bypasses exclusions", async () => {
  const registry = await loadQuestionBankRegistry();
  const g7Bp = findBuiltinBlueprint("school-g7-hk1-standard");
  assert.ok(g7Bp);

  const excludedExamId = "g7-hk1-gs01";
  const excludedKey = `school:${excludedExamId}`;
  const dropProfile: TeacherDropProfileConfig = {
    scopeKey: buildDropProfileScopeKey({
      category: "school",
      level: "school",
      grade: 7,
      semester: 1,
    }),
    version: 2,
    sourceWeights: {
      [excludedKey]: 0,
      "school:g7-hk1-gs02": 2,
    },
  };

  for (let i = 0; i < 15; i += 1) {
    const compiled = compileExamFromBlueprint(g7Bp, registry, {
      seed: `excl-seed-${i}`,
      requireVerifiedOnly: false,
      dropProfile,
    });
    assert.equal(compiled.ok, true);
    if (!compiled.ok) continue;

    assert.equal(
      compiled.instance.provenance.sourceExamIds.includes(excludedExamId),
      false,
      "Excluded source must never be selected",
    );
    assert.equal(compiled.instance.provenance.dropProfile?.version, 2);
  }

  // Excluding ALL G7 HK1 sources MUST fail feasibility & compilation cleanly (never bypass exclusions).
  const excludeAllWeights: Record<string, 0 | 1 | 2> = {};
  for (const [key, entry] of registry.sourceExams.entries()) {
    if (entry.exam.level === "school" && entry.exam.grade === 7 && entry.exam.semester === 1) {
      excludeAllWeights[key] = 0;
    }
  }
  const impossibleProfile: TeacherDropProfileConfig = {
    scopeKey: "school:g7:s1",
    version: 3,
    sourceWeights: excludeAllWeights,
  };

  const feasibility = evaluateBlueprintFeasibility(g7Bp, registry, impossibleProfile);
  assert.equal(feasibility.feasible, false);
  assert.ok(feasibility.missingRequirements.length > 0);

  const failedCompile = compileExamFromBlueprint(g7Bp, registry, {
    seed: "impossible-seed",
    requireVerifiedOnly: false,
    dropProfile: impossibleProfile,
  });
  assert.equal(failedCompile.ok, false);
});

test("Preferred sources (weight 2) receive higher selection probability than Normal sources (weight 1) while preserving Listening paper atomicity", async () => {
  const registry = await loadQuestionBankRegistry();
  const moversBp = findBuiltinBlueprint("movers-full-modular");
  assert.ok(moversBp);

  const dropProfile: TeacherDropProfileConfig = {
    scopeKey: buildDropProfileScopeKey({
      category: "certificate",
      level: "movers",
    }),
    version: 1,
    sourceWeights: {
      "movers:mv1-01": 1,
      "movers:mv1-02": 2,
      "movers:mv1-03": 0, // Excluded
    },
  };

  let mv1Count = 0;
  let mv2Count = 0;
  const trials = 120;

  for (let i = 0; i < trials; i += 1) {
    const compiled = compileExamFromBlueprint(moversBp, registry, {
      seed: `movers-weight-${i}`,
      requireVerifiedOnly: false,
      dropProfile,
    });
    assert.equal(compiled.ok, true);
    if (!compiled.ok) continue;

    // Listening paper integrity must remain 100% intact
    const listeningErrors = validateCompiledListeningIntegrity(
      compiled.instance.resolvedExam,
      registry,
    );
    assert.deepEqual(listeningErrors, []);

    const paperId = compiled.instance.provenance.sourcePaperModuleIds[0];
    assert.ok(paperId);
    assert.equal(paperId.includes("mv1-03"), false, "Excluded mv1-03 must never be selected");
    if (paperId.includes("mv1-01")) mv1Count += 1;
    if (paperId.includes("mv1-02")) mv2Count += 1;
  }

  assert.equal(mv1Count + mv2Count, trials);
  // Expected ~2:1 ratio (80 vs 40); verify preferred clearly exceeds normal without being 100% deterministic
  assert.ok(
    mv2Count > mv1Count,
    `Expected preferred mv1-02 (${mv2Count}) > normal mv1-01 (${mv1Count})`,
  );
  assert.ok(
    mv1Count > 0,
    `Expected normal mv1-01 (${mv1Count}) to still be selected probabilistically`,
  );
});

test("Manual grading lifecycle: IELTS Writing tasks are Pending (never Incorrect), preserve IELTS scoring separation, and finalize cleanly", () => {
  const ielts = loadJsonExam("data/exams/ielts/ie19-1.json");
  assert.equal(isIeltsExam(ielts), true);

  const w1Part = ielts.parts.find((p) => p.id === "w-t1");
  const w2Part = ielts.parts.find((p) => p.id === "w-t2");
  assert.ok(w1Part && w2Part);
  const w1 = w1Part.questions[0];
  const w2 = w2Part.questions[0];

  assert.equal(isSubjectiveQuestion(w1, w1Part), true);
  assert.equal(isSubjectiveQuestion(w2, w2Part), true);
  assert.deepEqual(getSubjectiveScoringConfig(ielts, w1), {
    scoringFormat: "ielts_band",
    min: 0,
    max: 9,
    step: 0.5,
    label: "Band (0–9)",
  });

  // Student submits Task 1 essay with paragraph breaks, leaves Task 2 blank
  const essay = "Paragraph one explains the chart.\n\nParagraph two compares trends.";
  assert.equal(countWords(essay), 9);

  const answers = {
    [w1.id]: essay,
    [w2.id]: "",
  };

  // Teacher-associated submission: Task 1 is Pending, Task 2 is Unanswered (neither is Incorrect)
  assert.equal(
    getQuestionGradingStatus(w1, answers[w1.id], { part: w1Part, isAnonymous: false }),
    "pending",
  );
  assert.equal(
    getQuestionGradingStatus(w2, answers[w2.id], { part: w2Part, isAnonymous: false }),
    "unanswered",
  );

  // Anonymous practice/simulation: Task 1 is Ungraded (not Pending a non-existent teacher)
  assert.equal(
    getQuestionGradingStatus(w1, answers[w1.id], { part: w1Part, isAnonymous: true }),
    "ungraded",
  );

  const pendingGrade = gradeExam(ielts, answers);
  assert.equal(pendingGrade.objectiveTotal, 80); // 40 Listening + 40 Reading
  assert.equal(pendingGrade.total, 80);
  assert.equal(pendingGrade.pendingManualCount, 1);
  assert.equal(pendingGrade.hasPendingManual, true);
  assert.deepEqual(pendingGrade.pendingQuestionIds, [w1.id]);
  assert.deepEqual(pendingGrade.unansweredSubjectiveIds, [w2.id]);
  // Submitted subjective essay must NOT be listed in wrongQuestions
  assert.equal(pendingGrade.wrongQuestions.includes("Q1"), true); // Listening Q1 unanswered

  // Teacher grades Task 1 with Band 7.0 -> finalized, IELTS objective total remains 80 (never merged with Band)
  const finalizedGrade = gradeExam(ielts, answers, {
    [w1.id]: {
      score: 7,
      maxScore: 9,
      scoringFormat: "ielts_band",
      feedback: "Clear overview and strong paragraphing.",
      gradedAt: new Date().toISOString(),
      gradedBy: "teacher-1",
    },
  });
  assert.equal(finalizedGrade.hasPendingManual, false);
  assert.equal(finalizedGrade.pendingManualCount, 0);
  assert.equal(finalizedGrade.gradedManualCount, 1);
  assert.equal(finalizedGrade.manualScore, 7);
  assert.equal(finalizedGrade.manualTotal, null);
  assert.equal(finalizedGrade.total, 80); // IELTS Listening+Reading stays separate from Writing Band

  // Review helpers expose exact Vietnamese labels & strip keys for teacher-associated simulation
  assert.equal(GRADING_STATUS_LABELS.correct, "Đúng");
  assert.equal(GRADING_STATUS_LABELS.incorrect, "Sai");
  assert.equal(GRADING_STATUS_LABELS.unanswered, "Chưa trả lời");
  assert.equal(GRADING_STATUS_LABELS.pending, "Chờ chấm");
  assert.equal(GRADING_STATUS_LABELS.graded, "Đã chấm");

  const teacherReview = buildRankedAnswerReview(ielts, answers);
  const w1TeacherReview = teacherReview.find((r) => r.id === w1.id);
  assert.ok(w1TeacherReview);
  assert.equal(w1TeacherReview.status, "pending");
  assert.equal(w1TeacherReview.userAnswer, essay);
  assert.equal("correctAnswer" in w1TeacherReview, false);

  const anonReview = buildAnswerReview(ielts, answers, { isAnonymous: true });
  const w1AnonReview = anonReview.find((r) => r.id === w1.id);
  assert.ok(w1AnonReview);
  assert.equal(w1AnonReview.status, "ungraded");
  assert.equal(w1AnonReview.wordCount, 9);
});
