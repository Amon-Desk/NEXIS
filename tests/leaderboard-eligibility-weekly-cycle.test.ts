import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { enDictionary } from "@/lib/i18n/en";
import { viDictionary } from "@/lib/i18n/vi";
import {
  formatCycleCountdown,
  getWeeklyLeaderboardCycle,
  isTimestampInWeeklyCycle,
  WEEKLY_CYCLE_MS,
} from "@/lib/leaderboardCycle";
import {
  buildLeaderboardEntries,
  isLeaderboardCompatibleConfig,
  type RankedLeaderboardRow,
} from "@/lib/server/leaderboard";

function makeRow(
  overrides: Partial<RankedLeaderboardRow> & {
    id: string;
    student_name: string;
    ranked_student_key: string;
    score: number;
    total_questions: number;
    submitted_at: string;
  },
): RankedLeaderboardRow {
  const percentage =
    overrides.percentage ??
    Math.round((overrides.score / overrides.total_questions) * 10000) / 100;
  return {
    exam_id: `gen-movers-${overrides.id}`,
    exam_title: "Movers SIMULACRUM",
    blueprint_id: "movers-full-modular",
    blueprint_version: 1,
    duration_seconds: 1200,
    is_ranked: true,
    server_graded: true,
    composition_mode: "generated",
    grading_status: "finalized",
    pending_manual_count: 0,
    provenance: {
      skillScope: "full",
      generationPolicy: "default",
    },
    ...overrides,
    percentage,
  };
}

test("1. First-time participation appears on the weekly leaderboard immediately with zero waiting period", () => {
  // Wednesday 10:15 UTC inside week 2026-W52 (Mon 2026-12-21T00:00:00Z -> Mon 2026-12-28T00:00:00Z)
  const now = Date.parse("2026-12-23T10:15:00.000Z");
  const cycle = getWeeklyLeaderboardCycle(now);

  assert.equal(cycle.cycleId, "2026-W52");
  assert.equal(cycle.startsAt, "2026-12-21T00:00:00.000Z");
  assert.equal(cycle.endsAt, "2026-12-28T00:00:00.000Z");
  assert.equal(cycle.endsAtMs - cycle.startsAtMs, WEEKLY_CYCLE_MS);

  const firstAttempt = makeRow({
    id: "first-1",
    student_name: "Linh Chi",
    ranked_student_key: "student-linh-chi",
    score: 34,
    total_questions: 40,
    submitted_at: "2026-12-23T10:14:59.000Z", // 1 second ago
  });

  const weeklyBoard = buildLeaderboardEntries([firstAttempt], {
    range: "week",
    now,
  });

  assert.equal(weeklyBoard.length, 1);
  assert.equal(weeklyBoard[0].rank, 1);
  assert.equal(weeklyBoard[0].studentName, "Linh Chi");
  assert.equal(weeklyBoard[0].percentage, 85);
});

