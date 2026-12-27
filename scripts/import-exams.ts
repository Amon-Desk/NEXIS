import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  isLevelId,
  isSchoolGrade,
  isSchoolSemester,
  resolveExamCategory,
} from "@/lib/category";
import { validateExamQuestions } from "@/lib/examValidate";
import { isSubjectiveQuestion } from "@/lib/grading";
import { tagExam } from "@/lib/modular/tagger";
import { validateControlledTags } from "@/lib/modular/taxonomy";
import { isExamDataShape } from "@/lib/modular/types";
import { buildExamHealthReport } from "@/lib/pipeline/healthReport";
import { syncModularCatalogToSupabase } from "@/lib/server/modularRuntime";
import type { ExamData } from "@/types/exam";

const SAFE_EXAM_ID = /^[a-z0-9][a-z0-9_-]*$/i;
const ROOT_DIR = process.cwd();
const EXAMS_DIR = path.join(ROOT_DIR, "data", "exams");

function collectInputFiles(targetPath: string): string[] {
  const abs = path.resolve(ROOT_DIR, targetPath);
  if (!fs.existsSync(abs)) {
    throw new Error(`Input path does not exist: ${targetPath}`);
  }
  const stat = fs.statSync(abs);
  if (stat.isFile()) {
    return abs.endsWith(".json") && !abs.endsWith(".meta.json") ? [abs] : [];
  }
  const results: string[] = [];
  for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
    const child = path.join(abs, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectInputFiles(child));
    } else if (
      entry.isFile() &&
      entry.name.endsWith(".json") &&
      !entry.name.endsWith(".meta.json")
    ) {
      results.push(child);
    }
  }
  return results.sort();
}

function validateQuestionAnswerIntegrity(exam: ExamData): string[] {
  const errors: string[] = [];
  const seenQuestionIds = new Set<string>();

  for (const part of exam.parts) {
    if (!part.id || !part.title) {
      errors.push(`Part missing id or title in exam "${exam.id}".`);
    }
    if (!Array.isArray(part.questions) || part.questions.length === 0) {
      errors.push(`Part "${part.id}" has no questions.`);
      continue;
    }

    for (const q of part.questions) {
      if (!q.id) {
        errors.push(`Part "${part.id}" contains a question without an id.`);
      } else if (seenQuestionIds.has(q.id)) {
        errors.push(`Duplicate question id "${q.id}" in exam "${exam.id}".`);
      } else {
        seenQuestionIds.add(q.id);
      }

      if (q.type === "mcq") {
        const optionIds = new Set(q.options.map((o) => o.id));
        if (!optionIds.has(q.answer)) {
          errors.push(
            `Question "${q.id}": mcq answer "${q.answer}" does not match any option id.`,
          );
        }
      } else if (q.type === "true_false") {
        if (q.answer !== "true" && q.answer !== "false") {
          errors.push(
            `Question "${q.id}": true_false answer must be "true" or "false".`,
          );
        }
      } else if (q.type === "fill_blank") {
        if (
          !isSubjectiveQuestion(q, part) &&
          (!Array.isArray(q.acceptedAnswers) ||
            q.acceptedAnswers.filter((a) => typeof a === "string" && a.trim()).length === 0)
        ) {
          errors.push(
            `Question "${q.id}": fill_blank requires at least one non-empty acceptedAnswer.`,
          );
        }
      } else if (q.type === "matching") {
        const rightIds = new Set(q.rightItems.map((r) => r.id));
        for (const left of q.leftItems) {
          const mapped = q.answers[left.id];
          if (!mapped || !rightIds.has(mapped)) {
            errors.push(
              `Question "${q.id}": matching left item "${left.id}" has invalid answer mapping.`,
            );
          }
        }
      }
    }
  }

  return errors;
}

function inspectCompanionMeta(examFilePath: string): {
  found: boolean;
  invalidTags: string[];
  flaggedForReview: number;
} {
  const metaPath = examFilePath.replace(/\.json$/i, ".meta.json");
  if (!fs.existsSync(metaPath)) {
    return { found: false, invalidTags: [], flaggedForReview: 0 };
  }

  const raw = JSON.parse(fs.readFileSync(metaPath, "utf8")) as {
    parts?: Record<string, { suggestedTags?: string[] }>;
    questions?: Record<string, { suggestedTags?: string[] }>;
  };

  const invalidTags: string[] = [];
  let flaggedForReview = 0;

  for (const partMeta of Object.values(raw.parts ?? {})) {
    const check = validateControlledTags(partMeta.suggestedTags ?? []);
    if (check.invalid.length > 0) {
      invalidTags.push(...check.invalid);
      flaggedForReview += 1;
    }
  }
  for (const qMeta of Object.values(raw.questions ?? {})) {
    const check = validateControlledTags(qMeta.suggestedTags ?? []);
    if (check.invalid.length > 0) {
      invalidTags.push(...check.invalid);
      flaggedForReview += 1;
    }
  }

  return { found: true, invalidTags, flaggedForReview };
}

