import type { ExamBlueprint } from "./types";

/**
 * Built-in Exam Blueprints for Certificate exams.
 * Blueprints define composition rules only; actual content is resolved from
 * authoritative source ExamData JSONs by the Modular Exam Compiler.
 */

export const BUILTIN_BLUEPRINTS: readonly ExamBlueprint[] = [
  {
    blueprintId: "movers-full-modular",
    version: 1,
    title: "Cambridge Movers · Modular Full Exam",
    description:
      "Assembles a complete Cambridge Movers exam from one indivisible Listening paper bundle and compatible Reading & Writing part modules.",
    category: "certificate",
    level: "movers",
    durationMin: 60,
    enabledForGeneration: false,
    parts: [
      {
        id: "listening-paper",
        title: "Listening Paper (Parts 1–5)",
        compositionMode: "atomic",
        dependencyScope: "paper",
        count: 1,
        canonicalPaperTypes: ["movers.listening.full-paper"],
        expectedPartCount: 5,
        expectedCanonicalPartTypes: [
          "movers.listening.picture-matching",
          "movers.listening.note-completion",
          "movers.listening.multiple-matching",
          "movers.listening.picture-mcq",
          "movers.listening.color-and-write",
        ],
      },
      { id: "rw-p1", title: "Reading & Writing - Part 1", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["movers.rw.definition-matching"] },
      { id: "rw-p2", title: "Reading & Writing - Part 2", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["movers.rw.dialogue-mcq"] },
      { id: "rw-p3", title: "Reading & Writing - Part 3", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["movers.rw.story-cloze"] },
      { id: "rw-p4", title: "Reading & Writing - Part 4", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["movers.rw.vocabulary-cloze"] },
      { id: "rw-p5", title: "Reading & Writing - Part 5", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["movers.rw.story-completion"] },
      { id: "rw-p6", title: "Reading & Writing - Part 6", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["movers.rw.guided-picture-writing"] },
    ],
  },
  {
    blueprintId: "ket-full-modular",
    version: 1,
    title: "Cambridge KET (A2 Key) · Modular Full Exam",
    description:
      "Assembles a complete KET exam from compatible Reading & Writing part modules and one indivisible Listening paper bundle.",
    category: "certificate",
    level: "ket",
    durationMin: 90,
    enabledForGeneration: false,
    parts: [
      { id: "rw-p1", title: "Reading & Writing - Part 1", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["ket.rw.notice-sign-mcq"] },
      { id: "rw-p2", title: "Reading & Writing - Part 2", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["ket.rw.multiple-matching"] },
      { id: "rw-p3", title: "Reading & Writing - Part 3", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["ket.rw.reading-comprehension"] },
      { id: "rw-p4", title: "Reading & Writing - Part 4", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["ket.rw.vocabulary-cloze"] },
      { id: "rw-p5", title: "Reading & Writing - Part 5", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["ket.rw.open-cloze"] },
      { id: "rw-p6", title: "Reading & Writing - Part 6", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["ket.rw.short-message"] },
      { id: "rw-p7", title: "Reading & Writing - Part 7", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["ket.rw.picture-story"] },
      {
        id: "listening-paper",
        title: "Listening Paper (Parts 1–5)",
        compositionMode: "atomic",
        dependencyScope: "paper",
        count: 1,
        canonicalPaperTypes: ["ket.listening.full-paper"],
        expectedPartCount: 5,
        expectedCanonicalPartTypes: [
          "ket.listening.picture-mcq",
          "ket.listening.note-completion",
          "ket.listening.long-dialogue-mcq",
          "ket.listening.short-extract-mcq",
          "ket.listening.multiple-matching",
        ],
      },
    ],
  },
  {
    blueprintId: "starters-full-modular",
    version: 1,
    title: "Cambridge Starters · Modular Full Exam",
    description:
      "Assembles a complete Cambridge Starters exam from one indivisible Listening paper bundle and compatible Reading & Writing part modules.",
    category: "certificate",
    level: "starters",
    durationMin: 40,
    enabledForGeneration: false,
    parts: [
      {
        id: "listening-paper",
        title: "Listening Paper (Parts 1–4)",
        compositionMode: "atomic",
        dependencyScope: "paper",
        count: 1,
        canonicalPaperTypes: ["starters.listening.full-paper"],
        expectedPartCount: 4,
        expectedCanonicalPartTypes: [
          "starters.listening.picture-matching",
          "starters.listening.note-completion",
          "starters.listening.picture-mcq",
          "starters.listening.color-and-write",
        ],
      },
      { id: "rw-p1", title: "Reading & Writing - Part 1", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["starters.rw.picture-tick-cross"] },
      { id: "rw-p2", title: "Reading & Writing - Part 2", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["starters.rw.picture-yes-no"] },
      { id: "rw-p3", title: "Reading & Writing - Part 3", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["starters.rw.word-unscramble"] },
      { id: "rw-p4", title: "Reading & Writing - Part 4", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["starters.rw.picture-cloze"] },
      { id: "rw-p5", title: "Reading & Writing - Part 5", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["starters.rw.story-picture-questions"] },
    ],
  },
  {
    blueprintId: "flyers-full-modular",
    version: 1,
    title: "Cambridge Flyers · Modular Full Exam",
    description:
      "Assembles a complete Cambridge Flyers exam from one indivisible Listening paper bundle and compatible Reading & Writing part modules.",
    category: "certificate",
    level: "flyers",
    durationMin: 65,
    enabledForGeneration: false,
    parts: [
      {
        id: "listening-paper",
        title: "Listening Paper (Parts 1–5)",
        compositionMode: "atomic",
        dependencyScope: "paper",
        count: 1,
        canonicalPaperTypes: ["flyers.listening.full-paper"],
        expectedPartCount: 5,
        expectedCanonicalPartTypes: [
          "flyers.listening.picture-matching",
          "flyers.listening.note-completion",
          "flyers.listening.multiple-matching",
          "flyers.listening.picture-mcq",
          "flyers.listening.color-and-write",
        ],
      },
      { id: "rw-p1", title: "Reading & Writing - Part 1", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["flyers.rw.definition-matching"] },
      { id: "rw-p2", title: "Reading & Writing - Part 2", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["flyers.rw.dialogue-completion"] },
      { id: "rw-p3", title: "Reading & Writing - Part 3", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["flyers.rw.story-cloze"] },
      { id: "rw-p4", title: "Reading & Writing - Part 4", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["flyers.rw.grammar-cloze"] },
      { id: "rw-p5", title: "Reading & Writing - Part 5", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["flyers.rw.story-completion"] },
      { id: "rw-p6", title: "Reading & Writing - Part 6", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["flyers.rw.open-cloze"] },
      { id: "rw-p7", title: "Reading & Writing - Part 7", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["flyers.rw.picture-story"] },
    ],
  },
  {
    blueprintId: "ielts-full-modular",
    version: 1,
    title: "IELTS Academic · Modular Full Exam",
    description:
      "Assembles a complete IELTS exam from one indivisible Listening paper bundle, three Reading passages, and two Writing tasks.",
    category: "certificate",
    level: "ielts",
    durationMin: 150,
    enabledForGeneration: false,
    parts: [
      {
        id: "listening-paper",
        title: "Listening Paper (Parts 1–4)",
        compositionMode: "atomic",
        dependencyScope: "paper",
        count: 1,
        canonicalPaperTypes: ["ielts.listening.full-paper"],
        expectedPartCount: 4,
        expectedCanonicalPartTypes: [
          "ielts.listening.part-1",
          "ielts.listening.part-2",
          "ielts.listening.part-3",
          "ielts.listening.part-4",
        ],
      },
      { id: "r-p1", title: "Reading - Passage 1", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["ielts.reading.passage-1"] },
      { id: "r-p2", title: "Reading - Passage 2", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["ielts.reading.passage-2"] },
      { id: "r-p3", title: "Reading - Passage 3", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["ielts.reading.passage-3"] },
      { id: "w-t1", title: "Writing - Task 1", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["ielts.writing.task-1"] },
      { id: "w-t2", title: "Writing - Task 2", compositionMode: "atomic", dependencyScope: "part", count: 1, canonicalPartTypes: ["ielts.writing.task-2"] },
    ],
  },
];