test("2. Repeated attempts within the same cycle count only the best score, and improved scores update rank immediately", () => {
  const now = Date.parse("2026-12-24T12:00:00.000Z");

  const rival = makeRow({
    id: "rival-1",
    student_name: "Gia Bảo",
    ranked_student_key: "student-gia-bao",
    score: 34,
    total_questions: 40, // 85%
    submitted_at: "2026-12-22T08:00:00.000Z",
  });

  const attempt1 = makeRow({
    id: "chi-1",
    student_name: "Linh Chi",
    ranked_student_key: "student-linh-chi",
    score: 30,
    total_questions: 40, // 75%
    submitted_at: "2026-12-22T09:00:00.000Z",
  });

  // After attempt 1: Linh Chi is #2 behind Gia Bảo
  const boardAfter1 = buildLeaderboardEntries([rival, attempt1], {
    range: "week",
    now,
  });
  assert.equal(boardAfter1.length, 2);
  assert.equal(boardAfter1[0].studentName, "Gia Bảo");
  assert.equal(boardAfter1[1].studentName, "Linh Chi");
  assert.equal(boardAfter1[1].rank, 2);

  // Attempt 2: lower score (70%) must NOT downgrade Linh Chi's best score (75%)
  const attempt2Lower = makeRow({
    id: "chi-2",
    student_name: "Linh Chi",
    ranked_student_key: "student-linh-chi",
    score: 28,
    total_questions: 40, // 70%
    submitted_at: "2026-12-23T09:00:00.000Z",
  });

  const boardAfter2 = buildLeaderboardEntries([rival, attempt1, attempt2Lower], {
    range: "week",
    now,
  });
  assert.equal(boardAfter2.length, 2);
  assert.equal(boardAfter2[1].studentName, "Linh Chi");
  assert.equal(boardAfter2[1].percentage, 75);

  // Attempt 3: improved score (95%) immediately promotes Linh Chi to #1
  const attempt3Better = makeRow({
    id: "chi-3",
    student_name: "Linh Chi",
    ranked_student_key: "student-linh-chi",
    score: 38,
    total_questions: 40, // 95%
    submitted_at: "2026-12-24T11:59:55.000Z",
  });

  const boardAfter3 = buildLeaderboardEntries(
    [rival, attempt1, attempt2Lower, attempt3Better],
    { range: "week", now },
  );
  assert.equal(boardAfter3.length, 2);
  assert.equal(boardAfter3[0].studentName, "Linh Chi");
  assert.equal(boardAfter3[0].rank, 1);
  assert.equal(boardAfter3[0].percentage, 95);
  assert.equal(boardAfter3[1].studentName, "Gia Bảo");
  assert.equal(boardAfter3[1].rank, 2);
});

test("3. Weekly rollover archives previous cycle results and starts the active weekly leaderboard fresh", () => {
  const prevCycleLastSecond = Date.parse("2026-12-27T23:59:59.000Z");
  const newCycleFirstSecond = Date.parse("2026-12-28T00:00:00.000Z");

  const prevCycle = getWeeklyLeaderboardCycle(prevCycleLastSecond);
  const nextCycle = getWeeklyLeaderboardCycle(newCycleFirstSecond);

  assert.notEqual(prevCycle.cycleId, nextCycle.cycleId);
  assert.equal(prevCycle.endsAt, nextCycle.startsAt);
  assert.equal(
    isTimestampInWeeklyCycle("2026-12-27T23:59:59.000Z", prevCycle),
    true,
  );
  assert.equal(
    isTimestampInWeeklyCycle("2026-12-27T23:59:59.000Z", nextCycle),
    false,
  );
  assert.equal(
    isTimestampInWeeklyCycle("2026-12-28T00:00:00.000Z", nextCycle),
    true,
  );

  const archivedAttempt = makeRow({
    id: "old-week",
    student_name: "Minh Quân",
    ranked_student_key: "student-minh-quan",
    score: 39,
    total_questions: 40, // 97.5%
    submitted_at: "2026-12-27T20:00:00.000Z",
  });

  // Before rollover: present on weekly board
  const beforeRollover = buildLeaderboardEntries([archivedAttempt], {
    range: "week",
    now: prevCycleLastSecond,
  });
  assert.equal(beforeRollover.length, 1);

  // Immediately after rollover: weekly board starts fresh (empty), while All Time preserves archive
  const afterRolloverWeek = buildLeaderboardEntries([archivedAttempt], {
    range: "week",
    now: newCycleFirstSecond,
  });
  const afterRolloverAllTime = buildLeaderboardEntries([archivedAttempt], {
    range: "all",
    now: newCycleFirstSecond,
  });
  assert.equal(afterRolloverWeek.length, 0);
  assert.equal(afterRolloverAllTime.length, 1);
  assert.equal(afterRolloverAllTime[0].studentName, "Minh Quân");

  // New attempt in the new cycle immediately appears as #1 on the fresh weekly board
  const freshCycleAttempt = makeRow({
    id: "new-week",
    student_name: "An Nhiên",
    ranked_student_key: "student-an-nhien",
    score: 32,
    total_questions: 40, // 80%
    submitted_at: "2026-12-28T00:05:00.000Z",
  });

  const activeNewWeek = buildLeaderboardEntries(
    [archivedAttempt, freshCycleAttempt],
    { range: "week", now: Date.parse("2026-12-28T00:05:01.000Z") },
  );
  assert.equal(activeNewWeek.length, 1);
  assert.equal(activeNewWeek[0].studentName, "An Nhiên");
  assert.equal(activeNewWeek[0].rank, 1);
});