async function main() {
  const args = process.argv.slice(2);
  const overwrite = args.includes("--overwrite");
  const dryRun = args.includes("--dry-run");
  const syncDb = args.includes("--sync-db");
  const target = args.find((a) => !a.startsWith("--"));

  if (!target) {
    console.error(
      "Usage: npm run import:exams -- <file-or-dir> [--dry-run] [--overwrite] [--sync-db]",
    );
    process.exitCode = 1;
    return;
  }

  const inputFiles = collectInputFiles(target);
  if (inputFiles.length === 0) {
    console.error(`No exam JSON files found at "${target}".`);
    process.exitCode = 1;
    return;
  }

  console.log(
    `=== NEXIS Batch Exam Import (${inputFiles.length} file(s), dryRun=${dryRun}, overwrite=${overwrite}) ===`,
  );

  const seenBatchKeys = new Set<string>();
  let importedCount = 0;
  let errorCount = 0;

  for (const filePath of inputFiles) {
    const rel = path.relative(ROOT_DIR, filePath);
    let parsed: unknown;
    try {
      parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    } catch (err) {
      console.error(`[FAIL] ${rel}: invalid JSON (${(err as Error).message})`);
      errorCount += 1;
      continue;
    }

    // 1. Validate structure
    if (!isExamDataShape(parsed)) {
      console.error(`[FAIL] ${rel}: does not match ExamData structure.`);
      errorCount += 1;
      continue;
    }
    if (!isLevelId(parsed.level) || !SAFE_EXAM_ID.test(parsed.id)) {
      console.error(
        `[FAIL] ${rel}: invalid level "${String(parsed.level)}" or exam id "${parsed.id}".`,
      );
      errorCount += 1;
      continue;
    }

    const category = resolveExamCategory(parsed);
    if (
      category === "school" &&
      (!isSchoolGrade(parsed.grade) || !isSchoolSemester(parsed.semester))
    ) {
      console.error(
        `[FAIL] ${rel}: school exams require valid grade (1-12) and semester (1|2).`,
      );
      errorCount += 1;
      continue;
    }

    // 2. Detect duplicate IDs (batch & existing catalog)
    const key = `${parsed.level}:${parsed.id}`;
    if (seenBatchKeys.has(key)) {
      console.error(`[FAIL] ${rel}: duplicate exam "${key}" within batch.`);
      errorCount += 1;
      continue;
    }
    seenBatchKeys.add(key);

    const destDir = path.join(EXAMS_DIR, parsed.level);
    const destPath = path.join(destDir, `${parsed.id}.json`);
    if (fs.existsSync(destPath) && !overwrite) {
      console.error(
        `[SKIP] ${rel}: "${key}" already exists at data/exams/${parsed.level}/${parsed.id}.json (pass --overwrite to replace).`,
      );
      errorCount += 1;
      continue;
    }

    // 3. Validate question & answer integrity + coordinate validator
    const qaErrors = [
      ...validateQuestionAnswerIntegrity(parsed),
      ...validateExamQuestions(parsed),
    ];
    if (qaErrors.length > 0) {
      console.error(`[FAIL] ${rel}: ${qaErrors.join(" | ")}`);
      errorCount += 1;
      continue;
    }

    // 4. Validate contextual & media dependencies via existing health pipeline
    const draftExam: ExamData = {
      ...parsed,
      category,
      status: "draft",
    };
    const health = buildExamHealthReport(draftExam);
    if (health.blockerCount > 0) {
      const firstBlocker =
        health.checks
          .flatMap((c) => c.findings)
          .find((f) => f.severity === "BLOCKER")?.message ?? "unknown";
      console.error(
        `[FAIL] ${rel}: ${health.blockerCount} health blocker(s) found (first: ${firstBlocker}).`,
      );
      errorCount += 1;
      continue;
    }

    // 5. Index modules & questions + inspect companion metadata suggestions
    const tagged = tagExam(draftExam, "bundled");
    const companion = inspectCompanionMeta(filePath);
    const needsReviewCount =
      tagged.modules.filter((m) => m.auditStatus === "needs_review").length +
      companion.flaggedForReview;

    if (!dryRun) {
      fs.mkdirSync(destDir, { recursive: true });
      fs.writeFileSync(destPath, `${JSON.stringify(draftExam, null, 2)}\n`, "utf8");
    }

    importedCount += 1;
    console.log(
      `[OK] ${rel} -> data/exams/${draftExam.level}/${draftExam.id}.json (draft, ${tagged.modules.length} modules, ${tagged.questions.length} questions, warnings=${health.warningCount}, needsReview=${needsReviewCount}${companion.found ? `, metaSuggestions=ingested(invalidTags=${companion.invalidTags.length})` : ""})`,
    );
  }

  // 6. Rebuild catalog when files were written
  if (!dryRun && importedCount > 0) {
    console.log("\nUpdating exam catalog via scripts/build-catalog.mjs...");
    execFileSync(process.execPath, [path.join(ROOT_DIR, "scripts", "build-catalog.mjs")], {
      stdio: "inherit",
    });
  }

  // 7. Optional Supabase sync
  if (!dryRun && syncDb && importedCount > 0) {
    console.log("\nSynchronizing registry to Supabase...");
    const syncRes = await syncModularCatalogToSupabase();
    console.log(
      `Supabase sync: taxonomy=${syncRes.taxonomy.status}, blueprints=${syncRes.blueprints.status}, registry=${syncRes.registry.status}`,
    );
  }

  console.log(`\nSummary: imported=${importedCount}, errors=${errorCount}`);
  if (errorCount > 0) {
    process.exitCode = 1;
  }
}

void main();
