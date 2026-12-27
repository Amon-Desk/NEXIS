import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { validateExamQuestions } from "@/lib/examValidate";
import { gradeExam } from "@/lib/grading";
import { findBuiltinBlueprint } from "@/lib/modular/blueprints";
import { compileExamFromBlueprint } from "@/lib/modular/compiler";
import { tagExam } from "@/lib/modular/tagger";
import {
  CONTROLLED_TAXONOMY,
  validateControlledTags,
} from "@/lib/modular/taxonomy";
import { buildExamHealthReport } from "@/lib/pipeline/healthReport";
import { loadQuestionBankRegistry } from "@/lib/server/modularRuntime";
import { buildSubmitPayload } from "@/lib/submit";
import type { ExamData, ExamDraft, UserAnswersMap } from "@/types/exam";

const KIT_DIR = path.join(process.cwd(), "docs", "nexis-authoring-kit");

test("Portable Authoring Kit contains all required files and taxonomy.json matches CONTROLLED_TAXONOMY 1:1", () => {
  const requiredFiles = [
    "AUTHORING_SPEC.md",
    "exam.schema.json",
    "metadata.schema.json",
    "taxonomy.json",
    "example-certificate.json",
    "GENERATION_PROMPT.md",
  ];

  for (const name of requiredFiles) {
    assert.ok(
      fs.existsSync(path.join(KIT_DIR, name)),
      `Missing authoring kit file: ${name}`,
    );
  }

  const exportedTax = JSON.parse(
    fs.readFileSync(path.join(KIT_DIR, "taxonomy.json"), "utf8"),
  ) as { nodeCount: number; nodes: Array<{ id: string }> };

  assert.equal(exportedTax.nodeCount, CONTROLLED_TAXONOMY.length);
  assert.deepEqual(
    exportedTax.nodes.map((n) => n.id),
    CONTROLLED_TAXONOMY.map((n) => n.id),
  );

  // Schemas must parse cleanly as JSON
  const examSchema = JSON.parse(
    fs.readFileSync(path.join(KIT_DIR, "exam.schema.json"), "utf8"),
  ) as { required?: string[] };
  assert.ok(Array.isArray(examSchema.required));

  const metaSchema = JSON.parse(
    fs.readFileSync(path.join(KIT_DIR, "metadata.schema.json"), "utf8"),
  ) as { required?: string[] };
  assert.ok(Array.isArray(metaSchema.required));
});

test("Authoring kit example-certificate.json passes validators, health checks, and controlled tagging", () => {
  const certExample = JSON.parse(
    fs.readFileSync(path.join(KIT_DIR, "example-certificate.json"), "utf8"),
  ) as ExamData;

  assert.deepEqual(validateExamQuestions(certExample), []);

  const certHealth = buildExamHealthReport(certExample);
  assert.equal(certHealth.blockerCount, 0);

  const certTagged = tagExam(certExample, "bundled");
  for (const q of certTagged.questions) {
    assert.deepEqual(validateControlledTags(q.taxonomyTags).invalid, []);
  }
});

test("End-to-end official modular flow: verified pool -> generation -> draft refresh/resume -> grading -> submission payload", async () => {
  const baseRegistry = await loadQuestionBankRegistry();
  const blueprint = findBuiltinBlueprint("movers-full-modular")!;

  // 1. Official requireVerifiedOnly rejects unverified pools
  const unverifiedRegistry = {
    ...baseRegistry,
    paperModules: baseRegistry.paperModules.map((p) => ({
      ...p,
      auditStatus: "classified" as const,
    })),
    modules: baseRegistry.modules.map((m) => ({
      ...m,
      auditStatus: "classified" as const,
    })),
    questions: baseRegistry.questions.map((q) => ({
      ...q,
      auditStatus: "classified" as const,
    })),
  };
  const blocked = compileExamFromBlueprint(blueprint, unverifiedRegistry, {
    seed: "e2e-seed-1",
    requireVerifiedOnly: true,
  });
  assert.equal(blocked.ok, false);

  // 2. Simulate an in-memory curator-verified pool (does not touch source files or DB)
  const verifiedRegistry = {
    ...baseRegistry,
    paperModules: baseRegistry.paperModules.map((p) => ({
      ...p,
      auditStatus: "verified" as const,
    })),
    modules: baseRegistry.modules.map((m) => ({
      ...m,
      auditStatus: "verified" as const,
    })),
    questions: baseRegistry.questions.map((q) => ({
      ...q,
      auditStatus: "verified" as const,
    })),
  };

  const compiled = compileExamFromBlueprint(blueprint, verifiedRegistry, {
    seed: "e2e-seed-1",
    requireVerifiedOnly: true,
  });
  assert.equal(compiled.ok, true);
  if (!compiled.ok) return;

  const generatedExam = compiled.instance.resolvedExam;
  assert.ok(generatedExam.id.startsWith("gen-movers-full-modular-"));

  // 3. Simulate answering MCQ questions + flagging + saving draft for refresh/resume
  const answers: UserAnswersMap = {};
  const mcqPart =
    generatedExam.parts.find((p) => p.questions.some((q) => q.type === "mcq")) ??
    generatedExam.parts[0];
  let answeredMcq = 0;
  for (const q of mcqPart.questions) {
    if (q.type === "mcq") {
      answers[q.id] = q.answer;
      answeredMcq += 1;
    }
  }
  assert.ok(answeredMcq > 0, "Expected at least one MCQ question in generated exam");

  const savedDraft: ExamDraft = {
    studentName: "Nguyen Van A",
    className: "7A1",
    teacherName: "Ms. Lan",
    mode: "official",
    target: {
      teacherId: "teacher-1",
      teacherName: "Ms. Lan",
      reportCode: "AB12C",
      token: "signed-token",
    },
    answers,
    remainingSec: 2400,
    currentPartIndex: 2,
    flaggedQuestionIds: [mcqPart.questions[0].id],
    compositionMode: "generated",
    generatedExam,
  };

  // Round-trip through JSON serialization (simulating localStorage refresh/resume)
  const resumed = JSON.parse(JSON.stringify(savedDraft)) as ExamDraft;
  assert.equal(resumed.compositionMode, "generated");
  assert.equal(resumed.generatedExam?.id, generatedExam.id);
  assert.deepEqual(resumed.flaggedQuestionIds, [mcqPart.questions[0].id]);

  // 4. Grade resumed generated exam and build official submission payload
  const resumedExam = resumed.generatedExam!;
  const grade = gradeExam(resumedExam, resumed.answers);
  assert.equal(grade.score, answeredMcq);
  assert.ok(grade.total >= 40);

  const payload = buildSubmitPayload({
    exam: resumedExam,
    answers: resumed.answers,
    studentName: resumed.studentName,
    className: resumed.className,
    teacherName: resumed.teacherName,
    durationSec: 1200,
  });

  assert.equal(payload.examId, generatedExam.id);
  assert.equal(payload.examTitle, generatedExam.title);
  assert.equal(payload.score, grade.score);
  assert.equal(payload.total, grade.total);
  assert.equal(payload.studentName, "Nguyen Van A");
});
