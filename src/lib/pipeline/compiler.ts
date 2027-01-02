import type {
  ColorPaletteEntry,
  ExamData,
  ExamPart,
  FillBlankQuestion,
  ImageColorDropQuestion,
  ImageColorZone,
  ImagePinLabel,
  ImagePinMatchingQuestion,
  ImagePinTarget,
  McqQuestion,
  Question,
  TrueFalseQuestion,
} from "@/types/exam";
import { normalizeShortText } from "@/lib/imageScoring";
import { findPartAsset, findPartAssets } from "./assetRegistry";
import { resolvePartSkillGroup } from "@/lib/partLayout";
import { getGoldenTemplate, resolveTemplateQuestionSpec } from "./templates";
import type {
  ExamCompileResult,
  ExamCompilerInput,
  ExamSpatialAnnotations,
  ExtractedPartContent,
  GoldenPartTemplate,
  ImportedPartAnswers,
  PointAnnotation,
  RegionAnnotation,
  SpatialAnnotation,
} from "./types";
import { EXAM_SCHEMA_VERSION } from "./types";
import {
  extractProtectedGradingKey,
  validateCanonicalExam,
} from "./validator";

/** Deterministically formats a question ID from its part ID and 1-based ordinal. */
export function canonicalQuestionId(partId: string, ordinal: number): string {
  return `${partId}-q${ordinal}`;
}

/** Extracts independent spatial annotations from an existing ExamData. */
export function extractSpatialAnnotations(
  exam: ExamData,
): ExamSpatialAnnotations {
  const result: ExamSpatialAnnotations = {};
  for (const part of exam.parts) {
    const items: SpatialAnnotation[] = [];
    for (const q of part.questions) {
      if (q.type === "image_pin_matching") {
        for (const t of q.targets) {
          items.push({
            id: t.id,
            type: "point",
            x: t.x,
            y: t.y,
            ...(t.note ? { note: t.note } : {}),
          });
        }
      } else if (q.type === "image_color_drop") {
        for (const z of q.zones) {
          items.push({
            id: z.id,
            type: z.kind === "text" ? "text_region" : "region",
            x: z.x,
            y: z.y,
            w: z.w,
            h: z.h,
            kind: z.kind,
            ...(z.isExample ? { isExample: true } : {}),
            ...(z.isDistractor ? { isDistractor: true } : {}),
            ...(z.note ? { note: z.note } : {}),
          });
        }
      }
    }
    if (items.length > 0) result[part.id] = items;
  }
  return result;
}

function compilePinQuestion(params: {
  partTemplate: GoldenPartTemplate;
  imagePath?: string;
  imported?: ImportedPartAnswers;
  annotations?: SpatialAnnotation[];
  content?: ExtractedPartContent;
  existing?: ImagePinMatchingQuestion;
}): ImagePinMatchingQuestion {
  const { partTemplate, imagePath, imported, annotations, content, existing } =
    params;

  const pointAnnotations = (annotations ?? []).filter(
    (a): a is PointAnnotation => a.type === "point",
  );

  // Targets come strictly from spatial annotations or existing geometry (never fabricated).
  const targets: ImagePinTarget[] =
    pointAnnotations.length > 0
      ? pointAnnotations.map((pt) => ({
          id: pt.id,
          x: pt.x,
          y: pt.y,
          ...(pt.note ? { note: pt.note } : {}),
        }))
      : existing?.targets ?? [];

  let labels: ImagePinLabel[] = existing?.labels ?? [];
  let answers: Record<string, string> = existing?.answers
    ? { ...existing.answers }
    : {};

  if (imported?.pins && imported.pins.length > 0) {
    labels = imported.pins.map((pin, idx) => ({
      id: `n${idx + 1}`,
      text: pin.labelText,
      ...(pin.isExample ? { isExample: true } : {}),
    }));

    // Append optional distractors if supplied
    const distractors = content?.pinDistractors ?? [];
    distractors.forEach((name, idx) => {
      labels.push({ id: `d${idx + 1}`, text: name });
    });

    // Map each imported pin deterministically to explicit targetId or positional target
    answers = {};
    imported.pins.forEach((pin, idx) => {
      const labelId = `n${idx + 1}`;
      const matchedTarget =
        (pin.targetId && targets.find((t) => t.id === pin.targetId)) ||
        targets[idx];
      if (matchedTarget) {
        answers[labelId] = matchedTarget.id;
        if (pin.targetNote && !matchedTarget.note) {
          matchedTarget.note = `${pin.labelText} - ${pin.targetNote}`;
        }
      }
    });
  }

  return {
    id: canonicalQuestionId(partTemplate.id, 1),
    number: 1,
    type: "image_pin_matching",
    prompt:
      content?.prompts?.[0] ??
      existing?.prompt ??
      `Match the ${partTemplate.scorableItems} names to the people.`,
    ...(imagePath ? { imagePath } : {}),
    labels,
    targets,
    answers,
  };
}

