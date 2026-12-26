import { CONTROLLED_TAXONOMY } from "@/lib/modular/taxonomy";
import {
  isExamDataShape,
  type ExamBlueprint,
  type GeneratedExamInstance,
  type RegistrySnapshot,
} from "@/lib/modular/types";
import {
  isNeonConfigured,
  NeonError,
  neonQuery,
  neonTransaction,
  type NeonQueryInput,
} from "@/lib/server/neon";
import type { ExamData, LevelId } from "@/types/exam";

/**
 * Server-only Neon persistence repository for the Modular Exam Architecture.
 *
 * Cross-database boundary policy:
 * - Neon stores Question Bank metadata, Part Modules, Taxonomy, Blueprints,
 *   and immutable Generated Exam Instances.
 * - Supabase continues to store Teacher Auth, Accounts, Google Sheets config,
 *   and Student Submissions (`results`).
 * - When a student submits a Neon-generated exam, `POST /api/student/submit`
 *   writes directly to Supabase using the self-contained `examId`, `examTitle`,
 *   score, and answers—so a temporary Neon outage cannot block or corrupt
 *   official student submissions.
 */

export type PersistenceStatus = "saved" | "unconfigured" | "failed";

export interface PersistenceOutcome {
  status: PersistenceStatus;
  detail?: string;
}

function describeError(error: unknown): string {
  if (error instanceof NeonError) return `${error.code}: ${error.message}`;
  if (error instanceof Error) return error.message;
  return "Unknown Neon error.";
}

/** Upserts the controlled taxonomy into Neon inside one transaction. */
export async function syncTaxonomyToNeon(): Promise<PersistenceOutcome> {
  if (!isNeonConfigured()) {
    return { status: "unconfigured", detail: "NEON_DATABASE_URL is not set." };
  }

  const queries: NeonQueryInput[] = CONTROLLED_TAXONOMY.map((node) => ({
    query: `
      INSERT INTO taxonomy_nodes (id, domain, parent_id, label, description, active, updated_at)
      VALUES ($1, $2, $3, $4, $5, TRUE, NOW())
      ON CONFLICT (id) DO UPDATE SET
        domain = EXCLUDED.domain,
        parent_id = EXCLUDED.parent_id,
        label = EXCLUDED.label,
        description = EXCLUDED.description,
        updated_at = NOW()
    `,
    params: [node.id, node.domain, node.parentId, node.label, node.description],
  }));

  try {
    await neonTransaction(queries);
    return { status: "saved" };
  } catch (error) {
    return { status: "failed", detail: describeError(error) };
  }
}

/** Upserts blueprints into Neon inside one transaction. */
export async function syncBlueprintsToNeon(
  blueprints: readonly ExamBlueprint[],
): Promise<PersistenceOutcome> {
  if (!isNeonConfigured()) {
    return { status: "unconfigured", detail: "NEON_DATABASE_URL is not set." };
  }

  const queries: NeonQueryInput[] = blueprints.map((bp) => ({
    query: `
      INSERT INTO exam_blueprints (
        blueprint_id, version, title, description, category, level,
        grade, semester, curriculum, duration_min, rules, enabled_for_generation, active, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12, TRUE, NOW())
      ON CONFLICT (blueprint_id, version) DO UPDATE SET
        title = EXCLUDED.title,
        description = EXCLUDED.description,
        duration_min = EXCLUDED.duration_min,
        rules = EXCLUDED.rules,
        enabled_for_generation = EXCLUDED.enabled_for_generation,
        updated_at = NOW()
    `,
    params: [
      bp.blueprintId,
      bp.version,
      bp.title,
      bp.description,
      bp.category,
      bp.level,
      bp.grade ?? null,
      bp.semester ?? null,
      bp.curriculum ?? null,
      bp.durationMin,
      JSON.stringify(bp.parts),
      bp.enabledForGeneration,
    ],
  }));

  try {
    await neonTransaction(queries);
    return { status: "saved" };
  } catch (error) {
    return { status: "failed", detail: describeError(error) };
  }
}

/**
 * Syncs source references, part modules, and question bank metadata into Neon.
 * Does NOT duplicate complete question contents, options, or answers.
 */
