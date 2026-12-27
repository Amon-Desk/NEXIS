import type {
  ExamData,
  ExamPart,
  OptionStyle,
  Question,
  SectionLayout,
} from "@/types/exam";

/** Supported Cambridge YLE levels. */
export type YleLevelId = "starters" | "movers" | "flyers";

/** Section domain within a Cambridge YLE paper. */
export type YleSection = "listening" | "reading_writing";

/**
 * Grading method for an individual question slot:
 * - `auto`: deterministic objective grading (exact/normalized answer key, MCQ, T/F, pin, colour/text zone)
 * - `manual`: open-ended productive writing that MUST NOT be graded using exact string matching
 */
export type YleGradingMethod = "auto" | "manual";

/**
 * Validation mode distinguishing full official-format exams from partial
 * practice sets and randomized Simulacrum tests.
 */
export type YleValidationMode =
  | "full_official"
  | "partial_practice"
  | "simulacrum";

/**
 * Canonical specification for an individual question (or contiguous question
 * range) inside a YLE Part. A Part may contain multiple distinct response
 * types and grading methods.
 */
export interface YleQuestionSlotSpec {
  /** 1-based inclusive start question index within the Part (e.g. 1). */
  from: number;
  /** 1-based inclusive end question index within the Part (e.g. 5). */
  to: number;
  /** Human-readable role label (e.g. "Word input from box", "Story title selection"). */
  label: string;
  /** Canonical primary Question["type"] for this slot. */
  expectedType: Question["type"];
  /** Optional accepted digital-equivalent Question["type"] values (e.g. mcq for R&W Part 4). */
  allowedTypes?: readonly Question["type"][];
  /** Expected number of options when type is "mcq". */
  mcqOptionCount?: number;
  /** Expected grading method for this slot. */
  grading: YleGradingMethod;
  /** Required optionStyle when applicable (e.g. "long_form_writing"). */
  expectedOptionStyle?: OptionStyle;
  /** True when the response is long-form writing (e.g. Flyers R&W Part 7, 20+ words). */
  isLongFormWriting?: boolean;
  /** Minimum word count guidance for extended writing tasks. */
  minWords?: number;
  /** Expected colour/text zone composition for `image_color_drop` slots. */
  colorZoneExpectation?: {
    scorableZones: number;
    /** Whether at least one `color` zone is required. */
    requireColorZones: boolean;
    /** Whether at least one `text` (word-writing) zone is required. */
    requireTextZones: boolean;
    /** Whether `text` zones are disallowed (e.g. Starters Listening Part 4 is colour-only). */
    disallowTextZones?: boolean;
  };
  /** Expected pin-matching composition for `image_pin_matching` slots. */
  pinMatchingExpectation?: {
    scorablePins: number;
  };
}

/** Canonical specification for one Part of a Cambridge YLE level. */
export interface YlePartFormatSpec {
  id: string;
  level: YleLevelId;
  section: YleSection;
  partNumber: number;
  title: string;
  officialSummary: string;
  /** Number of Question entries in `part.questions`. */
  questionCount: number;
  /** Total scorable items in this Part (5 for interactive canvas tasks with 5 items). */
  scorableItems: number;
  /** Official example items shown on the paper (must not be scored). */
  examplesCount: number;
  /** Whether unused distractors are permitted in this Part. */
  distractorsAllowed: boolean;
  /** Default recommended layout. */
  defaultLayout: SectionLayout;
  /** Default part-level optionStyle when uniform. */
  defaultOptionStyle?: OptionStyle;
  /** Per-question slot specs covering 1..questionCount in order. */
  questionSlots: readonly YleQuestionSlotSpec[];
}

/** Canonical specification for one Cambridge YLE level (2018+ paper-based). */
export interface YleLevelFormatSpec {
  level: YleLevelId;
  templateId: string;
  displayName: string;
  officialSpecUrl: string;
  defaultDurationMin: number;
  listeningDurationMin: number;
  readingWritingDurationMin: number;
  totalParts: number;
  totalScorableItems: number;
  parts: readonly YlePartFormatSpec[];
}

