import fs from "node:fs";
import path from "node:path";
import { isSubjectiveQuestion } from "@/lib/grading";
import {
  getDefaultTemplateForLevel,
  getGoldenTemplate,
} from "@/lib/pipeline/templates";
import { validateCanonicalExam } from "@/lib/pipeline/validator";
import type { ExamData, ExamPart, LevelId, Question } from "@/types/exam";
import type {
  ExamPreviewItem,
  ProjectManifest,
  ValidationReport,
} from "../shared/types.ts";

const SAFE_EXAM_ID = /^[a-z0-9][a-z0-9_-]*$/i;
const VALID_LEVELS = new Set([
  "starters",
  "movers",
  "flyers",
  "ket",
  "pet",
  "ielts",
  "school",
]);
const VALID_Q_TYPES = new Set([
  "mcq",
  "fill_blank",
  "true_false",
  "matching",
  "image_pin_matching",
  "image_color_drop",
]);
const PLACEHOLDER_PROMPT = /^question\s+\d+$/i;

/**
 * Canonical validator codes already emitted by Workshop's own structural pass
 * above, skipped when merging canonical findings to avoid duplicate messages.
 */
const CANONICAL_CODES_ALREADY_COVERED = new Set([
  "EXAM_MISSING_ID",
  "EXAM_MISSING_TITLE",
  "EXAM_INVALID_DURATION",
  "EXAM_NO_PARTS",
  "EXAM_INVALID_GRADE",
  "EXAM_INVALID_SEMESTER",
  "PART_MISSING_ID",
  "PART_DUPLICATE_ID",
  "PART_MISSING_TITLE",
  "PART_EMPTY",
  "QUESTION_MISSING_ID",
  "QUESTION_DUPLICATE_ID",
  "QUESTION_INVALID_TYPE",
  "QUESTION_EMPTY_PROMPT",
  "QUESTION_PLACEHOLDER_PROMPT",
  "MCQ_TOO_FEW_OPTIONS",
  "MCQ_INVALID_ANSWER",
  "FILL_BLANK_EMPTY_ANSWER",
  "TRUE_FALSE_INVALID_ANSWER",
  "MATCHING_EMPTY_LEFT",
  "MATCHING_EMPTY_RIGHT",
  "MATCHING_INVALID_ANSWER",
  "PIN_MISSING_IMAGE",
  "COLOR_MISSING_IMAGE",
]);

const CANONICAL_ANSWER_INTEGRITY_CODES = new Set([
  "QUESTION_TYPE_MISMATCH",
  "MCQ_OPTION_MISSING_ID",
  "MCQ_DUPLICATE_OPTION_ID",
  "PIN_INVALID_CONFIG",
  "COLOR_INVALID_CONFIG",
]);

interface TaxonomyFile {
  nodes?: Array<{ id?: string }>;
}

function loadTaxonomyIds(repoPath: string): Set<string> {
  const ids = new Set<string>();
  if (!repoPath) return ids;
  const taxPath = path.join(
    repoPath,
    "docs",
    "nexis-authoring-kit",
    "taxonomy.json",
  );
  if (!fs.existsSync(taxPath)) return ids;
  try {
    const raw = JSON.parse(fs.readFileSync(taxPath, "utf8")) as
      | TaxonomyFile
      | Array<{ id?: string }>;
    const list = Array.isArray(raw) ? raw : raw.nodes ?? [];
    for (const item of list) {
      if (item && typeof item.id === "string") {
        ids.add(item.id);
      }
    }
  } catch {
    // Ignore parse error
  }
  return ids;
}

function loadVerifiedManifestKeys(
  projectDir: string,
  repoPath: string,
  level: string,
): Set<string> {
  const verified = new Set<string>();
  const dirs = [
    path.join(projectDir, "sources", "manifests"),
    path.join(projectDir, "media"),
    path.join(projectDir, "extracted"),
  ];
  if (repoPath && level) {
    dirs.push(path.join(repoPath, "work", level, "manifests"));
  }

  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith(".manifest.json")) continue;
      try {
        const parsed = JSON.parse(
          fs.readFileSync(path.join(dir, entry.name), "utf8"),
        ) as { assets?: Array<{ objectKey?: string; verified?: boolean }> };
        for (const asset of parsed.assets ?? []) {
          if (asset?.verified && asset.objectKey) {
            verified.add(asset.objectKey.replace(/^\/+/, ""));
          }
        }
      } catch {
        // Ignore invalid manifest
      }
    }
  }
  return verified;
}

