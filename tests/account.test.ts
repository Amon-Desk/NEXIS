import assert from "node:assert/strict";
import test from "node:test";
import { evaluateLobbyEntry } from "@/lib/lobbyMode";
import {
  createSessionToken,
  createSubmissionToken,
  hashPin,
  verifyPin,
  verifySessionToken,
  verifySubmissionToken,
} from "@/lib/server/tokens";
import {
  checkRateLimit,
  clearLoginAttempts,
  getLoginLockRemainingMs,
  registerFailedLogin,
} from "@/lib/server/rateLimit";
import {
  generateReportCode,
  isValidPin,
  normalizeLegacyReportCode,
  normalizeReportCode,
  validateSheetsSpreadsheetUrl,
  validateSheetsWebhookUrl,
  validateWorksheetName,
} from "@/lib/server/validation";

process.env.STUDIO_SESSION_SECRET = "test-secret-for-nexis-account-suite";

test("Submission code validation enforces 5-char alphanumeric with >=1 letter and >=1 digit", () => {
  const validExamples = ["AMO27", "JAS82", "THA09", "A7B2C", "24JOE"];
  for (const code of validExamples) {
    assert.equal(normalizeReportCode(code), code);
  }

  // Case-insensitive normalization to uppercase (trims surrounding whitespace).
  assert.equal(normalizeReportCode("amo27"), "AMO27");
  assert.equal(normalizeReportCode("  a7b2c  "), "A7B2C");

  // Reject malformed codes: all letters, all digits, wrong length, inner spaces, specials.
  const invalidExamples = [
    "",
    "A1B",
    "ABCDE",
    "12345",
    "AMO278",
    "AMO2",
    "AMO 7",
    "A 12B",
    "AMO-7",
    "AMO_7",
    "A1B@2",
  ];
  for (const bad of invalidExamples) {
    assert.equal(normalizeReportCode(bad), null, `Expected "${bad}" to be rejected`);
  }

  // Legacy 3-char fallback accepts old 3-char codes only.
  assert.equal(normalizeLegacyReportCode("a1b"), "A1B");
  assert.equal(normalizeLegacyReportCode("AMO27"), null);
});

test("Random submission code generator excludes ambiguous O/0/I/1 and passes validation", () => {
  for (let i = 0; i < 200; i += 1) {
    const code = generateReportCode();
    assert.equal(normalizeReportCode(code), code);
    assert.equal(/[O0I1]/.test(code), false, `Ambiguous char found in ${code}`);
  }
});

test("PIN hashing verifies valid PINs and rejects wrong PINs or deleted tombstones", () => {
  assert.equal(isValidPin("1234"), true);
  assert.equal(isValidPin("123"), false);
  assert.equal(isValidPin("abcd"), false);

  const hash = hashPin("2580");
  assert.equal(verifyPin("2580", hash), true);
  assert.equal(verifyPin("2581", hash), false);
  assert.equal(verifyPin("2580", "DELETED:abcdef123456"), false);
});

test("Session tokens carry session_version for revocation and reject tampering/expiry", () => {
  const teacherId = "11111111-2222-3333-4444-555555555555";
  const now = 1_700_000_000_000;
  const token = createSessionToken(teacherId, 3, now);

  const verified = verifySessionToken(token, now + 1000);
  assert.ok(verified);
  assert.equal(verified.teacherId, teacherId);
  assert.equal(verified.sv, 3);

  // Tampered signature rejected.
  assert.equal(verifySessionToken(`${token}x`, now + 1000), null);
  // Expired token rejected.
  assert.equal(
    verifySessionToken(token, now + 8 * 24 * 60 * 60 * 1000),
    null,
  );
});

test("Opaque submission tokens bind immutable teacherId across mid-exam name or code changes", () => {
  const teacherId = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
  const now = 1_700_000_000_000;
  const token = createSubmissionToken(teacherId, "AMO27", now);

  const parsed = verifySubmissionToken(token, now + 60_000);
  assert.ok(parsed);
  assert.equal(parsed.teacherId, teacherId);
  assert.equal(parsed.code, "AMO27");

  // Tampered or expired submission tokens are rejected.
  assert.equal(verifySubmissionToken(`${token}z`, now + 60_000), null);
  assert.equal(
    verifySubmissionToken(token, now + 13 * 60 * 60 * 1000),
    null,
  );
});