function compileColorQuestion(params: {
  partTemplate: GoldenPartTemplate;
  palette: ColorPaletteEntry[];
  imagePath?: string;
  imported?: ImportedPartAnswers;
  annotations?: SpatialAnnotation[];
  content?: ExtractedPartContent;
  existing?: ImageColorDropQuestion;
}): ImageColorDropQuestion {
  const {
    partTemplate,
    palette,
    imagePath,
    imported,
    annotations,
    content,
    existing,
  } = params;

  const regionAnnotations = (annotations ?? []).filter(
    (a): a is RegionAnnotation =>
      a.type === "region" || a.type === "text_region",
  );

  // Start from explicit spatial geometry or existing zones (never fabricate coordinates).
  const baseZones: ImageColorZone[] =
    regionAnnotations.length > 0
      ? regionAnnotations.map((reg) => ({
          id: reg.id,
          x: reg.x,
          y: reg.y,
          w: reg.w,
          h: reg.h,
          kind: reg.kind ?? (reg.type === "text_region" ? "text" : "color"),
          ...(reg.isExample ? { isExample: true } : {}),
          ...(reg.isDistractor ? { isDistractor: true } : {}),
          ...(reg.note ? { note: reg.note } : {}),
        }))
      : (existing?.zones ?? []).map((z) => ({ ...z }));

  // Attach imported colour/write answer mappings onto non-example, non-distractor zones.
  if (imported?.colorZones && imported.colorZones.length > 0) {
    const scorableTargets = baseZones.filter(
      (z) => !z.isExample && !z.isDistractor,
    );
    imported.colorZones.forEach((entry, idx) => {
      const target =
        (entry.zoneId && baseZones.find((z) => z.id === entry.zoneId)) ||
        scorableTargets[idx];
      if (!target) return;
      target.kind = entry.kind;
      if (entry.acceptedColors) target.acceptedColors = entry.acceptedColors;
      if (entry.acceptedTexts) target.acceptedTexts = entry.acceptedTexts;
      if (entry.note && !target.note) target.note = entry.note;
    });
  }

  return {
    id: canonicalQuestionId(partTemplate.id, 1),
    number: 1,
    type: "image_color_drop",
    prompt:
      content?.prompts?.[0] ??
      existing?.prompt ??
      "Listen and colour and write.",
    ...(imagePath ? { imagePath } : {}),
    palette: existing?.palette?.length ? existing.palette : palette,
    zones: baseZones,
  };
}

function resolveImportedMcqAnswer(
  rawAnswer: string | undefined,
  options: { id: string; text: string }[],
  fallback: string,
): string {
  if (!rawAnswer || !rawAnswer.trim()) return fallback;
  const trimmed = rawAnswer.trim();
  const exactId = options.find((o) => o.id === trimmed);
  if (exactId) return exactId.id;

  const normalized = normalizeShortText(trimmed);
  if (normalized) {
    const byText = options.find(
      (o) => o.text && normalizeShortText(o.text) === normalized,
    );
    if (byText) return byText.id;
  }

  const lower = trimmed.toLowerCase();
  const caseInsensitiveId = options.find((o) => o.id.toLowerCase() === lower);
  if (caseInsensitiveId) return caseInsensitiveId.id;

  return lower;
}

