import { buildYleGoldenTemplate } from "@/lib/yle/formatRegistry";
import type { ColorPaletteEntry, LevelId, OptionStyle } from "@/types/exam";
import type {
  GoldenExamTemplate,
  GoldenPartTemplate,
  TemplateQuestionType,
} from "./types";

/** Resolved per-question specification derived from a GoldenPartTemplate. */
export interface ResolvedTemplateQuestionSpec {
  questionType: TemplateQuestionType;
  optionStyle?: OptionStyle;
  mcqOptionCount?: number;
  acceptTextAnswer?: boolean;
  trueFalseLabels?: [string, string];
  defaultPrompt?: string;
  manualGrading?: boolean;
  minWords?: number;
}

/**
 * Resolves the effective question specification for a 1-based question ordinal
 * inside a GoldenPartTemplate. Mixed-type parts declare per-ordinal overrides
 * in `partTemplate.questionSpecs`; all other ordinals inherit the part defaults.
 */
export function resolveTemplateQuestionSpec(
  partTemplate: GoldenPartTemplate,
  ordinal: number,
): ResolvedTemplateQuestionSpec {
  const override = partTemplate.questionSpecs?.[ordinal];
  return {
    questionType: override?.questionType ?? partTemplate.questionType,
    optionStyle: override?.optionStyle ?? partTemplate.optionStyle,
    mcqOptionCount: override?.mcqOptionCount ?? partTemplate.mcqOptionCount,
    acceptTextAnswer:
      override?.acceptTextAnswer ?? partTemplate.acceptTextAnswer,
    trueFalseLabels: override?.trueFalseLabels ?? partTemplate.trueFalseLabels,
    defaultPrompt: override?.defaultPrompt,
    manualGrading:
      override?.manualGrading ?? partTemplate.scoring === "open_ended",
    minWords: override?.minWords,
  };
}

/** Standard Cambridge YLE colour palette shared by Starters, Movers, and Flyers. */
export const DEFAULT_YLE_PALETTE: ColorPaletteEntry[] = [
  { id: "red", label: "Red", hex: "#EF4444" },
  { id: "blue", label: "Blue", hex: "#3B82F6" },
  { id: "green", label: "Green", hex: "#22C55E" },
  { id: "yellow", label: "Yellow", hex: "#EAB308" },
  { id: "orange", label: "Orange", hex: "#F97316" },
  { id: "purple", label: "Purple", hex: "#A855F7" },
  { id: "pink", label: "Pink", hex: "#EC4899" },
  { id: "brown", label: "Brown", hex: "#92400E" },
  { id: "black", label: "Black", hex: "#18181B" },
  { id: "grey", label: "Grey", hex: "#71717A" },
];

/** Canonical Golden Templates for YLE derived directly from `YLE_FORMAT_REGISTRY`. */
export const STARTERS_2018_TEMPLATE: GoldenExamTemplate =
  buildYleGoldenTemplate("starters", DEFAULT_YLE_PALETTE);

export const MOVERS_2018_TEMPLATE: GoldenExamTemplate =
  buildYleGoldenTemplate("movers", DEFAULT_YLE_PALETTE);

export const FLYERS_2018_TEMPLATE: GoldenExamTemplate =
  buildYleGoldenTemplate("flyers", DEFAULT_YLE_PALETTE);