test("4. Both default weights and teacher-defined weights produce eligible results while preserving skill-scope & grading guards", () => {
  const now = Date.parse("2026-12-24T10:00:00.000Z");

  const defaultWeightRow = makeRow({
    id: "default-w",
    student_name: "Default Student",
    ranked_student_key: "student-default",
    score: 36,
    total_questions: 40, // 90%
    submitted_at: "2026-12-24T09:00:00.000Z",
    provenance: {
      skillScope: "full",
      generationPolicy: "default",
    },
  });

  const teacherWeightedSubsetRow = makeRow({
    id: "teacher-w",
    student_name: "Teacher-Weighted Student",
    ranked_student_key: "student-teacher-weighted",
    score: 38,
    total_questions: 40, // 95%
    submitted_at: "2026-12-24T09:30:00.000Z",
    provenance: {
      skillScope: "full",
      generationPolicy: "teacher_controlled",
      dropProfile: {
        scopeKey: "certificate:movers",
        version: 2,
        sourceWeights: {
          "movers:mv1-01": 3,
          "movers:mv1-02": 0,
        },
      },
    },
  });

  const listeningOnlyRow = makeRow({
    id: "listening-only",
    student_name: "Listening Student",
    ranked_student_key: "student-listening",
    score: 25,
    total_questions: 25, // 100%
    submitted_at: "2026-12-24T09:35:00.000Z",
    provenance: {
      skillScope: "listening",
      generationPolicy: "teacher_controlled",
      dropProfile: {
        scopeKey: "certificate:movers",
        version: 2,
        sourceWeights: { "movers:mv1-01": 3 },
      },
    },
  });

  const pendingManualRow = makeRow({
    id: "pending-manual",
    student_name: "Pending Grading Student",
    ranked_student_key: "student-pending",
    score: 40,
    total_questions: 40,
    submitted_at: "2026-12-24T09:40:00.000Z",
    grading_status: "pending_manual",
    pending_manual_count: 1,
  });

  const fixedExamRow = makeRow({
    id: "fixed-exam",
    student_name: "Fixed Exam Student",
    ranked_student_key: "student-fixed",
    score: 40,
    total_questions: 40,
    submitted_at: "2026-12-24T09:45:00.000Z",
    composition_mode: "fixed",
    is_ranked: false,
  });

  assert.equal(isLeaderboardCompatibleConfig(defaultWeightRow.provenance), true);
  assert.equal(
    isLeaderboardCompatibleConfig(teacherWeightedSubsetRow.provenance),
    true,
  );
  assert.equal(isLeaderboardCompatibleConfig(listeningOnlyRow.provenance), false);

  const board = buildLeaderboardEntries(
    [
      defaultWeightRow,
      teacherWeightedSubsetRow,
      listeningOnlyRow,
      pendingManualRow,
      fixedExamRow,
    ],
    { range: "week", now },
  );

  assert.equal(board.length, 2);
  assert.equal(board[0].studentName, "Teacher-Weighted Student");
  assert.equal(board[0].rank, 1);
  assert.equal(board[1].studentName, "Default Student");
  assert.equal(board[1].rank, 2);
});

