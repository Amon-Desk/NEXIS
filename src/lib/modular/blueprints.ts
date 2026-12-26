import type { ExamBlueprint } from "./types";

/**
 * Built-in Exam Blueprints for both School and Certificate exams.
 * Blueprints define composition rules only; actual content is resolved from
 * authoritative source ExamData JSONs by the Modular Exam Compiler.
 */

export const BUILTIN_BLUEPRINTS: readonly ExamBlueprint[] = [
  {
    blueprintId: "school-g7-hk1-standard",
    version: 1,
    title: "Global Success 7 · HK1 · Modular Practice Exam",
    description:
      "Hybrid modular Grade 7 Semester 1 exam combining composable language sections with atomic reading passages.",
    category: "school",
    level: "school",
    grade: 7,
    semester: 1,
    curriculum: "Global Success",
    durationMin: 60,
    enabledForGeneration: true,
    parts: [
      {
        id: "part-1-pronunciation",
        title: "Part 1: Pronunciation",
        instruction:
          "Choose the word whose bracketed part is pronounced differently from the others.",
        compositionMode: "composable",
        count: 2,
        compatibilityKeys: ["school:g7:s1:pronunciation:mcq"],
        layout: "question_list",
      },
      {
        id: "part-2-word-stress",
        title: "Part 2: Word Stress",
        instruction:
          "Choose the word that has a different primary stress pattern from the others.",
        compositionMode: "composable",
        count: 2,
        compatibilityKeys: ["school:g7:s1:word-stress:mcq"],
        layout: "question_list",
      },
      {
        id: "part-3-vocab-grammar",
        title: "Part 3: Vocabulary and Grammar",
        instruction:
          "Choose the best option (A, B, C, or D) to complete each sentence or short exchange.",
        compositionMode: "composable",
        count: 12,
        compatibilityKeys: ["school:g7:s1:vocab-grammar:mcq"],
        difficultyMix: { easy: 0.4, medium: 0.6 },
        layout: "question_list",
      },
      {
        id: "part-4-verb-forms",
        title: "Part 4: Verb Forms",
        instruction:
          "Give the correct form of the verb in brackets to complete each sentence.",
        compositionMode: "composable",
        count: 3,
        compatibilityKeys: ["school:g7:s1:verb-forms:fill_blank"],
        layout: "question_list",
      },
      {
        id: "part-5-word-forms",
        title: "Part 5: Word Forms",
        instruction:
          "Give the correct form of the word in brackets to complete each sentence.",
        compositionMode: "composable",
        count: 3,
        compatibilityKeys: ["school:g7:s1:word-forms:fill_blank"],
        layout: "question_list",
      },
      {
        id: "part-6-cloze-reading",
        title: "Part 6: Cloze Reading",
        compositionMode: "atomic",
        count: 1,
        compatibilityKeys: ["school:g7:s1:cloze-reading:atomic"],
      },
      {
        id: "part-7-reading-comprehension",
        title: "Part 7: Reading Comprehension",
        compositionMode: "atomic",
        count: 1,
        compatibilityKeys: ["school:g7:s1:reading-comprehension:atomic"],
      },
      {
        id: "part-8-rearrangement",
        title: "Part 8: Sentence Rearrangement",
        instruction:
          "Rearrange the given words or phrases to make meaningful sentences.",
        compositionMode: "composable",
        count: 4,
        compatibilityKeys: ["school:g7:s1:rearrangement:fill_blank"],
        layout: "question_list",
      },
      {
        id: "part-9-transformation",
        title: "Part 9: Sentence Transformation",
        instruction:
          "Rewrite each sentence so that its meaning stays the same.",
        compositionMode: "composable",
        count: 4,
        compatibilityKeys: ["school:g7:s1:transformation:fill_blank"],
        layout: "question_list",
      },
    ],
  },
  {
    blueprintId: "school-g7-hk2-standard",
    version: 1,
    title: "Global Success 7 · HK2 · Modular Practice Exam",
    description:
      "Hybrid modular Grade 7 Semester 2 exam combining composable language sections with atomic reading passages.",
    category: "school",
    level: "school",
    grade: 7,
    semester: 2,
    curriculum: "Global Success",
    durationMin: 60,
    enabledForGeneration: true,
    parts: [
      {
        id: "part-1-pronunciation",
        title: "Part 1: Pronunciation",
        instruction:
          "Choose the word whose bracketed part is pronounced differently from the others.",
        compositionMode: "composable",
        count: 2,
        compatibilityKeys: ["school:g7:s2:pronunciation:mcq"],
        layout: "question_list",
      },
      {
        id: "part-2-word-stress",
        title: "Part 2: Word Stress",
        instruction:
          "Choose the word that has a different primary stress pattern from the others.",
        compositionMode: "composable",
        count: 2,
        compatibilityKeys: ["school:g7:s2:word-stress:mcq"],
        layout: "question_list",
      },
      {
        id: "part-3-vocab-grammar",
        title: "Part 3: Vocabulary and Grammar",
        instruction:
          "Choose the best option (A, B, C, or D) to complete each sentence or short exchange.",
        compositionMode: "composable",
        count: 12,
        compatibilityKeys: ["school:g7:s2:vocab-grammar:mcq"],
        layout: "question_list",
      },
      {
        id: "part-4-verb-forms",
        title: "Part 4: Verb Forms",
        instruction:
          "Give the correct form of the verb in brackets to complete each sentence.",
        compositionMode: "composable",
        count: 3,
        compatibilityKeys: ["school:g7:s2:verb-forms:fill_blank"],
        layout: "question_list",
      },
      {
        id: "part-5-word-forms",
        title: "Part 5: Word Forms",
        instruction:
          "Give the correct form of the word in brackets to complete each sentence.",
        compositionMode: "composable",
        count: 3,
        compatibilityKeys: ["school:g7:s2:word-forms:fill_blank"],
        layout: "question_list",
      },
      {
        id: "part-6-cloze-reading",
        title: "Part 6: Cloze Reading",
        compositionMode: "atomic",
        count: 1,
        compatibilityKeys: ["school:g7:s2:cloze-reading:atomic"],
      },
      {
        id: "part-7-reading-comprehension",
        title: "Part 7: Reading Comprehension",
        compositionMode: "atomic",
        count: 1,
        compatibilityKeys: ["school:g7:s2:reading-comprehension:atomic"],
      },
      {
        id: "part-8-rearrangement",
        title: "Part 8: Sentence Rearrangement",
        instruction:
          "Rearrange the given words or phrases to make meaningful sentences.",
        compositionMode: "composable",
        count: 4,
        compatibilityKeys: ["school:g7:s2:rearrangement:fill_blank"],
        layout: "question_list",
      },
      {
        id: "part-9-transformation",
        title: "Part 9: Sentence Transformation",
        instruction:
          "Rewrite each sentence so that its meaning stays the same.",
        compositionMode: "composable",
        count: 4,
        compatibilityKeys: ["school:g7:s2:transformation:fill_blank"],
        layout: "question_list",
      },
    ],
  },
  {
    blueprintId: "movers-full-modular",
    version: 1,
    title: "Cambridge Movers · Modular Full Exam",
    description:
      "Assembles a complete Cambridge Movers exam from atomic Listening and Reading & Writing part modules.",
    category: "certificate",
    level: "movers",
    durationMin: 60,
    enabledForGeneration: false,
    parts: [
      { id: "l-p1", title: "Listening - Part 1", compositionMode: "atomic", count: 1, canonicalPartTypes: ["movers.listening.picture-matching"] },
      { id: "l-p2", title: "Listening - Part 2", compositionMode: "atomic", count: 1, canonicalPartTypes: ["movers.listening.note-completion"] },
      { id: "l-p3", title: "Listening - Part 3", compositionMode: "atomic", count: 1, canonicalPartTypes: ["movers.listening.multiple-matching"] },
      { id: "l-p4", title: "Listening - Part 4", compositionMode: "atomic", count: 1, canonicalPartTypes: ["movers.listening.picture-mcq"] },
      { id: "l-p5", title: "Listening - Part 5", compositionMode: "atomic", count: 1, canonicalPartTypes: ["movers.listening.color-and-write"] },
      { id: "rw-p1", title: "Reading & Writing - Part 1", compositionMode: "atomic", count: 1, canonicalPartTypes: ["movers.rw.definition-matching"] },
      { id: "rw-p2", title: "Reading & Writing - Part 2", compositionMode: "atomic", count: 1, canonicalPartTypes: ["movers.rw.dialogue-mcq"] },
      { id: "rw-p3", title: "Reading & Writing - Part 3", compositionMode: "atomic", count: 1, canonicalPartTypes: ["movers.rw.story-cloze"] },
      { id: "rw-p4", title: "Reading & Writing - Part 4", compositionMode: "atomic", count: 1, canonicalPartTypes: ["movers.rw.vocabulary-cloze"] },
      { id: "rw-p5", title: "Reading & Writing - Part 5", compositionMode: "atomic", count: 1, canonicalPartTypes: ["movers.rw.story-completion"] },
      { id: "rw-p6", title: "Reading & Writing - Part 6", compositionMode: "atomic", count: 1, canonicalPartTypes: ["movers.rw.guided-picture-writing"] },
    ],
  },
  {
    blueprintId: "ket-full-modular",
    version: 1,
    title: "Cambridge KET (A2 Key) · Modular Full Exam",
    description:
      "Assembles a complete KET Reading & Writing + Listening exam from atomic canonical part modules.",
    category: "certificate",
    level: "ket",
    durationMin: 90,
    enabledForGeneration: false,
    parts: [
      { id: "rw-p1", title: "Reading & Writing - Part 1", compositionMode: "atomic", count: 1, canonicalPartTypes: ["ket.rw.notice-sign-mcq"] },
      { id: "rw-p2", title: "Reading & Writing - Part 2", compositionMode: "atomic", count: 1, canonicalPartTypes: ["ket.rw.multiple-matching"] },
      { id: "rw-p3", title: "Reading & Writing - Part 3", compositionMode: "atomic", count: 1, canonicalPartTypes: ["ket.rw.reading-comprehension"] },
      { id: "rw-p4", title: "Reading & Writing - Part 4", compositionMode: "atomic", count: 1, canonicalPartTypes: ["ket.rw.vocabulary-cloze"] },
      { id: "rw-p5", title: "Reading & Writing - Part 5", compositionMode: "atomic", count: 1, canonicalPartTypes: ["ket.rw.open-cloze"] },
      { id: "rw-p6", title: "Reading & Writing - Part 6", compositionMode: "atomic", count: 1, canonicalPartTypes: ["ket.rw.short-message"] },
      { id: "rw-p7", title: "Reading & Writing - Part 7", compositionMode: "atomic", count: 1, canonicalPartTypes: ["ket.rw.picture-story"] },
      { id: "l-p1", title: "Listening - Part 1", compositionMode: "atomic", count: 1, canonicalPartTypes: ["ket.listening.picture-mcq"] },
      { id: "l-p2", title: "Listening - Part 2", compositionMode: "atomic", count: 1, canonicalPartTypes: ["ket.listening.note-completion"] },
      { id: "l-p3", title: "Listening - Part 3", compositionMode: "atomic", count: 1, canonicalPartTypes: ["ket.listening.long-dialogue-mcq"] },
      { id: "l-p4", title: "Listening - Part 4", compositionMode: "atomic", count: 1, canonicalPartTypes: ["ket.listening.short-extract-mcq"] },
      { id: "l-p5", title: "Listening - Part 5", compositionMode: "atomic", count: 1, canonicalPartTypes: ["ket.listening.multiple-matching"] },
    ],
  },
];

export function findBuiltinBlueprint(
  blueprintId: string,
): ExamBlueprint | undefined {
  return BUILTIN_BLUEPRINTS.find((bp) => bp.blueprintId === blueprintId);
}

/**
 * Finds an enabled compatible Blueprint for a given exam's scope (used when
 * Test Mode defaults to generated composition). Returns null when no enabled
 * blueprint matches (e.g. Certificate exams prior to format verification).
 */
export function findEnabledBlueprintForScope(scope: {
  category: "certificate" | "school";
  level: string;
  grade?: number;
  semester?: number;
}): ExamBlueprint | null {
  return (
    BUILTIN_BLUEPRINTS.find((bp) => {
      if (!bp.enabledForGeneration) return false;
      if (bp.category !== scope.category || bp.level !== scope.level) {
        return false;
      }
      if (scope.category === "school") {
        return bp.grade === scope.grade && bp.semester === scope.semester;
      }
      return true;
    }) ?? null
  );
}
