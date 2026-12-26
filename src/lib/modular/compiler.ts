import crypto from "node:crypto";
import { validateExamQuestions } from "@/lib/examValidate";
import { questionPointCount } from "@/lib/imageScoring";
import type { ExamData, ExamPart, Question } from "@/types/exam";
import type {
  BlueprintFeasibilityReport,
  BlueprintPartFeasibility,
  BlueprintPartRule,
  EditorialDifficulty,
  ExamBlueprint,
  GeneratedExamInstance,
  PartModuleRecord,
  QuestionBankRecord,
  RegistrySnapshot,
} from "./types";

/**
 * Modular Exam Compiler
 *
 * Resolves an ExamBlueprint + RegistrySnapshot into a valid, self-contained
 * `ExamData` object compatible with the existing NEXIS Exam Engine.
 *
 * - Atomic rules preserve complete part modules (passages, media, coordinates,
 *   audio tracks, layouts, and answer relationships).
 * - Composable rules combine only questions with matching compatibility keys
 *   and renumber questions cleanly.
 * - Every compiled exam is verified through `validateExamQuestions()`.
 */

export interface CompileOptions {
  /** Deterministic seed for reproducible generation; defaults to random hex. */
  seed?: string;
  /** Optional custom generated exam ID (must be URL/file safe). */
  generatedId?: string;
  /** Optional override title for the generated exam. */
  title?: string;
  /**
   * When true, only `auditStatus === "verified"` modules/questions may enter
   * the randomized pool (enforced for official randomized pools).
   */
  requireVerifiedOnly?: boolean;
}

export type CompileOutcome =
  | { ok: true; instance: GeneratedExamInstance }
  | { ok: false; errors: string[] };

