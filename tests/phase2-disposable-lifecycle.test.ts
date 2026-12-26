import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { gradeExam, type ManualGradesMap } from "@/lib/grading";
import {
  buildQuestionReviewFromSnapshot,
  buildRankedReviewFromSnapshot,
  buildResultReviewSnapshot,
  isResultReviewSnapshot,
  recalculateGradesFromSnapshot,
} from "@/lib/reviewSnapshot";
import { computeAttemptExpiresAt } from "@/lib/server/modularStore";
import type { ExamData, UserAnswersMap } from "@/types/exam";

function makeSampleExam(level: "ket" | "ielts"): ExamData {
  return {
    id: `gen-${level}-test-01`,
    level,
    category: "certificate",
    title: `${level.toUpperCase()} Mock Exam`,
    durationMin: 60,
    parts: [
      {
        id: "p1",
        title: "Part 1: Reading",
        instruction: "Read the passage and answer.",
        passage: "Long reading passage text that should not be duplicated in minimal review snapshots.",
        questions: [
          {
            id: "p1-q1",
            number: 1,
            type: "mcq",
            prompt: "Question 1",
            options: [
              { id: "A", text: "Alpha" },
              { id: "B", text: "Beta" },
            ],
            answer: "A",
            ui: { sourceBankId: `${level}:src-1:p1:q1` },
          },
          {
            id: "p1-q2",
            number: 2,
            type: "fill_blank",
            prompt: "Question 2",
            acceptedAnswers: ["in the morning"],
            ui: { sourceBankId: `${level}:src-1:p1:q2` },
          },
        ],
      },
      {
        id: "p2",
        title: "Part 2: Writing",
        instruction: "Write a short response.",
        imagePath: `${level}/src-1/writing-chart.png`,
        optionStyle: "long_form_writing",
        questions: [
          {
            id: "p2-q1",
            number: 3,
            type: "fill_blank",
            prompt: "Describe the chart in 150 words.",
            acceptedAnswers: [],
            points: level === "ket" ? 15 : 1,
            ui: { manualGrading: true, sourceBankId: `${level}:src-1:p2:q1` },
          },
        ],
      },
    ],
  };
}

test("buildResultReviewSnapshot + recalculateGradesFromSnapshot match gradeExam for standard exams after disposal", () => {
  const exam = makeSampleExam("ket");
  const answers: UserAnswersMap = {
    "p1-q1": "A",
    "p1-q2": "IN   THE  MORNING",
    "p2-q1": "This is a student writing submission for manual grading.",
  };

  const snapshot = buildResultReviewSnapshot(exam, answers);
  assert.equal(isResultReviewSnapshot(snapshot), true);
  assert.equal(snapshot.isIelts, false);
  assert.equal(snapshot.objectiveScore, 2);
  assert.equal(snapshot.objectiveTotal, 2);
  assert.equal(snapshot.items.length, 3);
  assert.equal(snapshot.items[0].sourceBankId, "ket:src-1:p1:q1");
  assert.equal(snapshot.items[2].isSubjective, true);
  assert.equal(snapshot.items[2].prompt, "Describe the chart in 150 words.");
  assert.deepEqual(snapshot.items[2].imagePaths, ["ket/src-1/writing-chart.png"]);

  // Ensure full reading passage is NOT duplicated inside the minimal snapshot
  assert.equal(
    JSON.stringify(snapshot).includes("Long reading passage text"),
    false,
  );

  // Before manual grading
  const before = recalculateGradesFromSnapshot(snapshot, {});
  const directBefore = gradeExam(exam, answers, {});
  assert.deepEqual(before, directBefore);

  // After manual grading (disposed exam is no longer needed)
  const manualGrades: ManualGradesMap = {
    "p2-q1": {
      score: 12.5,
      maxScore: 15,
      scoringFormat: "points",
      feedback: "Good structure.",
      gradedAt: new Date().toISOString(),
      gradedBy: "teacher-1",
    },
  };
  const after = recalculateGradesFromSnapshot(snapshot, manualGrades);
  const directAfter = gradeExam(exam, answers, manualGrades);
  assert.deepEqual(after, directAfter);
  assert.equal(after.hasPendingManual, false);
  assert.equal(after.score, 14.5);
  assert.equal(after.total, 17);

  // Studio review and policy-filtered ranked review both work from snapshot
  const studioReview = buildQuestionReviewFromSnapshot(snapshot, manualGrades);
  assert.equal(studioReview[2].status, "graded");
  assert.equal(studioReview[2].manualGrade?.score, 12.5);

  const rankedReview = buildRankedReviewFromSnapshot(snapshot, manualGrades);
  assert.equal("correctAnswer" in rankedReview[0], false);
  assert.equal(rankedReview[0].isCorrect, true);
});