export async function syncRegistryToNeon(
  snapshot: RegistrySnapshot,
): Promise<PersistenceOutcome> {
  if (!isNeonConfigured()) {
    return { status: "unconfigured", detail: "NEON_DATABASE_URL is not set." };
  }

  const queries: NeonQueryInput[] = [];

  for (const [sourceKey, entry] of snapshot.sourceExams.entries()) {
    queries.push({
      query: `
        INSERT INTO exam_sources (
          source_key, level, exam_id, category, grade, semester,
          origin, title, source_hash, schema_version, indexed_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
        ON CONFLICT (source_key) DO UPDATE SET
          origin = EXCLUDED.origin,
          title = EXCLUDED.title,
          source_hash = EXCLUDED.source_hash,
          schema_version = EXCLUDED.schema_version,
          indexed_at = NOW()
      `,
      params: [
        sourceKey,
        entry.exam.level,
        entry.exam.id,
        entry.exam.category ?? (entry.exam.level === "school" ? "school" : "certificate"),
        entry.exam.grade ?? null,
        entry.exam.semester ?? null,
        entry.origin,
        entry.exam.title,
        entry.sourceHash,
        entry.exam.schemaVersion ?? null,
      ],
    });
  }

  for (const mod of snapshot.modules) {
    const sourceKey = `${mod.source.level}:${mod.source.examId}`;
    const canonicalPartType =
      mod.profile.profile === "certificate" ? mod.profile.canonicalPartType : null;

    queries.push({
      query: `
        INSERT INTO part_modules (
          module_id, source_key, level, exam_id, part_id, category,
          grade, semester, title, instruction_fingerprint, layout, option_style,
          question_types, question_count, total_points, composition_mode,
          compatibility_key, dependency_bundle_key, canonical_part_type,
          media_dependencies, taxonomy_tags, metadata_profile,
          audit_status, audit_notes, source_hash, updated_at
        )
        VALUES (
          $1, $2, $3, $4, $5, $6,
          $7, $8, $9, $10, $11, $12,
          $13, $14, $15, $16,
          $17, $18, $19,
          $20::jsonb, $21, $22::jsonb,
          $23, $24, $25, NOW()
        )
        ON CONFLICT (module_id) DO UPDATE SET
          title = EXCLUDED.title,
          composition_mode = CASE
            WHEN part_modules.audit_status = 'verified' THEN part_modules.composition_mode
            ELSE EXCLUDED.composition_mode
          END,
          compatibility_key = CASE
            WHEN part_modules.audit_status = 'verified' THEN part_modules.compatibility_key
            ELSE EXCLUDED.compatibility_key
          END,
          taxonomy_tags = CASE
            WHEN part_modules.audit_status = 'verified' THEN part_modules.taxonomy_tags
            ELSE EXCLUDED.taxonomy_tags
          END,
          metadata_profile = CASE
            WHEN part_modules.audit_status = 'verified' THEN part_modules.metadata_profile
            ELSE EXCLUDED.metadata_profile
          END,
          stale = (part_modules.source_hash IS DISTINCT FROM EXCLUDED.source_hash),
          audit_status = CASE
            WHEN part_modules.audit_status = 'verified' AND part_modules.source_hash IS DISTINCT FROM EXCLUDED.source_hash THEN 'needs_review'
            WHEN part_modules.audit_status = 'verified' THEN 'verified'
            ELSE EXCLUDED.audit_status
          END,
          audit_notes = CASE
            WHEN part_modules.audit_status = 'verified' AND part_modules.source_hash IS DISTINCT FROM EXCLUDED.source_hash
              THEN array_append(part_modules.audit_notes, 'Source content hash changed after verification; re-review required.')
            WHEN part_modules.audit_status = 'verified' THEN part_modules.audit_notes
            ELSE EXCLUDED.audit_notes
          END,
          source_hash = EXCLUDED.source_hash,
          updated_at = NOW()
      `,
      params: [
        mod.moduleId,
        sourceKey,
        mod.level,
        mod.source.examId,
        mod.source.partId,
        mod.category,
        mod.grade,
        mod.semester,
        mod.title,
        mod.instructionFingerprint,
        mod.layout,
        mod.optionStyle,
        mod.questionTypes,
        mod.questionCount,
        mod.totalPoints,
        mod.compositionMode,
        mod.compatibilityKey,
        mod.mediaDependencies.dependencyBundleKey,
        canonicalPartType,
        JSON.stringify(mod.mediaDependencies),
        mod.taxonomyTags,
        JSON.stringify(mod.profile),
        mod.auditStatus,
        mod.auditNotes,
        mod.source.sourceHash,
      ],
    });
  }

  for (const item of snapshot.questions) {
    const sourceKey = `${item.source.level}:${item.source.examId}`;
    queries.push({
      query: `
        INSERT INTO question_bank (
          bank_id, module_id, source_key, level, exam_id, part_id, question_id,
          category, grade, semester, question_type, points, composition_mode,
          compatibility_key, skill, taxonomy_tags, difficulty,
          media_dependencies, metadata_profile, audit_status, audit_notes,
          source_hash, updated_at
        )
        VALUES (
          $1, $2, $3, $4, $5, $6, $7,
          $8, $9, $10, $11, $12, $13,
          $14, $15, $16, $17,
          $18::jsonb, $19::jsonb, $20, $21,
          $22, NOW()
        )
        ON CONFLICT (bank_id) DO UPDATE SET
          composition_mode = CASE
            WHEN question_bank.audit_status = 'verified' THEN question_bank.composition_mode
            ELSE EXCLUDED.composition_mode
          END,
          compatibility_key = CASE
            WHEN question_bank.audit_status = 'verified' THEN question_bank.compatibility_key
            ELSE EXCLUDED.compatibility_key
          END,
          skill = CASE
            WHEN question_bank.audit_status = 'verified' THEN question_bank.skill
            ELSE EXCLUDED.skill
          END,
          taxonomy_tags = CASE
            WHEN question_bank.audit_status = 'verified' THEN question_bank.taxonomy_tags
            ELSE EXCLUDED.taxonomy_tags
          END,
          difficulty = CASE
            WHEN question_bank.audit_status = 'verified' THEN question_bank.difficulty
            ELSE EXCLUDED.difficulty
          END,
          metadata_profile = CASE
            WHEN question_bank.audit_status = 'verified' THEN question_bank.metadata_profile
            ELSE EXCLUDED.metadata_profile
          END,
          stale = (question_bank.source_hash IS DISTINCT FROM EXCLUDED.source_hash),
          audit_status = CASE
            WHEN question_bank.audit_status = 'verified' AND question_bank.source_hash IS DISTINCT FROM EXCLUDED.source_hash THEN 'needs_review'
            WHEN question_bank.audit_status = 'verified' THEN 'verified'
            ELSE EXCLUDED.audit_status
          END,
          audit_notes = CASE
            WHEN question_bank.audit_status = 'verified' AND question_bank.source_hash IS DISTINCT FROM EXCLUDED.source_hash
              THEN array_append(question_bank.audit_notes, 'Source content hash changed after verification; re-review required.')
            WHEN question_bank.audit_status = 'verified' THEN question_bank.audit_notes
            ELSE EXCLUDED.audit_notes
          END,
          source_hash = EXCLUDED.source_hash,
          updated_at = NOW()
      `,
      params: [
        item.bankId,
        item.moduleId,
        sourceKey,
        item.level,
        item.source.examId,
        item.source.partId,
        item.source.questionId ?? "",
        item.category,
        item.grade,
        item.semester,
        item.questionType,
        item.points,
        item.compositionMode,
        item.compatibilityKey,
        item.skill,
        item.taxonomyTags,
        item.difficulty,
        JSON.stringify(item.mediaDependencies),
        JSON.stringify(item.profile),
        item.auditStatus,
        item.auditNotes,
        item.source.sourceHash,
      ],
    });
  }

  try {
    await neonTransaction(queries);
    return { status: "saved" };
  } catch (error) {
    return { status: "failed", detail: describeError(error) };
  }
}

