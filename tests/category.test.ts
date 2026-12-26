import assert from "node:assert/strict";
import test from "node:test";
import {
  formatSchoolScope,
  isCertificateLevelId,
  isLevelId,
  isSchoolGrade,
  isSchoolSemester,
  resolveExamCategory,
} from "@/lib/category";
import { detectExamLevel, detectSchoolScope } from "@/lib/leaderboardLevel";
import { buildExamHealthReport } from "@/lib/pipeline";
import type { ExamData } from "@/types/exam";

test("Category helpers default legacy exams to certificate and classify school exams", () => {
  assert.equal(resolveExamCategory({ level: "movers" }), "certificate");
  assert.equal(resolveExamCategory({ level: "ielts" }), "certificate");
  assert.equal(resolveExamCategory({ level: "school" }), "school");
  assert.equal(
    resolveExamCategory({ category: "school", level: "school" }),
    "school",
  );

  assert.equal(isCertificateLevelId("starters"), true);
  assert.equal(isCertificateLevelId("school"), false);
  assert.equal(isLevelId("school"), true);
  assert.equal(isSchoolGrade(1), true);
  assert.equal(isSchoolGrade(12), true);
  assert.equal(isSchoolGrade(13), false);
  assert.equal(isSchoolSemester(1), true);
  assert.equal(isSchoolSemester(2), true);
  assert.equal(isSchoolSemester(3), false);
  assert.equal(formatSchoolScope(9, 1), "Lớp 9 · HK1");
});

test("Leaderboard detection isolates Certificate and School results", () => {
  assert.deepEqual(detectSchoolScope("g9-hk1-01", "Đề ôn tập Lớp 9 HK1"), {
    grade: 9,
    semester: 1,
  });
  assert.deepEqual(detectSchoolScope("lop-12-hk2-a", null), {
    grade: 12,
    semester: 2,
  });
  assert.equal(detectExamLevel("g9-hk1-01", "Đề ôn tập Lớp 9 HK1"), null);

  assert.equal(detectSchoolScope("mv1-01", "Cambridge Movers 1 - Test 1"), null);
  assert.equal(
    detectExamLevel("mv1-01", "Cambridge Movers 1 - Test 1"),
    "movers",
  );
});

test("Text-only School exam passes health checks with zero blockers and no required media", () => {
  const schoolExam: ExamData = {
    id: "g9-hk1-test",
    level: "school",
    category: "school",
    grade: 9,
    semester: 1,
    title: "Kiểm tra giữa kỳ Lớp 9 HK1",
    durationMin: 45,
    status: "published",
    parts: [
      {
        id: "part-1",
        title: "Trắc nghiệm ngữ pháp",
        instruction: "Chọn đáp án đúng nhất.",
        layout: "question_list",
        questions: [
          {
            id: "q-1",
            number: 1,
            type: "mcq",
            prompt: "She ____ to school every day.",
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
            type: "fill_blank",
            prompt: "They have lived here ____ 2020.",
            acceptedAnswers: ["since"],
          },
        ],
      },
    ],
  };

  const health = buildExamHealthReport(schoolExam);
  assert.equal(health.blockerCount, 0);
  assert.equal(health.warningCount, 0);
  assert.equal(health.canPublish, true);
});
