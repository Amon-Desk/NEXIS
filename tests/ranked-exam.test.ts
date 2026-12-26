import assert from "node:assert/strict";
import test from "node:test";
import { countQuestions } from "@/lib/answers";
import { gradeExam } from "@/lib/grading";
import {
  estimateBlueprintQuestionCount,
  findBlueprintForScope,
} from "@/lib/modular/blueprints";
import { compileExamFromBlueprint } from "@/lib/modular/compiler";
import { stripAnswerKeysForClient } from "@/lib/modular/sanitize";
import {
  rankLeaderboardCandidates,
  selectBestPerIdentity,
  type RankedCandidate,
} from "@/lib/server/leaderboard";
import {
  evaluateRankedAvailability,
  loadQuestionBankRegistry,
} from "@/lib/server/modularRuntime";
import { buildRankedStudentKey } from "@/lib/server/rankedIdentity";
import {
  createRankedSessionToken,
  verifyRankedSessionToken,
} from "@/lib/server/tokens";
import type { ExamData } from "@/types/exam";

const TEST_TEACHER_ID = "11111111-1111-4111-8111-111111111111";
const TEST_TEACHER_ID_2 = "22222222-2222-4222-8222-222222222222";

function makeMultiTypeExam(): ExamData {
  return {
    id: "gen-test-01",
    level: "movers",
    category: "certificate",
    title: "Sanitization Test Exam",
    durationMin: 30,
    parts: [
      {
        id: "p1",
        title: "Part 1",
        instruction: "Answer all questions.",
        questions: [
          {
            id: "q-mcq",
            number: 1,
            type: "mcq",
            prompt: "Choose A",
            options: [
              { id: "a", text: "Alpha" },
              { id: "b", text: "Beta" },
            ],
            answer: "a",
            explanation: "Secret explanation",
          },
          {
            id: "q-tf",
            number: 2,
            type: "true_false",
            prompt: "Sky is blue",
            answer: "true",
            explanation: "Obvious",
          },
          {
            id: "q-fb",
            number: 3,
            type: "fill_blank",
            prompt: "2 + 2 = ___",
            acceptedAnswers: ["4", "four"],
          },
          {
            id: "q-match",
            number: 4,
            type: "matching",
            prompt: "Match pairs",
            leftItems: [{ id: "l1", text: "Cat" }],
            rightItems: [{ id: "r1", text: "Meow" }],
            answers: { l1: "r1" },
          },
          {
            id: "q-pin",
            number: 5,
            type: "image_pin_matching",
            prompt: "Match names to pins",
            imagePath: "/test.png",
            labels: [
              { id: "ex", text: "Daisy", isExample: true },
              { id: "l1", text: "Tom" },
              { id: "l2", text: "Sam" },
              { id: "dist", text: "Extra" },
            ],
            targets: [
              { id: "t0", x: 10, y: 10 },
              { id: "t1", x: 30, y: 30 },
              { id: "t2", x: 50, y: 50 },
            ],
            answers: { ex: "t0", l1: "t1", l2: "t2" },
          },
          {
            id: "q-color",
            number: 7,
            type: "image_color_drop",
            prompt: "Color objects",
            imagePath: "/test2.png",
            palette: [{ id: "red", label: "Red", hex: "#ff0000" }],
            zones: [
              {
                id: "z-ex",
                x: 5,
                y: 5,
                w: 10,
                h: 10,
                kind: "color",
                isExample: true,
                exampleColor: "red",
              },
              {
                id: "z1",
                x: 20,
                y: 20,
                w: 10,
                h: 10,
                kind: "both",
                acceptedColors: ["red"],
                acceptedTexts: ["hat"],
                note: "secret note",
              },
              {
                id: "z-dist",
                x: 40,
                y: 40,
                w: 10,
                h: 10,
                kind: "color",
                isDistractor: true,
              },
            ],
          },
        ],
      },
    ],
  };
}

