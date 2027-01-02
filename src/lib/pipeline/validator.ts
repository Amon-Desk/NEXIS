import { validateColorQuestion } from "@/lib/examValidateColor";
import { isNonEmptyString } from "@/lib/examValidateCommon";
import { validatePinQuestion } from "@/lib/examValidatePin";
import { isSubjectiveQuestion } from "@/lib/grading";
import { questionPointCount } from "@/lib/imageScoring";
import { resolvePartSkillGroup } from "@/lib/partLayout";
import {
  inferYleValidationMode,
  isYleLevel,
  validateYleExamFormat,
  type YleValidationMode,
} from "@/lib/yle";
import type { ExamData, Question } from "@/types/exam";
import {
  getDefaultTemplateForLevel,
  getGoldenTemplate,
  resolveTemplateQuestionSpec,
} from "./templates";
import type {
  GoldenExamTemplate,
  ProtectedGradingKey,
  ValidationFinding,
  ValidationReport,
} from "./types";
import { EXAM_SCHEMA_VERSION } from "./types";

const KNOWN_LAYOUTS = new Set([
  "interactive_canvas",
  "split_media_left",
  "question_list",
  "paired_scenes",
]);

const KNOWN_QUESTION_TYPES = new Set<Question["type"]>([
  "mcq",
  "fill_blank",
  "true_false",
  "matching",
  "image_pin_matching",
  "image_color_drop",
]);

const PLACEHOLDER_PROMPT = /^question\s+\d+$/i;

/**
 * Detects placeholder uniform horizontal pin layouts (e.g. y=50 for every pin)
 * that indicate spatial coordinates have not yet been reviewed by an admin.
 */
function hasUniformPlaceholderPins(
  targets: { x: number; y: number }[],
): boolean {
  if (targets.length < 3) return false;
  const firstY = targets[0]?.y;
  return targets.every((t) => Math.abs(t.y - firstY) < 0.01);
}

/**
 * Detects placeholder uniform horizontal color zones (all same y & h).
 */
function hasUniformPlaceholderZones(
  zones: { x: number; y: number; w: number; h: number }[],
): boolean {
  if (zones.length < 3) return false;
  const firstY = zones[0]?.y;
  const firstH = zones[0]?.h;
  return zones.every(
    (z) => Math.abs(z.y - firstY) < 0.01 && Math.abs(z.h - firstH) < 0.01,
  );
}

export interface ValidateExamOptions {
  /** Explicit template id; falls back to exam.templateId or level default. */
  templateId?: string;
  /** Optional set of verified asset keys/paths to check against. */
  knownAssets?: ReadonlySet<string>;
  /**
   * Validation mode for YLE exams: distinguishes full official papers from
   * partial practice sets and randomized Simulacrum tests.
   */
  validationMode?: YleValidationMode;
}

/**
 * Canonical runtime validator shared by the compiler, editor, importer,
 * renderer, and grading engine. Classifies every finding into BLOCKER,
 * WARNING, or INFO so incomplete drafts are never softlocked.
 */