/** Persists an immutable generated ExamData snapshot to Neon. */
export async function saveGeneratedExamToNeon(
  instance: GeneratedExamInstance,
): Promise<PersistenceOutcome> {
  if (!isNeonConfigured()) {
    return { status: "unconfigured", detail: "NEON_DATABASE_URL is not set." };
  }

  try {
    await neonQuery({
      query: `
        INSERT INTO generated_exam_instances (
          generated_id, level, category, blueprint_id, blueprint_version,
          provenance, resolved_exam, created_at
        )
        VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, NOW())
        ON CONFLICT (generated_id) DO NOTHING
      `,
      params: [
        instance.generatedId,
        instance.level,
        instance.category,
        instance.blueprintId,
        instance.blueprintVersion,
        JSON.stringify(instance.provenance),
        JSON.stringify(instance.resolvedExam),
      ],
    });
    return { status: "saved" };
  } catch (error) {
    return { status: "failed", detail: describeError(error) };
  }
}

/**
 * Loads an immutable generated ExamData snapshot from Neon so the existing
 * Exam Engine can execute it seamlessly. Returns null when Neon is unconfigured
 * or the generated exam does not exist.
 */
export async function readGeneratedExamFromNeon(
  level: LevelId,
  generatedId: string,
): Promise<ExamData | null> {
  if (!isNeonConfigured()) return null;

  try {
    const result = await neonQuery<{ resolved_exam: unknown }>({
      query: `
        SELECT resolved_exam
        FROM generated_exam_instances
        WHERE level = $1 AND generated_id = $2
        LIMIT 1
      `,
      params: [level, generatedId],
    });
    const raw = result.rows[0]?.resolved_exam;
    return isExamDataShape(raw) ? raw : null;
  } catch (error) {
    console.error(
      `[neon] Failed to load generated exam "${level}/${generatedId}": ${describeError(error)}`,
    );
    return null;
  }
}