function assetExistsLocally(
  relKey: string,
  repoPath: string,
  projectDir: string,
): boolean {
  if (!relKey || /^https?:\/\//i.test(relKey)) return true;
  const clean = relKey.replace(/^\/+/, "");
  const candidates = [
    repoPath ? path.join(repoPath, "public", clean) : "",
    path.join(projectDir, "media", clean),
    path.join(projectDir, "extracted", "r2", clean),
    path.join(projectDir, "sources", "audio", path.basename(clean)),
  ].filter(Boolean);
  return candidates.some((p) => fs.existsSync(p));
}

function scorableCountForQuestion(q: Record<string, unknown>): number {
  if (q.type === "image_pin_matching") {
    const labels = Array.isArray(q.labels) ? (q.labels as Array<{ id?: string; isExample?: boolean }>) : [];
    const exampleIds = new Set(
      labels.filter((l) => l?.isExample).map((l) => l.id),
    );
    const answers =
      q.answers && typeof q.answers === "object"
        ? (q.answers as Record<string, unknown>)
        : {};
    return Object.keys(answers).filter((id) => !exampleIds.has(id)).length;
  }
  if (q.type === "image_color_drop") {
    const zones = Array.isArray(q.zones)
      ? (q.zones as Array<{ isExample?: boolean; isDistractor?: boolean }>)
      : [];
    return zones.filter((z) => !z?.isExample && !z?.isDistractor).length;
  }
  return 1;
}

function walkAuthoredJsonFiles(authoredDir: string): string[] {
  if (!fs.existsSync(authoredDir)) return [];
  const results: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (
        entry.isFile() &&
        entry.name.endsWith(".json") &&
        !entry.name.endsWith(".meta.json")
      ) {
        results.push(full);
      }
    }
  };
  walk(authoredDir);
  return results.sort();
}

