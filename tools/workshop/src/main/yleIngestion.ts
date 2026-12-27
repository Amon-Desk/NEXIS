import fs from "node:fs";
import path from "node:path";
import { parsePlainTextAnswerKey } from "@/lib/pipeline/answerKeyImporter";
import { compileExam } from "@/lib/pipeline/compiler";
import {
  getDefaultTemplateForLevel,
  resolveTemplateQuestionSpec,
} from "@/lib/pipeline/templates";
import type {
  AnswerKeyImportResult,
  AssetRegistryManifest,
  GoldenExamTemplate,
  ValidationFinding,
} from "@/lib/pipeline/types";
import { validateCanonicalExam } from "@/lib/pipeline/validator";
import type { ExamData, LevelId } from "@/types/exam";
import type { ProjectManifest } from "../shared/types.ts";
import { assertWithinDirectory, sanitizeFileName } from "./security.ts";

const YLE_LEVELS = new Set(["starters", "movers", "flyers"]);
const YLE_PREFIX: Record<string, string> = {
  starters: "st",
  movers: "mv",
  flyers: "fl",
};
const SAFE_EXAM_ID = /^[a-z0-9][a-z0-9_-]*$/i;

export function isYleLevel(level: string): level is "starters" | "movers" | "flyers" {
  return YLE_LEVELS.has(level);
}

export interface ParsedYleKeyFile {
  fileName: string;
  relativePath: string;
  examId: string;
  parsed: AnswerKeyImportResult;
  blockers: ValidationFinding[];
  warnings: ValidationFinding[];
}

export interface YleAnswerKeyReport {
  generatedAt: string;
  level: string;
  templateId: string;
  totalKeyFiles: number;
  blockerCount: number;
  warningCount: number;
  files: Array<{
    fileName: string;
    relativePath: string;
    examId: string;
    parsedParts: string[];
    blockerCount: number;
    warningCount: number;
    blockers: ValidationFinding[];
    warnings: ValidationFinding[];
  }>;
}

function deriveExamId(
  project: ProjectManifest,
  keyFileName: string,
  index: number,
): string {
  const explicit = project.sourceExamIds[index]?.trim();
  if (explicit && SAFE_EXAM_ID.test(explicit)) {
    return explicit;
  }
  const stem = path
    .basename(keyFileName, path.extname(keyFileName))
    .toLowerCase()
    .replace(/(?:[-_.]?(?:answers?|keys?))+$/i, "")
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (stem && SAFE_EXAM_ID.test(stem)) {
    return stem;
  }
  const prefix = YLE_PREFIX[project.level] ?? "yle";
  return `${prefix}-${String(index + 1).padStart(2, "0")}`;
}

function findPlainTextKeyFiles(projectDir: string): string[] {
  const keysDir = path.join(projectDir, "sources", "keys");
  if (!fs.existsSync(keysDir)) return [];
  return fs
    .readdirSync(keysDir, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() && /\.(txt|md)$/i.test(entry.name),
    )
    .map((entry) => path.join(keysDir, entry.name))
    .sort();
}

function loadMatchingAssetManifest(
  projectDir: string,
  repoPath: string,
  level: string,
  examId: string,
): AssetRegistryManifest | undefined {
  const candidates = [
    path.join(projectDir, "sources", "manifests", `${examId}.manifest.json`),
    path.join(projectDir, "media", `${examId}.manifest.json`),
    repoPath
      ? path.join(repoPath, "work", level, "manifests", `${examId}.manifest.json`)
      : "",
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (!fs.existsSync(candidate)) continue;
    try {
      const parsed = JSON.parse(
        fs.readFileSync(candidate, "utf8"),
      ) as AssetRegistryManifest;
      if (parsed && Array.isArray(parsed.assets)) {
        return parsed;
      }
    } catch {
      // Ignore unreadable manifest
    }
  }
  return undefined;
}

/**
 * Parses staged plain-text (.txt / .md) YLE answer key files using NEXIS Web's
 * canonical `parsePlainTextAnswerKey` and persists `reports/yle-answer-key-report.json`.
 */
