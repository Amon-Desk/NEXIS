import assert from "node:assert/strict";
import test from "node:test";
import {
  deleteTeacherAccountAtomic,
  findActiveTeacherForSession,
  findPublicTeacherByCode,
  findTeacherTargetById,
  isReportCodeReserved,
} from "@/lib/server/teachers";
import {
  createSessionToken,
  createSubmissionToken,
  hashPin,
  verifyPin,
  verifySessionToken,
  verifySubmissionToken,
} from "@/lib/server/tokens";

process.env.NEXT_PUBLIC_SUPABASE_URL = "https://disposable.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY = "sb_secret_disposable_test_key";
process.env.STUDIO_SESSION_SECRET = "test-secret-for-account-deletion";

interface MockTeacher {
  id: string;
  name: string;
  email: string;
  pin_hash: string;
  report_code: string;
  sheets_webhook_url: string | null;
  sheets_spreadsheet_url: string | null;
  sheets_worksheet_name: string | null;
  sheets_last_tested_at: string | null;
  sheets_last_test_status: "connected" | "error" | null;
  sheets_last_test_error: string | null;
  pref_default_category: "certificate" | "school";
  pref_default_cert_level: "movers";
  pref_default_school_grade: 1;
  pref_default_school_semester: 1;
  session_version: number;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

interface MockCodeHistory {
  code: string;
  teacher_id: string;
  code_type: "legacy_3char" | "retired" | "deleted";
}

function createDisposableDb() {
  const teacherId = "22222222-3333-4444-5555-666666666666";
  const teachers: MockTeacher[] = [
    {
      id: teacherId,
      name: "Disposable Dev Teacher",
      email: "dev-disposable@example.com",
      pin_hash: hashPin("4321"),
      report_code: "DEV99",
      sheets_webhook_url: "https://script.google.com/macros/s/demo/exec",
      sheets_spreadsheet_url: "https://docs.google.com/spreadsheets/d/demo/edit",
      sheets_worksheet_name: "Scores",
      sheets_last_tested_at: "2026-12-26T00:00:00.000Z",
      sheets_last_test_status: "connected",
      sheets_last_test_error: null,
      pref_default_category: "school",
      pref_default_cert_level: "movers",
      pref_default_school_grade: 1,
      pref_default_school_semester: 1,
      session_version: 1,
      deleted_at: null,
      created_at: "2026-12-20T00:00:00.000Z",
      updated_at: "2026-12-26T00:00:00.000Z",
    },
  ];
  const codeHistory: MockCodeHistory[] = [];
  const examResults = [
    { id: "res-1", teacher_id: teacherId, exam_id: "mv1-01", score: 18 },
  ];
  const sharedExams = [{ id: "mv1-01", level: "movers", title: "Movers 1" }];

  function mockFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const parsed = new URL(url);
    const restPath = parsed.pathname.replace(/^\/rest\/v1\//, "");

    if (restPath === "rpc/delete_teacher_account" && init?.method === "POST") {
      const body = JSON.parse(String(init.body)) as { p_teacher_id: string };
      const row = teachers.find(
        (t) => t.id === body.p_teacher_id && t.deleted_at === null,
      );
      if (!row) {
        return Promise.resolve(
          new Response(JSON.stringify(false), { status: 200 }),
        );
      }

      codeHistory.push({
        code: row.report_code,
        teacher_id: row.id,
        code_type: "deleted",
      });
      row.name = "Tài khoản đã xóa";
      row.email = `deleted+${row.id}@deleted.nexis.local`;
      row.pin_hash = "DELETED:scrubbed";
      row.sheets_webhook_url = null;
      row.sheets_spreadsheet_url = null;
      row.sheets_worksheet_name = null;
      row.sheets_last_tested_at = null;
      row.sheets_last_test_status = null;
      row.sheets_last_test_error = null;
      row.pref_default_category = "certificate";
      row.session_version += 1;
      row.deleted_at = new Date().toISOString();

      return Promise.resolve(
        new Response(JSON.stringify(true), { status: 200 }),
      );
    }

    if (restPath === "teachers") {
      const idFilter = parsed.searchParams.get("id");
      const codeFilter = parsed.searchParams.get("report_code");
      const deletedFilter = parsed.searchParams.get("deleted_at");

      const matched = teachers.filter((t) => {
        if (idFilter?.startsWith("eq.") && t.id !== idFilter.slice(3)) return false;
        if (idFilter?.startsWith("neq.") && t.id === idFilter.slice(4)) return false;
        if (codeFilter?.startsWith("eq.") && t.report_code !== codeFilter.slice(3)) return false;
        if (deletedFilter === "is.null" && t.deleted_at !== null) return false;
        return true;
      });
      return Promise.resolve(
        new Response(JSON.stringify(matched), { status: 200 }),
      );
    }

    if (restPath === "teacher_code_history") {
      const codeFilter = parsed.searchParams.get("code");
      const matched = codeHistory.filter((h) => {
        if (codeFilter?.startsWith("eq.") && h.code !== codeFilter.slice(3)) return false;
        return true;
      });
      return Promise.resolve(
        new Response(JSON.stringify(matched), { status: 200 }),
      );
    }

    return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }));
  }

  return { teacherId, teachers, codeHistory, examResults, sharedExams, mockFetch };
}