export function inspectAuthoredExams(
  project: ProjectManifest,
  projectDir: string,
  repoPath: string,
): ValidationReport {
  const authoredDir = path.join(projectDir, "authored");
  const files = walkAuthoredJsonFiles(authoredDir);
  const taxonomyIds = loadTaxonomyIds(repoPath);
  const verifiedManifestKeys = loadVerifiedManifestKeys(
    projectDir,
    repoPath,
    project.level,
  );

  const seenBatchKeys = new Set<string>();
  const items: ExamPreviewItem[] = [];

  for (const filePath of files) {
    const relPath = path.relative(projectDir, filePath).replace(/\\/g, "/");
    const fileName = path.basename(filePath);
    const errors: string[] = [];
    const warnings: string[] = [];
    const manualReviewReasons: string[] = [];

    let parsed: Record<string, unknown> | null = null;
    try {
      const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
      if (raw && typeof raw === "object" && !Array.isArray(raw)) {
        parsed = raw as Record<string, unknown>;
      } else {
        errors.push("Root JSON value must be an ExamData object.");
      }
    } catch (err) {
      errors.push(`Invalid JSON: ${(err as Error).message}`);
    }

    if (!parsed) {
      items.push({
        fileName,
        relativePath: relPath,
        examId: "(invalid)",
        title: fileName,
        category: project.category,
        level: project.level,
        status: "invalid",
        partCount: 0,
        questionCount: 0,
        scorableItemCount: 0,
        hasAudio: false,
        answerIntegrityOk: false,
        duplicateInBatch: false,
        duplicateInRepo: false,
        mediaTotal: 0,
        mediaMissing: [],
        mediaVerifiedInManifest: 0,
        hasCompanionMeta: false,
        metaValidTags: 0,
        metaInvalidTags: [],
        errors,
        warnings,
        requiresManualReview: true,
        manualReviewReasons: ["File could not be parsed as valid JSON."],
      });
      continue;
    }

    const examId = typeof parsed.id === "string" ? parsed.id.trim() : "";
    const level = typeof parsed.level === "string" ? parsed.level.trim() : "";
    const title = typeof parsed.title === "string" ? parsed.title.trim() : "";
    const category =
      typeof parsed.category === "string"
        ? parsed.category
        : level === "school"
          ? "school"
          : "certificate";
    const grade = typeof parsed.grade === "number" ? parsed.grade : undefined;
    const semester =
      typeof parsed.semester === "number" ? parsed.semester : undefined;
    const durationMin =
      typeof parsed.durationMin === "number" ? parsed.durationMin : 0;
    const status = typeof parsed.status === "string" ? parsed.status : "draft";

    if (!examId || !SAFE_EXAM_ID.test(examId)) {
      errors.push(`Invalid or missing exam id "${examId}".`);
    }
    if (!VALID_LEVELS.has(level)) {
      errors.push(`Invalid level "${level}".`);
    }
    if (!title) {
      errors.push("Missing required field: title.");
    }
    if (durationMin <= 0) {
      errors.push("durationMin must be a positive number.");
    }
    if (category === "school") {
      if (!grade || !Number.isInteger(grade) || grade < 1 || grade > 12) {
        errors.push("School exams require integer grade between 1 and 12.");
      }
      if (semester !== 1 && semester !== 2) {
        errors.push("School exams require semester 1 or 2.");
      }
    }
    if (status === "published") {
      warnings.push(
        "File sets status=\"published\"; NEXIS import:exams will enforce status=\"draft\".",
      );
    }

    // Duplicate checks
    const batchKey = `${level}:${examId}`;
    const duplicateInBatch = Boolean(examId && level && seenBatchKeys.has(batchKey));
    if (examId && level) seenBatchKeys.add(batchKey);
    if (duplicateInBatch) {
      errors.push(`Duplicate exam "${batchKey}" inside this project batch.`);
    }

    let duplicateInRepo = false;
    let existingRepoPath: string | undefined;
    if (repoPath && examId && VALID_LEVELS.has(level)) {
      const repoDest = path.join(repoPath, "data", "exams", level, `${examId}.json`);
      if (fs.existsSync(repoDest)) {
        duplicateInRepo = true;
        existingRepoPath = `data/exams/${level}/${examId}.json`;
        warnings.push(
          `Already exists in NEXIS library (${existingRepoPath}). Existing exam will be preserved unless overwrite is explicitly authorized.`,
        );
      }
    }

    const parts = Array.isArray(parsed.parts)
      ? (parsed.parts as Array<Record<string, unknown>>)
      : [];
    if (parts.length === 0) {
      errors.push("Exam must contain at least one part.");
    }

    const seenPartIds = new Set<string>();
    const seenQIds = new Set<string>();
    let questionCount = 0;
    let scorableItemCount = 0;
    let answerErrors = 0;
    const mediaKeys = new Set<string>();

    if (typeof parsed.audioPath === "string" && parsed.audioPath.trim()) {
      mediaKeys.add(parsed.audioPath.trim());
    }

    for (const part of parts) {
      const partId = typeof part.id === "string" ? part.id : "";
      if (!partId) {
        errors.push("Part missing id.");
      } else if (seenPartIds.has(partId)) {
        errors.push(`Duplicate part id "${partId}".`);
      } else {
        seenPartIds.add(partId);
      }
      if (typeof part.title !== "string" || !part.title.trim()) {
        errors.push(`Part "${partId || "?"}" missing title.`);
      }

      if (typeof part.audioPath === "string" && part.audioPath.trim()) {
        mediaKeys.add(part.audioPath.trim());
      }
      if (typeof part.imagePath === "string" && part.imagePath.trim()) {
        mediaKeys.add(part.imagePath.trim());
      }
      if (Array.isArray(part.imagePaths)) {
        for (const p of part.imagePaths) {
          if (typeof p === "string" && p.trim()) mediaKeys.add(p.trim());
        }
      }

      const qs = Array.isArray(part.questions)
        ? (part.questions as Array<Record<string, unknown>>)
        : [];
      if (qs.length === 0) {
        errors.push(`Part "${partId || "?"}" has 0 questions.`);
        continue;
      }

      for (const q of qs) {
        questionCount += 1;
        scorableItemCount += scorableCountForQuestion(q);
        const qId = typeof q.id === "string" ? q.id : "";
        if (!qId) {
          errors.push(`Part "${partId}": question missing id.`);
        } else if (seenQIds.has(qId)) {
          errors.push(`Duplicate question id "${qId}".`);
        } else {
          seenQIds.add(qId);
        }

        const qType = typeof q.type === "string" ? q.type : "";
        if (!VALID_Q_TYPES.has(qType)) {
          errors.push(`Question "${qId}": invalid type "${qType}".`);
          answerErrors += 1;
          continue;
        }

        const prompt = typeof q.prompt === "string" ? q.prompt.trim() : "";
        if (!prompt) {
          errors.push(`Question "${qId}": empty prompt.`);
        } else if (PLACEHOLDER_PROMPT.test(prompt)) {
          warnings.push(`Question "${qId}": generic placeholder prompt "${prompt}".`);
        }

        if (typeof q.imagePath === "string" && q.imagePath.trim()) {
          mediaKeys.add(q.imagePath.trim());
        }

        if (qType === "mcq") {
          const opts = Array.isArray(q.options)
            ? (q.options as Array<{ id?: string; imagePath?: string }>)
            : [];
          if (opts.length < 2) {
            errors.push(`Question "${qId}": mcq requires at least 2 options.`);
            answerErrors += 1;
          }
          const optIds = new Set(opts.map((o) => o.id));
          if (typeof q.answer !== "string" || !optIds.has(q.answer)) {
            errors.push(
              `Question "${qId}": mcq answer "${String(q.answer)}" does not match any option id.`,
            );
            answerErrors += 1;
          }
          for (const opt of opts) {
            if (typeof opt.imagePath === "string" && opt.imagePath.trim()) {
              mediaKeys.add(opt.imagePath.trim());
            }
          }
        } else if (qType === "true_false") {
          if (q.answer !== "true" && q.answer !== "false") {
            errors.push(
              `Question "${qId}": true_false answer must be "true" or "false".`,
            );
            answerErrors += 1;
          }
        } else if (qType === "fill_blank") {
          const isSubjective = isSubjectiveQuestion(
            q as unknown as Question,
            part as unknown as ExamPart,
          );
          const acc = Array.isArray(q.acceptedAnswers)
            ? (q.acceptedAnswers as unknown[]).filter(
                (a) => typeof a === "string" && a.trim().length > 0,
              )
            : [];
          if (isSubjective) {
            manualReviewReasons.push(
              `Question "${qId}" is manual-grading / open-ended — review rubric in Studio.`,
            );
          } else if (acc.length === 0) {
            errors.push(
              `Question "${qId}": fill_blank requires at least one acceptedAnswer.`,
            );
            answerErrors += 1;
          }
          if (
            acc.some(
              (a) => typeof a === "string" && /manual grading/i.test(a),
            )
          ) {
            manualReviewReasons.push(
              `Question "${qId}" uses manual grading placeholder — review rubric in Studio.`,
            );
          }
        } else if (qType === "matching") {
          const left = Array.isArray(q.leftItems)
            ? (q.leftItems as Array<{ id?: string }>)
            : [];
          const right = Array.isArray(q.rightItems)
            ? (q.rightItems as Array<{ id?: string }>)
            : [];
          const rightIds = new Set(right.map((r) => r.id));
          const answers =
            q.answers && typeof q.answers === "object"
              ? (q.answers as Record<string, string>)
              : {};
          if (left.length === 0 || right.length === 0) {
            errors.push(`Question "${qId}": matching requires leftItems and rightItems.`);
            answerErrors += 1;
          }
          for (const l of left) {
            const mapped = l.id ? answers[l.id] : undefined;
            if (!mapped || !rightIds.has(mapped)) {
              errors.push(
                `Question "${qId}": matching left item "${String(l.id)}" has invalid answer mapping.`,
              );
              answerErrors += 1;
            }
          }
        } else if (qType === "image_pin_matching") {
          if (!q.imagePath && !part.imagePath) {
            errors.push(`Question "${qId}": image_pin_matching requires imagePath.`);
            answerErrors += 1;
          }
          manualReviewReasons.push(
            `Question "${qId}" (image_pin_matching): verify pin coordinates in Teacher Studio.`,
          );
        } else if (qType === "image_color_drop") {
          if (!q.imagePath && !part.imagePath) {
            errors.push(`Question "${qId}": image_color_drop requires imagePath.`);
            answerErrors += 1;
          }
          manualReviewReasons.push(
            `Question "${qId}" (image_color_drop): verify color zones in Teacher Studio.`,
          );
        }
      }
    }

    // Canonical Golden Template validation (Starters, Movers, Flyers, KET)
    const requestedTemplateId =
      typeof parsed.templateId === "string" && parsed.templateId.trim()
        ? parsed.templateId.trim()
        : undefined;
    const canonicalTemplate = requestedTemplateId
      ? getGoldenTemplate(requestedTemplateId)
      : VALID_LEVELS.has(level)
        ? getDefaultTemplateForLevel(level as LevelId)
        : undefined;
    const resolvedTemplateId = requestedTemplateId ?? canonicalTemplate?.id;

    if (resolvedTemplateId) {
      const canonicalReport = validateCanonicalExam(
        parsed as unknown as ExamData,
        { templateId: resolvedTemplateId },
      );
      for (const finding of canonicalReport.findings) {
        if (CANONICAL_CODES_ALREADY_COVERED.has(finding.code)) continue;
        const formatted = `[${finding.code}] ${finding.path}: ${finding.message}`;
        if (finding.severity === "BLOCKER") {
          errors.push(formatted);
          if (CANONICAL_ANSWER_INTEGRITY_CODES.has(finding.code)) {
            answerErrors += 1;
          }
        } else if (finding.severity === "WARNING") {
          warnings.push(formatted);
          if (
            finding.code === "PIN_PLACEHOLDER_COORDS" ||
            finding.code === "COLOR_PLACEHOLDER_COORDS"
          ) {
            manualReviewReasons.push(finding.message);
          }
        }
      }
    }

    // Media checks
    const mediaMissing: string[] = [];
    let mediaVerifiedInManifest = 0;
    for (const key of mediaKeys) {
      const clean = key.replace(/^\/+/, "");
      if (verifiedManifestKeys.has(clean)) {
        mediaVerifiedInManifest += 1;
      }
      if (!assetExistsLocally(clean, repoPath, projectDir) && !verifiedManifestKeys.has(clean)) {
        mediaMissing.push(clean);
      }
    }
    if (mediaMissing.length > 0) {
      warnings.push(
        `${mediaMissing.length} referenced media asset(s) not yet found in public/ or verified manifests.`,
      );
      manualReviewReasons.push(
        `Verify media assets before publishing: ${mediaMissing.slice(0, 3).join(", ")}`,
      );
    }

    // Companion .meta.json check
    const metaPath = filePath.replace(/\.json$/i, ".meta.json");
    let hasCompanionMeta = false;
    let metaValidTags = 0;
    const metaInvalidTags: string[] = [];
    if (fs.existsSync(metaPath)) {
      hasCompanionMeta = true;
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, "utf8")) as {
          parts?: Record<string, { suggestedTags?: string[] }>;
          questions?: Record<string, { suggestedTags?: string[] }>;
        };
        const allTags: string[] = [];
        for (const p of Object.values(meta.parts ?? {})) {
          if (Array.isArray(p?.suggestedTags)) allTags.push(...p.suggestedTags);
        }
        for (const q of Object.values(meta.questions ?? {})) {
          if (Array.isArray(q?.suggestedTags)) allTags.push(...q.suggestedTags);
        }
        for (const tag of allTags) {
          if (taxonomyIds.size === 0 || taxonomyIds.has(tag)) {
            metaValidTags += 1;
          } else {
            metaInvalidTags.push(tag);
          }
        }
        if (metaInvalidTags.length > 0) {
          warnings.push(
            `Companion .meta.json has ${metaInvalidTags.length} uncontrolled taxonomy tag(s): ${metaInvalidTags.slice(0, 5).join(", ")}.`,
          );
          manualReviewReasons.push(
            "Companion metadata contains uncontrolled tags (flagged for Studio review).",
          );
        }
      } catch (err) {
        warnings.push(`Companion .meta.json invalid JSON: ${(err as Error).message}`);
      }
    }

    const hasAudio =
      Boolean(parsed.audioPath) ||
      parts.some((p) => typeof p.audioPath === "string" && p.audioPath.trim().length > 0);

    items.push({
      fileName,
      relativePath: relPath,
      examId: examId || "(missing)",
      title: title || fileName,
      category,
      level: level || "(missing)",
      ...(resolvedTemplateId ? { templateId: resolvedTemplateId } : {}),
      grade,
      semester,
      status,
      partCount: parts.length,
      questionCount,
      scorableItemCount,
      hasAudio,
      answerIntegrityOk: answerErrors === 0,
      duplicateInBatch,
      duplicateInRepo,
      existingRepoPath,
      mediaTotal: mediaKeys.size,
      mediaMissing,
      mediaVerifiedInManifest,
      hasCompanionMeta,
      metaValidTags,
      metaInvalidTags,
      errors,
      warnings,
      requiresManualReview: manualReviewReasons.length > 0,
      manualReviewReasons,
    });
  }

  const validFiles = items.filter((i) => i.errors.length === 0).length;
  const invalidFiles = items.length - validFiles;
  const duplicateCount = items.filter(
    (i) => i.duplicateInBatch || i.duplicateInRepo,
  ).length;
  const warningCount = items.reduce((s, i) => s + i.warnings.length, 0);
  const errorCount = items.reduce((s, i) => s + i.errors.length, 0);

  const report: ValidationReport = {
    generatedAt: new Date().toISOString(),
    totalFiles: items.length,
    validFiles,
    invalidFiles,
    duplicateCount,
    warningCount,
    errorCount,
    dryRunExecuted: false,
    dryRunPassed: null,
    items,
  };

  // Persist report artifact inside project workspace
  const reportPath = path.join(projectDir, "reports", "validation-report.json");
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");

  return report;
}