/** Canonical Golden Template: Cambridge A2 Key / KET (2020 Revised). */
export const KET_2020_TEMPLATE: GoldenExamTemplate = {
  id: "ket-2020",
  level: "ket",
  edition: "2020",
  version: 1,
  displayName: "A2 Key / KET (2020)",
  defaultDurationMin: 90,
  totalParts: 12,
  totalScorableItems: 57,
  defaultPalette: DEFAULT_YLE_PALETTE,
  parts: [
    {
      id: "rw-p1",
      section: "reading_writing",
      partNumber: 1,
      title: "Reading & Writing - Part 1",
      defaultInstruction: "For each question, choose the correct answer.",
      layout: "split_media_left",
      optionStyle: "abc_horizontal",
      questionType: "mcq",
      questionCount: 6,
      scorableItems: 6,
      mcqOptionCount: 3,
      requiredAssets: ["part_scene"],
      examplesCount: 0,
      distractorsAllowed: false,
      scoring: "per_question",
      pdfFirst: true,
    },
    {
      id: "rw-p2",
      section: "reading_writing",
      partNumber: 2,
      title: "Reading & Writing - Part 2",
      defaultInstruction: "For each question, choose the correct answer.",
      layout: "split_media_left",
      optionStyle: "abc_horizontal",
      questionType: "mcq",
      questionCount: 7,
      scorableItems: 7,
      mcqOptionCount: 3,
      requiredAssets: ["part_scene"],
      examplesCount: 0,
      distractorsAllowed: false,
      scoring: "per_question",
      pdfFirst: true,
    },
    {
      id: "rw-p3",
      section: "reading_writing",
      partNumber: 3,
      title: "Reading & Writing - Part 3",
      defaultInstruction: "For each question, choose the correct answer.",
      layout: "split_media_left",
      optionStyle: "abc_horizontal",
      questionType: "mcq",
      questionCount: 5,
      scorableItems: 5,
      mcqOptionCount: 3,
      requiredAssets: ["part_scene"],
      examplesCount: 0,
      distractorsAllowed: false,
      scoring: "per_question",
      pdfFirst: true,
    },
    {
      id: "rw-p4",
      section: "reading_writing",
      partNumber: 4,
      title: "Reading & Writing - Part 4",
      defaultInstruction: "For each question, choose the correct answer.",
      layout: "split_media_left",
      optionStyle: "abc_horizontal",
      questionType: "mcq",
      questionCount: 6,
      scorableItems: 6,
      mcqOptionCount: 3,
      requiredAssets: ["part_scene"],
      examplesCount: 0,
      distractorsAllowed: false,
      scoring: "per_question",
      pdfFirst: true,
    },
    {
      id: "rw-p5",
      section: "reading_writing",
      partNumber: 5,
      title: "Reading & Writing - Part 5",
      defaultInstruction: "For each question, write the correct answer. Write ONE word for each gap.",
      layout: "split_media_left",
      questionType: "fill_blank",
      questionCount: 6,
      scorableItems: 6,
      requiredAssets: ["part_scene"],
      examplesCount: 1,
      distractorsAllowed: false,
      scoring: "per_question",
      pdfFirst: true,
    },
    {
      id: "rw-p6",
      section: "reading_writing",
      partNumber: 6,
      title: "Reading & Writing - Part 6",
      defaultInstruction: "Write an email (25 words or more). Manual teacher grading.",
      layout: "split_media_left",
      questionType: "fill_blank",
      questionCount: 1,
      scorableItems: 1,
      requiredAssets: ["part_scene"],
      examplesCount: 0,
      distractorsAllowed: false,
      scoring: "open_ended",
      pdfFirst: true,
    },
    {
      id: "rw-p7",
      section: "reading_writing",
      partNumber: 7,
      title: "Reading & Writing - Part 7",
      defaultInstruction: "Look at the three pictures. Write the story shown in the pictures (35 words or more). Manual teacher grading.",
      layout: "split_media_left",
      questionType: "fill_blank",
      questionCount: 1,
      scorableItems: 1,
      requiredAssets: ["part_scene"],
      examplesCount: 0,
      distractorsAllowed: false,
      scoring: "open_ended",
      pdfFirst: true,
    },
    {
      id: "l-p1",
      section: "listening",
      partNumber: 1,
      title: "Listening - Part 1",
      defaultInstruction: "For each question, choose the correct answer.",
      layout: "split_media_left",
      optionStyle: "abc_horizontal",
      questionType: "mcq",
      questionCount: 5,
      scorableItems: 5,
      mcqOptionCount: 3,
      requiredAssets: ["part_scene"],
      examplesCount: 0,
      distractorsAllowed: false,
      scoring: "per_question",
      pdfFirst: true,
    },
    {
      id: "l-p2",
      section: "listening",
      partNumber: 2,
      title: "Listening - Part 2",
      defaultInstruction: "For each question, write the correct answer in the gap. Write one word or a number or a date or a time.",
      layout: "split_media_left",
      questionType: "fill_blank",
      questionCount: 5,
      scorableItems: 5,
      requiredAssets: ["part_scene"],
      examplesCount: 1,
      distractorsAllowed: false,
      scoring: "per_question",
      pdfFirst: true,
    },
    {
      id: "l-p3",
      section: "listening",
      partNumber: 3,
      title: "Listening - Part 3",
      defaultInstruction: "For each question, choose the correct answer.",
      layout: "split_media_left",
      optionStyle: "abc_horizontal",
      questionType: "mcq",
      questionCount: 5,
      scorableItems: 5,
      mcqOptionCount: 3,
      requiredAssets: ["part_scene"],
      examplesCount: 0,
      distractorsAllowed: false,
      scoring: "per_question",
      pdfFirst: true,
    },
    {
      id: "l-p4",
      section: "listening",
      partNumber: 4,
      title: "Listening - Part 4",
      defaultInstruction: "For each question, choose the correct answer.",
      layout: "split_media_left",
      optionStyle: "abc_horizontal",
      questionType: "mcq",
      questionCount: 5,
      scorableItems: 5,
      mcqOptionCount: 3,
      requiredAssets: ["part_scene"],
      examplesCount: 0,
      distractorsAllowed: false,
      scoring: "per_question",
      pdfFirst: true,
    },
    {
      id: "l-p5",
      section: "listening",
      partNumber: 5,
      title: "Listening - Part 5",
      defaultInstruction: "For each question, choose the correct answer (A-H).",
      layout: "split_media_left",
      questionType: "mcq",
      questionCount: 5,
      scorableItems: 5,
      mcqOptionCount: 8,
      requiredAssets: ["part_scene"],
      examplesCount: 1,
      distractorsAllowed: true,
      scoring: "per_question",
      pdfFirst: true,
    },
  ],
};

