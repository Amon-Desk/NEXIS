import assert from "node:assert/strict";
import test from "node:test";
import { isQuestionCorrect } from "@/lib/grading";
import { isAnonymousPracticeSession } from "@/lib/lobbyMode";
import {
  buildAnswerReview,
  buildRankedAnswerReview,
  describeCorrectAnswer,
} from "@/lib/review";
import { wrongAnswerKey } from "@/lib/wrongAnswers";
import type { ExamData, Question } from "@/types/exam";

test("isAnonymousPracticeSession returns true only for strictly anonymous mock sessions", () => {
  assert.equal(
    isAnonymousPracticeSession({
      mode: "mock",
      target: null,
      studentName: "",
      className: "   ",
      teacherName: "",
    }),
    true,
  );

  // Even if mode is tampered to "mock", any identity or target blocks Practice Mode.
  assert.equal(
    isAnonymousPracticeSession({
      mode: "mock",
      target: { teacherId: "t1", teacherName: "Ms. Lan", reportCode: "AB12C" },
      studentName: "",
      className: "",
      teacherName: "",
    }),
    false,
  );

  assert.equal(
    isAnonymousPracticeSession({
      mode: "mock",
      target: null,
      studentName: "Minh",
      className: "",
      teacherName: "",
    }),
    false,
  );

  assert.equal(
    isAnonymousPracticeSession({
      mode: "official",
      target: null,
      studentName: "",
      className: "",
      teacherName: "",
    }),
    false,
  );
});

test("isQuestionCorrect and describeCorrectAnswer work together for post-submission review", () => {
  const mcq: Question = {
    id: "q1",
    number: 1,
    type: "mcq",
    prompt: "Choose the correct word.",
    options: [
      { id: "a", text: "apple" },
      { id: "b", text: "banana" },
    ],
    answer: "b",
  };

  assert.equal(isQuestionCorrect(mcq, "a"), false);
  assert.equal(isQuestionCorrect(mcq, "b"), true);
  assert.equal(describeCorrectAnswer(mcq), "banana");

  const fill: Question = {
    id: "q2",
    number: 2,
    type: "fill_blank",
    prompt: "She ___ to school.",
    acceptedAnswers: ["goes", "walks"],
  };

  assert.equal(isQuestionCorrect(fill, " GOES "), true);
  assert.equal(isQuestionCorrect(fill, "go"), false);
  assert.equal(describeCorrectAnswer(fill), "goes / walks");
});

test("wrongAnswerKey builds deterministic level:examId:questionId keys", () => {
  assert.equal(wrongAnswerKey("movers", "mv1-01", "q-5"), "movers:mv1-01:q-5");
});

test("buildAnswerReview exposes accepted alternatives and verified explanations without fabricating missing ones", () => {
  const exam: ExamData = {
    id: "practice-review-01",
    level: "movers",
    category: "certificate",
    title: "Practice Review Integrity Test",
    durationMin: 20,
    parts: [
      {
        id: "p1",
        title: "Part 1",
        instruction: "Answer all questions.",
        questions: [
          {
            id: "q1",
            number: 1,
            type: "mcq",
            prompt: "Choose the verb.",
            options: [
              { id: "a", text: "run" },
              { id: "b", text: "blue" },
            ],
            answer: "a",
            explanation: "  'run' is an action verb.  ",
          },
          {
            id: "q2",
            number: 2,
            type: "fill_blank",
            prompt: "She ___ to school.",
            acceptedAnswers: ["goes", "walks"],
            explanation: "   ",
          },
          {
            id: "q3",
            number: 3,
            type: "true_false",
            prompt: "Water is wet.",
            answer: "true",
          },
        ],
      },
    ],
  };

  const review = buildAnswerReview(exam, {
    q1: "b",
    q2: "run",
    q3: "true",
  });

  assert.equal(review.length, 3);

  // Verified explanation is trimmed and preserved; not fabricated when blank or absent.
  assert.equal(review[0].isCorrect, false);
  assert.equal(review[0].userAnswer, "blue");
  assert.equal(review[0].correctAnswer, "run");
  assert.equal(review[0].explanation, "'run' is an action verb.");

  // Accepted alternatives are exposed alongside expected answer; whitespace explanation is omitted.
  assert.equal(review[1].isCorrect, false);
  assert.equal(review[1].correctAnswer, "goes / walks");
  assert.deepEqual(review[1].acceptedAnswers, ["goes", "walks"]);
  assert.equal(review[1].explanation, undefined);

  // Missing explanation stays undefined.
  assert.equal(review[2].isCorrect, true);
  assert.equal(review[2].explanation, undefined);
});

test("buildRankedAnswerReview returns student responses and status only, stripping keys and explanations", () => {
  const exam: ExamData = {
    id: "ranked-review-01",
    level: "school",
    category: "school",
    grade: 7,
    semester: 1,
    title: "Ranked Review Policy Test",
    durationMin: 45,
    parts: [
      {
        id: "p1",
        title: "Part 1",
        instruction: "Choose the best answer.",
        questions: [
          {
            id: "q1",
            number: 1,
            type: "mcq",
            prompt: "2 + 2 = ?",
            options: [
              { id: "a", text: "3" },
              { id: "b", text: "4" },
            ],
            answer: "b",
            explanation: "Basic arithmetic.",
          },
          {
            id: "q2",
            number: 2,
            type: "fill_blank",
            prompt: "Capital of France",
            acceptedAnswers: ["Paris", "paris"],
            explanation: "Paris is the capital.",
          },
        ],
      },
    ],
  };

  const rankedReview = buildRankedAnswerReview(exam, {
    q1: "b",
    q2: "Lyon",
  });

  assert.equal(rankedReview.length, 2);
  assert.deepEqual(rankedReview[0], {
    id: "q1",
    number: 1,
    partId: "p1",
    partTitle: "Part 1",
    isCorrect: true,
    status: "correct",
    userAnswer: "4",
  });
  assert.deepEqual(rankedReview[1], {
    id: "q2",
    number: 2,
    partId: "p1",
    partTitle: "Part 1",
    isCorrect: false,
    status: "incorrect",
    userAnswer: "Lyon",
  });

  for (const item of rankedReview) {
    assert.equal("correctAnswer" in item, false);
    assert.equal("acceptedAnswers" in item, false);
    assert.equal("explanation" in item, false);
  }
});