test("5. Countdown formatting, no-store headers, live refresh, and UI eligibility clarity are wired", () => {
  assert.equal(
    formatCycleCountdown((2 * 24 + 5) * 60 * 60 * 1000, "en"),
    "2d 5h",
  );
  assert.equal(
    formatCycleCountdown((2 * 24 + 5) * 60 * 60 * 1000, "vi"),
    "2 ngày 5 giờ",
  );
  assert.equal(formatCycleCountdown(3 * 60 * 60 * 1000 + 20 * 60 * 1000, "en"), "3h 20m");
  assert.equal(formatCycleCountdown(30 * 1000, "en"), "< 1m");
  assert.equal(formatCycleCountdown(30 * 1000, "vi"), "< 1 phút");

  // UI copy clearly distinguishes weekly reset countdown from immediate eligibility
  assert.match(enDictionary.leaderboard.weeklyResetIn("3d 4h"), /resets in 3d 4h/i);
  assert.match(enDictionary.leaderboard.immediateEligibilityNote, /immediately/i);
  assert.match(viDictionary.leaderboard.weeklyResetIn("3 ngày 4 giờ"), /làm mới sau 3 ngày 4 giờ/i);
  assert.match(viDictionary.leaderboard.immediateEligibilityNote, /lên bảng ngay/i);

  // API sets Cache-Control: no-store and returns cycle metadata
  const routeSrc = fs.readFileSync(
    path.join(process.cwd(), "src", "app", "api", "hub", "leaderboard", "route.ts"),
    "utf8",
  );
  assert.match(routeSrc, /Cache-Control.*no-store/);
  assert.match(routeSrc, /getWeeklyLeaderboardCycle/);

  // Client broadcasts and listens for immediate refresh after completion
  const hookSrc = fs.readFileSync(
    path.join(process.cwd(), "src", "components", "hub", "useLeaderboard.ts"),
    "utf8",
  );
  assert.match(hookSrc, /notifyLeaderboardUpdated/);
  assert.match(hookSrc, /visibilitychange/);

  const shellSrc = fs.readFileSync(
    path.join(process.cwd(), "src", "components", "exam", "RankedExamShell.tsx"),
    "utf8",
  );
  assert.match(shellSrc, /notifyLeaderboardUpdated\(\)/);

  const studioDetailSrc = fs.readFileSync(
    path.join(process.cwd(), "src", "components", "studio", "StudioSubmissionDetail.tsx"),
    "utf8",
  );
  assert.match(studioDetailSrc, /notifyLeaderboardUpdated\(\)/);
});

