import assert from "node:assert/strict";
import test from "node:test";
import {
  evaluateExamLobby,
  isValidSubmissionCodeFormat,
  LOBBY_BUTTON_LABELS,
  parseTestModeStudentFields,
} from "@/lib/examLobby";
import { normalizeReportCode } from "@/lib/server/validation";
import type { PublicTeacher } from "@/lib/types/studio";

const MOCK_TEACHER: PublicTeacher = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Ms. Jasmin",
  reportCode: "AB12C",
  token: "signed-token-example",
};

test("Practice Mode activates when all three fields are empty or whitespace-only", () => {
  const empty = evaluateExamLobby({
    studentName: "",
    className: "",
    submissionCode: "",
    codeStatus: "empty",
    resolvedTeacher: null,
  });

  assert.equal(empty.mode, "practice");
  assert.equal(empty.canStart, true);
  assert.equal(empty.buttonLabel, LOBBY_BUTTON_LABELS.practice);
  assert.equal(empty.isFormIncomplete, false);

  const whitespace = evaluateExamLobby({
    studentName: "   \t ",
    className: "\n  ",
    submissionCode: "   ",
    codeStatus: "empty",
    resolvedTeacher: null,
  });

  assert.equal(whitespace.mode, "practice");
  assert.equal(whitespace.canStart, true);
  assert.equal(whitespace.buttonLabel, LOBBY_BUTTON_LABELS.practice);
  assert.equal(whitespace.hasAnyInput, false);
});

test("Incomplete State disables Start whenever 1 or 2 fields are filled", () => {
  const combinations = [
    { studentName: "An", className: "", submissionCode: "" },
    { studentName: "", className: "5A", submissionCode: "" },
    { studentName: "", className: "", submissionCode: "AB12C" },
    { studentName: "An", className: "5A", submissionCode: "" },
    { studentName: "An", className: "   ", submissionCode: "AB12C" },
    { studentName: "  ", className: "5A", submissionCode: "AB12C" },
  ];

  for (const combo of combinations) {
    const hasCode = Boolean(combo.submissionCode.trim());
    const result = evaluateExamLobby({
      ...combo,
      codeStatus: hasCode ? "valid" : "empty",
      resolvedTeacher: hasCode ? MOCK_TEACHER : null,
    });

    assert.equal(result.mode, "incomplete");
    assert.equal(result.canStart, false);
    assert.equal(result.isFormIncomplete, true);
    assert.equal(result.buttonLabel, LOBBY_BUTTON_LABELS.incomplete);
    if (hasCode) {
      assert.equal(result.isCodeValid, true);
      assert.equal(result.resolvedTeacherName, "Ms. Jasmin");
    }
  }
});

test("Test Mode activates only when all 3 fields are complete and code resolves to a teacher", () => {
  const result = evaluateExamLobby({
    studentName: "  Nguyen An  ",
    className: " 5A ",
    submissionCode: " ab12c ",
    codeStatus: "valid",
    resolvedTeacher: MOCK_TEACHER,
  });

  assert.equal(result.mode, "test");
  assert.equal(result.canStart, true);
  assert.equal(result.buttonLabel, LOBBY_BUTTON_LABELS.test);
  assert.equal(result.trimmedName, "Nguyen An");
  assert.equal(result.trimmedClass, "5A");
  assert.equal(result.trimmedCode, "AB12C");
  assert.equal(result.resolvedTeacherName, "Ms. Jasmin");
  assert.equal(result.isFormIncomplete, false);
});

test("Invalid, checking, or mismatched submission code blocks Test Mode and never falls back to Practice", () => {
  const invalid = evaluateExamLobby({
    studentName: "Nguyen An",
    className: "5A",
    submissionCode: "ZZ99Z",
    codeStatus: "invalid",
    resolvedTeacher: null,
  });
  assert.equal(invalid.mode, "incomplete");
  assert.equal(invalid.canStart, false);
  assert.equal(invalid.isCodeInvalid, true);
  assert.equal(invalid.buttonLabel, LOBBY_BUTTON_LABELS.incomplete);

  const checking = evaluateExamLobby({
    studentName: "Nguyen An",
    className: "5A",
    submissionCode: "AB12C",
    codeStatus: "checking",
    resolvedTeacher: null,
  });
  assert.equal(checking.mode, "incomplete");
  assert.equal(checking.canStart, false);
  assert.equal(checking.isCheckingCode, true);

  // Stale teacher from a previous code must not unlock Start Test.
  const stale = evaluateExamLobby({
    studentName: "Nguyen An",
    className: "5A",
    submissionCode: "XY34Z",
    codeStatus: "valid",
    resolvedTeacher: MOCK_TEACHER,
  });
  assert.equal(stale.mode, "incomplete");
  assert.equal(stale.canStart, false);
  assert.equal(stale.resolvedTeacherName, null);
});

test("Submission code format validation matches between client and server", () => {
  for (const valid of ["AB12C", "  ab12c  ", "9ABCD", "A2345"]) {
    assert.equal(isValidSubmissionCodeFormat(valid), true);
    assert.equal(normalizeReportCode(valid), valid.trim().toUpperCase());
  }

  for (const invalid of [
    "",
    "   ",
    "AB1",
    "AB12CD",
    "ABCDE",
    "12345",
    "AB 12",
    "AB12!",
  ]) {
    assert.equal(isValidSubmissionCodeFormat(invalid), false);
    assert.equal(normalizeReportCode(invalid), null);
  }
});

test("Shared server/client Test Mode field parser rejects missing or whitespace-only fields", () => {
  assert.equal(
    parseTestModeStudentFields({
      studentName: "Nguyen An",
      className: "   ",
      reportCode: "AB12C",
    }),
    null,
  );
  assert.equal(
    parseTestModeStudentFields({
      studentName: "  ",
      className: "5A",
      reportCode: "AB12C",
    }),
    null,
  );
  assert.equal(
    parseTestModeStudentFields({
      studentName: "Nguyen An",
      className: "5A",
      reportCode: "\t ",
    }),
    null,
  );

  assert.deepEqual(
    parseTestModeStudentFields({
      studentName: "  Nguyen An  ",
      className: " 5A ",
      reportCode: " ab12c ",
    }),
    {
      studentName: "Nguyen An",
      className: "5A",
      reportCode: "AB12C",
    },
  );
});