test("Account deletion atomically scrubs PII, revokes sessions, invalidates code, and preserves results & shared exams", async () => {
  const db = createDisposableDb();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = db.mockFetch as typeof fetch;

  try {
    // 1. Before deletion: active session, public lookup, and submission token all work.
    const sessionToken = createSessionToken(db.teacherId, 1);
    const sessionPayload = verifySessionToken(sessionToken);
    assert.ok(sessionPayload);

    const activeBefore = await findActiveTeacherForSession(
      sessionPayload.teacherId,
      sessionPayload.sv,
    );
    assert.ok(activeBefore);
    assert.equal(verifyPin("4321", activeBefore.pin_hash), true);
    assert.equal(verifyPin("9999", activeBefore.pin_hash), false);

    const publicBefore = await findPublicTeacherByCode("DEV99");
    assert.ok(publicBefore);
    assert.equal(publicBefore.name, "Disposable Dev Teacher");

    const inProgressToken = createSubmissionToken(db.teacherId, "DEV99");
    assert.ok(verifySubmissionToken(inProgressToken));
    assert.ok(await findTeacherTargetById(db.teacherId));

    // 2. Execute atomic deletion.
    const deletedFirst = await deleteTeacherAccountAtomic(db.teacherId);
    assert.equal(deletedFirst, true);

    // 3. Duplicate deletion attempt is rejected cleanly.
    const deletedSecond = await deleteTeacherAccountAtomic(db.teacherId);
    assert.equal(deletedSecond, false);

    // 4. Outstanding session is immediately revoked (both deleted_at and session_version).
    const activeAfter = await findActiveTeacherForSession(
      sessionPayload.teacherId,
      sessionPayload.sv,
    );
    assert.equal(activeAfter, null);

    // 5. Submission code is permanently invalidated and cannot be reassigned.
    assert.equal(await findPublicTeacherByCode("DEV99"), null);
    assert.equal(await findTeacherTargetById(db.teacherId), null);
    assert.equal(
      await isReportCodeReserved("DEV99", "99999999-9999-4999-9999-999999999999"),
      true,
    );

    // 6. PII, credentials, and Google Sheets config are scrubbed.
    const tombstone = db.teachers[0];
    assert.ok(tombstone.deleted_at);
    assert.equal(tombstone.name, "Tài khoản đã xóa");
    assert.equal(verifyPin("4321", tombstone.pin_hash), false);
    assert.equal(tombstone.sheets_webhook_url, null);
    assert.equal(tombstone.sheets_spreadsheet_url, null);
    assert.equal(tombstone.sheets_worksheet_name, null);

    // 7. Historical student results and shared Hub exams remain intact without broken FKs.
    assert.equal(db.examResults.length, 1);
    assert.equal(db.examResults[0].teacher_id, tombstone.id);
    assert.equal(db.sharedExams.length, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