test("6. Skill-scoped Standard & Teacher SIMULACRUM attempts qualify for their matching skill-scope leaderboard without mixing scopes", () => {
  // Active weekly cycle 2026-W52 (Mon 2026-12-21T00:00:00Z -> Mon 2026-12-28T00:00:00Z)
  const now = Date.parse("2026-12-27T04:00:00.000Z");

  const ketRwRows: RankedLeaderboardRow[] = [
    makeRow({
      id: "ket-mina",
      exam_id: "gen-ket-full-modular-reading-writing-96cf8c55",
      blueprint_id: "ket-full-modular",
      student_name: "Mina",
      ranked_student_key: "key-mina",
      score: 28,
      total_questions: 30,
      submitted_at: "2026-12-27T03:27:47.404Z",
      grading_status: "finalized",
      pending_manual_count: 0,
      provenance: { skillScope: "reading_writing", generationPolicy: "default" },
    }),
    makeRow({
      id: "ket-son",
      exam_id: "gen-ket-full-modular-reading-writing-1b2b87dc",
      blueprint_id: "ket-full-modular",
      student_name: "Son67",
      ranked_student_key: "key-son",
      score: 11,
      total_questions: 30,
      submitted_at: "2026-12-27T03:38:11.511Z",
      grading_status: "finalized",
      pending_manual_count: 0,
      provenance: { skillScope: "reading_writing", generationPolicy: "default" },
    }),
    makeRow({
      id: "ket-ruan",
      exam_id: "gen-ket-full-modular-reading-writing-468a1336",
      blueprint_id: "ket-full-modular",
      student_name: "RUAN",
      ranked_student_key: "key-ruan",
      score: 5,
      total_questions: 30,
      submitted_at: "2026-12-27T03:31:16.494Z",
      grading_status: "finalized",
      pending_manual_count: 0,
      provenance: { skillScope: "reading_writing", generationPolicy: "default" },
    }),
    makeRow({
      id: "ket-saphin-pending",
      exam_id: "gen-ket-full-modular-reading-writing-6160e9ab",
      blueprint_id: "ket-full-modular",
      student_name: "Saphin",
      ranked_student_key: "key-saphin",
      score: 29,
      total_questions: 30,
      submitted_at: "2026-12-27T03:31:04.969Z",
      grading_status: "pending_manual",
      pending_manual_count: 2,
      provenance: { skillScope: "reading_writing", generationPolicy: "default" },
    }),
    makeRow({
      id: "ket-teacher-weighted",
      exam_id: "gen-ket-full-modular-reading-writing-teacher1",
      blueprint_id: "ket-full-modular",
      student_name: "Teacher-Weighted RW",
      ranked_student_key: "key-tw-rw",
      score: 24,
      total_questions: 30,
      submitted_at: "2026-12-27T03:40:00.000Z",
      grading_status: "finalized",
      pending_manual_count: 0,
      provenance: {
        skillScope: "reading_writing",
        generationPolicy: "teacher_controlled",
        dropProfile: {
          scopeKey: "certificate:ket",
          version: 1,
          sourceWeights: { "ket:ket1-01": 3 },
        },
      },
    }),
    makeRow({
      id: "ket-full-exam",
      exam_id: "gen-ket-full-modular-full1",
      blueprint_id: "ket-full-modular",
      student_name: "Full Exam Student",
      ranked_student_key: "key-full",
      score: 50,
      total_questions: 55,
      submitted_at: "2026-12-27T03:45:00.000Z",
      grading_status: "finalized",
      pending_manual_count: 0,
      provenance: { skillScope: "full", generationPolicy: "default" },
    }),
  ];

  // Compatibility checks strictly isolate skill scopes
  assert.equal(
    isLeaderboardCompatibleConfig(
      { skillScope: "reading_writing", generationPolicy: "default" },
      "reading_writing",
    ),
    true,
  );
  assert.equal(
    isLeaderboardCompatibleConfig(
      { skillScope: "reading_writing", generationPolicy: "default" },
      "full",
    ),
    false,
  );
  assert.equal(
    isLeaderboardCompatibleConfig(
      { skillScope: "full", generationPolicy: "default" },
      "reading_writing",
    ),
    false,
  );

  // Reading & Writing leaderboard: admits finalized Standard + Teacher RW rows,
  // excludes pending_manual (Saphin) and Full Exam rows.
  const rwBoard = buildLeaderboardEntries(ketRwRows, {
    range: "week",
    skillScope: "reading_writing",
    now,
  });
  assert.deepEqual(
    rwBoard.map((e) => [e.rank, e.studentName, e.percentage]),
    [
      [1, "Mina", 93.3],
      [2, "Teacher-Weighted RW", 80],
      [3, "Son67", 36.7],
      [4, "RUAN", 16.7],
    ],
  );

  // Full Exam leaderboard: only Full Exam rows appear; RW rows never leak in.
  const fullBoard = buildLeaderboardEntries(ketRwRows, {
    range: "week",
    skillScope: "full",
    now,
  });
  assert.deepEqual(
    fullBoard.map((e) => [e.rank, e.studentName]),
    [[1, "Full Exam Student"]],
  );

  // Listening leaderboard: empty when no Listening attempts exist.
  const listeningBoard = buildLeaderboardEntries(ketRwRows, {
    range: "week",
    skillScope: "listening",
    now,
  });
  assert.equal(listeningBoard.length, 0);
});

test("7. Empty-state copy reflects Standard & Teacher SIMULACRUM participation without legacy teacher-code-only restriction", () => {
  assert.doesNotMatch(enDictionary.leaderboard.emptyWeek, /last 7 days/i);
  assert.doesNotMatch(enDictionary.leaderboard.emptyHint, /teacher-code|with a teacher code/i);
  assert.match(enDictionary.leaderboard.emptyHint, /Standard/i);
  assert.doesNotMatch(enDictionary.leaderboard.subhead("KET"), /· Teacher ·/i);

  assert.doesNotMatch(viDictionary.leaderboard.emptyHint, /có mã giáo viên/i);
  assert.match(viDictionary.leaderboard.emptyHint, /Tiêu chuẩn/i);
  assert.doesNotMatch(viDictionary.leaderboard.subhead("KET"), /· Giáo viên ·/i);
});