export function validateCanonicalExam(
  exam: ExamData,
  options: ValidateExamOptions = {},
): ValidationReport {
  const findings: ValidationFinding[] = [];

  const push = (
    severity: ValidationFinding["severity"],
    code: string,
    path: string,
    message: string,
  ) => {
    findings.push({ code, severity, path, message });
  };

  // 1. Top-level exam metadata
  if (!isNonEmptyString(exam?.id)) {
    push("BLOCKER", "EXAM_MISSING_ID", "exam.id", "Exam id is required.");
  }
  if (!isNonEmptyString(exam?.title)) {
    push("BLOCKER", "EXAM_MISSING_TITLE", "exam.title", "Exam title is required.");
  }
  if (
    typeof exam?.durationMin !== "number" ||
    !Number.isFinite(exam.durationMin) ||
    exam.durationMin <= 0
  ) {
    push(
      "BLOCKER",
      "EXAM_INVALID_DURATION",
      "exam.durationMin",
      "Exam durationMin must be a positive number.",
    );
  }
  if (!Array.isArray(exam?.parts) || exam.parts.length === 0) {
    push("BLOCKER", "EXAM_NO_PARTS", "exam.parts", "Exam must contain at least one part.");
  }

  // 2. Template compatibility
  const requestedTemplateId =
    options.templateId ??
    (typeof exam.templateId === "string" ? exam.templateId : undefined) ??
    (typeof exam.ui?.templateId === "string" ? exam.ui.templateId : undefined);
  const template: GoldenExamTemplate | undefined = requestedTemplateId
    ? getGoldenTemplate(requestedTemplateId)
    : getDefaultTemplateForLevel(exam.level);

  if (requestedTemplateId && !template) {
    push(
      "BLOCKER",
      "TEMPLATE_UNKNOWN",
      "exam.ui.templateId",
      `Unknown Golden Template "${requestedTemplateId}".`,
    );
  } else if (template && template.level !== exam.level) {
    push(
      "BLOCKER",
      "TEMPLATE_LEVEL_MISMATCH",
      "exam.level",
      `Template "${template.id}" is for level "${template.level}", but exam has level "${exam.level}".`,
    );
  }

  const yleMode: YleValidationMode | undefined = isYleLevel(exam.level)
    ? options.validationMode ?? inferYleValidationMode(exam)
    : undefined;
  const enforceFullExamCounts = !yleMode || yleMode === "full_official";

  const parts = Array.isArray(exam?.parts) ? exam.parts : [];
  if (template && enforceFullExamCounts && parts.length !== template.totalParts) {
    push(
      "BLOCKER",
      "TEMPLATE_PART_COUNT_MISMATCH",
      "exam.parts",
      `Template "${template.id}" expects ${template.totalParts} parts, got ${parts.length}.`,
    );
  }

  // 3. Asset helper
  const checkAssetRef = (ref: string | undefined, path: string) => {
    if (!ref || !options.knownAssets) return;
    if (/^(?:https?:)?\/\//i.test(ref)) return;
    const normalized = ref.replace(/^\/+/, "");
    if (!options.knownAssets.has(normalized)) {
      push(
        "BLOCKER",
        "ASSET_MISSING",
        path,
        `Referenced asset "${normalized}" was not found in the asset registry.`,
      );
    }
  };

  if (exam.audioPath) {
    checkAssetRef(exam.audioPath, "exam.audioPath");
  } else if (template && template.parts.some((p) => p.section === "listening")) {
    push(
      "WARNING",
      "EXAM_MISSING_AUDIO",
      "exam.audioPath",
      "Exam has listening parts but no exam-level audioPath.",
    );
  }

  // 4. Part & Question validation
  const seenPartIds = new Set<string>();
  const seenQuestionIds = new Set<string>();
  const templatePartMap = new Map(
    (template?.parts ?? []).map((p) => [p.id, p]),
  );
  let totalScorableItems = 0;

  parts.forEach((part, partIndex) => {
    const pPath = `parts[${partIndex}](${part?.id || "unnamed"})`;
    if (!isNonEmptyString(part?.id)) {
      push("BLOCKER", "PART_MISSING_ID", pPath, "Part id is required.");
    } else if (seenPartIds.has(part.id)) {
      push(
        "BLOCKER",
        "PART_DUPLICATE_ID",
        pPath,
        `Duplicate part id "${part.id}".`,
      );
    } else {
      seenPartIds.add(part.id);
    }

    if (!isNonEmptyString(part?.title)) {
      push("WARNING", "PART_MISSING_TITLE", pPath, "Part title is empty.");
    }

    if (part.layout && !KNOWN_LAYOUTS.has(part.layout)) {
      push(
        "WARNING",
        "PART_CUSTOM_LAYOUT",
        `${pPath}.layout`,
        `Layout "${part.layout}" is not a built-in layout; ensure it is registered.`,
      );
    }

    if (part.imagePath) checkAssetRef(part.imagePath, `${pPath}.imagePath`);
    if (part.audioPath) checkAssetRef(part.audioPath, `${pPath}.audioPath`);

    const qs = Array.isArray(part?.questions) ? part.questions : [];
    if (qs.length === 0) {
      push("BLOCKER", "PART_EMPTY", pPath, "Part contains 0 questions.");
      return;
    }

    const templatePart = part?.id ? templatePartMap.get(part.id) : undefined;
    if (templatePart && qs.length !== templatePart.questionCount) {
      push(
        "BLOCKER",
        "PART_QUESTION_COUNT_MISMATCH",
        pPath,
        `Template "${template?.id}" expects ${templatePart.questionCount} question(s) in "${part.id}", got ${qs.length}.`,
      );
    }

    let partScorable = 0;

    qs.forEach((q, qIndex) => {
      const qPath = `${pPath}.questions[${qIndex}](${q?.id || "unnamed"})`;
      if (!isNonEmptyString(q?.id)) {
        push("BLOCKER", "QUESTION_MISSING_ID", qPath, "Question id is required.");
      } else if (seenQuestionIds.has(q.id)) {
        push(
          "BLOCKER",
          "QUESTION_DUPLICATE_ID",
          qPath,
          `Duplicate question id "${q.id}".`,
        );
      } else {
        seenQuestionIds.add(q.id);
      }

      if (!q || !KNOWN_QUESTION_TYPES.has(q.type)) {
        push(
          "BLOCKER",
          "QUESTION_INVALID_TYPE",
          qPath,
          `Unsupported question type "${String(q?.type)}".`,
        );
        return;
      }

      if (templatePart) {
        const expectedSpec = resolveTemplateQuestionSpec(
          templatePart,
          qIndex + 1,
        );
        if (q.type !== expectedSpec.questionType) {
          push(
            "BLOCKER",
            "QUESTION_TYPE_MISMATCH",
            qPath,
            `Template expects "${expectedSpec.questionType}" for question ${qIndex + 1} in "${part.id}", got "${q.type}".`,
          );
        }
      }

      if (!isNonEmptyString(q.prompt)) {
        push("BLOCKER", "QUESTION_EMPTY_PROMPT", qPath, "Question prompt is empty.");
      } else if (PLACEHOLDER_PROMPT.test(q.prompt.trim())) {
        // PDF-first parts often show questions inside the reference image.
        const sev = templatePart?.pdfFirst ? "INFO" : "WARNING";
        push(
          sev,
          "QUESTION_PLACEHOLDER_PROMPT",
          `${qPath}.prompt`,
          `Generic placeholder prompt "${q.prompt}".`,
        );
      }

      if (q.imagePath) checkAssetRef(q.imagePath, `${qPath}.imagePath`);

      const items = questionPointCount(q);
      partScorable += items;
      totalScorableItems += items;

      switch (q.type) {
        case "mcq": {
          if (!Array.isArray(q.options) || q.options.length < 2) {
            push(
              "BLOCKER",
              "MCQ_TOO_FEW_OPTIONS",
              `${qPath}.options`,
              "MCQ requires at least 2 options.",
            );
          } else {
            const optIds = new Set<string>();
            for (const opt of q.options) {
              if (!isNonEmptyString(opt?.id)) {
                push("BLOCKER", "MCQ_OPTION_MISSING_ID", `${qPath}.options`, "Option missing id.");
              } else if (optIds.has(opt.id)) {
                push(
                  "BLOCKER",
                  "MCQ_DUPLICATE_OPTION_ID",
                  `${qPath}.options`,
                  `Duplicate option id "${opt.id}".`,
                );
              } else {
                optIds.add(opt.id);
              }
              if (opt.imagePath) {
                checkAssetRef(opt.imagePath, `${qPath}.options(${opt.id}).imagePath`);
              }
            }
            if (!optIds.has(q.answer)) {
              push(
                "BLOCKER",
                "MCQ_INVALID_ANSWER",
                `${qPath}.answer`,
                `Answer "${q.answer}" is not among option ids.`,
              );
            }
          }
          break;
        }
        case "fill_blank": {
          if (isSubjectiveQuestion(q, part)) {
            break;
          }
          const validAnswers = Array.isArray(q.acceptedAnswers)
            ? q.acceptedAnswers.filter((a) => isNonEmptyString(a))
            : [];
          if (validAnswers.length === 0) {
            push(
              "BLOCKER",
              "FILL_BLANK_EMPTY_ANSWER",
              `${qPath}.acceptedAnswers`,
              "Fill-in-the-blank requires at least one non-empty accepted answer.",
            );
          }
          break;
        }
        case "true_false": {
          if (q.answer !== "true" && q.answer !== "false") {
            push(
              "BLOCKER",
              "TRUE_FALSE_INVALID_ANSWER",
              `${qPath}.answer`,
              `True/false answer must be "true" or "false", got "${String(q.answer)}".`,
            );
          }
          break;
        }
        case "matching": {
          if (!Array.isArray(q.leftItems) || q.leftItems.length === 0) {
            push("BLOCKER", "MATCHING_EMPTY_LEFT", `${qPath}.leftItems`, "Matching leftItems is empty.");
          }
          if (!Array.isArray(q.rightItems) || q.rightItems.length === 0) {
            push("BLOCKER", "MATCHING_EMPTY_RIGHT", `${qPath}.rightItems`, "Matching rightItems is empty.");
          }
          const rightIds = new Set((q.rightItems ?? []).map((r) => r.id));
          for (const left of q.leftItems ?? []) {
            const expected = q.answers?.[left.id];
            if (!expected || !rightIds.has(expected)) {
              push(
                "BLOCKER",
                "MATCHING_INVALID_ANSWER",
                `${qPath}.answers.${left.id}`,
                `Missing or invalid matching answer for "${left.id}".`,
              );
            }
          }
          break;
        }
        case "image_pin_matching": {
          if (!isNonEmptyString(q.imagePath) && !isNonEmptyString(part.imagePath)) {
            push(
              "BLOCKER",
              "PIN_MISSING_IMAGE",
              `${qPath}.imagePath`,
              "image_pin_matching requires imagePath on the question or part.",
            );
          }
          for (const err of validatePinQuestion(q, qPath)) {
            push("BLOCKER", "PIN_INVALID_CONFIG", qPath, err);
          }
          if (hasUniformPlaceholderPins(q.targets ?? [])) {
            push(
              "WARNING",
              "PIN_PLACEHOLDER_COORDS",
              `${qPath}.targets`,
              "Pin coordinates appear to be uncalibrated horizontal placeholders (identical y values). Review in the Visual Annotation Editor.",
            );
          }
          break;
        }
        case "image_color_drop": {
          if (!isNonEmptyString(q.imagePath) && !isNonEmptyString(part.imagePath)) {
            push(
              "BLOCKER",
              "COLOR_MISSING_IMAGE",
              `${qPath}.imagePath`,
              "image_color_drop requires imagePath on the question or part.",
            );
          }
          for (const err of validateColorQuestion(q, qPath)) {
            push("BLOCKER", "COLOR_INVALID_CONFIG", qPath, err);
          }
          if (hasUniformPlaceholderZones(q.zones ?? [])) {
            push(
              "WARNING",
              "COLOR_PLACEHOLDER_COORDS",
              `${qPath}.zones`,
              "Colour/text zone coordinates appear to be uncalibrated horizontal placeholders. Review in the Visual Annotation Editor.",
            );
          }
          break;
        }
      }
    });

    if (templatePart && partScorable !== templatePart.scorableItems) {
      push(
        "BLOCKER",
        "PART_SCORABLE_COUNT_MISMATCH",
        pPath,
        `Template "${template?.id}" expects ${templatePart.scorableItems} scorable items in "${part.id}", got ${partScorable}.`,
      );
    }
  });

  if (template && enforceFullExamCounts && totalScorableItems !== template.totalScorableItems) {
    push(
      "BLOCKER",
      "EXAM_SCORABLE_COUNT_MISMATCH",
      "exam.parts",
      `Template "${template.id}" expects ${template.totalScorableItems} total scorable items, got ${totalScorableItems}.`,
    );
  }

  // 5. Canonical YLE question-level format registry validation
  if (isYleLevel(exam.level)) {
    const yleFindings = validateYleExamFormat(exam, { mode: yleMode });
    for (const yf of yleFindings) {
      // Avoid duplicating identical count/type blockers already emitted by template checks
      const dup = findings.some(
        (existing) =>
          existing.path === yf.path &&
          ((existing.code === "TEMPLATE_PART_COUNT_MISMATCH" &&
            yf.code === "YLE_FULL_PART_COUNT_MISMATCH") ||
            (existing.code === "PART_QUESTION_COUNT_MISMATCH" &&
              yf.code === "YLE_PART_QUESTION_COUNT_MISMATCH") ||
            (existing.code === "PART_SCORABLE_COUNT_MISMATCH" &&
              yf.code === "YLE_PART_SCORABLE_COUNT_MISMATCH") ||
            (existing.code === "EXAM_SCORABLE_COUNT_MISMATCH" &&
              yf.code === "YLE_FULL_SCORABLE_COUNT_MISMATCH") ||
            (existing.code === "QUESTION_TYPE_MISMATCH" &&
              yf.code === "YLE_QUESTION_TYPE_MISMATCH")),
      );
      if (!dup) {
        findings.push(yf);
      }
    }
  }

  // 6. Paper-aligned question numbering consistency (Single Source of Truth)
  if (enforceFullExamCounts && parts.length > 0) {
    const continuousBySkill = exam.level === "ket" || exam.level === "pet";
    const expectedBySkill = new Map<string, number>();

    parts.forEach((part, partIndex) => {
      const questions = Array.isArray(part?.questions) ? part.questions : [];
      if (questions.length === 0) return;
      const skillId = resolvePartSkillGroup(part).id;
      const expectedStart = continuousBySkill
        ? (expectedBySkill.get(skillId) ?? 1)
        : 1;
      const firstNum = questions[0]?.number;
      if (firstNum !== expectedStart) {
        push(
          "WARNING",
          "QUESTION_NUMBER_SEQUENCE_MISMATCH",
          `exam.parts[${partIndex}].questions[0].number`,
          `Part "${part.id}" starts at question number ${firstNum ?? "unset"}, expected ${expectedStart} to match the printed Cambridge paper.`,
        );
      }
      if (continuousBySkill) {
        expectedBySkill.set(skillId, expectedStart + questions.length);
      }
    });
  }

  const blockers = findings.filter((f) => f.severity === "BLOCKER");
  const warnings = findings.filter((f) => f.severity === "WARNING");
  const infos = findings.filter((f) => f.severity === "INFO");

  return {
    valid: blockers.length === 0,
    canPublish: blockers.length === 0,
    blockers,
    warnings,
    infos,
    findings,
  };
}

/**
 * Extracts a protected grading key from an ExamData so server-side grading
 * and storage can keep answers separate from student-facing payloads.
 */
export function extractProtectedGradingKey(
  exam: ExamData,
  templateId?: string,
): ProtectedGradingKey {
  const answers: Record<string, unknown> = {};
  for (const part of exam.parts) {
    for (const q of part.questions) {
      switch (q.type) {
        case "mcq":
        case "true_false":
          answers[q.id] = { type: q.type, answer: q.answer };
          break;
        case "fill_blank":
          answers[q.id] = { type: q.type, acceptedAnswers: q.acceptedAnswers };
          break;
        case "matching":
          answers[q.id] = { type: q.type, answers: q.answers };
          break;
        case "image_pin_matching":
          answers[q.id] = { type: q.type, answers: q.answers };
          break;
        case "image_color_drop":
          answers[q.id] = {
            type: q.type,
            zones: Object.fromEntries(
              q.zones
                .filter((z) => !z.isExample && !z.isDistractor)
                .map((z) => [
                  z.id,
                  {
                    kind: z.kind,
                    acceptedColors: z.acceptedColors,
                    acceptedTexts: z.acceptedTexts,
                  },
                ]),
            ),
          };
          break;
      }
    }
  }

  return {
    examId: exam.id,
    level: exam.level,
    templateId:
      templateId ??
      (typeof exam.ui?.templateId === "string"
        ? exam.ui.templateId
        : `${exam.level}-2018`),
    schemaVersion: EXAM_SCHEMA_VERSION,
    answers,
  };
}

/**
 * Strips protected grading answers from an ExamData for student-facing delivery
 * while preserving example answers needed for UI rendering.
 */
export function stripGradingData(exam: ExamData): ExamData {
  return {
    ...exam,
    parts: exam.parts.map((part) => ({
      ...part,
      questions: part.questions.map((q): Question => {
        switch (q.type) {
          case "mcq":
            return { ...q, answer: "" };
          case "true_false":
            return { ...q, answer: "false" };
          case "fill_blank":
            return { ...q, acceptedAnswers: [] };
          case "matching":
            return { ...q, answers: {} };
          case "image_pin_matching": {
            const exampleAnswers: Record<string, string> = {};
            for (const label of q.labels) {
              if (label.isExample && q.answers[label.id]) {
                exampleAnswers[label.id] = q.answers[label.id];
              }
            }
            return { ...q, answers: exampleAnswers };
          }
          case "image_color_drop":
            return {
              ...q,
              zones: q.zones.map((z) =>
                z.isExample
                  ? z
                  : {
                      ...z,
                      acceptedColors: undefined,
                      acceptedTexts: undefined,
                    },
              ),
            };
        }
      }),
    })),
  };
}
