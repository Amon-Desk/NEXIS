import { isSubjectiveQuestion } from "@/lib/grading";
import { questionPointCount } from "@/lib/imageScoring";
import { isLongFormWritingQuestion } from "@/lib/partLayout";
import type { ValidationFinding } from "@/lib/pipeline/types";
import type { ExamData, ExamPart } from "@/types/exam";
import {
  getYleLevelSpec,
  getYlePartSpec,
  inferYleValidationMode,
  isYleLevel,
  resolveYleQuestionSlot,
  type YleValidationMode,
} from "./formatRegistry";

export interface ValidateYleOptions {
  /**
   * Validation mode:
   * - `"full_official"`: enforces full Cambridge paper structure (part count,
   *   presence of all canonical parts, total scorable items).
   * - `"partial_practice"`: validates only the parts present without requiring
   *   full-exam completeness.
   * - `"simulacrum"`: validates assembled randomized/skill-scoped parts without
   *   imposing full-exam completeness or content-volume gates.
   */
  mode?: YleValidationMode;
}

/**
 * Validates a single YLE ExamPart against its canonical question-level spec
 * from `YLE_FORMAT_REGISTRY`.
 */
export function validateYlePartFormat(
  level: string,
  part: ExamPart,
  partPathPrefix?: string,
): ValidationFinding[] {
  const findings: ValidationFinding[] = [];
  if (!isYleLevel(level)) return findings;

  const pPath = partPathPrefix ?? `parts(${part.id || "unnamed"})`;
  const partSpec = getYlePartSpec(level, part.id);
  if (!partSpec) {
    findings.push({
      code: "YLE_UNKNOWN_PART_ID",
      severity: "WARNING",
      path: pPath,
      message: `Part "${part.id}" is not a canonical ${level} part ID.`,
    });
    return findings;
  }

  const push = (
    severity: ValidationFinding["severity"],
    code: string,
    path: string,
    message: string,
  ) => {
    findings.push({ code, severity, path, message });
  };

  const qs = Array.isArray(part.questions) ? part.questions : [];
  if (qs.length !== partSpec.questionCount) {
    push(
      "BLOCKER",
      "YLE_PART_QUESTION_COUNT_MISMATCH",
      pPath,
      `YLE ${level} "${part.id}" expects ${partSpec.questionCount} question(s), got ${qs.length}.`,
    );
  }

  let partScorable = 0;

  qs.forEach((q, idx) => {
    const ordinal = idx + 1;
    const qPath = `${pPath}.questions[${idx}](${q?.id || "unnamed"})`;
    if (!q) return;

    partScorable += questionPointCount(q);

    const slot = resolveYleQuestionSlot(level, part.id, ordinal);
    if (!slot) return;

    // 1. Question-level response type check
    const allowed = slot.allowedTypes ?? [slot.expectedType];
    if (!allowed.includes(q.type)) {
      push(
        "BLOCKER",
        "YLE_QUESTION_TYPE_MISMATCH",
        qPath,
        `YLE ${level} "${part.id}" Q${ordinal} (${slot.label}) expects type "${allowed.join('" or "')}", got "${q.type}".`,
      );
    }

    // 2. MCQ option count check
    if (q.type === "mcq" && typeof slot.mcqOptionCount === "number") {
      const optCount = Array.isArray(q.options) ? q.options.length : 0;
      if (optCount !== slot.mcqOptionCount) {
        push(
          "BLOCKER",
          "YLE_MCQ_OPTION_COUNT_MISMATCH",
          `${qPath}.options`,
          `YLE ${level} "${part.id}" Q${ordinal} expects ${slot.mcqOptionCount} options, got ${optCount}.`,
        );
      }
    }

    // 3. Grading method check (auto vs manual open-ended)
    const subjective = isSubjectiveQuestion(q, part);
    if (slot.grading === "manual") {
      if (!subjective) {
        push(
          "BLOCKER",
          "YLE_OPEN_ENDED_EXACT_MATCH",
          qPath,
          `YLE ${level} "${part.id}" Q${ordinal} (${slot.label}) is open-ended and must use manual grading (ui.manualGrading = true), not exact string matching.`,
        );
      }
      if (slot.isLongFormWriting && !isLongFormWritingQuestion(q, part)) {
        push(
          "BLOCKER",
          "YLE_LONG_FORM_STYLE_MISSING",
          qPath,
          `YLE ${level} "${part.id}" Q${ordinal} requires long-form writing rendering (optionStyle: "long_form_writing").`,
        );
      }
      if (
        q.type === "fill_blank" &&
        Array.isArray(q.acceptedAnswers) &&
        q.acceptedAnswers.some((a) => a.trim().length > 0)
      ) {
        push(
          "WARNING",
          "YLE_OPEN_ENDED_HAS_EXACT_KEY",
          `${qPath}.acceptedAnswers`,
          `YLE ${level} "${part.id}" Q${ordinal} is open-ended; move sample answers to ui.sampleAnswer and leave acceptedAnswers empty.`,
        );
      }
    } else if (subjective) {
      push(
        "BLOCKER",
        "YLE_AUTO_MARKED_MANUAL",
        qPath,
        `YLE ${level} "${part.id}" Q${ordinal} (${slot.label}) is auto-graded in the official format but is configured as manual/subjective.`,
      );
    }

    // 4. Image pin matching checks (Listening Part 1)
    if (q.type === "image_pin_matching" && slot.pinMatchingExpectation) {
      const exampleIds = new Set(
        (q.labels ?? []).filter((l) => l.isExample).map((l) => l.id),
      );
      const scorablePins = Object.keys(q.answers ?? {}).filter(
        (id) => !exampleIds.has(id),
      ).length;
      if (scorablePins !== slot.pinMatchingExpectation.scorablePins) {
        push(
          "BLOCKER",
          "YLE_PIN_COUNT_MISMATCH",
          qPath,
          `YLE ${level} "${part.id}" expects ${slot.pinMatchingExpectation.scorablePins} scored pin(s), got ${scorablePins}.`,
        );
      }
      if (partSpec.examplesCount > 0 && exampleIds.size === 0) {
        push(
          "WARNING",
          "YLE_MISSING_EXAMPLE_PIN",
          `${qPath}.labels`,
          `YLE ${level} "${part.id}" has no pre-placed example label (official format has ${partSpec.examplesCount} example). Review during spatial calibration.`,
        );
      }
    }

    // 5. Image colour/text drop checks (Starters L4, Movers/Flyers L5)
    if (q.type === "image_color_drop" && slot.colorZoneExpectation) {
      const exp = slot.colorZoneExpectation;
      const zones = Array.isArray(q.zones) ? q.zones : [];
      const exampleCount = zones.filter((z) => z.isExample).length;
      const scorableZones = zones.filter((z) => !z.isExample && !z.isDistractor);
      if (scorableZones.length !== exp.scorableZones) {
        push(
          "BLOCKER",
          "YLE_COLOR_ZONE_COUNT_MISMATCH",
          `${qPath}.zones`,
          `YLE ${level} "${part.id}" expects ${exp.scorableZones} scorable colour/text zone(s), got ${scorableZones.length}.`,
        );
      }

      const colorZones = scorableZones.filter(
        (z) => z.kind === "color" || z.kind === "both",
      );
      const textZones = scorableZones.filter(
        (z) => z.kind === "text" || z.kind === "both",
      );

      if (exp.requireColorZones && colorZones.length === 0) {
        push(
          "BLOCKER",
          "YLE_COLOR_ZONE_MISSING_COLOR",
          `${qPath}.zones`,
          `YLE ${level} "${part.id}" requires at least one colour zone.`,
        );
      }
      if (exp.requireTextZones && textZones.length === 0) {
        push(
          "BLOCKER",
          "YLE_COLOR_ZONE_MISSING_TEXT",
          `${qPath}.zones`,
          `YLE ${level} "${part.id}" requires mixed colouring and word input (at least one "text" or "both" zone).`,
        );
      }
      if (exp.disallowTextZones && textZones.length > 0) {
        push(
          "BLOCKER",
          "YLE_COLOR_ZONE_UNEXPECTED_TEXT",
          `${qPath}.zones`,
          `YLE ${level} "${part.id}" is colour-only and should not contain text zones.`,
        );
      }
      if (partSpec.examplesCount > 0 && exampleCount === 0) {
        push(
          "WARNING",
          "YLE_MISSING_EXAMPLE_ZONE",
          `${qPath}.zones`,
          `YLE ${level} "${part.id}" has no pre-filled example zone (official format has ${partSpec.examplesCount} example). Review during spatial calibration.`,
        );
      }
    }
  });

  if (partScorable !== partSpec.scorableItems) {
    push(
      "BLOCKER",
      "YLE_PART_SCORABLE_COUNT_MISMATCH",
      pPath,
      `YLE ${level} "${part.id}" expects ${partSpec.scorableItems} scorable item(s), got ${partScorable}.`,
    );
  }

  return findings;
}