export const YLE_FORMAT_REGISTRY: Record<YleLevelId, YleLevelFormatSpec> = {
  starters: {
    level: "starters",
    templateId: "starters-2018",
    displayName: "Cambridge Pre A1 Starters (Paper-based)",
    officialSpecUrl:
      "https://www.cambridgeenglish.org/exams-and-tests/qualifications/young-learners/paper/starters/format/",
    defaultDurationMin: 40,
    listeningDurationMin: 20,
    readingWritingDurationMin: 20,
    totalParts: 9,
    totalScorableItems: 45,
    parts: [
      {
        id: "l-p1",
        level: "starters",
        section: "listening",
        partNumber: 1,
        title: "Listening - Part 1",
        officialSummary: "Listen and draw lines from names to people in a picture.",
        questionCount: 1,
        scorableItems: 5,
        examplesCount: 1,
        distractorsAllowed: true,
        defaultLayout: "interactive_canvas",
        questionSlots: [
          {
            from: 1,
            to: 1,
            label: "Name-to-person picture matching (5 scored pins)",
            expectedType: "image_pin_matching",
            grading: "auto",
            pinMatchingExpectation: { scorablePins: 5 },
          },
        ],
      },
      {
        id: "l-p2",
        level: "starters",
        section: "listening",
        partNumber: 2,
        title: "Listening - Part 2",
        officialSummary: "Listen and write a name or a number.",
        questionCount: 5,
        scorableItems: 5,
        examplesCount: 2,
        distractorsAllowed: false,
        defaultLayout: "split_media_left",
        questionSlots: [
          {
            from: 1,
            to: 5,
            label: "Name or number input",
            expectedType: "fill_blank",
            grading: "auto",
          },
        ],
      },
      {
        id: "l-p3",
        level: "starters",
        section: "listening",
        partNumber: 3,
        title: "Listening - Part 3",
        officialSummary: "Listen and tick the box (A, B or C).",
        questionCount: 5,
        scorableItems: 5,
        examplesCount: 1,
        distractorsAllowed: false,
        defaultLayout: "question_list",
        defaultOptionStyle: "abc_horizontal",
        questionSlots: [
          {
            from: 1,
            to: 5,
            label: "3-picture multiple choice (A/B/C)",
            expectedType: "mcq",
            mcqOptionCount: 3,
            grading: "auto",
          },
        ],
      },
      {
        id: "l-p4",
        level: "starters",
        section: "listening",
        partNumber: 4,
        title: "Listening - Part 4",
        officialSummary: "Listen and colour objects in a picture.",
        questionCount: 1,
        scorableItems: 5,
        examplesCount: 1,
        distractorsAllowed: true,
        defaultLayout: "interactive_canvas",
        questionSlots: [
          {
            from: 1,
            to: 1,
            label: "Picture colouring (5 colour zones)",
            expectedType: "image_color_drop",
            grading: "auto",
            colorZoneExpectation: {
              scorableZones: 5,
              requireColorZones: true,
              requireTextZones: false,
              disallowTextZones: true,
            },
          },
        ],
      },
      {
        id: "rw-p1",
        level: "starters",
        section: "reading_writing",
        partNumber: 1,
        title: "Reading & Writing - Part 1",
        officialSummary: "Look and read. Put a tick or a cross in the box.",
        questionCount: 5,
        scorableItems: 5,
        examplesCount: 2,
        distractorsAllowed: false,
        defaultLayout: "question_list",
        defaultOptionStyle: "tick_cross_right",
        questionSlots: [
          {
            from: 1,
            to: 5,
            label: "Tick or cross verification",
            expectedType: "true_false",
            grading: "auto",
          },
        ],
      },
      {
        id: "rw-p2",
        level: "starters",
        section: "reading_writing",
        partNumber: 2,
        title: "Reading & Writing - Part 2",
        officialSummary: "Look and read. Write yes or no.",
        questionCount: 5,
        scorableItems: 5,
        examplesCount: 2,
        distractorsAllowed: false,
        defaultLayout: "split_media_left",
        defaultOptionStyle: "yes_no_toggle",
        questionSlots: [
          {
            from: 1,
            to: 5,
            label: "Yes or no picture statement",
            expectedType: "true_false",
            grading: "auto",
          },
        ],
      },
      {
        id: "rw-p3",
        level: "starters",
        section: "reading_writing",
        partNumber: 3,
        title: "Reading & Writing - Part 3",
        officialSummary: "Look at the pictures and letters. Write the words.",
        questionCount: 5,
        scorableItems: 5,
        examplesCount: 1,
        distractorsAllowed: false,
        defaultLayout: "question_list",
        defaultOptionStyle: "unscramble_side",
        questionSlots: [
          {
            from: 1,
            to: 5,
            label: "Unscramble letters spelling",
            expectedType: "fill_blank",
            grading: "auto",
          },
        ],
      },
      {
        id: "rw-p4",
        level: "starters",
        section: "reading_writing",
        partNumber: 4,
        title: "Reading & Writing - Part 4",
        officialSummary: "Read a gapped text and copy words from a picture word box.",
        questionCount: 5,
        scorableItems: 5,
        examplesCount: 1,
        distractorsAllowed: true,
        defaultLayout: "split_media_left",
        defaultOptionStyle: "inline_cloze",
        questionSlots: [
          {
            from: 1,
            to: 5,
            label: "Cloze word copy from picture box",
            expectedType: "fill_blank",
            grading: "auto",
          },
        ],
      },
      {
        id: "rw-p5",
        level: "starters",
        section: "reading_writing",
        partNumber: 5,
        title: "Reading & Writing - Part 5",
        officialSummary: "Look at the three-picture story and write one-word answers.",
        questionCount: 5,
        scorableItems: 5,
        examplesCount: 2,
        distractorsAllowed: false,
        defaultLayout: "paired_scenes",
        questionSlots: [
          {
            from: 1,
            to: 5,
            label: "One-word picture story answer",
            expectedType: "fill_blank",
            grading: "auto",
          },
        ],
      },
    ],
  },

  movers: {
    level: "movers",
    templateId: "movers-2018",
    displayName: "Cambridge A1 Movers (Paper-based)",
    officialSpecUrl:
      "https://www.cambridgeenglish.org/exams-and-tests/qualifications/young-learners/paper/movers/format/",
    defaultDurationMin: 60,
    listeningDurationMin: 25,
    readingWritingDurationMin: 30,
    totalParts: 11,
    totalScorableItems: 60,
    parts: [
      {
        id: "l-p1",
        level: "movers",
        section: "listening",
        partNumber: 1,
        title: "Listening - Part 1",
        officialSummary: "Listen and draw lines from names to people in a picture.",
        questionCount: 1,
        scorableItems: 5,
        examplesCount: 1,
        distractorsAllowed: true,
        defaultLayout: "interactive_canvas",
        questionSlots: [
          {
            from: 1,
            to: 1,
            label: "Name-to-person picture matching (5 scored pins)",
            expectedType: "image_pin_matching",
            grading: "auto",
            pinMatchingExpectation: { scorablePins: 5 },
          },
        ],
      },
      {
        id: "l-p2",
        level: "movers",
        section: "listening",
        partNumber: 2,
        title: "Listening - Part 2",
        officialSummary: "Listen and write a word or number on a form/notes.",
        questionCount: 5,
        scorableItems: 5,
        examplesCount: 1,
        distractorsAllowed: false,
        defaultLayout: "split_media_left",
        questionSlots: [
          {
            from: 1,
            to: 5,
            label: "Form/note completion (word or number)",
            expectedType: "fill_blank",
            grading: "auto",
          },
        ],
      },
      {
        id: "l-p3",
        level: "movers",
        section: "listening",
        partNumber: 3,
        title: "Listening - Part 3",
        officialSummary: "Listen and write a letter (A–H) in each box.",
        questionCount: 5,
        scorableItems: 5,
        examplesCount: 1,
        distractorsAllowed: true,
        defaultLayout: "split_media_left",
        questionSlots: [
          {
            from: 1,
            to: 5,
            label: "Letter matching (A–H)",
            expectedType: "mcq",
            mcqOptionCount: 8,
            grading: "auto",
          },
        ],
      },
      {
        id: "l-p4",
        level: "movers",
        section: "listening",
        partNumber: 4,
        title: "Listening - Part 4",
        officialSummary: "Listen and tick the box (A, B or C).",
        questionCount: 5,
        scorableItems: 5,
        examplesCount: 1,
        distractorsAllowed: false,
        defaultLayout: "split_media_left",
        defaultOptionStyle: "abc_horizontal",
        questionSlots: [
          {
            from: 1,
            to: 5,
            label: "3-picture multiple choice (A/B/C)",
            expectedType: "mcq",
            mcqOptionCount: 3,
            grading: "auto",
          },
        ],
      },
      {
        id: "l-p5",
        level: "movers",
        section: "listening",
        partNumber: 5,
        title: "Listening - Part 5",
        officialSummary: "Listen and colour and write (mixed colouring and word input).",
        questionCount: 1,
        scorableItems: 5,
        examplesCount: 1,
        distractorsAllowed: true,
        defaultLayout: "interactive_canvas",
        questionSlots: [
          {
            from: 1,
            to: 1,
            label: "Mixed picture colouring and word writing (5 scored zones)",
            expectedType: "image_color_drop",
            grading: "auto",
            colorZoneExpectation: {
              scorableZones: 5,
              requireColorZones: true,
              requireTextZones: true,
            },
          },
        ],
      },
      {
        id: "rw-p1",
        level: "movers",
        section: "reading_writing",
        partNumber: 1,
        title: "Reading & Writing - Part 1",
        officialSummary: "Match definitions to labelled pictures and copy the correct word.",
        questionCount: 5,
        scorableItems: 5,
        examplesCount: 1,
        distractorsAllowed: true,
        defaultLayout: "split_media_left",
        questionSlots: [
          {
            from: 1,
            to: 5,
            label: "Word-to-definition matching (copy word)",
            expectedType: "fill_blank",
            grading: "auto",
          },
        ],
      },
      {
        id: "rw-p2",
        level: "movers",
        section: "reading_writing",
        partNumber: 2,
        title: "Reading & Writing - Part 2",
        officialSummary: "Read a short dialogue and choose the best response (A, B or C).",
        questionCount: 6,
        scorableItems: 6,
        examplesCount: 1,
        distractorsAllowed: false,
        defaultLayout: "split_media_left",
        questionSlots: [
          {
            from: 1,
            to: 6,
            label: "Dialogue multiple choice (A/B/C)",
            expectedType: "mcq",
            mcqOptionCount: 3,
            grading: "auto",
          },
        ],
      },
      {
        id: "rw-p3",
        level: "movers",
        section: "reading_writing",
        partNumber: 3,
        title: "Reading & Writing - Part 3",
        officialSummary:
          "Read a story: Q1–5 write missing words from the box; Q6 choose the best title (3 options).",
        questionCount: 6,
        scorableItems: 6,
        examplesCount: 1,
        distractorsAllowed: true,
        defaultLayout: "split_media_left",
        questionSlots: [
          {
            from: 1,
            to: 5,
            label: "Story gap-fill word input from box",
            expectedType: "fill_blank",
            grading: "auto",
          },
          {
            from: 6,
            to: 6,
            label: "Single-choice story title selection (3 options)",
            expectedType: "mcq",
            mcqOptionCount: 3,
            grading: "auto",
          },
        ],
      },
      {
        id: "rw-p4",
        level: "movers",
        section: "reading_writing",
        partNumber: 4,
        title: "Reading & Writing - Part 4",
        officialSummary: "Read a factual text, choose from 3 options per gap and write the word.",
        questionCount: 5,
        scorableItems: 5,
        examplesCount: 1,
        distractorsAllowed: false,
        defaultLayout: "split_media_left",
        questionSlots: [
          {
            from: 1,
            to: 5,
            label: "3-option cloze selection",
            expectedType: "mcq",
            allowedTypes: ["mcq", "fill_blank"],
            mcqOptionCount: 3,
            grading: "auto",
          },
        ],
      },
      {
        id: "rw-p5",
        level: "movers",
        section: "reading_writing",
        partNumber: 5,
        title: "Reading & Writing - Part 5",
        officialSummary: "Read a 3-part picture story and complete sentences using 1–3 words.",
        questionCount: 7,
        scorableItems: 7,
        examplesCount: 2,
        distractorsAllowed: false,
        defaultLayout: "split_media_left",
        questionSlots: [
          {
            from: 1,
            to: 7,
            label: "Story sentence completion (1–3 words)",
            expectedType: "fill_blank",
            grading: "auto",
          },
        ],
      },
      {
        id: "rw-p6",
        level: "movers",
        section: "reading_writing",
        partNumber: 6,
        title: "Reading & Writing - Part 6",
        officialSummary:
          "Look at a picture: Q1–2 complete sentences, Q3–4 short answers, Q5–6 write two open-ended sentences.",
        questionCount: 6,
        scorableItems: 6,
        examplesCount: 2,
        distractorsAllowed: false,
        defaultLayout: "split_media_left",
        questionSlots: [
          {
            from: 1,
            to: 2,
            label: "Sentence completion about the picture",
            expectedType: "fill_blank",
            grading: "auto",
          },
          {
            from: 3,
            to: 4,
            label: "Short answer to question about the picture",
            expectedType: "fill_blank",
            grading: "auto",
          },
          {
            from: 5,
            to: 6,
            label: "Open-ended sentence about the picture (manual grading)",
            expectedType: "fill_blank",
            grading: "manual",
          },
        ],
      },
    ],
  },

  flyers: {
    level: "flyers",
    templateId: "flyers-2018",
    displayName: "Cambridge A2 Flyers (Paper-based)",
    officialSpecUrl:
      "https://www.cambridgeenglish.org/exams-and-tests/qualifications/young-learners/paper/flyers/format/",
    defaultDurationMin: 65,
    listeningDurationMin: 25,
    readingWritingDurationMin: 40,
    totalParts: 12,
    totalScorableItems: 69,
    parts: [
      {
        id: "l-p1",
        level: "flyers",
        section: "listening",
        partNumber: 1,
        title: "Listening - Part 1",
        officialSummary: "Listen and draw lines from names to people in a picture.",
        questionCount: 1,
        scorableItems: 5,
        examplesCount: 1,
        distractorsAllowed: true,
        defaultLayout: "interactive_canvas",
        questionSlots: [
          {
            from: 1,
            to: 1,
            label: "Name-to-person picture matching (5 scored pins)",
            expectedType: "image_pin_matching",
            grading: "auto",
            pinMatchingExpectation: { scorablePins: 5 },
          },
        ],
      },
      {
        id: "l-p2",
        level: "flyers",
        section: "listening",
        partNumber: 2,
        title: "Listening - Part 2",
        officialSummary: "Listen and write a word or number on a form/notes.",
        questionCount: 5,
        scorableItems: 5,
        examplesCount: 1,
        distractorsAllowed: false,
        defaultLayout: "split_media_left",
        questionSlots: [
          {
            from: 1,
            to: 5,
            label: "Form/note completion (word or number)",
            expectedType: "fill_blank",
            grading: "auto",
          },
        ],
      },
      {
        id: "l-p3",
        level: "flyers",
        section: "listening",
        partNumber: 3,
        title: "Listening - Part 3",
        officialSummary: "Listen and write a letter (A–H) in each box.",
        questionCount: 5,
        scorableItems: 5,
        examplesCount: 1,
        distractorsAllowed: true,
        defaultLayout: "split_media_left",
        questionSlots: [
          {
            from: 1,
            to: 5,
            label: "Letter matching (A–H)",
            expectedType: "mcq",
            mcqOptionCount: 8,
            grading: "auto",
          },
        ],
      },
      {
        id: "l-p4",
        level: "flyers",
        section: "listening",
        partNumber: 4,
        title: "Listening - Part 4",
        officialSummary: "Listen and tick the box (A, B or C).",
        questionCount: 5,
        scorableItems: 5,
        examplesCount: 1,
        distractorsAllowed: false,
        defaultLayout: "split_media_left",
        defaultOptionStyle: "abc_horizontal",
        questionSlots: [
          {
            from: 1,
            to: 5,
            label: "3-picture multiple choice (A/B/C)",
            expectedType: "mcq",
            mcqOptionCount: 3,
            grading: "auto",
          },
        ],
      },
      {
        id: "l-p5",
        level: "flyers",
        section: "listening",
        partNumber: 5,
        title: "Listening - Part 5",
        officialSummary: "Listen and colour and write (mixed colouring and word input).",
        questionCount: 1,
        scorableItems: 5,
        examplesCount: 1,
        distractorsAllowed: true,
        defaultLayout: "interactive_canvas",
        questionSlots: [
          {
            from: 1,
            to: 1,
            label: "Mixed picture colouring and word writing (5 scored zones)",
            expectedType: "image_color_drop",
            grading: "auto",
            colorZoneExpectation: {
              scorableZones: 5,
              requireColorZones: true,
              requireTextZones: true,
            },
          },
        ],
      },
      {
        id: "rw-p1",
        level: "flyers",
        section: "reading_writing",
        partNumber: 1,
        title: "Reading & Writing - Part 1",
        officialSummary: "Match 10 definitions to a list of 15 words and write the correct word.",
        questionCount: 10,
        scorableItems: 10,
        examplesCount: 1,
        distractorsAllowed: true,
        defaultLayout: "split_media_left",
        questionSlots: [
          {
            from: 1,
            to: 10,
            label: "Word-to-definition matching (copy word)",
            expectedType: "fill_blank",
            grading: "auto",
          },
        ],
      },
      {
        id: "rw-p2",
        level: "flyers",
        section: "reading_writing",
        partNumber: 2,
        title: "Reading & Writing - Part 2",
        officialSummary: "Read a conversation and choose the best response (A–H).",
        questionCount: 5,
        scorableItems: 5,
        examplesCount: 1,
        distractorsAllowed: true,
        defaultLayout: "split_media_left",
        questionSlots: [
          {
            from: 1,
            to: 5,
            label: "Dialogue response matching (A–H)",
            expectedType: "mcq",
            mcqOptionCount: 8,
            grading: "auto",
          },
        ],
      },
      {
        id: "rw-p3",
        level: "flyers",
        section: "reading_writing",
        partNumber: 3,
        title: "Reading & Writing - Part 3",
        officialSummary:
          "Read a story: Q1–5 write missing words from the box; Q6 choose the best title (3 options).",
        questionCount: 6,
        scorableItems: 6,
        examplesCount: 1,
        distractorsAllowed: true,
        defaultLayout: "split_media_left",
        questionSlots: [
          {
            from: 1,
            to: 5,
            label: "Story gap-fill word input from box",
            expectedType: "fill_blank",
            grading: "auto",
          },
          {
            from: 6,
            to: 6,
            label: "Single-choice story title selection (3 options)",
            expectedType: "mcq",
            mcqOptionCount: 3,
            grading: "auto",
          },
        ],
      },
      {
        id: "rw-p4",
        level: "flyers",
        section: "reading_writing",
        partNumber: 4,
        title: "Reading & Writing - Part 4",
        officialSummary: "Read a factual text, choose from 3 options per gap and write the word.",
        questionCount: 10,
        scorableItems: 10,
        examplesCount: 1,
        distractorsAllowed: false,
        defaultLayout: "split_media_left",
        questionSlots: [
          {
            from: 1,
            to: 10,
            label: "3-option cloze selection",
            expectedType: "mcq",
            allowedTypes: ["mcq", "fill_blank"],
            mcqOptionCount: 3,
            grading: "auto",
          },
        ],
      },
      {
        id: "rw-p5",
        level: "flyers",
        section: "reading_writing",
        partNumber: 5,
        title: "Reading & Writing - Part 5",
        officialSummary: "Read a story and complete sentences using 1–4 words.",
        questionCount: 7,
        scorableItems: 7,
        examplesCount: 2,
        distractorsAllowed: false,
        defaultLayout: "split_media_left",
        questionSlots: [
          {
            from: 1,
            to: 7,
            label: "Story sentence completion (1–4 words)",
            expectedType: "fill_blank",
            grading: "auto",
          },
        ],
      },
      {
        id: "rw-p6",
        level: "flyers",
        section: "reading_writing",
        partNumber: 6,
        title: "Reading & Writing - Part 6",
        officialSummary: "Read a short text (diary/letter) and write one missing word per gap.",
        questionCount: 5,
        scorableItems: 5,
        examplesCount: 1,
        distractorsAllowed: false,
        defaultLayout: "split_media_left",
        questionSlots: [
          {
            from: 1,
            to: 5,
            label: "Open cloze (one word per gap)",
            expectedType: "fill_blank",
            grading: "auto",
          },
        ],
      },
      {
        id: "rw-p7",
        level: "flyers",
        section: "reading_writing",
        partNumber: 7,
        title: "Reading & Writing - Part 7",
        officialSummary: "Look at three pictures and write a story (20 or more words).",
        questionCount: 1,
        scorableItems: 1,
        examplesCount: 0,
        distractorsAllowed: false,
        defaultLayout: "split_media_left",
        defaultOptionStyle: "long_form_writing",
        questionSlots: [
          {
            from: 1,
            to: 1,
            label: "Open-ended picture story writing (20+ words, manual grading)",
            expectedType: "fill_blank",
            grading: "manual",
            expectedOptionStyle: "long_form_writing",
            isLongFormWriting: true,
            minWords: 20,
          },
        ],
      },
    ],
  },
};

