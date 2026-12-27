import type { YleValidationMode } from "@/lib/yle";
import type { ExamData } from "@/types/exam";
import {
  extractAssetManifestFromExam,
  verifyManifestAssets,
} from "./assetRegistry";
import { getDefaultTemplateForLevel, getGoldenTemplate } from "./templates";
import type {
  ExamHealthReport,
  HealthCheckItem,
  HealthCheckStatus,
  ValidationFinding,
} from "./types";
import { validateCanonicalExam } from "./validator";

/** Stable identifier for a warning finding so admins can acknowledge it. */
export function warningKey(finding: Pick<ValidationFinding, "code" | "path">): string {
  return `${finding.code}:${finding.path}`;
}

export interface HealthReportOptions {
  templateId?: string;
  /** Optional YLE validation mode (defaults to inferred mode from exam metadata). */
  validationMode?: YleValidationMode;
  /** Predicate verifying whether a storage key exists on disk or R2. */
  assetExists?: (objectKey: string) => boolean;
  /** Optional automated interaction test outcome; omitted means "skipped". */
  interactionTests?: {
    executed: boolean;
    passed: boolean;
    summary: string;
    findings?: ValidationFinding[];
  };
}

function statusFromFindings(findings: ValidationFinding[]): HealthCheckStatus {
  if (findings.some((f) => f.severity === "BLOCKER")) return "fail";
  if (findings.some((f) => f.severity === "WARNING")) return "warn";
  return "pass";
}

function summarize(
  okLabel: string,
  findings: ValidationFinding[],
): string {
  const blockers = findings.filter((f) => f.severity === "BLOCKER").length;
  const warnings = findings.filter((f) => f.severity === "WARNING").length;
  if (blockers === 0 && warnings === 0) return okLabel;
  const parts: string[] = [];
  if (blockers > 0) parts.push(`${blockers} blocker(s)`);
  if (warnings > 0) parts.push(`${warnings} warning(s)`);
  return parts.join(", ");
}

/**
 * Generates an Exam Health Report and evaluates the publication gate.
 *
 * Rules (Anti-Softlock Policy):
 * - Only BLOCKER findings prevent publication unconditionally.
 * - WARNING findings require explicit admin acknowledgment (in `exam.acknowledgedWarnings`)
 *   before publication, and never block draft editing or preview.
 * - Unexecuted interaction tests are reported accurately as `skipped`.
 */
