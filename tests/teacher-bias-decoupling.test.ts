import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { findBuiltinBlueprint } from "@/lib/modular/blueprints";
import { compileExamFromBlueprint } from "@/lib/modular/compiler";
import {
  ASSESSMENT_ORIGIN_LABELS,
  resolveAssessmentOrigin,
  type TeacherDropProfileConfig,
} from "@/lib/modular/types";
import { isLeaderboardCompatibleConfig } from "@/lib/server/leaderboard";
import { loadQuestionBankRegistry } from "@/lib/server/modularRuntime";
import {
  createRankedSessionToken,
  verifyRankedSessionToken,
} from "@/lib/server/tokens";

test("1. Three generation contexts: Anonymous, Teacher-Reported (default pool), Teacher-Directed (allowlist)", async () => {
  const registry = await loadQuestionBankRegistry();
  const moversBp = findBuiltinBlueprint("movers-full-modular")!;

  // Context 1 & 2: Default policy (no dropProfile) uses global pool & omits dropProfile
  const defaultRun = compileExamFromBlueprint(moversBp, registry, {
    seed: "ctx-default",
    skillScope: "full",
    requireVerifiedOnly: false,
  });
  assert.equal(defaultRun.ok, true);
  if (defaultRun.ok) {
    assert.equal(defaultRun.instance.provenance.generationPolicy, "default");
    assert.equal(defaultRun.instance.provenance.dropProfile, undefined);
  }

  // Context 3a: Teacher-Directed with empty Controller (all OFF) MUST fail cleanly
  const emptyController: TeacherDropProfileConfig = {
    scopeKey: "certificate:movers",
    version: 0,
    sourceWeights: {},
  };
  const blockedDirected = compileExamFromBlueprint(moversBp, registry, {
    seed: "ctx-directed-empty",
    skillScope: "full",
    requireVerifiedOnly: false,
    dropProfile: emptyController,
  });
  assert.equal(blockedDirected.ok, false);

  // Context 3b: Teacher-Directed with enabled source uses allowlist & records provenance
  const activeController: TeacherDropProfileConfig = {
    scopeKey: "certificate:movers",
    version: 4,
    sourceWeights: { "movers:mv1-03": 3 },
  };
  const directedRun = compileExamFromBlueprint(moversBp, registry, {
    seed: "ctx-directed-active",
    skillScope: "listening",
    requireVerifiedOnly: false,
    dropProfile: activeController,
  });
  assert.equal(directedRun.ok, true);
  if (directedRun.ok) {
    assert.equal(
      directedRun.instance.provenance.generationPolicy,
      "teacher_controlled",
    );
    assert.equal(directedRun.instance.provenance.skillScope, "listening");
    assert.equal(directedRun.instance.provenance.dropProfile?.version, 4);
    assert.deepEqual(directedRun.instance.provenance.sourceExamIds, ["mv1-03"]);
  }
});

test("2. Assessment origins distinguish Tự luyện, Tiêu chuẩn, and Giáo viên with backward compatibility", () => {
  assert.equal(ASSESSMENT_ORIGIN_LABELS.simulacrum_anonymous, "SIMULACRUM · Tự luyện");
  assert.equal(ASSESSMENT_ORIGIN_LABELS.simulacrum_reported, "SIMULACRUM · Tiêu chuẩn");
  assert.equal(ASSESSMENT_ORIGIN_LABELS.simulacrum_teacher, "SIMULACRUM · Giáo viên");

  assert.equal(
    resolveAssessmentOrigin({
      composition_mode: "generated",
      session_mode: "practice",
      provenance: { generationPolicy: "default" },
    }),
    "simulacrum_anonymous",
  );
  assert.equal(
    resolveAssessmentOrigin({
      composition_mode: "generated",
      session_mode: "test",
      is_ranked: true,
      provenance: { generationPolicy: "default" },
    }),
    "simulacrum_reported",
  );
  assert.equal(
    resolveAssessmentOrigin({
      composition_mode: "generated",
      session_mode: "test",
      is_ranked: true,
      provenance: { generationPolicy: "teacher_controlled" },
    }),
    "simulacrum_teacher",
  );
  // Historical row without generationPolicy but with dropProfile -> teacher-controlled
  assert.equal(
    resolveAssessmentOrigin({
      composition_mode: "generated",
      session_mode: "test",
      is_ranked: true,
      provenance: { dropProfile: { scopeKey: "certificate:movers", version: 1, sourceWeights: {} } },
    }),
    "simulacrum_teacher",
  );
});