export function parseYleAnswerKeys(
  project: ProjectManifest,
  projectDir: string,
): {
  template: GoldenExamTemplate;
  entries: ParsedYleKeyFile[];
  reportRelativePath: string;
  blockerCount: number;
  warningCount: number;
} | null {
  if (!isYleLevel(project.level)) return null;
  const template = getDefaultTemplateForLevel(project.level as LevelId);
  if (!template) return null;

  const keyFiles = findPlainTextKeyFiles(projectDir);
  if (keyFiles.length === 0) return null;

  const entries: ParsedYleKeyFile[] = keyFiles.map((absPath, idx) => {
    const fileName = path.basename(absPath);
    const relativePath = path.relative(projectDir, absPath).replace(/\\/g, "/");
    const rawText = fs.readFileSync(absPath, "utf8");
    const parsed = parsePlainTextAnswerKey(rawText, template.id);
    const blockers = parsed.findings.filter((f) => f.severity === "BLOCKER");
    const warnings = parsed.findings.filter((f) => f.severity === "WARNING");
    return {
      fileName,
      relativePath,
      examId: deriveExamId(project, fileName, idx),
      parsed,
      blockers,
      warnings,
    };
  });

  const blockerCount = entries.reduce((sum, e) => sum + e.blockers.length, 0);
  const warningCount = entries.reduce((sum, e) => sum + e.warnings.length, 0);

  const report: YleAnswerKeyReport = {
    generatedAt: new Date().toISOString(),
    level: project.level,
    templateId: template.id,
    totalKeyFiles: entries.length,
    blockerCount,
    warningCount,
    files: entries.map((e) => ({
      fileName: e.fileName,
      relativePath: e.relativePath,
      examId: e.examId,
      parsedParts: Object.keys(e.parsed.parts),
      blockerCount: e.blockers.length,
      warningCount: e.warnings.length,
      blockers: e.blockers,
      warnings: e.warnings,
    })),
  };

  const reportRelativePath = "reports/yle-answer-key-report.json";
  const reportAbs = assertWithinDirectory(
    projectDir,
    path.join(projectDir, reportRelativePath),
  );
  fs.mkdirSync(path.dirname(reportAbs), { recursive: true });
  fs.writeFileSync(reportAbs, `${JSON.stringify(report, null, 2)}\n`, "utf8");

  return {
    template,
    entries,
    reportRelativePath,
    blockerCount,
    warningCount,
  };
}

/**
 * Compiles canonical YLE draft ExamData JSON file(s) from staged plain-text
 * answer keys and any matching Asset Registry manifests using NEXIS Web's
 * canonical `compileExam` (preserving mixed-type parts and existing authored
 * content when re-compiling).
 */
export function compileYleDraftsFromAnswerKeys(
  project: ProjectManifest,
  projectDir: string,
  repoPath: string,
): {
  templateId: string;
  compiledFiles: string[];
  reportRelativePath: string;
  keyBlockerCount: number;
  keyWarningCount: number;
  skippedDueToKeyBlockers: string[];
} | null {
  const keyResult = parseYleAnswerKeys(project, projectDir);
  if (!keyResult) return null;

  const authoredDir = assertWithinDirectory(
    projectDir,
    path.join(projectDir, "authored"),
  );
  fs.mkdirSync(authoredDir, { recursive: true });

  const compiledFiles: string[] = [];
  const skippedDueToKeyBlockers: string[] = [];

  for (const entry of keyResult.entries) {
    if (entry.blockers.length > 0) {
      skippedDueToKeyBlockers.push(entry.fileName);
      continue;
    }

    const safeFileName = sanitizeFileName(`${entry.examId}.json`);
    const destPath = assertWithinDirectory(
      authoredDir,
      path.join(authoredDir, safeFileName),
    );

    let existingExam: ExamData | undefined;
    if (fs.existsSync(destPath)) {
      try {
        existingExam = JSON.parse(
          fs.readFileSync(destPath, "utf8"),
        ) as ExamData;
      } catch {
        existingExam = undefined;
      }
    }

    const assets = loadMatchingAssetManifest(
      projectDir,
      repoPath,
      project.level,
      entry.examId,
    );

    const compiled = compileExam({
      id: entry.examId,
      level: project.level as LevelId,
      title:
        existingExam?.title ||
        `${keyResult.template.displayName} — ${entry.examId.toUpperCase()}`,
      templateId: keyResult.template.id,
      assets,
      answerKey: entry.parsed.parts,
      existingExam,
      status: "draft",
    });

    const draftExam: ExamData = {
      ...compiled.exam,
      category: "certificate",
      status: "draft",
    };

    fs.writeFileSync(destPath, `${JSON.stringify(draftExam, null, 2)}\n`, "utf8");
    compiledFiles.push(`authored/${safeFileName}`);
  }

  return {
    templateId: keyResult.template.id,
    compiledFiles,
    reportRelativePath: keyResult.reportRelativePath,
    keyBlockerCount: keyResult.blockerCount,
    keyWarningCount: keyResult.warningCount,
    skippedDueToKeyBlockers,
  };
}