test("stripAnswerKeysForClient removes all answer keys & explanations while preserving point counts and examples", () => {
  const original = makeMultiTypeExam();
  const originalCount = countQuestions(original);
  const sanitized = stripAnswerKeysForClient(original);

  // Total point count must remain identical for progress indicators.
  assert.equal(countQuestions(sanitized), originalCount);
  assert.equal(sanitized.ui?.rankedSanitized, true);

  const qs = sanitized.parts[0].questions;
  const mcq = qs[0];
  assert.equal(mcq.type, "mcq");
  if (mcq.type === "mcq") {
    assert.equal(mcq.answer, "");
    assert.equal(mcq.explanation, undefined);
  }

  const tf = qs[1];
  if (tf.type === "true_false") {
    assert.equal(String(tf.answer), "");
    assert.equal(tf.explanation, undefined);
  }

  const fb = qs[2];
  if (fb.type === "fill_blank") {
    assert.deepEqual(fb.acceptedAnswers, []);
  }

  const match = qs[3];
  if (match.type === "matching") {
    assert.deepEqual(match.answers, {});
  }

  const pin = qs[4];
  if (pin.type === "image_pin_matching") {
    // Only example pin mapping is preserved; tested label answers are stripped.
    assert.deepEqual(pin.answers, { ex: "t0" });
    assert.equal(pin.points, 2);
  }

  const color = qs[5];
  if (color.type === "image_color_drop") {
    assert.equal(color.zones[0].exampleColor, "red");
    assert.equal(color.zones[1].acceptedColors, undefined);
    assert.equal(color.zones[1].acceptedTexts, undefined);
    assert.equal(color.zones[1].note, undefined);
    assert.equal(color.zones[2].isDistractor, undefined);
    assert.equal(color.points, 1);
  }

  // Original authoritative exam must remain completely unmutated for server-side grading.
  const serverGrade = gradeExam(original, {
    "q-mcq": "a",
    "q-tf": "true",
    "q-fb": "four",
    "q-match": { l1: "r1" },
    "q-pin": { l1: "t1", l2: "t2" },
    "q-color": { z1: { color: "red", text: "hat" } },
  });
  assert.equal(serverGrade.score, originalCount);
  assert.equal(serverGrade.total, originalCount);
});

test("Ranked session tokens enforce test + generated mode and reject tampering or expiry", () => {
  const prevSecret = process.env.STUDIO_SESSION_SECRET;
  process.env.STUDIO_SESSION_SECRET = "test-ranked-secret-key-32-chars-min";
  try {
    const now = Date.now();
    const token = createRankedSessionToken(
      {
        generatedId: "gen-school-g7-hk1-standard-12345678",
        blueprintId: "school-g7-hk1-standard",
        blueprintVersion: 1,
        teacherId: TEST_TEACHER_ID,
        studentName: "Nguyen Minh Anh",
        studentClass: "7A1",
        sessionMode: "test",
        compositionMode: "generated",
        startedAt: new Date(now).toISOString(),
      },
      now,
    );

    const verified = verifyRankedSessionToken(token, now + 1000);
    assert.ok(verified);
    assert.equal(verified.sessionMode, "test");
    assert.equal(verified.compositionMode, "generated");
    assert.equal(verified.generatedId, "gen-school-g7-hk1-standard-12345678");
    assert.equal(verified.teacherId, TEST_TEACHER_ID);

    // Tampered token is rejected.
    const tampered = `${token.slice(0, -4)}AAAA`;
    assert.equal(verifyRankedSessionToken(tampered, now + 1000), null);

    // Expired token is rejected.
    assert.equal(
      verifyRankedSessionToken(token, now + 13 * 60 * 60 * 1000),
      null,
    );
  } finally {
    if (prevSecret === undefined) delete process.env.STUDIO_SESSION_SECRET;
    else process.env.STUDIO_SESSION_SECRET = prevSecret;
  }
});

test("buildRankedStudentKey isolates identical display names across classes and teachers", () => {
  const k1 = buildRankedStudentKey({
    teacherId: TEST_TEACHER_ID,
    studentName: "  Nguyễn  Minh Anh ",
    studentClass: "7A1",
  });
  const k1Same = buildRankedStudentKey({
    teacherId: TEST_TEACHER_ID,
    studentName: "nguyễn minh anh",
    studentClass: "7a1",
  });
  const kDiffClass = buildRankedStudentKey({
    teacherId: TEST_TEACHER_ID,
    studentName: "Nguyễn Minh Anh",
    studentClass: "7A2",
  });
  const kDiffTeacher = buildRankedStudentKey({
    teacherId: TEST_TEACHER_ID_2,
    studentName: "Nguyễn Minh Anh",
    studentClass: "7A1",
  });

  assert.equal(k1, k1Same);
  assert.notEqual(k1, kDiffClass);
  assert.notEqual(k1, kDiffTeacher);
});