function compileStandardQuestions(params: {
  partTemplate: GoldenPartTemplate;
  startNumber: number;
  imported?: ImportedPartAnswers;
  content?: ExtractedPartContent;
  questionAssets: string[];
  optionAssets: Map<string, string>;
  existingQuestions: Question[];
}): Question[] {
  const {
    partTemplate,
    startNumber,
    imported,
    content,
    questionAssets,
    optionAssets,
    existingQuestions,
  } = params;

  const questions: Question[] = [];
  for (let idx = 0; idx < partTemplate.questionCount; idx++) {
    const ordinal = idx + 1;
    const displayNumber = startNumber + idx;
    const spec = resolveTemplateQuestionSpec(partTemplate, ordinal);
    const id = canonicalQuestionId(partTemplate.id, ordinal);
    const prev = existingQuestions.find((q) => q.id === id) ?? existingQuestions[idx];
    const prompt =
      content?.prompts?.[idx] ??
      prev?.prompt ??
      spec.defaultPrompt ??
      `Question ${displayNumber}`;
    const imagePath = questionAssets[idx] ?? prev?.imagePath;
    const importedAlts = imported?.items?.[idx];
    const questionOptionStyle =
      prev?.optionStyle ??
      (spec.optionStyle && spec.optionStyle !== partTemplate.optionStyle
        ? spec.optionStyle
        : undefined);

    if (spec.questionType === "mcq") {
      const optCount = spec.mcqOptionCount ?? 3;
      const prevMcq = prev?.type === "mcq" ? prev : undefined;
      const options = Array.from({ length: optCount }, (_, oIdx) => {
        const optId = String.fromCharCode(97 + oIdx);
        const optLabel = String.fromCharCode(65 + oIdx);
        const prevOpt = prevMcq?.options.find((o) => o.id === optId);
        const optImage = optionAssets.get(optId) ?? prevOpt?.imagePath;
        const optText =
          content?.optionTexts?.[idx]?.[optId] ?? prevOpt?.text ?? optLabel;
        return {
          id: optId,
          text: optText,
          ...(optImage ? { imagePath: optImage } : {}),
        };
      });
      const answer = resolveImportedMcqAnswer(
        importedAlts?.[0],
        options,
        prevMcq?.answer ?? "",
      );
      const q: McqQuestion = {
        id,
        number: displayNumber,
        type: "mcq",
        prompt,
        ...(imagePath ? { imagePath } : {}),
        ...(questionOptionStyle ? { optionStyle: questionOptionStyle } : {}),
        ...(prev?.sceneGroupId ? { sceneGroupId: prev.sceneGroupId } : {}),
        options,
        answer,
      };
      questions.push(q);
      continue;
    }

    if (spec.questionType === "true_false") {
      const prevTf = prev?.type === "true_false" ? prev : undefined;
      const rawAns = importedAlts?.[0]?.trim().toLowerCase();
      const answer: "true" | "false" =
        rawAns === "true" || rawAns === "false"
          ? rawAns
          : prevTf?.answer ?? "false";
      const q: TrueFalseQuestion = {
        id,
        number: displayNumber,
        type: "true_false",
        prompt,
        ...(imagePath ? { imagePath } : {}),
        ...(questionOptionStyle ? { optionStyle: questionOptionStyle } : {}),
        ...(spec.trueFalseLabels
          ? { labels: spec.trueFalseLabels }
          : prevTf?.labels
            ? { labels: prevTf.labels }
            : {}),
        answer,
      };
      questions.push(q);
      continue;
    }

    // Default: fill_blank
    const prevFb = prev?.type === "fill_blank" ? prev : undefined;
    const isManual = spec.manualGrading === true;
    const sampleFromImport =
      isManual && importedAlts && importedAlts.length > 0
        ? importedAlts[0]
        : undefined;
    const acceptedAnswers = isManual
      ? []
      : importedAlts && importedAlts.length > 0
        ? importedAlts
        : prevFb?.acceptedAnswers ?? [];
    const mergedUi: Record<string, unknown> | undefined = isManual
      ? {
          ...(prev?.ui ?? {}),
          manualGrading: true,
          ...(spec.minWords ? { minWords: spec.minWords } : {}),
          ...(sampleFromImport ? { sampleAnswer: sampleFromImport } : {}),
        }
      : prev?.ui;
    const q: FillBlankQuestion = {
      id,
      number: displayNumber,
      type: "fill_blank",
      prompt,
      ...(imagePath ? { imagePath } : {}),
      ...(questionOptionStyle ? { optionStyle: questionOptionStyle } : {}),
      ...(prev?.sceneGroupId ? { sceneGroupId: prev.sceneGroupId } : {}),
      ...(mergedUi ? { ui: mergedUi } : {}),
      acceptedAnswers,
    };
    questions.push(q);
  }

  return questions;
}

