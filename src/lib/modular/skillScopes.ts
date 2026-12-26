import type {
  BlueprintPartRule,
  ExamBlueprint,
  SkillScope,
} from "./types";
import type { CertificateLevelId } from "@/types/exam";

export const SKILL_SCOPE_LABELS: Record<SkillScope, string> = {
  full: "Full Test",
  listening: "Listening",
  reading_writing: "Reading & Writing",
  reading: "Reading",
  writing: "Writing",
};

/**
 * Certificate-exclusive allowed skill scopes.
 * Speaking is intentionally excluded unless fully supported end-to-end.
 * School examinations are strictly Full Test only.
 */
export const CERTIFICATE_SKILL_SCOPES: Record<
  CertificateLevelId,
  readonly SkillScope[]
> = {
  starters: ["full", "listening", "reading_writing"],
  movers: ["full", "listening", "reading_writing"],
  flyers: ["full", "listening", "reading_writing"],
  ket: ["full", "listening", "reading_writing"],
  pet: ["full", "listening", "reading", "writing"],
  ielts: ["full", "listening", "reading", "writing"],
};

/** Official skill-specific durations (minutes) per certificate level. */
const SKILL_SCOPE_DURATION_MIN: Record<
  CertificateLevelId,
  Partial<Record<SkillScope, number>>
> = {
  starters: { listening: 20, reading_writing: 20 },
  movers: { listening: 25, reading_writing: 30 },
  flyers: { listening: 25, reading_writing: 40 },
  ket: { listening: 30, reading_writing: 60 },
  pet: { listening: 30, reading: 45, writing: 45 },
  ielts: { listening: 30, reading: 60, writing: 60 },
};

const VALID_SKILL_SCOPES = new Set<string>([
  "full",
  "listening",
  "reading_writing",
  "reading",
  "writing",
]);

export function isSkillScope(value: unknown): value is SkillScope {
  return typeof value === "string" && VALID_SKILL_SCOPES.has(value);
}

export function parseSkillScope(value: unknown): SkillScope {
  return isSkillScope(value) ? value : "full";
}

/** Classifies one BlueprintPartRule into its canonical skill bucket. */
function classifyBlueprintRuleSkill(
  rule: BlueprintPartRule,
): "listening" | "reading_writing" | "reading" | "writing" | "other" {
  const id = rule.id.toLowerCase();
  const paperTypes = (rule.canonicalPaperTypes ?? []).join(" ").toLowerCase();
  const partTypes = (rule.canonicalPartTypes ?? []).join(" ").toLowerCase();

  if (
    paperTypes.includes(".listening.") ||
    partTypes.includes(".listening.") ||
    id.startsWith("listening") ||
    id.startsWith("l-")
  ) {
    return "listening";
  }

  if (partTypes.includes(".rw.") || id.startsWith("rw-")) {
    return "reading_writing";
  }

  if (partTypes.includes(".writing.") || id.startsWith("w-")) {
    return "writing";
  }

  if (partTypes.includes(".reading.") || id.startsWith("r-")) {
    return "reading";
  }

  return "other";
}

function ruleMatchesSkillScope(
  rule: BlueprintPartRule,
  scope: SkillScope,
): boolean {
  if (scope === "full") return true;
  const skill = classifyBlueprintRuleSkill(rule);
  return skill === scope;
}

/**
 * Returns the skill scopes actually supported by a given Blueprint.
 * - School blueprints ALWAYS return `["full"]`.
 * - Certificate blueprints expose only scopes declared for that level whose
 *   mandatory parts exist in `blueprint.parts`.
 */
export function getSupportedSkillScopesForBlueprint(
  blueprint: ExamBlueprint,
): SkillScope[] {
  if (blueprint.category !== "certificate") {
    return ["full"];
  }
  const level = blueprint.level as CertificateLevelId;
  const allowed = CERTIFICATE_SKILL_SCOPES[level] ?? ["full"];
  return allowed.filter((scope) => {
    if (scope === "full") return true;
    return blueprint.parts.some((rule) => ruleMatchesSkillScope(rule, scope));
  });
}

/**
 * Derives a skill-scoped ExamBlueprint view from an existing global Blueprint
 * without duplicating blueprint definitions.
 *
 * Returns `null` if the requested scope is not supported for this blueprint
 * (e.g., any non-full scope on a School blueprint or a skill with no parts).
 */
export function deriveScopedBlueprint(
  blueprint: ExamBlueprint,
  skillScope: SkillScope = "full",
): ExamBlueprint | null {
  if (skillScope === "full") {
    return blueprint;
  }
  if (blueprint.category !== "certificate") {
    return null;
  }

  const supported = getSupportedSkillScopesForBlueprint(blueprint);
  if (!supported.includes(skillScope)) {
    return null;
  }

  const filteredParts = blueprint.parts.filter((rule) =>
    ruleMatchesSkillScope(rule, skillScope),
  );
  if (filteredParts.length === 0) {
    return null;
  }

  const level = blueprint.level as CertificateLevelId;
  const scopedDuration =
    SKILL_SCOPE_DURATION_MIN[level]?.[skillScope] ?? blueprint.durationMin;

  return {
    ...blueprint,
    title: `${blueprint.title} · ${SKILL_SCOPE_LABELS[skillScope]}`,
    durationMin: scopedDuration,
    parts: filteredParts,
  };
}

/** Extracts the trusted server-persisted skillScope from `provenance` JSON. */
export function resolveSkillScopeFromProvenance(
  provenance: unknown,
): SkillScope {
  if (!provenance || typeof provenance !== "object") return "full";
  const raw = (provenance as { skillScope?: unknown }).skillScope;
  return parseSkillScope(raw);
}