test("Ranked leaderboard deduplicates by identity key, shares tied ranks, and protects privacy", () => {
  const candidates: RankedCandidate[] = [
    // Student A takes 2 attempts: 80% then 95% -> best 95% kept.
    {
      identityKey: "key:student-a",
      studentName: "Minh Anh",
      score: 32,
      total: 40,
      percentage: 80,
      examId: "gen-a1",
      examTitle: "Ranked G7",
      blueprintId: "school-g7-hk1-standard",
      blueprintVersion: 1,
      durationSeconds: 1200,
      submittedAt: "2026-12-20T09:00:00.000Z",
    },
    {
      identityKey: "key:student-a",
      studentName: "Minh Anh",
      score: 38,
      total: 40,
      percentage: 95,
      examId: "gen-a2",
      examTitle: "Ranked G7",
      blueprintId: "school-g7-hk1-standard",
      blueprintVersion: 1,
      durationSeconds: 1800, // slower elapsed time
      submittedAt: "2026-12-21T09:00:00.000Z",
    },
    // Different student also named "Minh Anh" with 95% -> stays distinct AND shares Rank 1!
    {
      identityKey: "key:student-b",
      studentName: "Minh Anh",
      score: 38,
      total: 40,
      percentage: 95,
      examId: "gen-b1",
      examTitle: "Ranked G7",
      blueprintId: "school-g7-hk1-standard",
      blueprintVersion: 1,
      durationSeconds: 900,
      submittedAt: "2026-12-22T09:00:00.000Z",
    },
    // Student C with 90% -> receives Rank 3 (standard competition ranking after two #1s).
    {
      identityKey: "key:student-c",
      studentName: "Gia Bảo",
      score: 36,
      total: 40,
      percentage: 90,
      examId: "gen-c1",
      examTitle: "Ranked G7",
      blueprintId: "school-g7-hk1-standard",
      blueprintVersion: 1,
      durationSeconds: 1000,
      submittedAt: "2026-12-23T09:00:00.000Z",
    },
  ];

  const deduped = selectBestPerIdentity(candidates);
  assert.equal(deduped.length, 3);

  const ranked = rankLeaderboardCandidates(deduped);
  assert.equal(ranked.length, 3);
  assert.equal(ranked[0].rank, 1);
  assert.equal(ranked[1].rank, 1);
  assert.equal(ranked[2].rank, 3);
  assert.equal(ranked[2].studentName, "Gia Bảo");

  // Privacy guard: no class, email, submission code, or identityKey leaked.
  for (const entry of ranked) {
    assert.equal("studentClass" in entry, false);
    assert.equal("identityKey" in entry, false);
    assert.equal("teacherEmail" in entry, false);
    assert.equal("reportCode" in entry, false);
  }
});

test("Blueprint availability gates disabled certificates and unverified pools cleanly", async () => {
  const moversBp = findBlueprintForScope({
    category: "certificate",
    level: "movers",
  });
  assert.ok(moversBp);
  assert.equal(moversBp.enabledForGeneration, false);

  const moversAvail = await evaluateRankedAvailability({
    category: "certificate",
    level: "movers",
  });
  assert.equal(moversAvail.available, false);
  assert.ok(moversAvail.blueprint);

  const startersAvail = await evaluateRankedAvailability({
    category: "certificate",
    level: "starters",
  });
  assert.equal(startersAvail.available, false);
  assert.ok(startersAvail.blueprint);

  const petAvail = await evaluateRankedAvailability({
    category: "certificate",
    level: "pet",
  });
  assert.equal(petAvail.available, false);
  assert.equal(petAvail.blueprint, null);

  const registry = await loadQuestionBankRegistry();
  const g7Bp = findBlueprintForScope({
    category: "school",
    level: "school",
    grade: 7,
    semester: 1,
  });
  assert.ok(g7Bp);
  const qCount = estimateBlueprintQuestionCount(g7Bp, registry.modules);
  assert.ok(qCount >= 35, `Expected G7 HK1 blueprint question count >= 35, got ${qCount}`);

  // Different seeds generate distinct eligible compositions when pool permits.
  const first = compileExamFromBlueprint(g7Bp, registry, { seed: "seed-alpha" });
  const second = compileExamFromBlueprint(g7Bp, registry, { seed: "seed-beta" });
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  if (first.ok && second.ok) {
    assert.notDeepEqual(
      first.instance.provenance.sourceQuestionBankIds,
      second.instance.provenance.sourceQuestionBankIds,
    );
  }
});
