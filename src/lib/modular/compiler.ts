import crypto from "node:crypto";
import { validateExamQuestions } from "@/lib/examValidate";
import { questionPointCount } from "@/lib/imageScoring";
import { isYleLevel, validateYleExamFormat } from "@/lib/yle";
import type { ExamData, ExamPart, Question } from "@/types/exam";
import { deriveScopedBlueprint } from "./skillScopes";
import { isListeningOrAudioPart } from "./tagger";
import { isValidTaxonomyId } from "./taxonomy";
import {
  normalizeSourceWeight,
  type BlueprintFeasibilityReport,
  type BlueprintPartFeasibility,
  type BlueprintPartRule,
  type DependencyScope,
  type EditorialDifficulty,
  type ExamBlueprint,
  type GeneratedExamInstance,
  type PaperModuleRecord,
  type PartModuleRecord,
  type QuestionBankRecord,
  type RegistrySnapshot,
  type SimulacrumAvailabilityState,
  type SkillScope,
  type SourceWeight,
  type TeacherDropProfileConfig,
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
  /**
   * Optional Teacher Drop Profile restricting excluded sources (weight 0) and
   * applying source-level selection weights (1 = Normal, 2 = Preferred).
   * Never overrides Blueprint structure, verification, or dependency rules.
   */
  dropProfile?: TeacherDropProfileConfig | null;
  /**
   * Optional list of recently used source exam IDs (soft anti-repeat preference
   * applied only when sufficient alternative sources exist).
   */
  recentSourceExamIds?: readonly string[];
  /**
   * Optional Certificate-exclusive skill scope (e.g. `"listening"`, `"reading_writing"`).
   * Defaults to `"full"`. Rejected if unsupported for the blueprint (including all School exams).
   */
  skillScope?: SkillScope;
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

/**
 * Resolves the effective selection weight for a source examination:
 * - Anonymous Run (`dropProfile` is null/undefined): returns `1` (globally eligible).
 * - Teacher-Directed Run (`dropProfile` is provided): enforces strict sparse
 *   allowlist semantics — unlisted sources default to `0` (OFF / excluded),
 *   ON = `1`, PRIORITY = `3` (legacy `2` normalized to `3`).
 */
export function resolveSourceWeight(
  source: { level: string; examId: string },
  dropProfile?: TeacherDropProfileConfig | null,
): SourceWeight {
  if (!dropProfile) return 1;
  const sourceKey = `${source.level}:${source.examId}`;
  const raw =
    dropProfile.sourceWeights[sourceKey] ??
    dropProfile.sourceWeights[source.examId];
  return normalizeSourceWeight(raw);
}

/**
 * Selects one item using source-level weighted random sampling:
 * 1. Groups eligible candidates by canonical `sourceKey` (`${level}:${examId}`).
 * 2. Assigns each source its configured weight (1 = Normal, 2 = Preferred),
 *    normalized per source so a source with more modules/questions never gets
 *    unintentionally multiplied probability.
 * 3. Applies a gentle anti-repeat factor (0.5x) to recently used sources ONLY
 *    when non-recent eligible sources also exist.
 * 4. Draws one source proportional to its weight, then uniformly draws one
 *    candidate from that source.
 */
function pickWeightedBySource<T>(
  candidates: readonly T[],
  getSource: (item: T) => { level: string; examId: string },
  dropProfile: TeacherDropProfileConfig | null | undefined,
  rng: () => number,
  recentSourceExamIds?: ReadonlySet<string>,
): T {
  const bySource = new Map<
    string,
    { source: { level: string; examId: string }; items: T[] }
  >();
  for (const item of candidates) {
    const src = getSource(item);
    const key = `${src.level}:${src.examId}`;
    const bucket = bySource.get(key);
    if (bucket) {
      bucket.items.push(item);
    } else {
      bySource.set(key, { source: src, items: [item] });
    }
  }

  const groups = [...bySource.values()];
  const hasNonRecent =
    Boolean(recentSourceExamIds && recentSourceExamIds.size > 0) &&
    groups.some((g) => !recentSourceExamIds!.has(g.source.examId));

  let totalWeight = 0;
  const weightedGroups = groups.map((group) => {
    const baseWeight = resolveSourceWeight(group.source, dropProfile);
    const antiRepeatFactor =
      hasNonRecent && recentSourceExamIds?.has(group.source.examId) ? 0.5 : 1;
    const effectiveWeight = Math.max(0, baseWeight * antiRepeatFactor);
    totalWeight += effectiveWeight;
    return { group, effectiveWeight };
  });

  if (totalWeight <= 0) {
    const fallbackGroup = groups[Math.floor(rng() * groups.length)];
    return fallbackGroup.items[Math.floor(rng() * fallbackGroup.items.length)];
  }

  let cursor = rng() * totalWeight;
  let chosenGroup = weightedGroups[weightedGroups.length - 1].group;
  for (const entry of weightedGroups) {
    cursor -= entry.effectiveWeight;
    if (cursor < 0) {
      chosenGroup = entry.group;
      break;
    }
  }

  const itemIndex = Math.floor(rng() * chosenGroup.items.length);
  return chosenGroup.items[itemIndex];
}

function selectComposableWithDifficulty(
  candidates: readonly QuestionBankRecord[],
  count: number,
  difficultyMix: Partial<Record<EditorialDifficulty, number>> | undefined,
  rng: () => number,
  dropProfile?: TeacherDropProfileConfig | null,
  recentSourceExamIds?: ReadonlySet<string>,
): QuestionBankRecord[] {
  const hasWeightsOrAntiRepeat =
    Boolean(dropProfile && Object.keys(dropProfile.sourceWeights).length > 0) ||
    Boolean(recentSourceExamIds && recentSourceExamIds.size > 0);

  if (!hasWeightsOrAntiRepeat) {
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

  // Source-normalized weighted sampling without replacement:
  // Each draw picks a source proportional to its configured weight (1 or 2)
  // rather than its raw question count, then selects uniformly within that source.
  const selected: QuestionBankRecord[] = [];
  const used = new Set<string>();

  const drawFromPool = (pool: readonly QuestionBankRecord[], targetAdds: number) => {
    let added = 0;
    while (added < targetAdds && selected.length < count) {
      const remaining = pool.filter((q) => !used.has(q.bankId));
      if (remaining.length === 0) break;
      const picked = pickWeightedBySource(
        remaining,
        (q) => q.source,
        dropProfile,
        rng,
        recentSourceExamIds,
      );
      used.add(picked.bankId);
      selected.push(picked);
      added += 1;
    }
  };

  if (difficultyMix) {
    for (const [diff, weight] of Object.entries(difficultyMix) as Array<
      [EditorialDifficulty, number]
    >) {
      if (!weight || weight <= 0) continue;
      const target = Math.min(count - selected.length, Math.round(count * weight));
      if (target <= 0) continue;
      const bucket = candidates.filter((c) => c.difficulty === diff);
      drawFromPool(bucket, target);
    }
  }

  if (selected.length < count) {
    drawFromPool(candidates, count - selected.length);
  }

  return selected;
}

function resolveRuleScope(rule: BlueprintPartRule): DependencyScope {
  if (rule.dependencyScope) return rule.dependencyScope;
  return rule.compositionMode === "composable" ? "question" : "part";
}

function filterEligiblePaperModules(
  blueprint: ExamBlueprint,
  rule: BlueprintPartRule,
  registry: RegistrySnapshot,
  usedPaperModuleIds: Set<string>,
  requireVerifiedOnly: boolean,
  dropProfile?: TeacherDropProfileConfig | null,
): PaperModuleRecord[] {
  return registry.paperModules.filter((paper) => {
    if (usedPaperModuleIds.has(paper.paperModuleId)) return false;
    if (requireVerifiedOnly && paper.auditStatus !== "verified") return false;
    if (paper.category !== blueprint.category) return false;
    if (paper.level !== blueprint.level) return false;
    if (paper.mediaDependencies.audioDependencyType === "uncertain") return false;
    if (paper.partIds.length === 0) return false;
    if (resolveSourceWeight(paper.source, dropProfile) === 0) return false;

    if (rule.canonicalPaperTypes && rule.canonicalPaperTypes.length > 0) {
      if (!rule.canonicalPaperTypes.includes(paper.canonicalPaperType)) {
        return false;
      }
    }

    if (
      rule.expectedPartCount !== undefined &&
      paper.partCount !== rule.expectedPartCount
    ) {
      return false;
    }

    if (
      rule.expectedCanonicalPartTypes &&
      rule.expectedCanonicalPartTypes.length > 0
    ) {
      if (
        paper.canonicalPartTypes.length !==
        rule.expectedCanonicalPartTypes.length
      ) {
        return false;
      }
      for (let i = 0; i < rule.expectedCanonicalPartTypes.length; i += 1) {
        if (paper.canonicalPartTypes[i] !== rule.expectedCanonicalPartTypes[i]) {
          return false;
        }
      }
    }

    return matchesTaxonomyFilters(
      paper.taxonomyTags,
      rule.requiredTaxonomyPrefixes,
      rule.excludedTaxonomyPrefixes,
    );
  });
}

function filterEligibleAtomicModules(
  blueprint: ExamBlueprint,
  rule: BlueprintPartRule,
  registry: RegistrySnapshot,
  usedModuleIds: Set<string>,
  requireVerifiedOnly: boolean,
  dropProfile?: TeacherDropProfileConfig | null,
): PartModuleRecord[] {
  return registry.modules.filter((mod) => {
    if (usedModuleIds.has(mod.moduleId)) return false;
    // Paper-level precedence: a Part belonging to a paper-level dependency
    // bundle MUST NOT be independently selected by the general Part generator
    // unless independent part composition has been explicitly verified.
    if (
      mod.dependencyScope === "paper" &&
      !mod.mediaDependencies.independentPartVerified
    ) {
      return false;
    }
    if (requireVerifiedOnly && mod.auditStatus !== "verified") return false;
    if (mod.category !== blueprint.category) return false;
    if (mod.level !== blueprint.level) return false;
    if (blueprint.grade !== undefined && mod.grade !== blueprint.grade) return false;
    if (blueprint.semester !== undefined && mod.semester !== blueprint.semester) return false;
    if (mod.compositionMode !== "atomic") return false;
    if (resolveSourceWeight(mod.source, dropProfile) === 0) return false;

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
  dropProfile?: TeacherDropProfileConfig | null,
): QuestionBankRecord[] {
  return registry.questions.filter((q) => {
    if (usedQuestionIds.has(q.bankId)) return false;
    if (q.dependencyScope !== "question" || q.paperModuleId !== null) return false;
    if (requireVerifiedOnly && q.auditStatus !== "verified") return false;
    if (q.category !== blueprint.category) return false;
    if (q.level !== blueprint.level) return false;
    if (blueprint.grade !== undefined && q.grade !== blueprint.grade) return false;
    if (blueprint.semester !== undefined && q.semester !== blueprint.semester) return false;
    if (q.compositionMode !== "composable") return false;
    if (resolveSourceWeight(q.source, dropProfile) === 0) return false;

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
 * Validates the structural configuration of an ExamBlueprint independent of
 * current Question Bank pool capacity.
 */
export function validateBlueprintConfiguration(
  blueprint: ExamBlueprint,
): string[] {
  const errors: string[] = [];
  if (!blueprint.blueprintId || !blueprint.blueprintId.trim()) {
    errors.push("Blueprint is missing a valid blueprintId.");
  }
  if (!Number.isInteger(blueprint.version) || blueprint.version < 1) {
    errors.push(`Blueprint "${blueprint.blueprintId}" has invalid version (${String(blueprint.version)}).`);
  }
  if (!Number.isFinite(blueprint.durationMin) || blueprint.durationMin <= 0) {
    errors.push(`Blueprint "${blueprint.blueprintId}" has invalid durationMin (${String(blueprint.durationMin)}).`);
  }
  if (!Array.isArray(blueprint.parts) || blueprint.parts.length === 0) {
    errors.push(`Blueprint "${blueprint.blueprintId}" must define at least one part rule.`);
    return errors;
  }

  const seenPartIds = new Set<string>();
  for (const rule of blueprint.parts) {
    if (!rule.id || !rule.id.trim()) {
      errors.push(`Blueprint "${blueprint.blueprintId}" has a part rule with an empty id.`);
    } else if (seenPartIds.has(rule.id)) {
      errors.push(`Blueprint "${blueprint.blueprintId}" has duplicate part rule id "${rule.id}".`);
    } else {
      seenPartIds.add(rule.id);
    }

    if (!Number.isInteger(rule.count) || rule.count < 1) {
      errors.push(`Rule "${rule.id}" must have count >= 1.`);
    }

    const scope = resolveRuleScope(rule);
    if (scope === "paper") {
      if (!rule.canonicalPaperTypes || rule.canonicalPaperTypes.length === 0) {
        errors.push(`Paper rule "${rule.id}" must declare at least one canonicalPaperType.`);
      }
    } else if (rule.compositionMode === "composable") {
      if (!rule.compatibilityKeys || rule.compatibilityKeys.length === 0) {
        errors.push(`Composable rule "${rule.id}" must declare at least one compatibilityKey.`);
      }
    } else {
      const hasSelector =
        (rule.canonicalPartTypes && rule.canonicalPartTypes.length > 0) ||
        (rule.compatibilityKeys && rule.compatibilityKeys.length > 0);
      if (!hasSelector) {
        errors.push(`Atomic rule "${rule.id}" must declare canonicalPartTypes or compatibilityKeys.`);
      }
    }

    for (const prefix of rule.requiredTaxonomyPrefixes ?? []) {
      if (!isValidTaxonomyId(prefix)) {
        errors.push(`Rule "${rule.id}" references unknown required taxonomy tag "${prefix}".`);
      }
    }
    for (const prefix of rule.excludedTaxonomyPrefixes ?? []) {
      if (!isValidTaxonomyId(prefix)) {
        errors.push(`Rule "${rule.id}" references unknown excluded taxonomy tag "${prefix}".`);
      }
    }
  }

  return errors;
}

/**
 * Resolves the 4-state SIMULACRUM availability machine:
 * 1. DISABLED (administrative enablement off)
 * 2. INVALID_CONFIGURATION (blueprint schema/rules invalid)
 * 3. INSUFFICIENT_CONTENT (pool capacity or persistence not ready)
 * 4. READY
 */
export function resolveBlueprintReadinessState(
  blueprint: ExamBlueprint,
  feasibility: BlueprintFeasibilityReport,
  options: {
    persistenceAvailable?: boolean;
    requireVerified?: boolean;
  } = {},
): SimulacrumAvailabilityState {
  if (!blueprint.enabledForGeneration) {
    return "DISABLED";
  }
  if (
    feasibility.configurationErrors &&
    feasibility.configurationErrors.length > 0
  ) {
    return "INVALID_CONFIGURATION";
  }
  const persistenceOk = options.persistenceAvailable ?? true;
  const poolOk =
    options.requireVerified !== false
      ? feasibility.verifiedPoolFeasible
      : feasibility.feasible;
  if (!persistenceOk || !poolOk) {
    return "INSUFFICIENT_CONTENT";
  }
  return "READY";
}

/**
 * Evaluates whether the current Question Bank can satisfy every part/paper rule
 * of a Blueprint, reporting exact pool sizes and missing requirements.
 */
export function evaluateBlueprintFeasibility(
  blueprint: ExamBlueprint,
  registry: RegistrySnapshot,
  dropProfile?: TeacherDropProfileConfig | null,
): BlueprintFeasibilityReport {
  const configurationErrors = validateBlueprintConfiguration(blueprint);
  const parts: BlueprintPartFeasibility[] = [];
  const missingRequirements: string[] = [];
  const emptySet = new Set<string>();

  for (const rule of blueprint.parts) {
    const scope = resolveRuleScope(rule);
    const requiredCount =
      scope === "paper" || rule.compositionMode === "atomic"
        ? Math.max(1, rule.count)
        : rule.count;

    const availableCount =
      scope === "paper"
        ? filterEligiblePaperModules(blueprint, rule, registry, emptySet, false, dropProfile).length
        : rule.compositionMode === "atomic"
          ? filterEligibleAtomicModules(blueprint, rule, registry, emptySet, false, dropProfile).length
          : filterEligibleComposableQuestions(blueprint, rule, registry, emptySet, false, dropProfile).length;

    const verifiedAvailableCount =
      scope === "paper"
        ? filterEligiblePaperModules(blueprint, rule, registry, emptySet, true, dropProfile).length
        : rule.compositionMode === "atomic"
          ? filterEligibleAtomicModules(blueprint, rule, registry, emptySet, true, dropProfile).length
          : filterEligibleComposableQuestions(blueprint, rule, registry, emptySet, true, dropProfile).length;

    const feasible = availableCount >= requiredCount;
    const verifiedFeasible = verifiedAvailableCount >= requiredCount;
    const unitLabel =
      scope === "paper"
        ? "paper bundle(s)"
        : rule.compositionMode === "atomic"
          ? "atomic module(s)"
          : "composable question(s)";
    const missingReason = !feasible
      ? `Part "${rule.title}" requires ${requiredCount} ${unitLabel}, found ${availableCount}${dropProfile ? " after applying teacher source exclusions" : ""}.`
      : null;

    if (missingReason) missingRequirements.push(missingReason);

    parts.push({
      partId: rule.id,
      title: rule.title,
      compositionMode: rule.compositionMode,
      dependencyScope: scope,
      requiredCount,
      availableCount,
      verifiedAvailableCount,
      feasible,
      verifiedFeasible,
      missingReason,
    });
  }

  const allFeasible = configurationErrors.length === 0 && parts.every((p) => p.feasible);
  const allVerifiedFeasible =
    configurationErrors.length === 0 && parts.every((p) => p.verifiedFeasible);
  const technicalState: Exclude<SimulacrumAvailabilityState, "DISABLED"> =
    configurationErrors.length > 0
      ? "INVALID_CONFIGURATION"
      : allVerifiedFeasible
        ? "READY"
        : "INSUFFICIENT_CONTENT";

  return {
    blueprintId: blueprint.blueprintId,
    feasible: allFeasible,
    verifiedPoolFeasible: allVerifiedFeasible,
    technicalState,
    configurationErrors,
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

function resolvePaperRule(
  blueprint: ExamBlueprint,
  rule: BlueprintPartRule,
  registry: RegistrySnapshot,
  usedPaperModuleIds: Set<string>,
  requireVerifiedOnly: boolean,
  rng: () => number,
  dropProfile?: TeacherDropProfileConfig | null,
  recentSourceExamIds?: ReadonlySet<string>,
):
  | {
      parts: ExamPart[];
      paper: PaperModuleRecord;
      examAudioPath: string | undefined;
      questionBankIds: string[];
    }
  | { error: string } {
  const eligible = filterEligiblePaperModules(
    blueprint,
    rule,
    registry,
    usedPaperModuleIds,
    requireVerifiedOnly,
    dropProfile,
  );

  if (eligible.length === 0) {
    return {
      error: `Blueprint "${blueprint.blueprintId}" rule "${rule.id}": no eligible ${requireVerifiedOnly ? "verified " : ""}paper bundle found${dropProfile ? " after applying teacher source exclusions" : ""}.`,
    };
  }

  const chosen = pickWeightedBySource(
    eligible,
    (paper) => paper.source,
    dropProfile,
    rng,
    recentSourceExamIds,
  );
  const sourceKey = `${chosen.source.level}:${chosen.source.examId}`;
  const sourceEntry = registry.sourceExams.get(sourceKey);
  if (!sourceEntry) {
    return {
      error: `Blueprint "${blueprint.blueprintId}" rule "${rule.id}": source exam "${sourceKey}" could not be resolved.`,
    };
  }

  // Resolve EVERY part in the Listening paper in exact original source order.
  // Never mix parts from different sources, never shuffle questions, never alter order.
  const resolvedParts: ExamPart[] = [];
  const questionBankIds: string[] = [];

  for (let orderIdx = 0; orderIdx < chosen.partIds.length; orderIdx += 1) {
    const sourcePartId = chosen.partIds[orderIdx];
    const sourcePart = sourceEntry.exam.parts.find((p) => p.id === sourcePartId);
    if (!sourcePart) {
      return {
        error: `Blueprint "${blueprint.blueprintId}" rule "${rule.id}": incomplete Listening bundle "${chosen.paperModuleId}" (missing part "${sourcePartId}").`,
      };
    }

    const clonedPart = cloneJson(sourcePart);
    const modId = `${chosen.source.level}:${chosen.source.examId}:${sourcePart.id}`;
    clonedPart.ui = {
      ...(clonedPart.ui ?? {}),
      sourceExamId: chosen.source.examId,
      sourcePartId: sourcePart.id,
      sourcePaperModuleId: chosen.paperModuleId,
      sourceOrderIndex: orderIdx,
    };

    // Preserve exact question order, answer keys, examples, images, spreads, and coordinates.
    clonedPart.questions = clonedPart.questions.map((q, qIdx) => ({
      ...q,
      id: `${clonedPart.id}-q${qIdx + 1}`,
      ui: { ...(q.ui ?? {}), sourceBankId: `${modId}:${q.id}` },
    }));

    const partBankIds = registry.questions
      .filter((q) => q.moduleId === modId)
      .map((q) => q.bankId);
    questionBankIds.push(...partBankIds);
    resolvedParts.push(clonedPart);
  }

  return {
    parts: resolvedParts,
    paper: chosen,
    examAudioPath: sourceEntry.exam.audioPath,
    questionBankIds,
  };
}

/**
 * Validates that Listening paper integrity holds across a compiled ExamData:
 * - Rejects Listening parts from incompatible/multiple source papers
 * - Rejects missing shared audio
 * - Rejects broken or non-monotonic timestamps (`audioStartSec`)
 * - Rejects invalid/split Listening part ordering
 * - Rejects incomplete dependency bundles
 * - Rejects mismatched audio and visual assets
 */
export function validateCompiledListeningIntegrity(
  exam: ExamData,
  registry?: RegistrySnapshot,
): string[] {
  const errors: string[] = [];
  const listeningEntries: Array<{ part: ExamPart; index: number }> = [];

  exam.parts.forEach((part, index) => {
    if (isListeningOrAudioPart(part)) {
      listeningEntries.push({ part, index });
    }
  });

  if (listeningEntries.length === 0) return errors;

  // 1. Contiguous block check (Listening paper parts must not be split apart).
  for (let i = 1; i < listeningEntries.length; i += 1) {
    if (listeningEntries[i].index !== listeningEntries[i - 1].index + 1) {
      errors.push(
        `Invalid Listening part ordering: "${listeningEntries[i].part.id}" is not contiguous with "${listeningEntries[i - 1].part.id}".`,
      );
    }
  }

  // 2. Single source paper & order preservation check.
  const sourceExamIds = new Set<string>();
  const sourcePaperIds = new Set<string>();
  let lastOrderIdx = -1;
  const lastOffsetByTrack = new Map<string, number>();

  for (const { part } of listeningEntries) {
    const effectiveAudio = part.audioPath ?? exam.audioPath ?? null;
    if (!effectiveAudio) {
      errors.push(
        `Missing shared audio on Listening part "${part.id}".`,
      );
    }

    // Validate timestamps
    if (part.audioStartSec !== undefined) {
      if (
        typeof part.audioStartSec !== "number" ||
        !Number.isFinite(part.audioStartSec) ||
        part.audioStartSec < 0
      ) {
        errors.push(
          `Broken timestamp on Listening part "${part.id}": audioStartSec=${String(part.audioStartSec)}.`,
        );
      } else if (effectiveAudio) {
        const prev = lastOffsetByTrack.get(effectiveAudio);
        if (prev !== undefined && part.audioStartSec < prev) {
          errors.push(
            `Broken timestamp order on Listening part "${part.id}": ${part.audioStartSec}s < previous ${prev}s.`,
          );
        }
        lastOffsetByTrack.set(effectiveAudio, part.audioStartSec);
      }
    }

    const srcExam =
      typeof part.ui?.sourceExamId === "string" ? part.ui.sourceExamId : null;
    const srcPaper =
      typeof part.ui?.sourcePaperModuleId === "string"
        ? part.ui.sourcePaperModuleId
        : null;
    const srcOrder =
      typeof part.ui?.sourceOrderIndex === "number"
        ? part.ui.sourceOrderIndex
        : null;

    if (srcExam) sourceExamIds.add(srcExam);
    if (srcPaper) sourcePaperIds.add(srcPaper);

    if (srcOrder !== null) {
      if (srcOrder <= lastOrderIdx) {
        errors.push(
          `Invalid Listening part ordering: "${part.id}" order index (${srcOrder}) is out of sequence.`,
        );
      }
      lastOrderIdx = srcOrder;
    }

    // Check audio vs visual asset provenance consistency when both live under exam folders.
    if (effectiveAudio && srcExam) {
      const partImages: string[] = [];
      if (part.imagePath) partImages.push(part.imagePath);
      if (part.imagePaths) partImages.push(...part.imagePaths);
      for (const q of part.questions) {
        if (q.imagePath) partImages.push(q.imagePath);
        if (q.type === "mcq") {
          for (const opt of q.options) {
            if (opt.imagePath) partImages.push(opt.imagePath);
          }
        }
      }
      for (const img of partImages) {
        const match = /^(?:\/)?(?:starters|movers|flyers|ket|pet|ielts)\/([^/]+)\//i.exec(
          img,
        );
        if (match && match[1].toLowerCase() !== srcExam.toLowerCase()) {
          errors.push(
            `Mismatched audio and visual assets on Listening part "${part.id}": visual "${img}" does not belong to source exam "${srcExam}".`,
          );
        }
      }
    }
  }

  if (sourceExamIds.size > 1 || sourcePaperIds.size > 1) {
    errors.push(
      `Incompatible Listening parts mixed from multiple source papers: ${[...sourceExamIds].join(", ")}.`,
    );
  }

  // 3. Complete dependency bundle verification against registry (when provided).
  if (registry && sourcePaperIds.size === 1) {
    const paperId = [...sourcePaperIds][0];
    const expectedPaper = registry.paperModules.find(
      (pm) => pm.paperModuleId === paperId,
    );
    if (expectedPaper) {
      const presentPartIds = listeningEntries.map(({ part }) =>
        typeof part.ui?.sourcePartId === "string"
          ? part.ui.sourcePartId
          : part.id,
      );
      if (
        presentPartIds.length !== expectedPaper.partIds.length ||
        expectedPaper.partIds.some((id, idx) => presentPartIds[idx] !== id)
      ) {
        errors.push(
          `Incomplete Listening dependency bundle "${paperId}": expected parts [${expectedPaper.partIds.join(", ")}], got [${presentPartIds.join(", ")}].`,
        );
      }
    }
  }

  return errors;
}

function resolveAtomicRule(
  blueprint: ExamBlueprint,
  rule: BlueprintPartRule,
  registry: RegistrySnapshot,
  usedModuleIds: Set<string>,
  requireVerifiedOnly: boolean,
  rng: () => number,
  dropProfile?: TeacherDropProfileConfig | null,
  recentSourceExamIds?: ReadonlySet<string>,
): { part: ExamPart; module: PartModuleRecord; questionBankIds: string[] } | { error: string } {
  const eligible = filterEligibleAtomicModules(
    blueprint,
    rule,
    registry,
    usedModuleIds,
    requireVerifiedOnly,
    dropProfile,
  );

  if (eligible.length === 0) {
    return {
      error: `Blueprint "${blueprint.blueprintId}" part "${rule.id}": no eligible ${requireVerifiedOnly ? "verified " : ""}atomic module found${dropProfile ? " after applying teacher source exclusions" : ""}.`,
    };
  }

  const chosen = pickWeightedBySource(
    eligible,
    (mod) => mod.source,
    dropProfile,
    rng,
    recentSourceExamIds,
  );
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
  dropProfile?: TeacherDropProfileConfig | null,
  recentSourceExamIds?: ReadonlySet<string>,
): { part: ExamPart; questions: QuestionBankRecord[] } | { error: string } {
  const eligible = filterEligibleComposableQuestions(
    blueprint,
    rule,
    registry,
    usedQuestionIds,
    requireVerifiedOnly,
    dropProfile,
  );

  if (eligible.length < rule.count) {
    return {
      error: `Blueprint "${blueprint.blueprintId}" part "${rule.id}": required ${rule.count} ${requireVerifiedOnly ? "verified " : ""}composable questions, found only ${eligible.length}${dropProfile ? " after applying teacher source exclusions" : ""}.`,
    };
  }

  const chosen = selectComposableWithDifficulty(
    eligible,
    rule.count,
    rule.difficultyMix,
    rng,
    dropProfile,
    recentSourceExamIds,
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
  const skillScope: SkillScope = options.skillScope ?? "full";
  const effectiveBlueprint = deriveScopedBlueprint(blueprint, skillScope);
  if (!effectiveBlueprint) {
    return {
      ok: false,
      errors: [
        `Skill scope "${skillScope}" is not supported for blueprint "${blueprint.blueprintId}".`,
      ],
    };
  }

  const seed = options.seed ?? crypto.randomBytes(6).toString("hex");
  const requireVerifiedOnly = options.requireVerifiedOnly ?? false;
  const dropProfile = options.dropProfile ?? null;
  const recentSourceSet =
    options.recentSourceExamIds && options.recentSourceExamIds.length > 0
      ? new Set(options.recentSourceExamIds)
      : undefined;
  const rng = createSeededRng(
    `${effectiveBlueprint.blueprintId}:${effectiveBlueprint.version}:${skillScope}:${seed}`,
  );
  const scopeSlug = skillScope === "full" ? "" : `-${skillScope.replace(/_/g, "-")}`;
  const generatedId =
    options.generatedId ??
    `gen-${effectiveBlueprint.blueprintId}${scopeSlug}-${seed.slice(0, 8).toLowerCase()}`;

  const usedPaperModuleIds = new Set<string>();
  const usedModuleIds = new Set<string>();
  const usedQuestionIds = new Set<string>();
  const sourceExamIds = new Set<string>();
  const sourcePaperModuleIds = new Set<string>();
  const sourceModuleIds = new Set<string>();
  const sourceQuestionBankIds: string[] = [];
  const compiledParts: ExamPart[] = [];
  let resolvedExamAudioPath: string | undefined;
  const errors: string[] = [];

  for (const rule of effectiveBlueprint.parts) {
    const scope = resolveRuleScope(rule);

    if (scope === "paper") {
      const res = resolvePaperRule(
        effectiveBlueprint,
        rule,
        registry,
        usedPaperModuleIds,
        requireVerifiedOnly,
        rng,
        dropProfile,
        recentSourceSet,
      );
      if ("error" in res) {
        errors.push(res.error);
        continue;
      }
      usedPaperModuleIds.add(res.paper.paperModuleId);
      sourcePaperModuleIds.add(res.paper.paperModuleId);
      sourceExamIds.add(res.paper.source.examId);
      for (const modId of res.paper.partModuleIds) {
        usedModuleIds.add(modId);
        sourceModuleIds.add(modId);
      }
      sourceQuestionBankIds.push(...res.questionBankIds);
      if (res.examAudioPath) {
        resolvedExamAudioPath = res.examAudioPath;
      }
      compiledParts.push(...res.parts);
    } else if (rule.compositionMode === "atomic") {
      const res = resolveAtomicRule(
        effectiveBlueprint,
        rule,
        registry,
        usedModuleIds,
        requireVerifiedOnly,
        rng,
        dropProfile,
        recentSourceSet,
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
        effectiveBlueprint,
        rule,
        registry,
        usedQuestionIds,
        requireVerifiedOnly,
        rng,
        dropProfile,
        recentSourceSet,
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
    level: effectiveBlueprint.level,
    category: effectiveBlueprint.category,
    ...(effectiveBlueprint.category === "school" && effectiveBlueprint.grade
      ? { grade: effectiveBlueprint.grade }
      : {}),
    ...(effectiveBlueprint.category === "school" && effectiveBlueprint.semester
      ? { semester: effectiveBlueprint.semester }
      : {}),
    title: options.title ?? effectiveBlueprint.title,
    durationMin: effectiveBlueprint.durationMin,
    ...(resolvedExamAudioPath ? { audioPath: resolvedExamAudioPath } : {}),
    status: "published",
    ui: { skillScope },
    parts: compiledParts,
  };

  // Guarantee 100% compatibility with the existing Exam Engine & grading rules.
  const validationErrors = validateExamQuestions(resolvedExam);
  if (isYleLevel(resolvedExam.level)) {
    const yleBlockers = validateYleExamFormat(resolvedExam, {
      mode: "simulacrum",
    }).filter((f) => f.severity === "BLOCKER");
    for (const blocker of yleBlockers) {
      validationErrors.push(`[${blocker.code}] ${blocker.message}`);
    }
  }
  if (validationErrors.length > 0) {
    return {
      ok: false,
      errors: validationErrors.map((msg) => `Validation failed: ${msg}`),
    };
  }

  // Enforce paper-level Listening atomicity, audio/visual consistency, and timestamps.
  const listeningErrors = validateCompiledListeningIntegrity(
    resolvedExam,
    registry,
  );
  if (listeningErrors.length > 0) {
    return {
      ok: false,
      errors: listeningErrors.map((msg) => `Listening integrity failed: ${msg}`),
    };
  }

  return {
    ok: true,
    instance: {
      generatedId,
      level: effectiveBlueprint.level,
      category: effectiveBlueprint.category,
      blueprintId: effectiveBlueprint.blueprintId,
      blueprintVersion: effectiveBlueprint.version,
      provenance: {
        blueprintId: effectiveBlueprint.blueprintId,
        blueprintVersion: effectiveBlueprint.version,
        skillScope,
        generationPolicy: dropProfile ? "teacher_controlled" : "default",
        seed,
        generatedAt: new Date().toISOString(),
        sourceExamIds: [...sourceExamIds],
        sourcePaperModuleIds: [...sourcePaperModuleIds],
        sourceModuleIds: [...sourceModuleIds],
        sourceQuestionBankIds,
        ...(dropProfile
          ? {
              dropProfile: {
                scopeKey: dropProfile.scopeKey,
                version: dropProfile.version,
                sourceWeights: { ...dropProfile.sourceWeights },
              },
            }
          : {}),
      },
      resolvedExam,
    },
  };
}