/**
 * Validates compiled YLE exam JSON files in `data/exams/<level>/<examId>.json`
 * against NEXIS Web's canonical Golden Template validator.
 */
export function validateRepoYleExams(
  level: string,
  examIds: string[],
  repoPath: string,
): { checked: number; blockers: Array<{ examId: string; finding: ValidationFinding }> } {
  if (!isYleLevel(level) || !repoPath) {
    return { checked: 0, blockers: [] };
  }
  const template = getDefaultTemplateForLevel(level as LevelId);
  if (!template) {
    return { checked: 0, blockers: [] };
  }

  const blockers: Array<{ examId: string; finding: ValidationFinding }> = [];
  let checked = 0;

  for (const examId of examIds) {
    const examPath = path.join(repoPath, "data", "exams", level, `${examId}.json`);
    if (!fs.existsSync(examPath)) continue;
    checked += 1;
    try {
      const exam = JSON.parse(fs.readFileSync(examPath, "utf8")) as ExamData;
      const report = validateCanonicalExam(exam, { templateId: template.id });
      for (const finding of report.blockers) {
        blockers.push({ examId, finding });
      }
    } catch (err) {
      blockers.push({
        examId,
        finding: {
          code: "INVALID_JSON",
          severity: "BLOCKER",
          path: examPath,
          message: (err as Error).message,
        },
      });
    }
  }

  return { checked, blockers };
}

/**
 * Formats a concise human-readable summary of a Golden Template's part and
 * per-question type contract (including mixed-type parts via `questionSpecs`)
 * for inclusion in Portable AI Packs.
 */
export function formatCanonicalTemplateSummary(
  template: GoldenExamTemplate,
): string[] {
  const lines: string[] = [
    `## Canonical Template Contract — ${template.displayName} (\`${template.id}\`)`,
    `- Total Parts: ${template.totalParts} | Total Scorable Items: ${template.totalScorableItems} | Default Duration: ${template.defaultDurationMin} min`,
    "- Follow EVERY part ID, question count, and per-question `type` below verbatim. Do NOT convert `mcq` questions into `fill_blank`.",
    "",
  ];

  for (const part of template.parts) {
    const mixedSpecs: string[] = [];
    if (part.questionSpecs && Object.keys(part.questionSpecs).length > 0) {
      for (let ordinal = 1; ordinal <= part.questionCount; ordinal++) {
        const spec = resolveTemplateQuestionSpec(part, ordinal);
        const optNote =
          spec.questionType === "mcq" && spec.mcqOptionCount
            ? ` (${spec.mcqOptionCount} options)`
            : "";
        mixedSpecs.push(`Q${ordinal}=${spec.questionType}${optNote}`);
      }
    }

    const typeSummary =
      mixedSpecs.length > 0
        ? `MIXED [${mixedSpecs.join(", ")}]`
        : part.questionType === "mcq" && part.mcqOptionCount
          ? `mcq (${part.mcqOptionCount} options)`
          : part.questionType === "true_false" && part.trueFalseLabels
            ? `true_false (${part.trueFalseLabels.join("/")})`
            : part.questionType;

    const styleNote = part.optionStyle ? `, optionStyle=\`${part.optionStyle}\`` : "";
    lines.push(
      `- \`${part.id}\` (${part.title}): ${part.questionCount} question(s), ${part.scorableItems} item(s), type=${typeSummary}, layout=\`${part.layout}\`${styleNote}`,
    );
  }

  return lines;
}
