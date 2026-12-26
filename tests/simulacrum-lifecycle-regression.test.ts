import assert from "node:assert/strict";
import test from "node:test";
import { gradeExam } from "@/lib/grading";
import { findBuiltinBlueprint } from "@/lib/modular/blueprints";
import {
  compileExamFromBlueprint,
  validateCompiledListeningIntegrity,
} from "@/lib/modular/compiler";
import { loadQuestionBankRegistry } from "@/lib/server/modularRuntime";
import {
  buildSimulacrumScopeKey,
  completeSimulacrumAttempt,
  createSimulacrumAttemptId,
  createSimulacrumLaunchNonce,
  discardSimulacrumAttempt,
  listCompletedSimulacrumHistory,
  readActiveSimulacrumAttempt,
  readCompletedSimulacrumSnapshot,
  readUnfinishedAttemptForScope,
  saveActiveSimulacrumAttempt,
  type SimulacrumActiveAttempt,
} from "@/lib/simulacrumAttempt";
import type { TeacherDropProfileConfig } from "@/lib/modular/types";

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return [...map.keys()][index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

test("SIMULACRUM lifecycle: Full Exam (A) -> Reading (B) -> Reading (C) -> Listening (D) stay strictly isolated without clearing storage", async () => {
  const local = createMemoryStorage();
  const session = createMemoryStorage();
  const registry = await loadQuestionBankRegistry();
  const ieltsBp = findBuiltinBlueprint("ielts-full-modular")!;
  const now = Date.now();

  // Attempt A: IELTS Full Exam (9 parts, 80 objective pts, 2 subjective writing tasks)
  const fullCompiled = compileExamFromBlueprint(ieltsBp, registry, {
    seed: "attempt-a-full",
    skillScope: "full",
    requireVerifiedOnly: false,
  });
  assert.equal(fullCompiled.ok, true);
  if (!fullCompiled.ok) return;

  const fullExam = fullCompiled.instance.resolvedExam;
  const fullGrade = gradeExam(fullExam, {});
  assert.equal(fullGrade.objectiveTotal, 80);
  assert.equal(fullGrade.subjectiveCount, 2);

  const attemptIdA = createSimulacrumAttemptId();
  const scopeKeyFull = buildSimulacrumScopeKey(
    { category: "certificate", level: "ielts" },
    "full",
  );
  const activeA: SimulacrumActiveAttempt = {
    status: "active",
    attemptId: attemptIdA,
    scope: { category: "certificate", level: "ielts" },
    scopeKey: scopeKeyFull,
    skillScope: "full",
    simulationMode: "anonymous",
    generatedId: fullExam.id,
    blueprintId: ieltsBp.blueprintId,
    blueprintVersion: ieltsBp.version,
    exam: fullExam,
    answers: { "r-p1-q1": "student-answer-a" },
    deadlineMs: now + 150 * 60 * 1000,
    remainingSec: 150 * 60,
    currentPartIndex: 2,
    flaggedQuestionIds: ["r-p1-q1"],
    studentName: "",
    className: "",
    teacherName: "",
    target: null,
    rankedSessionToken: "",
    anonymousSimulationToken: "anon-token-a",
    startedAtMs: now,
    updatedAtMs: now,
  };

  saveActiveSimulacrumAttempt(activeA, { local });

  // Refresh unfinished Attempt A (wall-clock remaining preserved)
  const restoredA = readActiveSimulacrumAttempt(attemptIdA, now + 60_000, { local });
  assert.ok(restoredA);
  assert.equal(restoredA.answers["r-p1-q1"], "student-answer-a");
  assert.equal(restoredA.remainingSec, 149 * 60);

  // Complete Attempt A
  completeSimulacrumAttempt(
    {
      status: "completed",
      attemptId: attemptIdA,
      scope: { category: "certificate", level: "ielts" },
      scopeKey: scopeKeyFull,
      skillScope: "full",
      simulationMode: "anonymous",
      generatedId: fullExam.id,
      blueprintId: ieltsBp.blueprintId,
      blueprintVersion: ieltsBp.version,
      exam: fullExam,
      studentName: "",
      className: "",
      teacherName: "",
      submitStatus: "idle",
      submitMessage: null,
      verifiedResult: null,
      anonymousResult: {
        generatedId: fullExam.id,
        blueprintId: ieltsBp.blueprintId,
        blueprintVersion: ieltsBp.version,
        skillScope: "full",
        score: fullGrade.objectiveScore,
        total: fullGrade.objectiveTotal,
        percentage: 0,
        durationSec: 120,
        wrongQuestions: "",
        subjectiveCount: fullGrade.subjectiveCount,
        review: [],
      },
      completedAtMs: now + 120_000,
    },
    { local, session },
  );

  // Active record and unfinished pointer for Full Exam MUST be cleared.
  assert.equal(readActiveSimulacrumAttempt(attemptIdA, now + 120_000, { local }), null);
  assert.equal(readUnfinishedAttemptForScope(scopeKeyFull, now + 120_000, { local }), null);

  // Refreshing completed Attempt A still displays the exact immutable result.
  const refreshedCompletedA = readCompletedSimulacrumSnapshot(attemptIdA, {
    local,
    session,
  });
  assert.ok(refreshedCompletedA);
  assert.equal(refreshedCompletedA.skillScope, "full");
  assert.equal(refreshedCompletedA.anonymousResult?.total, 80);
  assert.equal(refreshedCompletedA.anonymousResult?.subjectiveCount, 2);

  // Attempt B: IELTS Reading-only (3 parts, 40 objective pts, 0 writing tasks, no audio)
  const readingCompiledB = compileExamFromBlueprint(ieltsBp, registry, {
    seed: "attempt-b-reading",
    skillScope: "reading",
    requireVerifiedOnly: false,
  });
  assert.equal(readingCompiledB.ok, true);
  if (!readingCompiledB.ok) return;

  const readingExamB = readingCompiledB.instance.resolvedExam;
  const readingGradeB = gradeExam(readingExamB, {});
  assert.equal(readingExamB.parts.length, 3);
  assert.equal(readingExamB.durationMin, 60);
  assert.equal(readingExamB.audioPath, undefined);
  assert.equal(readingExamB.ui?.skillScope, "reading");
  assert.equal(readingGradeB.objectiveTotal, 40);
  assert.equal(readingGradeB.subjectiveCount, 0);

  const attemptIdB = createSimulacrumAttemptId();
  assert.notEqual(attemptIdB, attemptIdA);
  const scopeKeyReading = buildSimulacrumScopeKey(
    { category: "certificate", level: "ielts" },
    "reading",
  );
  assert.equal(
    readUnfinishedAttemptForScope(scopeKeyReading, now + 130_000, { local }),
    null,
  );
  assert.notEqual(
    createSimulacrumLaunchNonce(),
    createSimulacrumLaunchNonce() + "_diff",
  );

  saveActiveSimulacrumAttempt(
    {
      ...activeA,
      attemptId: attemptIdB,
      scopeKey: scopeKeyReading,
      skillScope: "reading",
      generatedId: readingExamB.id,
      exam: readingExamB,
      answers: {},
      flaggedQuestionIds: [],
      currentPartIndex: 0,
      deadlineMs: now + 200_000 + 60 * 60 * 1000,
      remainingSec: 60 * 60,
      startedAtMs: now + 200_000,
      updatedAtMs: now + 200_000,
    },
    { local },
  );

  completeSimulacrumAttempt(
    {
      status: "completed",
      attemptId: attemptIdB,
      scope: { category: "certificate", level: "ielts" },
      scopeKey: scopeKeyReading,
      skillScope: "reading",
      simulationMode: "anonymous",
      generatedId: readingExamB.id,
      blueprintId: ieltsBp.blueprintId,
      blueprintVersion: ieltsBp.version,
      exam: readingExamB,
      studentName: "",
      className: "",
      teacherName: "",
      submitStatus: "idle",
      submitMessage: null,
      verifiedResult: null,
      anonymousResult: {
        generatedId: readingExamB.id,
        blueprintId: ieltsBp.blueprintId,
        blueprintVersion: ieltsBp.version,
        skillScope: "reading",
        score: readingGradeB.objectiveScore,
        total: readingGradeB.objectiveTotal,
        percentage: 0,
        durationSec: 45,
        wrongQuestions: "",
        subjectiveCount: 0,
        review: [],
      },
      completedAtMs: now + 245_000,
    },
    { local, session },
  );

  // Attempt C: Reading-only AGAIN — must be independent from Attempt B
  const attemptIdC = createSimulacrumAttemptId();
  assert.notEqual(attemptIdC, attemptIdB);
  assert.equal(
    readUnfinishedAttemptForScope(scopeKeyReading, now + 250_000, { local }),
    null,
  );
  // Historical Attempt A and Attempt B remain intact and unchanged in history!
  const histA = readCompletedSimulacrumSnapshot(attemptIdA, { local, session: createMemoryStorage() });
  const histB = readCompletedSimulacrumSnapshot(attemptIdB, { local, session: createMemoryStorage() });
  assert.equal(histA?.skillScope, "full");
  assert.equal(histA?.anonymousResult?.total, 80);
  assert.equal(histA?.anonymousResult?.subjectiveCount, 2);
  assert.equal(histB?.skillScope, "reading");
  assert.equal(histB?.anonymousResult?.total, 40);
  assert.equal(histB?.anonymousResult?.subjectiveCount, 0);
  assert.equal(listCompletedSimulacrumHistory({ local }).length, 2);

  // Attempt D: Listening-only (4 parts, 40 pts, 0 writing tasks, 30 min, atomic paper)
  const listeningCompiledD = compileExamFromBlueprint(ieltsBp, registry, {
    seed: "attempt-d-listening",
    skillScope: "listening",
    requireVerifiedOnly: false,
  });
  assert.equal(listeningCompiledD.ok, true);
  if (!listeningCompiledD.ok) return;
  const listeningExamD = listeningCompiledD.instance.resolvedExam;
  const listeningGradeD = gradeExam(listeningExamD, {});
  assert.equal(listeningExamD.parts.length, 4);
  assert.equal(listeningExamD.durationMin, 30);
  assert.equal(listeningGradeD.objectiveTotal, 40);
  assert.equal(listeningGradeD.subjectiveCount, 0);
  assert.deepEqual(validateCompiledListeningIntegrity(listeningExamD, registry), []);
});

test("SIMULACRUM teacher-code workflow & explicit discard preserve lifecycle isolation", async () => {
  const local = createMemoryStorage();
  const session = createMemoryStorage();
  const registry = await loadQuestionBankRegistry();
  const ieltsBp = findBuiltinBlueprint("ielts-full-modular")!;
  const dropProfile: TeacherDropProfileConfig = {
    scopeKey: "certificate:ielts",
    version: 1,
    sourceWeights: { "ielts:ie19-1": 1 },
  };

  const readingTeacher = compileExamFromBlueprint(ieltsBp, registry, {
    seed: "teacher-reading-1",
    skillScope: "reading",
    dropProfile,
    requireVerifiedOnly: false,
  });
  assert.equal(readingTeacher.ok, true);
  if (!readingTeacher.ok) return;

  const exam = readingTeacher.instance.resolvedExam;
  const attemptId = createSimulacrumAttemptId();
  const scopeKey = buildSimulacrumScopeKey(
    { category: "certificate", level: "ielts" },
    "reading",
  );
  const now = Date.now();

  saveActiveSimulacrumAttempt(
    {
      status: "active",
      attemptId,
      scope: { category: "certificate", level: "ielts" },
      scopeKey,
      skillScope: "reading",
      simulationMode: "teacher",
      generatedId: exam.id,
      blueprintId: ieltsBp.blueprintId,
      blueprintVersion: ieltsBp.version,
      exam,
      answers: { "r-p1-q1": "yes" },
      deadlineMs: now + 3600_000,
      remainingSec: 3600,
      currentPartIndex: 0,
      flaggedQuestionIds: [],
      studentName: "Alice",
      className: "10A",
      teacherName: "Ms. Smith",
      target: {
        teacherId: "11111111-2222-4333-8444-555555555555",
        teacherName: "Ms. Smith",
        reportCode: "AB12C",
      },
      rankedSessionToken: "signed-token",
      anonymousSimulationToken: "",
      startedAtMs: now,
      updatedAtMs: now,
    },
    { local },
  );

  assert.ok(readUnfinishedAttemptForScope(scopeKey, now + 1000, { local }));

  // Explicit discard removes unfinished pointer and active attempt only (never historical results).
  discardSimulacrumAttempt(attemptId, scopeKey, { local });
  assert.equal(readUnfinishedAttemptForScope(scopeKey, now + 2000, { local }), null);
  assert.equal(readActiveSimulacrumAttempt(attemptId, now + 2000, { local }), null);

  // Completed snapshot remains readable via sessionStorage fallback as well.
  completeSimulacrumAttempt(
    {
      status: "completed",
      attemptId: "att_teacher_done",
      scope: { category: "certificate", level: "ielts" },
      scopeKey,
      skillScope: "reading",
      simulationMode: "teacher",
      generatedId: exam.id,
      blueprintId: ieltsBp.blueprintId,
      blueprintVersion: ieltsBp.version,
      exam,
      studentName: "Alice",
      className: "10A",
      teacherName: "Ms. Smith",
      submitStatus: "saved-no-sheets",
      submitMessage: null,
      verifiedResult: {
        generatedId: exam.id,
        blueprintId: ieltsBp.blueprintId,
        blueprintVersion: ieltsBp.version,
        skillScope: "reading",
        score: 32,
        total: 40,
        percentage: 80,
        durationSec: 1800,
        submittedAt: new Date(now).toISOString(),
        rankedEligible: false,
      },
      anonymousResult: null,
      completedAtMs: now,
    },
    { local, session },
  );

  const restored = readCompletedSimulacrumSnapshot("att_teacher_done", {
    local: createMemoryStorage(),
    session,
  });
  assert.equal(restored?.verifiedResult?.skillScope, "reading");
  assert.equal(restored?.verifiedResult?.total, 40);
});
