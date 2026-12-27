/**
 * Unified Exam Preflight Validator
 *
 * Validates every exam JSON under `data/exams/` using the exact same
 * canonical validator (`validateCanonicalExam`) and coordinate validator
 * (`validateExamQuestions`) shared by Studio, Workshop imports, and tests.
 *
 * Usage:
 *   npm run validate:exams
 */

import fs from "node:fs";
import path from "node:path";
import { validateExamQuestions } from "@/lib/examValidate";
import { questionPointCount } from "@/lib/imageScoring";
import { validateCanonicalExam } from "@/lib/pipeline/validator";
import type { ExamData } from "@/types/exam";

const EXAMS_ROOT = path.join(process.cwd(), "data", "exams");
const PUBLIC_ROOT = path.join(process.cwd(), "public");

function collectPublicAssets(): Set<string> {
  const assets = new Set<string>();
  function walk(dir: string) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else assets.add(path.relative(PUBLIC_ROOT, full).replace(/\\/g, "/"));
    }
  }
  walk(PUBLIC_ROOT);
  return assets;
}

function walkJson(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkJson(full));
    else if (entry.name.endsWith(".json")) results.push(full);
  }
  return results.sort();
}

const knownAssets = collectPublicAssets();
const files = walkJson(EXAMS_ROOT);
let totalErrors = 0;
let totalWarnings = 0;

for (const file of files) {
  const rel = path.relative(EXAMS_ROOT, file).replace(/\\/g, "/");
  let exam: ExamData;
  try {
    exam = JSON.parse(fs.readFileSync(file, "utf8")) as ExamData;
  } catch (err) {
    totalErrors += 1;
    console.log(`[FAIL] ${rel} — Invalid JSON: ${(err as Error).message}`);
    continue;
  }

  const report = validateCanonicalExam(exam, { knownAssets });
  const coordErrors = validateExamQuestions(exam);
  const errors = [
    ...report.blockers.map((b) => `[${b.code}] ${b.path}: ${b.message}`),
    ...coordErrors.map((msg) => `[COORD] ${msg}`),
  ];
  const warnings = report.warnings;

  totalErrors += errors.length;
  totalWarnings += warnings.length;

  const itemCount = (exam.parts ?? []).reduce(
    (sum, part) =>
      sum +
      (part.questions ?? []).reduce((qSum, q) => qSum + questionPointCount(q), 0),
    0,
  );
  const tag = errors.length === 0 ? "PASS" : "FAIL";
  console.log(
    `[${tag}] ${rel} (${exam.parts.length} parts, ${itemCount} items) — ${errors.length} error(s), ${warnings.length} warning(s)`,
  );
  for (const e of errors) console.log(`   ERROR: ${e}`);
  if (warnings.length > 0) {
    console.log(
      `   WARN:  ${warnings.length} warning(s) (first: [${warnings[0].code}] ${warnings[0].path})`,
    );
  }
}

console.log(
  `\nSummary: ${files.length} exams checked, ${totalErrors} error(s), ${totalWarnings} warning(s).`,
);
if (totalErrors > 0) process.exitCode = 1;