export function buildExamHealthReport(
  exam: ExamData,
  options: HealthReportOptions = {},
): ExamHealthReport {
  const templateId =
    options.templateId ??
    exam.templateId ??
    getDefaultTemplateForLevel(exam.level)?.id ??
    null;
  const template = templateId ? getGoldenTemplate(templateId) : undefined;

  const manifest = extractAssetManifestFromExam(exam);
  let assetFindings: ValidationFinding[] = [];
  let knownAssets: Set<string> | undefined;

  if (options.assetExists) {
    const verified = verifyManifestAssets(manifest, options.assetExists);
    assetFindings = verified.findings;
    knownAssets = new Set(
      verified.manifest.assets.filter((a) => a.verified).map((a) => a.objectKey),
    );
  }

  const validation = validateCanonicalExam(exam, {
    templateId: templateId ?? undefined,
    knownAssets,
    validationMode: options.validationMode,
  });

  // Partition validation findings into the 6 static health checks
  const templateFindings = validation.findings.filter((f) =>
    [
      "EXAM_MISSING_ID",
      "EXAM_MISSING_TITLE",
      "EXAM_INVALID_DURATION",
      "EXAM_NO_PARTS",
      "TEMPLATE_UNKNOWN",
      "TEMPLATE_LEVEL_MISMATCH",
      "PART_MISSING_ID",
      "PART_DUPLICATE_ID",
      "PART_MISSING_TITLE",
      "YLE_UNKNOWN_PART_ID",
      "YLE_MISSING_CANONICAL_PART",
    ].includes(f.code),
  );

  const countFindings = validation.findings.filter((f) =>
    [
      "TEMPLATE_PART_COUNT_MISMATCH",
      "PART_EMPTY",
      "PART_QUESTION_COUNT_MISMATCH",
      "PART_SCORABLE_COUNT_MISMATCH",
      "EXAM_SCORABLE_COUNT_MISMATCH",
      "QUESTION_MISSING_ID",
      "QUESTION_DUPLICATE_ID",
      "YLE_FULL_PART_COUNT_MISMATCH",
      "YLE_PART_QUESTION_COUNT_MISMATCH",
      "YLE_PART_SCORABLE_COUNT_MISMATCH",
      "YLE_FULL_SCORABLE_COUNT_MISMATCH",
    ].includes(f.code),
  );

  const mergedAssetFindings = [
    ...assetFindings,
    ...validation.findings.filter((f) =>
      [
        "EXAM_MISSING_AUDIO",
        "PIN_MISSING_IMAGE",
        "COLOR_MISSING_IMAGE",
      ].includes(f.code),
    ),
  ];

  const answerFindings = validation.findings.filter((f) =>
    [
      "MCQ_TOO_FEW_OPTIONS",
      "MCQ_OPTION_MISSING_ID",
      "MCQ_DUPLICATE_OPTION_ID",
      "MCQ_INVALID_ANSWER",
      "FILL_BLANK_EMPTY_ANSWER",
      "TRUE_FALSE_INVALID_ANSWER",
      "MATCHING_EMPTY_LEFT",
      "MATCHING_EMPTY_RIGHT",
      "MATCHING_INVALID_ANSWER",
      "YLE_MCQ_OPTION_COUNT_MISMATCH",
      "YLE_OPEN_ENDED_EXACT_MATCH",
      "YLE_OPEN_ENDED_HAS_EXACT_KEY",
      "YLE_AUTO_MARKED_MANUAL",
    ].includes(f.code),
  );

  const spatialFindings = validation.findings.filter((f) =>
    [
      "PIN_INVALID_CONFIG",
      "PIN_PLACEHOLDER_COORDS",
      "COLOR_INVALID_CONFIG",
      "COLOR_PLACEHOLDER_COORDS",
      "YLE_PIN_COUNT_MISMATCH",
      "YLE_MISSING_EXAMPLE_PIN",
      "YLE_COLOR_ZONE_COUNT_MISMATCH",
      "YLE_COLOR_ZONE_MISSING_COLOR",
      "YLE_COLOR_ZONE_MISSING_TEXT",
      "YLE_COLOR_ZONE_UNEXPECTED_TEXT",
      "YLE_MISSING_EXAMPLE_ZONE",
    ].includes(f.code),
  );

  const rendererFindings = validation.findings.filter((f) =>
    [
      "PART_CUSTOM_LAYOUT",
      "QUESTION_INVALID_TYPE",
      "QUESTION_TYPE_MISMATCH",
      "QUESTION_EMPTY_PROMPT",
      "QUESTION_PLACEHOLDER_PROMPT",
      "YLE_QUESTION_TYPE_MISMATCH",
      "YLE_LONG_FORM_STYLE_MISSING",
    ].includes(f.code),
  );

  const interactionCheck: HealthCheckItem = options.interactionTests
    ? {
        id: "interaction_tests",
        label: "Automated Interaction Tests",
        status: !options.interactionTests.executed
          ? "skipped"
          : options.interactionTests.passed
            ? "pass"
            : "fail",
        summary: options.interactionTests.summary,
        findings: options.interactionTests.findings ?? [],
      }
    : {
        id: "interaction_tests",
        label: "Automated Interaction Tests",
        status: "skipped",
        summary: "Not executed in this check (run regression suite to verify).",
        findings: [],
      };

  const checks: HealthCheckItem[] = [
    {
      id: "template_validity",
      label: "Template Validity",
      status: statusFromFindings(templateFindings),
      summary: summarize(
        template ? `Matches ${template.displayName}` : "Valid exam metadata",
        templateFindings,
      ),
      findings: templateFindings,
    },
    {
      id: "question_counts",
      label: "Question & Part Counts",
      status: statusFromFindings(countFindings),
      summary: summarize(
        template
          ? `${exam.parts.length}/${template.totalParts} parts, ${template.totalScorableItems} items`
          : `${exam.parts.length} parts valid`,
        countFindings,
      ),
      findings: countFindings,
    },
    {
      id: "asset_availability",
      label: "Asset Availability",
      status: options.assetExists
        ? statusFromFindings(mergedAssetFindings)
        : mergedAssetFindings.length > 0
          ? statusFromFindings(mergedAssetFindings)
          : "skipped",
      summary: options.assetExists
        ? summarize(
            `${manifest.assets.length} asset(s) verified`,
            mergedAssetFindings,
          )
        : "Asset existence check not supplied.",
      findings: mergedAssetFindings,
    },
    {
      id: "answer_completeness",
      label: "Answer Key Completeness",
      status: statusFromFindings(answerFindings),
      summary: summarize("All answer keys present and valid", answerFindings),
      findings: answerFindings,
    },
    {
      id: "spatial_annotations",
      label: "Spatial Annotations",
      status: statusFromFindings(spatialFindings),
      summary: summarize(
        "All pin and colour/text coordinates calibrated",
        spatialFindings,
      ),
      findings: spatialFindings,
    },
    {
      id: "renderer_compatibility",
      label: "Renderer Compatibility",
      status: statusFromFindings(rendererFindings),
      summary: summarize(
        "All parts and question types compatible with renderers",
        rendererFindings,
      ),
      findings: rendererFindings,
    },
    interactionCheck,
  ];

  // Combine all unique findings across checks
  const allFindings = checks.flatMap((c) => c.findings);
  const blockers = allFindings.filter((f) => f.severity === "BLOCKER");
  const warnings = allFindings.filter((f) => f.severity === "WARNING");
  const infos = allFindings.filter((f) => f.severity === "INFO");

  const acknowledgedSet = new Set(exam.acknowledgedWarnings ?? []);
  const unacknowledgedWarnings = warnings.filter(
    (w) => !acknowledgedSet.has(warningKey(w)),
  );

  return {
    examId: exam.id,
    level: exam.level,
    templateId,
    status: exam.status ?? "published",
    checkedAt: new Date().toISOString(),
    canPublish: blockers.length === 0 && unacknowledgedWarnings.length === 0,
    blockerCount: blockers.length,
    warningCount: warnings.length,
    infoCount: infos.length,
    unacknowledgedWarnings,
    checks,
  };
}