export const GOLDEN_TEMPLATES: Record<string, GoldenExamTemplate> = {
  [STARTERS_2018_TEMPLATE.id]: STARTERS_2018_TEMPLATE,
  [MOVERS_2018_TEMPLATE.id]: MOVERS_2018_TEMPLATE,
  [FLYERS_2018_TEMPLATE.id]: FLYERS_2018_TEMPLATE,
  [KET_2020_TEMPLATE.id]: KET_2020_TEMPLATE,
};

/** Returns a Golden Template by exact id, or undefined if unknown. */
export function getGoldenTemplate(
  templateId: string | undefined,
): GoldenExamTemplate | undefined {
  if (!templateId) return undefined;
  return GOLDEN_TEMPLATES[templateId];
}

/** Resolves the default canonical Golden Template for a level. */
export function getDefaultTemplateForLevel(
  level: LevelId,
): GoldenExamTemplate | undefined {
  if (level === "starters") return STARTERS_2018_TEMPLATE;
  if (level === "movers") return MOVERS_2018_TEMPLATE;
  if (level === "flyers") return FLYERS_2018_TEMPLATE;
  if (level === "ket") return KET_2020_TEMPLATE;
  return undefined;
}

/** Lists all registered Golden Templates in canonical level order. */
export function listGoldenTemplates(): GoldenExamTemplate[] {
  return [
    STARTERS_2018_TEMPLATE,
    MOVERS_2018_TEMPLATE,
    FLYERS_2018_TEMPLATE,
    KET_2020_TEMPLATE,
  ];
}
