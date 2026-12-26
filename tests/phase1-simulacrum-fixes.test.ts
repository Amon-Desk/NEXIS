import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { isQuestionCorrect } from "@/lib/grading";
import {
  loadActiveBlueprints,
  loadAllAuthoritativeExams,
  loadQuestionBankRegistry,
} from "@/lib/server/modularRuntime";
import type { FillBlankQuestion } from "@/types/exam";

test("fill_blank grading collapses internal whitespace consistently with imageScoring", () => {
  const question: FillBlankQuestion = {
    id: "q1",
    number: 1,
    type: "fill_blank",
    prompt: "Complete the sentence.",
    acceptedAnswers: ["in the morning"],
  };

  assert.equal(isQuestionCorrect(question, "  in   the\tmorning  "), true);
  assert.equal(isQuestionCorrect(question, "IN   THE   MORNING"), true);
  assert.equal(isQuestionCorrect(question, "in afternoon"), false);
});

test("Unauthenticated modular generate route is removed and public exams API blocks gen-* snapshots", () => {
  const generateRoutePath = path.join(
    process.cwd(),
    "src",
    "app",
    "api",
    "modular",
    "generate",
    "route.ts",
  );
  assert.equal(fs.existsSync(generateRoutePath), false);

  const publicExamRouteSource = fs.readFileSync(
    path.join(process.cwd(), "src", "app", "api", "exams", "[level]", "[id]", "route.ts"),
    "utf8",
  );
  assert.match(publicExamRouteSource, /if \(id\.startsWith\("gen-"\)\)/);

  const examsSource = fs.readFileSync(
    path.join(process.cwd(), "src", "lib", "exams.ts"),
    "utf8",
  );
  assert.match(examsSource, /if \(id\.startsWith\("gen-"\)\) return null;/);
});

test("Draft exams are excluded when publishedOnly is true while still visible to full registry", async () => {
  const all = await loadAllAuthoritativeExams();
  const published = await loadAllAuthoritativeExams({ publishedOnly: true });

  const draftCount = all.filter((entry) => entry.exam.status === "draft").length;
  assert.ok(draftCount > 0, "Expected at least one draft exam in bundled data");
  assert.equal(published.length, all.length - draftCount);
  assert.equal(
    published.some((entry) => entry.exam.status === "draft"),
    false,
  );

  const publishedRegistry = await loadQuestionBankRegistry({ publishedOnly: true });
  for (const entry of publishedRegistry.sourceExams.values()) {
    assert.notEqual(entry.exam.status, "draft");
  }
});

test("loadActiveBlueprints falls back cleanly to built-in blueprints when DB is unavailable", async () => {
  const blueprints = await loadActiveBlueprints();
  assert.ok(blueprints.length >= 4);
  assert.ok(
    blueprints.some((bp) => bp.blueprintId === "school-g7-hk1-standard"),
  );
});

test("useExamDraft source preserves anonymousSimulationToken on reload/resume", () => {
  const draftHookSource = fs.readFileSync(
    path.join(process.cwd(), "src", "components", "exam", "useExamDraft.ts"),
    "utf8",
  );
  assert.match(draftHookSource, /candidate\.anonymousSimulationToken/);
  assert.match(
    draftHookSource,
    /\.\.\.\(anonymousSimulationToken \? \{ anonymousSimulationToken \} : \{\}\)/,
  );
});