test("recalculateGradesFromSnapshot preserves IELTS Listening/Reading vs Writing separation", () => {
  const exam = makeSampleExam("ielts");
  const answers: UserAnswersMap = {
    "p1-q1": "A",
    "p1-q2": "wrong",
    "p2-q1": "IELTS Task 1 essay response.",
  };

  const snapshot = buildResultReviewSnapshot(exam, answers);
  assert.equal(snapshot.isIelts, true);

  const manualGrades: ManualGradesMap = {
    "p2-q1": {
      score: 7.5,
      maxScore: 9,
      scoringFormat: "ielts_band",
      gradedAt: new Date().toISOString(),
    },
  };

  const recalculated = recalculateGradesFromSnapshot(snapshot, manualGrades);
  const direct = gradeExam(exam, answers, manualGrades);
  assert.deepEqual(recalculated, direct);
  assert.equal(recalculated.score, 1);
  assert.equal(recalculated.total, 2);
  assert.equal(recalculated.manualScore, 7.5);
  assert.equal(recalculated.manualTotal, null);
});

test("computeAttemptExpiresAt bounds temporary attempt TTL to duration + 2h, capped at 12h", () => {
  const start = "2026-12-26T10:00:00.000Z";
  const shortExp = computeAttemptExpiresAt(start, 60);
  assert.equal(shortExp, "2026-12-26T13:00:00.000Z");

  const longExp = computeAttemptExpiresAt(start, 1000);
  assert.equal(longExp, "2026-12-26T22:00:00.000Z");
});

test("Disposable lifecycle invariants hold across anonymous finish, teacher submit, Studio preview, and cleanup SQL", () => {
  const finishAnon = fs.readFileSync(
    path.join(process.cwd(), "src", "app", "api", "ranked", "finish-anonymous", "route.ts"),
    "utf8",
  );
  assert.match(finishAnon, /disposeGeneratedExamFromSupabase\(record\.generated_id\)/);

  const studentSubmit = fs.readFileSync(
    path.join(process.cwd(), "src", "app", "api", "student", "submit", "route.ts"),
    "utf8",
  );
  assert.match(studentSubmit, /review_snapshot_json:\s*reviewSnapshot/);
  assert.match(studentSubmit, /disposeGeneratedExamFromSupabase\(record\.generated_id\)/);

  const studioPreview = fs.readFileSync(
    path.join(process.cwd(), "src", "app", "api", "studio", "question-bank", "preview", "route.ts"),
    "utf8",
  );
  assert.doesNotMatch(studioPreview, /saveGeneratedExamToSupabase/);

  const migrationSql = fs.readFileSync(
    path.join(process.cwd(), "supabase", "migrations", "20261228_disposable_attempt_lifecycle.sql"),
    "utf8",
  );
  assert.match(migrationSql, /delete from public\.generated_exam_instances/i);
  assert.doesNotMatch(migrationSql, /delete from public\.(exam_results|exam_sources|part_modules|question_bank|exam_overrides)/i);
});
