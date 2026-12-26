import assert from "node:assert/strict";
import test from "node:test";
import {
  clampSplitRatio,
  isBookFirstLayout,
  isDualPaneLayout,
  isLongFormWritingQuestion,
  resolveOptionStyle,
} from "@/lib/partLayout";
import { buildAnswerReview } from "@/lib/review";
import type { ExamData, ExamPart } from "@/types/exam";

function makePart(overrides: Partial<ExamPart> = {}): ExamPart {
  return {
    id: "p1",
    title: "Part 1",
    instruction: "Answer the questions.",
    questions: [
      {
        id: "q1",
        number: 1,
        type: "fill_blank",
        prompt: "Question 1",
        acceptedAnswers: ["answer"],
      },
    ],
    ...overrides,
  };
}

test("clampSplitRatio prevents collapse on desktop and mobile viewports", () => {
  // Desktop 1200px wide: minPrimary=260 (21.67% -> 22%), minSecondary=280 (76.67%)
  assert.equal(clampSplitRatio(5, 1200, 260, 280), 22);
  assert.ok(clampSplitRatio(95, 1200, 260, 280) <= 77);
  assert.equal(clampSplitRatio(50, 1200, 260, 280), 50);

  // Mobile portrait 600px tall: minTop=120 (20% -> 22%), minBottom=150 (75%)
  assert.equal(clampSplitRatio(0, 600, 120, 150), 22);
  assert.equal(clampSplitRatio(100, 600, 120, 150), 75);

  // Degenerate tiny container (e.g. mobile keyboard open, 240px left) falls back to 50%
  assert.equal(clampSplitRatio(10, 240, 120, 150), 50);
  assert.equal(clampSplitRatio(Number.NaN, 1000, 260, 280), 50);
});

test("isDualPaneLayout enables dual-pane for media and passage parts, preserves single-column text-only", () => {
  const imagePart = makePart({ imagePath: "ielts/ie19-1/pages/r-p1.jpg" });
  const spreadPart = makePart({ imagePaths: ["a.jpg", "b.jpg"] });
  const passagePart = makePart({ passage: "Read the article carefully..." });
  const textOnlyPart = makePart({ passage: "" });

  assert.equal(isDualPaneLayout("split_media_left", imagePart), true);
  assert.equal(isDualPaneLayout("split_media_left", spreadPart), true);
  assert.equal(isDualPaneLayout("question_list", passagePart), true);
  assert.equal(isBookFirstLayout("question_list", passagePart), true);

  // Independent text-only questions retain standard single-column layout
  assert.equal(isDualPaneLayout("question_list", textOnlyPart), false);
  assert.equal(isBookFirstLayout("question_list", textOnlyPart), false);

  // Interactive YLE canvas and paired scenes remain untouched
  assert.equal(isDualPaneLayout("interactive_canvas", imagePart), false);
  assert.equal(isDualPaneLayout("paired_scenes", imagePart), false);
});

test("isLongFormWritingQuestion detects essays/emails/stories and preserves short-answer fields", () => {
  const ieltsPart = makePart({
    id: "w-t2",
    title: "Writing - Task 2",
    instruction: "Write at least 250 words.",
    questions: [
      {
        id: "w-t2-q2",
        number: 2,
        type: "fill_blank",
        prompt: "Writing Task 2 — Write at least 250 words.",
        acceptedAnswers: ["Manual grading — teacher review required"],
      },
    ],
  });
  const ketEmailPart = makePart({
    id: "rw-p6",
    title: "Reading & Writing - Part 6",
    instruction: "Write an email (25 words or more). Manual teacher grading.",
    questions: [
      {
        id: "rw-p6-q1",
        number: 1,
        type: "fill_blank",
        prompt: "Write an email (25 words or more).",
        acceptedAnswers: ["Manual grading — teacher review required"],
      },
    ],
  });
  const shortGapPart = makePart({
    id: "l-p1",
    title: "Listening - Part 1",
    instruction: "Complete the notes below.",
    questions: [
      {
        id: "l-p1-q1",
        number: 1,
        type: "fill_blank",
        prompt: "Q1 · Fill in the blank",
        acceptedAnswers: ["stream"],
      },
    ],
  });

  assert.equal(
    isLongFormWritingQuestion(ieltsPart.questions[0], ieltsPart),
    true,
  );
  assert.equal(
    resolveOptionStyle(ieltsPart.questions[0], ieltsPart),
    "long_form_writing",
  );
  assert.equal(
    isLongFormWritingQuestion(ketEmailPart.questions[0], ketEmailPart),
    true,
  );
  assert.equal(
    isLongFormWritingQuestion(shortGapPart.questions[0], shortGapPart),
    false,
  );
  assert.equal(
    resolveOptionStyle(shortGapPart.questions[0], shortGapPart),
    undefined,
  );
});

test("buildAnswerReview preserves multiple consecutive paragraph breaks in submitted essays", () => {
  const essay = "First paragraph.\n\nSecond paragraph.\n\n\nThird paragraph.";
  const exam: ExamData = {
    id: "ie19-1",
    level: "ielts",
    title: "IE19-1 — IELTS 19 (Test 1)",
    durationMin: 150,
    parts: [
      {
        id: "w-t2",
        title: "Writing - Task 2",
        instruction: "Write at least 250 words.",
        questions: [
          {
            id: "w-t2-q2",
            number: 2,
            type: "fill_blank",
            prompt: "Writing Task 2 — Write at least 250 words.",
            acceptedAnswers: ["Manual grading — teacher review required"],
          },
        ],
      },
    ],
  };

  const review = buildAnswerReview(exam, { "w-t2-q2": essay });
  assert.equal(review.length, 1);
  assert.equal(review[0].userAnswer, essay);
});