/**
 * Validates a YLE exam against the canonical Cambridge YLE format registry.
 * Distinguishes `full_official` exams from `partial_practice` sets and
 * `simulacrum` randomized/skill-scoped tests.
 */
export function validateYleExamFormat(
  exam: ExamData,
  options: ValidateYleOptions = {},
): ValidationFinding[] {
  const findings: ValidationFinding[] = [];
  if (!isYleLevel(exam.level)) return findings;

  const spec = getYleLevelSpec(exam.level);
  if (!spec) return findings;

  const mode = options.mode ?? inferYleValidationMode(exam);
  const parts = Array.isArray(exam.parts) ? exam.parts : [];

  if (mode === "full_official") {
    if (parts.length !== spec.totalParts) {
      findings.push({
        code: "YLE_FULL_PART_COUNT_MISMATCH",
        severity: "BLOCKER",
        path: "exam.parts",
        message: `Full official ${spec.displayName} expects ${spec.totalParts} parts, got ${parts.length}.`,
      });
    }

    const presentIds = new Set(parts.map((p) => p.id));
    for (const expectedPart of spec.parts) {
      if (!presentIds.has(expectedPart.id)) {
        findings.push({
          code: "YLE_MISSING_CANONICAL_PART",
          severity: "BLOCKER",
          path: `exam.parts(${expectedPart.id})`,
          message: `Full official ${spec.displayName} is missing required part "${expectedPart.id}" (${expectedPart.title}).`,
        });
      }
    }
  }

  let totalScorable = 0;
  parts.forEach((part, partIndex) => {
    const pPath = `parts[${partIndex}](${part?.id || "unnamed"})`;
    findings.push(...validateYlePartFormat(exam.level, part, pPath));
    for (const q of part.questions ?? []) {
      totalScorable += questionPointCount(q);
    }
  });

  if (mode === "full_official" && totalScorable !== spec.totalScorableItems) {
    findings.push({
      code: "YLE_FULL_SCORABLE_COUNT_MISMATCH",
      severity: "BLOCKER",
      path: "exam.parts",
      message: `Full official ${spec.displayName} expects ${spec.totalScorableItems} total scorable items, got ${totalScorable}.`,
    });
  }

  return findings;
}