/**
 * Deterministic Exam Compiler.
 *
 * Compiles exam metadata, a Golden Template, verified asset references,
 * imported answer keys, independent spatial annotations, and optional extracted
 * text into a canonical `ExamData` payload plus a separated `ProtectedGradingKey`
 * and `ValidationReport`.
 *
 * Idempotent and resumable: passing `existingExam` preserves already-authored
 * coordinates, prompts, and answers for any part not overwritten in the call.
 */
export function compileExam(input: ExamCompilerInput): ExamCompileResult {
  const template = getGoldenTemplate(input.templateId);
  if (!template) {
    const emptyExam: ExamData = {
      id: input.id,
      level: input.level,
      title: input.title,
      durationMin: input.durationMin ?? 60,
      schemaVersion: EXAM_SCHEMA_VERSION,
      templateId: input.templateId,
      status: "draft",
      parts: [],
    };
    return {
      exam: emptyExam,
      gradingKey: extractProtectedGradingKey(emptyExam, input.templateId),
      validation: validateCanonicalExam(emptyExam, {
        templateId: input.templateId,
      }),
    };
  }

  const existingPartsById = new Map(
    (input.existingExam?.parts ?? []).map((p) => [p.id, p]),
  );

  const audioAsset = input.assets?.assets.find(
    (a) => a.role === "audio" && !a.partId,
  );
  const resolvedAudio =
    input.audioPath ?? audioAsset?.objectKey ?? input.existingExam?.audioPath;

  const palette = input.palette?.length
    ? input.palette
    : template.defaultPalette;

  const continuousBySkill = input.level === "ket" || input.level === "pet";
  const nextNumberBySkill = new Map<string, number>();

  const parts: ExamPart[] = template.parts.map((partTemplate) => {
    const skillId = resolvePartSkillGroup({
      id: partTemplate.id,
      title: partTemplate.title,
    }).id;
    const startNumber = continuousBySkill
      ? (nextNumberBySkill.get(skillId) ?? 1)
      : 1;
    const existingPart = existingPartsById.get(partTemplate.id);
    const imported = input.answerKey?.[partTemplate.id];
    const partAnnotations = input.annotations?.[partTemplate.id];
    const content = input.content?.[partTemplate.id];

    const sceneAsset =
      findPartAsset(input.assets, partTemplate.id, "part_scene") ??
      findPartAsset(input.assets, partTemplate.id, "word_bank");
    const partImagePath = sceneAsset?.objectKey ?? existingPart?.imagePath;

    const partAudioAsset = findPartAsset(input.assets, partTemplate.id, "audio");
    const partAudioPath = partAudioAsset?.objectKey ?? existingPart?.audioPath;

    const questionAssets = findPartAssets(
      input.assets,
      partTemplate.id,
      "question_image",
    ).map((a) => a.objectKey);

    const optionAssets = new Map<string, string>();
    for (const asset of findPartAssets(
      input.assets,
      partTemplate.id,
      "option_images",
    )) {
      const base = asset.objectKey.split("/").pop() ?? "";
      const stem = base.replace(/\.[^.]+$/, "").toLowerCase();
      if (/^[a-h]$/.test(stem)) {
        optionAssets.set(stem, asset.objectKey);
      }
    }

    let questions: Question[];
    if (partTemplate.questionType === "image_pin_matching") {
      const existingPin = existingPart?.questions.find(
        (q): q is ImagePinMatchingQuestion => q.type === "image_pin_matching",
      );
      questions = [
        compilePinQuestion({
          partTemplate,
          imagePath: partImagePath ?? existingPin?.imagePath,
          imported,
          annotations: partAnnotations,
          content,
          existing: existingPin,
        }),
      ];
    } else if (partTemplate.questionType === "image_color_drop") {
      const existingColor = existingPart?.questions.find(
        (q): q is ImageColorDropQuestion => q.type === "image_color_drop",
      );
      questions = [
        compileColorQuestion({
          partTemplate,
          palette,
          imagePath: partImagePath ?? existingColor?.imagePath,
          imported,
          annotations: partAnnotations,
          content,
          existing: existingColor,
        }),
      ];
    } else {
      questions = compileStandardQuestions({
        partTemplate,
        startNumber,
        imported,
        content,
        questionAssets,
        optionAssets,
        existingQuestions: existingPart?.questions ?? [],
      });
    }

    if (continuousBySkill) {
      nextNumberBySkill.set(skillId, startNumber + questions.length);
    }

    const part: ExamPart = {
      id: partTemplate.id,
      title: existingPart?.title || partTemplate.title,
      instruction:
        content?.instruction ??
        existingPart?.instruction ??
        partTemplate.defaultInstruction,
      layout: existingPart?.layout ?? partTemplate.layout,
      ...(partTemplate.optionStyle
        ? { optionStyle: existingPart?.optionStyle ?? partTemplate.optionStyle }
        : existingPart?.optionStyle
          ? { optionStyle: existingPart.optionStyle }
          : {}),
      ...(partAudioPath ? { audioPath: partAudioPath } : {}),
      ...(content?.passage ?? existingPart?.passage
        ? { passage: content?.passage ?? existingPart?.passage }
        : {}),
      ...(partImagePath ? { imagePath: partImagePath } : {}),
      ...(existingPart?.imageCrop ? { imageCrop: existingPart.imageCrop } : {}),
      ...(existingPart?.imageSize ? { imageSize: existingPart.imageSize } : {}),
      ...(existingPart?.exampleUsed?.length
        ? { exampleUsed: existingPart.exampleUsed }
        : {}),
      ...(existingPart?.exampleSummary
        ? { exampleSummary: existingPart.exampleSummary }
        : {}),
      ...(existingPart?.ui ? { ui: existingPart.ui } : {}),
      questions,
    };

    return part;
  });

  const knownAssets = input.assets
    ? new Set(input.assets.assets.map((a) => a.objectKey))
    : undefined;

  const exam: ExamData = {
    id: input.id,
    level: input.level,
    title: input.title,
    durationMin:
      input.durationMin ??
      input.existingExam?.durationMin ??
      template.defaultDurationMin,
    ...(resolvedAudio ? { audioPath: resolvedAudio } : {}),
    schemaVersion: EXAM_SCHEMA_VERSION,
    templateId: template.id,
    status: input.status ?? input.existingExam?.status ?? "draft",
    ...(input.existingExam?.acknowledgedWarnings?.length
      ? { acknowledgedWarnings: input.existingExam.acknowledgedWarnings }
      : {}),
    ...(input.existingExam?.ui ? { ui: input.existingExam.ui } : {}),
    parts,
  };

  const validation = validateCanonicalExam(exam, {
    templateId: template.id,
    knownAssets,
  });

  // Never auto-promote an invalid exam to published status.
  if (!validation.canPublish) {
    exam.status = "draft";
  }

  return {
    exam,
    gradingKey: extractProtectedGradingKey(exam, template.id),
    validation,
  };
}
