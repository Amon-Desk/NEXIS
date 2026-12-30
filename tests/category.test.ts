import assert from "node:assert/strict";
import test from "node:test";
import {
  CERTIFICATE_LEVELS,
  getCertificateLabel,
  isCertificateLevelId,
  isLevelId,
  isWorkspaceMode,
  WORKSPACE_MODES,
} from "@/lib/category";
import { detectExamLevel } from "@/lib/leaderboardLevel";
import { buildExamHealthReport } from "@/lib/pipeline";
import type { ExamData } from "@/types/exam";

test("Workspace mode and certificate level helpers validate exclusively certificate ecosystem", () => {
  assert.deepEqual(
    WORKSPACE_MODES.map((m) => m.id),
    ["exam", "vocabulary"],
  );
  assert.equal(isWorkspaceMode("exam"), true);
  assert.equal(isWorkspaceMode("vocabulary"), true);
  assert.equal(isWorkspaceMode("school"), false);
  assert.equal(isWorkspaceMode("certificate"), false);

  assert.equal(CERTIFICATE_LEVELS.length, 5);
  assert.equal(isCertificateLevelId("starters"), true);
  assert.equal(isCertificateLevelId("ielts"), false);
  assert.equal(isCertificateLevelId("school"), false);
  assert.equal(isLevelId("school"), false);
  assert.equal(isLevelId("movers"), true);
  assert.equal(getCertificateLabel("ket"), "KET");
});

test("Leaderboard detection resolves Certificate levels and ignores unknown ids", () => {
  assert.equal(detectExamLevel("g9-hk1-01", "Legacy Unknown Exam"), null);
  assert.equal(
    detectExamLevel("mv1-01", "Cambridge Movers 1 - Test 1"),
    "movers",
  );
  assert.equal(
    detectExamLevel("pet6-01", "Cambridge PET 6 - Test 1"),
    "pet",
  );
  assert.equal(
    detectExamLevel("ie19-1", "Cambridge IELTS 19 - Test 1"),
    null,
  );
});

test("Text-only Certificate exam passes health checks with zero blockers and no required media", () => {
  const textOnlyExam: ExamData = {
    id: "pet-text-only-test",
    level: "pet",
    title: "PET Text-Only Practice Test",
    durationMin: 45,
    status: "published",
    parts: [
      {
        id: "r-p1",
        title: "Reading - Part 1",
        instruction: "Choose the best answer.",
        layout: "question_list",
        questions: [
          {
            id: "q-1",
            number: 1,
            type: "mcq",
            prompt: "She ____ to class every day.",
            options: [
              { id: "A", text: "go" },
              { id: "B", text: "goes" },
              { id: "C", text: "going" },
            ],
            answer: "B",
          },
          {
            id: "q-2",
            number: 2,
            type: "mcq",
            prompt: "They have lived here ____ 2020.",
            options: [
              { id: "A", text: "for" },
              { id: "B", text: "since" },
              { id: "C", text: "during" },
            ],
            answer: "B",
          },
        ],
      },
    ],
  };

  const health = buildExamHealthReport(textOnlyExam);
  const answerCheck = health.checks.find((c) => c.id === "answer_completeness");
  const rendererCheck = health.checks.find((c) => c.id === "renderer_compatibility");
  assert.equal(answerCheck?.status, "pass");
  assert.equal(rendererCheck?.status, "pass");
});