/** Mulberry32 deterministic PRNG seeded from an arbitrary string. */
function createSeededRng(seed: string): () => number {
  const hash = crypto.createHash("sha256").update(seed).digest();
  let state = hash.readUInt32LE(0);
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function matchesTaxonomyFilters(
  tags: readonly string[],
  requiredPrefixes?: readonly string[],
  excludedPrefixes?: readonly string[],
): boolean {
  if (requiredPrefixes && requiredPrefixes.length > 0) {
    const hasMatch = requiredPrefixes.some((prefix) =>
      tags.some((tag) => tag === prefix || tag.startsWith(`${prefix}.`)),
    );
    if (!hasMatch) return false;
  }
  if (excludedPrefixes && excludedPrefixes.length > 0) {
    const hasExcluded = excludedPrefixes.some((prefix) =>
      tags.some((tag) => tag === prefix || tag.startsWith(`${prefix}.`)),
    );
    if (hasExcluded) return false;
  }
  return true;
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function selectComposableWithDifficulty(
  candidates: readonly QuestionBankRecord[],
  count: number,
  difficultyMix: Partial<Record<EditorialDifficulty, number>> | undefined,
  rng: () => number,
): QuestionBankRecord[] {
  const shuffled = shuffleWithRng(candidates, rng);
  if (!difficultyMix) return shuffled.slice(0, count);

  const selected: QuestionBankRecord[] = [];
  const used = new Set<string>();

  for (const [diff, weight] of Object.entries(difficultyMix) as Array<
    [EditorialDifficulty, number]
  >) {
    if (!weight || weight <= 0) continue;
    const target = Math.min(count - selected.length, Math.round(count * weight));
    for (const candidate of shuffled) {
      if (selected.length >= count || used.has(candidate.bankId)) continue;
      if (candidate.difficulty !== diff) continue;
      selected.push(candidate);
      used.add(candidate.bankId);
      if (selected.filter((s) => s.difficulty === diff).length >= target) break;
    }
  }

  for (const candidate of shuffled) {
    if (selected.length >= count) break;
    if (used.has(candidate.bankId)) continue;
    selected.push(candidate);
    used.add(candidate.bankId);
  }

  return selected;
}

function filterEligibleAtomicModules(
  blueprint: ExamBlueprint,
  rule: BlueprintPartRule,
  registry: RegistrySnapshot,
  usedModuleIds: Set<string>,
  requireVerifiedOnly: boolean,
): PartModuleRecord[] {
  return registry.modules.filter((mod) => {
    if (usedModuleIds.has(mod.moduleId)) return false;
    if (requireVerifiedOnly && mod.auditStatus !== "verified") return false;
    if (mod.category !== blueprint.category) return false;
    if (mod.level !== blueprint.level) return false;
    if (blueprint.grade !== undefined && mod.grade !== blueprint.grade) return false;
    if (blueprint.semester !== undefined && mod.semester !== blueprint.semester) return false;
    if (mod.compositionMode !== "atomic") return false;

    if (rule.canonicalPartTypes && rule.canonicalPartTypes.length > 0) {
      const canonical =
        mod.profile.profile === "certificate"
          ? mod.profile.canonicalPartType
          : null;
      if (!canonical || !rule.canonicalPartTypes.includes(canonical)) return false;
    }

    if (rule.compatibilityKeys && rule.compatibilityKeys.length > 0) {
      const compatList = mod.profile.blueprintCompatibility;
      const matches = rule.compatibilityKeys.some((key) => compatList.includes(key));
      if (!matches) return false;
    }

    return matchesTaxonomyFilters(
      mod.taxonomyTags,
      rule.requiredTaxonomyPrefixes,
      rule.excludedTaxonomyPrefixes,
    );
  });
}

function filterEligibleComposableQuestions(
  blueprint: ExamBlueprint,
  rule: BlueprintPartRule,
  registry: RegistrySnapshot,
  usedQuestionIds: Set<string>,
  requireVerifiedOnly: boolean,
): QuestionBankRecord[] {
  return registry.questions.filter((q) => {
    if (usedQuestionIds.has(q.bankId)) return false;
    if (requireVerifiedOnly && q.auditStatus !== "verified") return false;
    if (q.category !== blueprint.category) return false;
    if (q.level !== blueprint.level) return false;
    if (blueprint.grade !== undefined && q.grade !== blueprint.grade) return false;
    if (blueprint.semester !== undefined && q.semester !== blueprint.semester) return false;
    if (q.compositionMode !== "composable") return false;

    if (rule.compatibilityKeys && rule.compatibilityKeys.length > 0) {
      if (!q.compatibilityKey || !rule.compatibilityKeys.includes(q.compatibilityKey)) {
        return false;
      }
    }

    return matchesTaxonomyFilters(
      q.taxonomyTags,
      rule.requiredTaxonomyPrefixes,
      rule.excludedTaxonomyPrefixes,
    );
  });
}

/**
 * Evaluates whether the current Question Bank can satisfy every part rule of
 * a Blueprint, reporting exact pool sizes and missing requirements.
 */
export function evaluateBlueprintFeasibility(
  blueprint: ExamBlueprint,
  registry: RegistrySnapshot,
): BlueprintFeasibilityReport {
  const parts: BlueprintPartFeasibility[] = [];
  const missingRequirements: string[] = [];
  const emptySet = new Set<string>();

  for (const rule of blueprint.parts) {
    const requiredCount = rule.compositionMode === "atomic" ? Math.max(1, rule.count) : rule.count;
    const availableCount =
      rule.compositionMode === "atomic"
        ? filterEligibleAtomicModules(blueprint, rule, registry, emptySet, false).length
        : filterEligibleComposableQuestions(blueprint, rule, registry, emptySet, false).length;
    const verifiedAvailableCount =
      rule.compositionMode === "atomic"
        ? filterEligibleAtomicModules(blueprint, rule, registry, emptySet, true).length
        : filterEligibleComposableQuestions(blueprint, rule, registry, emptySet, true).length;

    const feasible = availableCount >= requiredCount;
    const verifiedFeasible = verifiedAvailableCount >= requiredCount;
    const missingReason = !feasible
      ? `Part "${rule.title}" requires ${requiredCount} ${rule.compositionMode === "atomic" ? "atomic module(s)" : "composable question(s)"}, found ${availableCount}.`
      : null;

    if (missingReason) missingRequirements.push(missingReason);

    parts.push({
      partId: rule.id,
      title: rule.title,
      compositionMode: rule.compositionMode,
      requiredCount,
      availableCount,
      verifiedAvailableCount,
      feasible,
      verifiedFeasible,
      missingReason,
    });
  }

  return {
    blueprintId: blueprint.blueprintId,
    feasible: parts.every((p) => p.feasible),
    verifiedPoolFeasible: parts.every((p) => p.verifiedFeasible),
    parts,
    missingRequirements,
  };
}

/**
 * Remaps inline cloze gap numbers in `part.passage`, question prompts (`Gap (23)`),
 * and instruction ranges (`questions 28 to 32`) when a part is renumbered during
 * compilation. Uses collision-free temporary tokens so overlapping ranges stay exact.
 */
function remapPartNumbering(
  part: ExamPart,
  startNumber: number,
): number {
  const mapping: Array<{ oldNum: number; newNum: number }> = [];
  let cursor = startNumber;

  for (const question of part.questions) {
    mapping.push({ oldNum: question.number, newNum: cursor });
    cursor += questionPointCount(question);
  }

  const changed = mapping.some((m) => m.oldNum !== m.newNum);
  const firstOld = mapping[0]?.oldNum;
  const lastOld = mapping[mapping.length - 1]?.oldNum;
  const firstNew = mapping[0]?.newNum;
  const lastNew = mapping[mapping.length - 1]?.newNum;

  // Apply new numbers to questions and remap `(oldNum)` references in prompts.
  for (let i = 0; i < part.questions.length; i += 1) {
    const q = part.questions[i];
    const { oldNum, newNum } = mapping[i];
    q.number = newNum;
    if (oldNum !== newNum && q.prompt.includes(`(${oldNum})`)) {
      q.prompt = q.prompt.replace(
        new RegExp(`\\(${oldNum}\\)`, "g"),
        `(${newNum})`,
      );
    }
  }

  // Collision-free two-pass replacement for inline cloze `(N)` tokens in passage.
  if (changed && part.passage) {
    let passage = part.passage;
    mapping.forEach(({ oldNum }, idx) => {
      passage = passage.replace(
        new RegExp(`\\(${oldNum}\\)`, "g"),
        `__NEXIS_GAP_${idx}__`,
      );
    });
    mapping.forEach(({ newNum }, idx) => {
      passage = passage.replace(
        new RegExp(`__NEXIS_GAP_${idx}__`, "g"),
        `(${newNum})`,
      );
    });
    part.passage = passage;
  }

  // Remap instruction range text like "questions 28 to 32" if it matched the old bounds.
  if (
    changed &&
    firstOld !== undefined &&
    lastOld !== undefined &&
    firstNew !== undefined &&
    lastNew !== undefined &&
    part.instruction
  ) {
    part.instruction = part.instruction.replace(
      new RegExp(`\\b(questions?\\s+)${firstOld}(\\s*(?:to|[-–])\\s*)${lastOld}\\b`, "i"),
      `$1${firstNew}$2${lastNew}`,
    );
  }

  return cursor;
}

function resolveAtomicRule(
  blueprint: ExamBlueprint,
  rule: BlueprintPartRule,
  registry: RegistrySnapshot,
  usedModuleIds: Set<string>,
  requireVerifiedOnly: boolean,
  rng: () => number,
): { part: ExamPart; module: PartModuleRecord; questionBankIds: string[] } | { error: string } {
  const eligible = filterEligibleAtomicModules(
    blueprint,
    rule,
    registry,
    usedModuleIds,
    requireVerifiedOnly,
  );

  if (eligible.length === 0) {
    return {
      error: `Blueprint "${blueprint.blueprintId}" part "${rule.id}": no eligible ${requireVerifiedOnly ? "verified " : ""}atomic module found.`,
    };
  }

  const chosen = shuffleWithRng(eligible, rng)[0];
  const sourceKey = `${chosen.source.level}:${chosen.source.examId}`;
  const sourceEntry = registry.sourceExams.get(sourceKey);
  const sourcePart = sourceEntry?.exam.parts.find(
    (p) => p.id === chosen.source.partId,
  );

  if (!sourceEntry || !sourcePart) {
    return {
      error: `Blueprint "${blueprint.blueprintId}" part "${rule.id}": source part "${chosen.moduleId}" could not be resolved.`,
    };
  }

  const clonedPart = cloneJson(sourcePart);
  clonedPart.id = rule.id;
  clonedPart.title = rule.title;

  // Preserve audio provenance when mixing atomic listening modules from different source exams.
  const isListening =
    chosen.mediaDependencies.audioPaths.length > 0 && !clonedPart.audioPath;
  if (isListening && sourceEntry.exam.audioPath) {
    clonedPart.audioPath = sourceEntry.exam.audioPath;
  }

  // Namespace question IDs to guarantee uniqueness while preserving original source references.
  clonedPart.questions = clonedPart.questions.map((q, idx) => ({
    ...q,
    id: `${rule.id}-q${idx + 1}`,
    ui: { ...(q.ui ?? {}), sourceBankId: `${chosen.moduleId}:${q.id}` },
  }));

  const questionBankIds = registry.questions
    .filter((q) => q.moduleId === chosen.moduleId)
    .map((q) => q.bankId);

  return { part: clonedPart, module: chosen, questionBankIds };
}

function resolveComposableRule(
  blueprint: ExamBlueprint,
  rule: BlueprintPartRule,
  registry: RegistrySnapshot,
  usedQuestionIds: Set<string>,
  requireVerifiedOnly: boolean,
  rng: () => number,
): { part: ExamPart; questions: QuestionBankRecord[] } | { error: string } {
  const eligible = filterEligibleComposableQuestions(
    blueprint,
    rule,
    registry,
    usedQuestionIds,
    requireVerifiedOnly,
  );

  if (eligible.length < rule.count) {
    return {
      error: `Blueprint "${blueprint.blueprintId}" part "${rule.id}": required ${rule.count} ${requireVerifiedOnly ? "verified " : ""}composable questions, found only ${eligible.length}.`,
    };
  }

  const chosen = selectComposableWithDifficulty(
    eligible,
    rule.count,
    rule.difficultyMix,
    rng,
  );

  const resolvedQuestions: Question[] = [];
  let fallbackInstruction = rule.instruction ?? "";

  for (let i = 0; i < chosen.length; i += 1) {
    const record = chosen[i];
    const sourceKey = `${record.source.level}:${record.source.examId}`;
    const sourceEntry = registry.sourceExams.get(sourceKey);
    const sourcePart = sourceEntry?.exam.parts.find(
      (p) => p.id === record.source.partId,
    );
    const sourceQuestion = sourcePart?.questions.find(
      (q) => q.id === record.source.questionId,
    );

    if (!sourcePart || !sourceQuestion) {
      return {
        error: `Blueprint "${blueprint.blueprintId}" part "${rule.id}": could not resolve question "${record.bankId}".`,
      };
    }

    if (!fallbackInstruction) {
      fallbackInstruction = sourcePart.instruction;
    }

    const cloned = cloneJson(sourceQuestion);
    cloned.id = `${rule.id}-q${i + 1}`;
    cloned.ui = { ...(cloned.ui ?? {}), sourceBankId: record.bankId };
    resolvedQuestions.push(cloned);
  }

  const composedPart: ExamPart = {
    id: rule.id,
    title: rule.title,
    instruction: fallbackInstruction || "Complete the questions below.",
    layout: rule.layout ?? "question_list",
    ...(rule.optionStyle ? { optionStyle: rule.optionStyle } : {}),
    questions: resolvedQuestions,
  };

  return { part: composedPart, questions: chosen };
}

/**
 * Compiles an ExamBlueprint against a RegistrySnapshot into an immutable
 * GeneratedExamInstance whose `resolvedExam` is validated for the Exam Engine.
 */
export function compileExamFromBlueprint(
  blueprint: ExamBlueprint,
  registry: RegistrySnapshot,
  options: CompileOptions = {},
): CompileOutcome {
  const seed = options.seed ?? crypto.randomBytes(6).toString("hex");
  const requireVerifiedOnly = options.requireVerifiedOnly ?? false;
  const rng = createSeededRng(`${blueprint.blueprintId}:${blueprint.version}:${seed}`);
  const generatedId =
    options.generatedId ??
    `gen-${blueprint.blueprintId}-${seed.slice(0, 8).toLowerCase()}`;

  const usedModuleIds = new Set<string>();
  const usedQuestionIds = new Set<string>();
  const sourceExamIds = new Set<string>();
  const sourceModuleIds = new Set<string>();
  const sourceQuestionBankIds: string[] = [];
  const compiledParts: ExamPart[] = [];
  const errors: string[] = [];

  for (const rule of blueprint.parts) {
    if (rule.compositionMode === "atomic") {
      const res = resolveAtomicRule(
        blueprint,
        rule,
        registry,
        usedModuleIds,
        requireVerifiedOnly,
        rng,
      );
      if ("error" in res) {
        errors.push(res.error);
        continue;
      }
      usedModuleIds.add(res.module.moduleId);
      sourceModuleIds.add(res.module.moduleId);
      sourceExamIds.add(res.module.source.examId);
      sourceQuestionBankIds.push(...res.questionBankIds);
      compiledParts.push(res.part);
    } else {
      const res = resolveComposableRule(
        blueprint,
        rule,
        registry,
        usedQuestionIds,
        requireVerifiedOnly,
        rng,
      );
      if ("error" in res) {
        errors.push(res.error);
        continue;
      }
      for (const q of res.questions) {
        usedQuestionIds.add(q.bankId);
        sourceModuleIds.add(q.moduleId);
        sourceExamIds.add(q.source.examId);
        sourceQuestionBankIds.push(q.bankId);
      }
      compiledParts.push(res.part);
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  // Sequential question numbering + inline cloze & instruction range remapping.
  let runningNumber = 1;
  for (const part of compiledParts) {
    runningNumber = remapPartNumbering(part, runningNumber);
  }

  const resolvedExam: ExamData = {
    id: generatedId,
    level: blueprint.level,
    category: blueprint.category,
    ...(blueprint.category === "school" && blueprint.grade
      ? { grade: blueprint.grade }
      : {}),
    ...(blueprint.category === "school" && blueprint.semester
      ? { semester: blueprint.semester }
      : {}),
    title: options.title ?? blueprint.title,
    durationMin: blueprint.durationMin,
    status: "published",
    parts: compiledParts,
  };

  // Guarantee 100% compatibility with the existing Exam Engine & grading rules.
  const validationErrors = validateExamQuestions(resolvedExam);
  if (validationErrors.length > 0) {
    return {
      ok: false,
      errors: validationErrors.map((msg) => `Validation failed: ${msg}`),
    };
  }

  return {
    ok: true,
    instance: {
      generatedId,
      level: blueprint.level,
      category: blueprint.category,
      blueprintId: blueprint.blueprintId,
      blueprintVersion: blueprint.version,
      provenance: {
        blueprintId: blueprint.blueprintId,
        blueprintVersion: blueprint.version,
        seed,
        generatedAt: new Date().toISOString(),
        sourceExamIds: [...sourceExamIds],
        sourceModuleIds: [...sourceModuleIds],
        sourceQuestionBankIds,
      },
      resolvedExam,
    },
  };
}