test("3. Signed attempt tokens freeze generationPolicy alongside skillScope and teacherId", () => {
  process.env.STUDIO_SESSION_SECRET =
    process.env.STUDIO_SESSION_SECRET || "test-decouple-secret";

  const reportedToken = createRankedSessionToken({
    generatedId: "gen-movers-full-modular-11223344",
    blueprintId: "movers-full-modular",
    blueprintVersion: 1,
    skillScope: "full",
    generationPolicy: "default",
    teacherId: "11111111-2222-4333-8444-555555555555",
    studentName: "Student A",
    studentClass: "5A",
    sessionMode: "test",
    compositionMode: "generated",
    startedAt: new Date().toISOString(),
  });
  const verifiedReported = verifyRankedSessionToken(reportedToken);
  assert.equal(verifiedReported?.generationPolicy, "default");

  const directedToken = createRankedSessionToken({
    generatedId: "gen-movers-full-modular-55667788",
    blueprintId: "movers-full-modular",
    blueprintVersion: 1,
    skillScope: "reading_writing",
    generationPolicy: "teacher_controlled",
    teacherId: "11111111-2222-4333-8444-555555555555",
    studentName: "Student B",
    studentClass: "5B",
    sessionMode: "test",
    compositionMode: "generated",
    startedAt: new Date().toISOString(),
  });
  const verifiedDirected = verifyRankedSessionToken(directedToken);
  assert.equal(verifiedDirected?.generationPolicy, "teacher_controlled");
  assert.equal(verifiedDirected?.skillScope, "reading_writing");
});

test("4. Leaderboard admits both default-policy and teacher-defined-weight Full Test runs while preserving skill-scope isolation", () => {
  const fullScope = new Set(["movers:mv1-01", "movers:mv1-02", "movers:mv1-03"]);

  // Default-weight Teacher-Reported Full Test -> ELIGIBLE
  assert.equal(
    isLeaderboardCompatibleConfig(
      { skillScope: "full", generationPolicy: "default" },
      fullScope,
    ),
    true,
  );

  // Teacher-Controlled Full Test (subset allowlist / priority weights) -> ELIGIBLE
  assert.equal(
    isLeaderboardCompatibleConfig(
      {
        skillScope: "full",
        generationPolicy: "teacher_controlled",
        dropProfile: {
          scopeKey: "certificate:movers",
          version: 1,
          sourceWeights: { "movers:mv1-01": 3 },
        },
      },
      fullScope,
    ),
    true,
  );

  // Teacher-Controlled with uniform weight 1 across all eligible sources -> ELIGIBLE
  assert.equal(
    isLeaderboardCompatibleConfig(
      {
        skillScope: "full",
        generationPolicy: "teacher_controlled",
        dropProfile: {
          scopeKey: "certificate:movers",
          version: 1,
          sourceWeights: {
            "movers:mv1-01": 1,
            "movers:mv1-02": 1,
            "movers:mv1-03": 1,
          },
        },
      },
      fullScope,
    ),
    true,
  );

  // Skill-specific run (e.g. Listening-only) -> STILL ISOLATED regardless of weighting mode
  assert.equal(
    isLeaderboardCompatibleConfig(
      {
        skillScope: "listening",
        generationPolicy: "teacher_controlled",
        dropProfile: {
          scopeKey: "certificate:movers",
          version: 1,
          sourceWeights: { "movers:mv1-01": 1 },
        },
      },
      fullScope,
    ),
    false,
  );
});

test("5. API routes reject Teacher Bias without teacher identity and never silently override it", () => {
  const startSrc = fs.readFileSync(
    path.join(process.cwd(), "src", "app", "api", "ranked", "start", "route.ts"),
    "utf8",
  );
  assert.match(startSrc, /isAnonymous && applyTeacherBias/);
  assert.match(startSrc, /canRetryWithDefaultPool:\s*true/);
  assert.match(startSrc, /Áp dụng cấu hình đề của giáo viên/);

  const availSrc = fs.readFileSync(
    path.join(process.cwd(), "src", "app", "api", "ranked", "availability", "route.ts"),
    "utf8",
  );
  assert.match(availSrc, /applyTeacherBias/);
  assert.match(availSrc, /if \(!applyTeacherBias\)/);
});