export function findBuiltinBlueprint(
  blueprintId: string,
): ExamBlueprint | undefined {
  return BUILTIN_BLUEPRINTS.find((bp) => bp.blueprintId === blueprintId);
}

/**
 * Finds the matching Blueprint for a certificate level (regardless of whether
 * `enabledForGeneration` is true), used to display scope metadata and
 * evaluate SIMULACRUM availability.
 */
export function findBlueprintForScope(scope: {
  level: string;
}): ExamBlueprint | null {
  return (
    BUILTIN_BLUEPRINTS.find(
      (bp) => bp.category === "certificate" && bp.level === scope.level,
    ) ?? null
  );
}

/**
 * Finds an enabled compatible Blueprint for a given certificate level.
 */
export function findEnabledBlueprintForScope(scope: {
  level: string;
}): ExamBlueprint | null {
  const bp = findBlueprintForScope(scope);
  return bp && bp.enabledForGeneration ? bp : null;
}

/**
 * Computes the expected total question count for a Blueprint by summing
 * composable rule counts and resolving atomic part counts from eligible
 * modules in the registry (when provided).
 */
export function estimateBlueprintQuestionCount(
  blueprint: ExamBlueprint,
  modules?: readonly {
    category: string;
    level: string;
    compositionMode: string;
    questionCount: number;
    profile: {
      profile: "certificate";
      canonicalPartType: string;
      blueprintCompatibility: string[];
    };
  }[],
  paperModules?: readonly {
    category: string;
    level: string;
    canonicalPaperType: string;
    questionCount: number;
    totalPoints: number;
  }[],
): number {
  let total = 0;
  for (const rule of blueprint.parts) {
    if (rule.dependencyScope === "paper") {
      const matchingPaper = paperModules?.find((pm) => {
        if (pm.category !== blueprint.category || pm.level !== blueprint.level) {
          return false;
        }
        if (rule.canonicalPaperTypes && rule.canonicalPaperTypes.length > 0) {
          return rule.canonicalPaperTypes.includes(pm.canonicalPaperType);
        }
        return true;
      });
      total +=
        (matchingPaper?.totalPoints ?? matchingPaper?.questionCount ?? 25) *
        Math.max(1, rule.count);
      continue;
    }

    if (rule.compositionMode === "composable") {
      total += rule.count;
      continue;
    }

    const matchingMod = modules?.find((mod) => {
      if (mod.compositionMode !== "atomic") return false;
      if (mod.category !== blueprint.category || mod.level !== blueprint.level) {
        return false;
      }
      if (rule.canonicalPartTypes && rule.canonicalPartTypes.length > 0) {
        if (!rule.canonicalPartTypes.includes(mod.profile.canonicalPartType)) {
          return false;
        }
      }
      if (rule.compatibilityKeys && rule.compatibilityKeys.length > 0) {
        const matches = rule.compatibilityKeys.some((k) =>
          mod.profile.blueprintCompatibility.includes(k),
        );
        if (!matches) return false;
      }
      return true;
    });

    total += (matchingMod?.questionCount ?? 5) * Math.max(1, rule.count);
  }
  return total;
}