export function isYleLevel(level: string | undefined): level is YleLevelId {
  return level === "starters" || level === "movers" || level === "flyers";
}

export function getYleLevelSpec(level: string): YleLevelFormatSpec | undefined {
  return isYleLevel(level) ? YLE_FORMAT_REGISTRY[level] : undefined;
}

export function getYlePartSpec(
  level: string,
  partId: string,
): YlePartFormatSpec | undefined {
  const spec = getYleLevelSpec(level);
  if (!spec) return undefined;
  return spec.parts.find((p) => p.id === partId);
}

/**
 * Resolves the canonical question slot spec for a 1-based question ordinal
 * inside a YLE Part.
 */
export function resolveYleQuestionSlot(
  level: string,
  partId: string,
  questionOrdinal1Based: number,
): YleQuestionSlotSpec | undefined {
  const partSpec = getYlePartSpec(level, partId);
  if (!partSpec) return undefined;
  return partSpec.questionSlots.find(
    (slot) =>
      questionOrdinal1Based >= slot.from && questionOrdinal1Based <= slot.to,
  );
}

/**
 * Infers the appropriate YLE validation mode from exam metadata when no explicit
 * mode is supplied by the caller.
 * - Generated / Simulacrum exams -> "simulacrum"
 * - Partial practice sets (`exam.ui?.practiceMode === "partial"` or `exam.ui?.validationMode === "partial_practice"`) -> "partial_practice"
 * - Everything else -> "full_official"
 */
export function inferYleValidationMode(exam: ExamData): YleValidationMode {
  const explicit = exam.ui?.validationMode;
  if (
    explicit === "full_official" ||
    explicit === "partial_practice" ||
    explicit === "simulacrum"
  ) {
    return explicit;
  }
  if (
    exam.ui?.generated === true ||
    typeof exam.ui?.simulacrumSeed === "string" ||
    /^sim[-_]/i.test(exam.id)
  ) {
    return "simulacrum";
  }
  if (exam.ui?.practiceMode === "partial" || exam.ui?.partialPractice === true) {
    return "partial_practice";
  }
  return "full_official";
}

/**
 * Returns true when a question matches a canonical YLE manual-grading slot
 * (Movers R&W Part 6 Q5–6, Flyers R&W Part 7 Q1).
 */
export function isCanonicalYleManualQuestion(
  level: string,
  part: Pick<ExamPart, "id" | "questions">,
  question: Pick<Question, "id">,
): boolean {
  if (!isYleLevel(level)) return false;
  const idx = part.questions.findIndex((q) => q.id === question.id);
  if (idx < 0) return false;
  const slot = resolveYleQuestionSlot(level, part.id, idx + 1);
  return slot?.grading === "manual";
}