test("Google Sheets URL and worksheet validators enforce safe HTTPS endpoints", () => {
  assert.deepEqual(validateSheetsSpreadsheetUrl(""), { ok: true, value: null });
  assert.deepEqual(
    validateSheetsSpreadsheetUrl("https://docs.google.com/spreadsheets/d/abc123/edit"),
    { ok: true, value: "https://docs.google.com/spreadsheets/d/abc123/edit" },
  );
  assert.deepEqual(
    validateSheetsSpreadsheetUrl("http://docs.google.com/spreadsheets/d/abc123"),
    { ok: false },
  );
  assert.deepEqual(
    validateSheetsSpreadsheetUrl("https://evil.example/spreadsheets/d/abc"),
    { ok: false },
  );

  assert.deepEqual(
    validateSheetsWebhookUrl("https://script.google.com/macros/s/abc/exec"),
    { ok: true, value: "https://script.google.com/macros/s/abc/exec" },
  );
  assert.deepEqual(
    validateSheetsWebhookUrl("https://script.google.com/macros/s/abc/dev"),
    { ok: false },
  );

  assert.deepEqual(validateWorksheetName("KetQua"), { ok: true, value: "KetQua" });
  assert.deepEqual(validateWorksheetName("  "), { ok: true, value: null });
  assert.deepEqual(validateWorksheetName("Line1\nLine2"), { ok: false });
});

test("Rate limiters throttle lookup enumeration and lock repeated PIN failures", () => {
  const key = `test-lookup-${Date.now()}`;
  const now = 1_700_000_000_000;
  assert.equal(checkRateLimit(key, 2, 60_000, now).allowed, true);
  assert.equal(checkRateLimit(key, 2, 60_000, now + 10).allowed, true);
  const third = checkRateLimit(key, 2, 60_000, now + 20);
  assert.equal(third.allowed, false);
  assert.ok(third.retryAfterSeconds > 0);
  assert.equal(checkRateLimit(key, 2, 60_000, now + 61_000).allowed, true);

  const pinKey = `test-pin-${Date.now()}`;
  for (let i = 0; i < 5; i += 1) {
    registerFailedLogin(pinKey, now + i * 100);
  }
  assert.ok(getLoginLockRemainingMs(pinKey, now + 1000) > 0);
  clearLoginAttempts(pinKey);
  assert.equal(getLoginLockRemainingMs(pinKey, now + 1000), 0);
});

test("Exam Lobby entry mode: Practice Mode activates ONLY when all 3 fields are empty", () => {
  const practice = evaluateLobbyEntry({
    studentName: "   ",
    className: "",
    reportCode: "  ",
    codeStatus: "empty",
  });
  assert.equal(practice.mode, "practice");
  assert.equal(practice.canStart, true);
  assert.equal(practice.buttonLabel, "Bắt đầu luyện tập");

  // Any single field filled -> Test Mode intent (all 3 required).
  const onlyName = evaluateLobbyEntry({
    studentName: "Nguyen Van A",
    className: "",
    reportCode: "",
    codeStatus: "empty",
  });
  assert.equal(onlyName.mode, "incomplete");
  assert.equal(onlyName.canStart, false);
  assert.deepEqual(onlyName.missingFields, ["className", "reportCode"]);

  const onlyClass = evaluateLobbyEntry({
    studentName: "",
    className: "7A1",
    reportCode: "",
    codeStatus: "empty",
  });
  assert.equal(onlyClass.mode, "incomplete");
  assert.equal(onlyClass.canStart, false);
  assert.deepEqual(onlyClass.missingFields, ["studentName", "reportCode"]);

  const onlyCode = evaluateLobbyEntry({
    studentName: "",
    className: "",
    reportCode: "AMO27",
    codeStatus: "verified",
  });
  assert.equal(onlyCode.mode, "incomplete");
  assert.equal(onlyCode.canStart, false);
  assert.deepEqual(onlyCode.missingFields, ["studentName", "className"]);

  // All 3 filled but code not verified -> disabled.
  const badCode = evaluateLobbyEntry({
    studentName: "Nguyen Van A",
    className: "7A1",
    reportCode: "AMO27",
    codeStatus: "not-found",
  });
  assert.equal(badCode.mode, "incomplete");
  assert.equal(badCode.canStart, false);

  // All 3 filled and code verified -> Test Mode ready.
  const ready = evaluateLobbyEntry({
    studentName: "Nguyen Van A",
    className: "7A1",
    reportCode: "AMO27",
    codeStatus: "verified",
  });
  assert.equal(ready.mode, "test");
  assert.equal(ready.canStart, true);
  assert.equal(ready.buttonLabel, "Bắt đầu làm bài");
});
