import fs from "node:fs";
import path from "node:path";
import { validateExamQuestions } from "@/lib/examValidate";
import { validateCanonicalExam } from "@/lib/pipeline/validator";
import { validateYleExamFormat, type YleLevelId } from "@/lib/yle";
import type { ExamData } from "@/types/exam";

const EXAMS_ROOT = path.join(process.cwd(), "data", "exams");
const PUBLIC_ROOT = path.join(process.cwd(), "public");
const YLE_LEVELS: readonly YleLevelId[] = ["starters", "movers", "flyers"];

function collectLocalAssets(): Set<string> {
  const assets = new Set<string>();
  function walk(dir: string) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else {
        assets.add(path.relative(PUBLIC_ROOT, full).replace(/\\/g, "/"));
      }
    }
  }
  for (const level of YLE_LEVELS) {
    walk(path.join(PUBLIC_ROOT, level));
  }
  return assets;
}

function main() {
  const knownAssets = collectLocalAssets();
  let totalExams = 0;
  let totalQuestions = 0;
  let totalBlockers = 0;
  let totalWarnings = 0;

  console.log("=== NEXIS YLE Format Integrity Audit (Dry Run) ===\n");

  for (const level of YLE_LEVELS) {
    const dir = path.join(EXAMS_ROOT, level);
    if (!fs.existsSync(dir)) continue;

    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
      const filePath = path.join(dir, file);
      const exam = JSON.parse(fs.readFileSync(filePath, "utf8")) as ExamData;
      totalExams += 1;
      const qCount = exam.parts.reduce((sum, p) => sum + p.questions.length, 0);
      totalQuestions += qCount;

      const canonical = validateCanonicalExam(exam, {
        knownAssets,
        validationMode: "full_official",
      });
      const coordErrors = validateExamQuestions(exam);

      const blockers = [
        ...canonical.blockers,
        ...coordErrors.map((msg) => ({
          code: "COORD_ERROR",
          severity: "BLOCKER" as const,
          path: exam.id,
          message: msg,
        })),
      ];
      const warnings = canonical.warnings;

      totalBlockers += blockers.length;
      totalWarnings += warnings.length;

      console.log(
        `[${blockers.length === 0 ? "PASS" : "FAIL"}] ${level}/${file} (${exam.parts.length} parts, ${qCount} question entries) — ${blockers.length} blocker(s), ${warnings.length} warning(s)`,
      );
      for (const b of blockers) {
        console.log(`   BLOCKER [${b.code}] ${b.path}: ${b.message}`);
      }
      for (const w of warnings) {
        console.log(`   WARN    [${w.code}] ${w.path}: ${w.message}`);
      }
    }
  }

  console.log(
    `\nSummary: ${totalExams} YLE exam(s), ${totalQuestions} question entries audited — ${totalBlockers} blocker(s), ${totalWarnings} warning(s).`,
  );
  if (totalBlockers > 0) {
    process.exitCode = 1;
  }
}

main();
