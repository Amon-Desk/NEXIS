import assert from "node:assert/strict";
import test from "node:test";
import { isQuestionCorrect } from "@/lib/grading";
import { isAnonymousPracticeSession } from "@/lib/lobbyMode";
import { describeCorrectAnswer } from "@/lib/review";
import { wrongAnswerKey } from "@/lib/wrongAnswers";
import type { Question } from "@/types/exam";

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

test("isQuestionCorrect and describeCorrectAnswer work together for instant feedback", () => {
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
