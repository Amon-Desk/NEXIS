import { CONTROLLED_TAXONOMY } from "@/lib/modular/taxonomy";
import {
  isExamDataShape,
  normalizeSourceWeight,
  type EditorialDifficulty,
  type ExamBlueprint,
  type GeneratedExamInstance,
  type MetadataAuditStatus,
  type RegistrySnapshot,
  type SourceWeight,
  type TeacherDropProfileConfig,
} from "@/lib/modular/types";
import {
  isSupabaseConfigured,
  SupabaseError,
  supabaseRequest,
} from "@/lib/server/supabase";
import type { ExamData, LevelId } from "@/types/exam";

/**
 * Server-only Supabase persistence repository for the Modular Exam Architecture.
 *
 * Uses the existing Supabase PostgREST client (`service_role`, RLS-protected).
 * All modular tables (`taxonomy_nodes`, `exam_sources`, `part_modules`,
 * `question_bank`, `exam_blueprints`, `generated_exam_instances`,
 * `metadata_audit_log`) live alongside `teachers`, `results`, and
 * `exam_overrides` in the same Supabase PostgreSQL database.
 */

export type PersistenceStatus = "saved" | "unconfigured" | "failed";

export interface PersistenceOutcome {
  status: PersistenceStatus;
  detail?: string;
}

const UPSERT_CHUNK_SIZE = 200;

function describeError(error: unknown): string {
  if (error instanceof SupabaseError) {
    return `HTTP ${error.status}${error.code ? ` (${error.code})` : ""}: ${error.message}`;
  }
  if (error instanceof Error) return error.message;
  return "Unknown Supabase error.";
}

async function upsertInChunks(
  table: string,
  rows: Record<string, unknown>[],
  onConflict?: string,
): Promise<void> {
  const query = onConflict ? `?on_conflict=${encodeURIComponent(onConflict)}` : "";
  for (let i = 0; i < rows.length; i += UPSERT_CHUNK_SIZE) {
    const chunk = rows.slice(i, i + UPSERT_CHUNK_SIZE);
    await supabaseRequest({
      method: "POST",
      path: `${table}${query}`,
      prefer: "resolution=merge-duplicates,return=minimal",
      body: chunk,
    });
  }
}

/** Upserts the controlled taxonomy into Supabase. */
export async function syncTaxonomyToSupabase(): Promise<PersistenceOutcome> {
  if (!isSupabaseConfigured()) {
    return {
      status: "unconfigured",
      detail: "NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not configured.",
    };
  }

  const now = new Date().toISOString();
  const rows = CONTROLLED_TAXONOMY.map((node) => ({
    id: node.id,
    domain: node.domain,
    parent_id: node.parentId,
    label: node.label,
    description: node.description,
    active: true,
    updated_at: now,
  }));

  try {
    await upsertInChunks("taxonomy_nodes", rows, "id");
    return { status: "saved" };
  } catch (error) {
    return { status: "failed", detail: describeError(error) };
  }
}

/** Upserts built-in exam blueprints into Supabase. */
export async function syncBlueprintsToSupabase(
  blueprints: readonly ExamBlueprint[],
): Promise<PersistenceOutcome> {
  if (!isSupabaseConfigured()) {
    return {
      status: "unconfigured",
      detail: "NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not configured.",
    };
  }

  const now = new Date().toISOString();
  const rows = blueprints.map((bp) => ({
    blueprint_id: bp.blueprintId,
    version: bp.version,
    title: bp.title,
    description: bp.description,
    category: bp.category,
    level: bp.level,
    grade: bp.grade ?? null,
    semester: bp.semester ?? null,
    curriculum: bp.curriculum ?? null,
    duration_min: bp.durationMin,
    rules: bp.parts,
    enabled_for_generation: bp.enabledForGeneration,
    active: true,
    updated_at: now,
  }));

  try {
    await upsertInChunks("exam_blueprints", rows, "blueprint_id,version");
    return { status: "saved" };
  } catch (error) {
    return { status: "failed", detail: describeError(error) };
  }
}

/**
 * Loads active exam blueprints from Supabase `exam_blueprints` (latest active
 * version per `blueprint_id`). Returns `null` when Supabase is unconfigured,
 * returns no active rows, or fails so callers can fall back to built-in code.
 */
export async function fetchBlueprintsFromSupabase(): Promise<ExamBlueprint[] | null> {
  if (!isSupabaseConfigured()) return null;

  try {
    const rows = await supabaseRequest<Array<Record<string, unknown>>>({
      method: "GET",
      path: "exam_blueprints?select=blueprint_id,version,title,description,category,level,grade,semester,curriculum,duration_min,rules,enabled_for_generation,active&active=eq.true&order=blueprint_id.asc,version.desc",
    });

    if (!rows || rows.length === 0) return null;

    const latestById = new Map<string, ExamBlueprint>();
    for (const row of rows) {
      const blueprintId =
        typeof row.blueprint_id === "string" ? row.blueprint_id.trim() : "";
      if (!blueprintId || latestById.has(blueprintId)) continue;

      const version = Number(row.version);
      const durationMin = Number(row.duration_min);
      const category = row.category === "school" ? "school" : row.category === "certificate" ? "certificate" : null;
      const level = typeof row.level === "string" ? row.level.trim() : "";
      const rules = Array.isArray(row.rules) ? row.rules : null;

      if (!category || !level || !rules || !Number.isInteger(version) || version < 1 || !Number.isFinite(durationMin) || durationMin <= 0) {
        continue;
      }

      const bp: ExamBlueprint = {
        blueprintId,
        version,
        title: typeof row.title === "string" ? row.title : blueprintId,
        description: typeof row.description === "string" ? row.description : "",
        category,
        level: level as LevelId,
        ...(typeof row.grade === "number" ? { grade: row.grade as ExamBlueprint["grade"] } : {}),
        ...(typeof row.semester === "number" ? { semester: row.semester as ExamBlueprint["semester"] } : {}),
        ...(typeof row.curriculum === "string" && row.curriculum ? { curriculum: row.curriculum } : {}),
        durationMin,
        enabledForGeneration: row.enabled_for_generation === true,
        parts: rules as ExamBlueprint["parts"],
      };
      latestById.set(blueprintId, bp);
    }

    return latestById.size > 0 ? [...latestById.values()] : null;
  } catch (error) {
    console.warn(
      `[supabase] Could not load exam_blueprints (falling back to BUILTIN_BLUEPRINTS): ${describeError(error)}`,
    );
    return null;
  }
}

/**
 * Updates `enabled_for_generation` for a blueprint in Supabase `exam_blueprints`
 * (upserting the full blueprint row if not yet seeded) and logs the change to
 * `metadata_audit_log`.
 */
export async function updateBlueprintEnabledInSupabase(input: {
  blueprint: ExamBlueprint;
  enabled: boolean;
  actor: string;
}): Promise<PersistenceOutcome> {
  if (!isSupabaseConfigured()) {
    return {
      status: "unconfigured",
      detail: "Supabase is not configured.",
    };
  }

  const now = new Date().toISOString();
  const bp = input.blueprint;

  try {
    await supabaseRequest({
      method: "POST",
      path: "exam_blueprints?on_conflict=blueprint_id,version",
      prefer: "resolution=merge-duplicates,return=minimal",
      body: {
        blueprint_id: bp.blueprintId,
        version: bp.version,
        title: bp.title,
        description: bp.description,
        category: bp.category,
        level: bp.level,
        grade: bp.grade ?? null,
        semester: bp.semester ?? null,
        curriculum: bp.curriculum ?? null,
        duration_min: bp.durationMin,
        rules: bp.parts,
        enabled_for_generation: input.enabled,
        active: true,
        updated_at: now,
      },
    });

    await supabaseRequest({
      method: "POST",
      path: "metadata_audit_log",
      prefer: "return=minimal",
      body: {
        entity_type: "blueprint",
        entity_id: `${bp.blueprintId}:v${bp.version}`,
        previous_status: bp.enabledForGeneration ? "enabled" : "disabled",
        new_status: input.enabled ? "enabled" : "disabled",
        actor: input.actor,
        notes: `Admin toggled enabled_for_generation=${String(input.enabled)}`,
      },
    });

    return { status: "saved" };
  } catch (error) {
    return { status: "failed", detail: describeError(error) };
  }
}

interface VerifiedHashRow {
  module_id?: string;
  bank_id?: string;
  source_hash: string;
  audit_notes?: string[];
}

/**
 * Idempotently syncs source references, part modules, and question bank
 * metadata into Supabase. Preserves manually verified classifications and
 * flags stale hashes as `needs_review` when source content changes.
 */
export async function syncRegistryToSupabase(
  snapshot: RegistrySnapshot,
): Promise<PersistenceOutcome> {
  if (!isSupabaseConfigured()) {
    return {
      status: "unconfigured",
      detail: "NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not configured.",
    };
  }

  const now = new Date().toISOString();

  try {
    // 1. Read existing verified rows so manual curations are never overwritten.
    const [verifiedModules, verifiedQuestions] = await Promise.all([
      supabaseRequest<VerifiedHashRow[]>({
        method: "GET",
        path: "part_modules?select=module_id,source_hash,audit_notes&audit_status=eq.verified",
      }),
      supabaseRequest<VerifiedHashRow[]>({
        method: "GET",
        path: "question_bank?select=bank_id,source_hash,audit_notes&audit_status=eq.verified",
      }),
    ]);

    const verifiedModMap = new Map(
      (verifiedModules ?? [])
        .filter((r): r is VerifiedHashRow & { module_id: string } => Boolean(r.module_id))
        .map((r) => [r.module_id, r]),
    );
    const verifiedQMap = new Map(
      (verifiedQuestions ?? [])
        .filter((r): r is VerifiedHashRow & { bank_id: string } => Boolean(r.bank_id))
        .map((r) => [r.bank_id, r]),
    );

    // 2. Upsert exam_sources
    const sourceRows: Record<string, unknown>[] = [];
    for (const [sourceKey, entry] of snapshot.sourceExams.entries()) {
      sourceRows.push({
        source_key: sourceKey,
        level: entry.exam.level,
        exam_id: entry.exam.id,
        category:
          entry.exam.category ??
          (entry.exam.level === "school" ? "school" : "certificate"),
        grade: entry.exam.grade ?? null,
        semester: entry.exam.semester ?? null,
        origin: entry.origin,
        title: entry.exam.title,
        source_hash: entry.sourceHash,
        schema_version: entry.exam.schemaVersion ?? null,
        indexed_at: now,
      });
    }
    await upsertInChunks("exam_sources", sourceRows, "source_key");

    // 3. Upsert part_modules (preserving unchanged verified rows; flagging stale ones)
    const moduleRows: Record<string, unknown>[] = [];
    for (const mod of snapshot.modules) {
      const existingVerified = verifiedModMap.get(mod.moduleId);
      if (existingVerified) {
        if (existingVerified.source_hash === mod.source.sourceHash) {
          continue;
        }
        await supabaseRequest({
          method: "PATCH",
          path: `part_modules?module_id=eq.${encodeURIComponent(mod.moduleId)}`,
          prefer: "return=minimal",
          body: {
            stale: true,
            audit_status: "needs_review",
            source_hash: mod.source.sourceHash,
            audit_notes: [
              ...(existingVerified.audit_notes ?? []),
              "Source content hash changed after verification; re-review required.",
            ],
            updated_at: now,
          },
        });
        continue;
      }

      moduleRows.push({
        module_id: mod.moduleId,
        source_key: `${mod.source.level}:${mod.source.examId}`,
        level: mod.level,
        exam_id: mod.source.examId,
        part_id: mod.source.partId,
        category: mod.category,
        grade: mod.grade,
        semester: mod.semester,
        title: mod.title,
        instruction_fingerprint: mod.instructionFingerprint,
        layout: mod.layout,
        option_style: mod.optionStyle,
        question_types: mod.questionTypes,
        question_count: mod.questionCount,
        total_points: mod.totalPoints,
        composition_mode: mod.compositionMode,
        compatibility_key: mod.compatibilityKey,
        dependency_bundle_key: mod.mediaDependencies.dependencyBundleKey,
        canonical_part_type:
          mod.profile.profile === "certificate"
            ? mod.profile.canonicalPartType
            : null,
        media_dependencies: mod.mediaDependencies,
        taxonomy_tags: mod.taxonomyTags,
        metadata_profile: mod.profile,
        audit_status: mod.auditStatus,
        audit_notes: mod.auditNotes,
        stale: false,
        source_hash: mod.source.sourceHash,
        updated_at: now,
      });
    }
    if (moduleRows.length > 0) {
      await upsertInChunks("part_modules", moduleRows, "module_id");
    }

    // 4. Upsert question_bank (preserving unchanged verified rows; flagging stale ones)
    const questionRows: Record<string, unknown>[] = [];
    for (const item of snapshot.questions) {
      const existingVerified = verifiedQMap.get(item.bankId);
      if (existingVerified) {
        if (existingVerified.source_hash === item.source.sourceHash) {
          continue;
        }
        await supabaseRequest({
          method: "PATCH",
          path: `question_bank?bank_id=eq.${encodeURIComponent(item.bankId)}`,
          prefer: "return=minimal",
          body: {
            stale: true,
            audit_status: "needs_review",
            source_hash: item.source.sourceHash,
            audit_notes: [
              ...(existingVerified.audit_notes ?? []),
              "Source content hash changed after verification; re-review required.",
            ],
            updated_at: now,
          },
        });
        continue;
      }

      questionRows.push({
        bank_id: item.bankId,
        module_id: item.moduleId,
        source_key: `${item.source.level}:${item.source.examId}`,
        level: item.level,
        exam_id: item.source.examId,
        part_id: item.source.partId,
        question_id: item.source.questionId ?? "",
        category: item.category,
        grade: item.grade,
        semester: item.semester,
        question_type: item.questionType,
        points: item.points,
        composition_mode: item.compositionMode,
        compatibility_key: item.compatibilityKey,
        skill: item.skill,
        taxonomy_tags: item.taxonomyTags,
        difficulty: item.difficulty,
        media_dependencies: item.mediaDependencies,
        metadata_profile: item.profile,
        audit_status: item.auditStatus,
        audit_notes: item.auditNotes,
        stale: false,
        source_hash: item.source.sourceHash,
        updated_at: now,
      });
    }
    if (questionRows.length > 0) {
      await upsertInChunks("question_bank", questionRows, "bank_id");
    }

    return { status: "saved" };
  } catch (error) {
    return { status: "failed", detail: describeError(error) };
  }
}

/** Updates metadata for one question_bank record and records an audit log row. */
export async function updateQuestionMetadataInSupabase(input: {
  bankId: string;
  taxonomyTags: string[];
  difficulty: EditorialDifficulty;
  auditStatus: MetadataAuditStatus;
  actor: string;
}): Promise<PersistenceOutcome> {
  if (!isSupabaseConfigured()) {
    return {
      status: "unconfigured",
      detail: "Supabase is not configured.",
    };
  }

  const now = new Date().toISOString();
  try {
    await supabaseRequest({
      method: "PATCH",
      path: `question_bank?bank_id=eq.${encodeURIComponent(input.bankId)}`,
      prefer: "return=minimal",
      body: {
        taxonomy_tags: input.taxonomyTags,
        difficulty: input.difficulty,
        audit_status: input.auditStatus,
        stale: false,
        ...(input.auditStatus === "verified"
          ? { verified_by: input.actor, verified_at: now }
          : {}),
        updated_at: now,
      },
    });

    await supabaseRequest({
      method: "POST",
      path: "metadata_audit_log",
      prefer: "return=minimal",
      body: {
        entity_type: "question_bank",
        entity_id: input.bankId,
        new_status: input.auditStatus,
        actor: input.actor,
        notes: `Updated tags=[${input.taxonomyTags.join(",")}] difficulty=${input.difficulty}`,
      },
    });

    return { status: "saved" };
  } catch (error) {
    return { status: "failed", detail: describeError(error) };
  }
}

/**
 * Exam-level curator approval for SIMULACRUM: bulk-updates all `part_modules`
 * and `question_bank` rows belonging to one published `sourceKey`
 * (`${level}:${examId}`) to `verified` (approved) or `classified` (revoked),
 * avoiding repetitive per-question verification clicks.
 */
export async function approveSourceExamForSimulacrumInSupabase(input: {
  sourceKey: string;
  approved: boolean;
  actor: string;
}): Promise<PersistenceOutcome> {
  if (!isSupabaseConfigured()) {
    return {
      status: "unconfigured",
      detail: "Supabase is not configured.",
    };
  }

  const now = new Date().toISOString();
  const nextStatus: MetadataAuditStatus = input.approved
    ? "verified"
    : "classified";
  const patchBody = {
    audit_status: nextStatus,
    stale: false,
    ...(input.approved
      ? { verified_by: input.actor, verified_at: now }
      : { verified_by: null, verified_at: null }),
    updated_at: now,
  };

  try {
    const encodedKey = encodeURIComponent(input.sourceKey);
    await Promise.all([
      supabaseRequest({
        method: "PATCH",
        path: `part_modules?source_key=eq.${encodedKey}`,
        prefer: "return=minimal",
        body: patchBody,
      }),
      supabaseRequest({
        method: "PATCH",
        path: `question_bank?source_key=eq.${encodedKey}`,
        prefer: "return=minimal",
        body: patchBody,
      }),
    ]);

    await supabaseRequest({
      method: "POST",
      path: "metadata_audit_log",
      prefer: "return=minimal",
      body: {
        entity_type: "exam_source",
        entity_id: input.sourceKey,
        new_status: nextStatus,
        actor: input.actor,
        notes: input.approved
          ? "Curator approved entire published source exam for SIMULACRUM."
          : "Curator revoked exam-level SIMULACRUM approval.",
      },
    });

    return { status: "saved" };
  } catch (error) {
    return { status: "failed", detail: describeError(error) };
  }
}

export interface GeneratedExamSessionLock {
  sessionMode: "practice" | "test";
  compositionMode: "generated";
  teacherId: string | null;
  studentName: string | null;
  studentClass: string | null;
  startedAt: string;
  /** Expiry timestamp after which an unsubmitted temporary attempt is eligible for cleanup. */
  expiresAt?: string;
  dropProfile?: TeacherDropProfileConfig | null;
}

export type GeneratedAttemptStatus =
  | "active"
  | "submitted"
  | "expired"
  | "abandoned";

export interface PersistedGeneratedExamRecord {
  generated_id: string;
  level: LevelId;
  category: "certificate" | "school";
  blueprint_id: string;
  blueprint_version: number;
  provenance: unknown;
  resolved_exam: ExamData;
  session_mode?: "practice" | "test" | null;
  composition_mode?: "generated" | null;
  attempt_status?: GeneratedAttemptStatus | null;
  expires_at?: string | null;
  teacher_id?: string | null;
  student_name?: string | null;
  student_class?: string | null;
  started_at?: string | null;
  submitted_at?: string | null;
  submission_result_id?: string | null;
  created_at?: string | null;
}

/**
 * Reads verified, non-stale `source_hash` maps from Supabase `part_modules`
 * and `question_bank` so the runtime registry accurately reflects curated
 * verification state. Returns empty maps if Supabase is unconfigured or fails.
 */
export async function fetchVerifiedAuditHashesFromSupabase(): Promise<{
  verifiedModules: Map<string, string>;
  verifiedQuestions: Map<string, string>;
}> {
  const verifiedModules = new Map<string, string>();
  const verifiedQuestions = new Map<string, string>();
  if (!isSupabaseConfigured()) {
    return { verifiedModules, verifiedQuestions };
  }

  try {
    const [modRows, qRows] = await Promise.all([
      supabaseRequest<Array<{ module_id: string; source_hash: string }>>({
        method: "GET",
        path: "part_modules?select=module_id,source_hash&audit_status=eq.verified&stale=eq.false&limit=5000",
      }),
      supabaseRequest<Array<{ bank_id: string; source_hash: string }>>({
        method: "GET",
        path: "question_bank?select=bank_id,source_hash&audit_status=eq.verified&stale=eq.false&limit=10000",
      }),
    ]);

    for (const row of modRows ?? []) {
      if (row.module_id && row.source_hash) {
        verifiedModules.set(row.module_id, row.source_hash);
      }
    }
    for (const row of qRows ?? []) {
      if (row.bank_id && row.source_hash) {
        verifiedQuestions.set(row.bank_id, row.source_hash);
      }
    }
  } catch (error) {
    console.warn(
      `[supabase] Could not hydrate verified audit hashes: ${describeError(error)}`,
    );
  }

  return { verifiedModules, verifiedQuestions };
}

/**
 * Verifies that Supabase is configured and `generated_exam_instances` is
 * accessible for persisting Ranked Exam instances.
 */
export async function isGeneratedExamPersistenceAvailable(): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  try {
    await supabaseRequest<Array<{ generated_id: string }>>({
      method: "GET",
      path: "generated_exam_instances?select=generated_id&limit=1",
    });
    return true;
  } catch {
    return false;
  }
}

/** Default TTL cap for temporary staged attempts (12 hours, matching session token TTL). */
const MAX_ATTEMPT_TTL_MS = 12 * 60 * 60 * 1000;
const ATTEMPT_GRACE_MS = 2 * 60 * 60 * 1000;

/** Computes the disposal expiry timestamp for a temporary generated attempt. */
export function computeAttemptExpiresAt(
  startedAtIso: string,
  durationMin: number,
): string {
  const startMs = Number.isFinite(Date.parse(startedAtIso))
    ? Date.parse(startedAtIso)
    : Date.now();
  const durationMs = Math.max(1, durationMin) * 60 * 1000;
  const ttlMs = Math.min(MAX_ATTEMPT_TTL_MS, durationMs + ATTEMPT_GRACE_MS);
  return new Date(startMs + ttlMs).toISOString();
}

/** Stages a temporary, single-use generated ExamData snapshot in Supabase. */
export async function saveGeneratedExamToSupabase(
  instance: GeneratedExamInstance,
  sessionLock?: GeneratedExamSessionLock,
): Promise<PersistenceOutcome> {
  if (!isSupabaseConfigured()) {
    return {
      status: "unconfigured",
      detail: "Supabase is not configured.",
    };
  }

  const startedAt = sessionLock?.startedAt ?? new Date().toISOString();
  const expiresAt =
    sessionLock?.expiresAt ??
    computeAttemptExpiresAt(startedAt, instance.resolvedExam.durationMin);

  try {
    await supabaseRequest({
      method: "POST",
      path: "generated_exam_instances?on_conflict=generated_id",
      prefer: "resolution=ignore-duplicates,return=minimal",
      body: {
        generated_id: instance.generatedId,
        level: instance.level,
        category: instance.category,
        blueprint_id: instance.blueprintId,
        blueprint_version: instance.blueprintVersion,
        provenance: instance.provenance,
        resolved_exam: instance.resolvedExam,
        attempt_status: "active",
        expires_at: expiresAt,
        ...(sessionLock
          ? {
              session_mode: sessionLock.sessionMode,
              composition_mode: sessionLock.compositionMode,
              teacher_id: sessionLock.teacherId,
              student_name: sessionLock.studentName,
              student_class: sessionLock.studentClass,
              started_at: startedAt,
              ...(sessionLock.dropProfile
                ? {
                    drop_profile_version: sessionLock.dropProfile.version,
                    drop_profile_snapshot: sessionLock.dropProfile,
                  }
                : {}),
            }
          : {}),
      },
    });
    return { status: "saved" };
  } catch (error) {
    return { status: "failed", detail: describeError(error) };
  }
}

/**
 * Reads the temporary staged generated exam record from Supabase
 * (server-only, includes authoritative answer keys for server-side grading).
 */
export async function readGeneratedExamRecordFromSupabase(
  generatedId: string,
): Promise<PersistedGeneratedExamRecord | null> {
  if (!isSupabaseConfigured() || !generatedId) return null;

  try {
    const rows = await supabaseRequest<Array<Record<string, unknown>>>({
      method: "GET",
      path: `generated_exam_instances?select=generated_id,level,category,blueprint_id,blueprint_version,provenance,resolved_exam,session_mode,composition_mode,attempt_status,expires_at,teacher_id,student_name,student_class,started_at,submitted_at,submission_result_id,created_at&generated_id=eq.${encodeURIComponent(generatedId)}&limit=1`,
    });
    const row = rows?.[0];
    if (!row || !isExamDataShape(row.resolved_exam)) return null;

    return {
      generated_id: String(row.generated_id),
      level: row.level as LevelId,
      category: row.category as "certificate" | "school",
      blueprint_id: String(row.blueprint_id),
      blueprint_version: Number(row.blueprint_version),
      provenance: row.provenance,
      resolved_exam: row.resolved_exam,
      session_mode: (row.session_mode as "practice" | "test" | null) ?? null,
      composition_mode: (row.composition_mode as "generated" | null) ?? null,
      attempt_status:
        (row.attempt_status as GeneratedAttemptStatus | null) ?? "active",
      expires_at: typeof row.expires_at === "string" ? row.expires_at : null,
      teacher_id: typeof row.teacher_id === "string" ? row.teacher_id : null,
      student_name:
        typeof row.student_name === "string" ? row.student_name : null,
      student_class:
        typeof row.student_class === "string" ? row.student_class : null,
      started_at: typeof row.started_at === "string" ? row.started_at : null,
      submitted_at:
        typeof row.submitted_at === "string" ? row.submitted_at : null,
      submission_result_id:
        typeof row.submission_result_id === "string"
          ? row.submission_result_id
          : null,
      created_at: typeof row.created_at === "string" ? row.created_at : null,
    };
  } catch (error) {
    console.error(
      `[supabase] Failed to load generated exam record "${generatedId}": ${describeError(error)}`,
    );
    return null;
  }
}

/**
 * Disposes of a single temporary generated exam payload immediately after
 * submission/grading completes. Never touches `exam_results`, source exams,
 * question bank tables, or media assets.
 */
export async function disposeGeneratedExamFromSupabase(
  generatedId: string,
): Promise<void> {
  if (!isSupabaseConfigured() || !generatedId) return;
  try {
    await supabaseRequest({
      method: "DELETE",
      path: `generated_exam_instances?generated_id=eq.${encodeURIComponent(generatedId)}`,
      prefer: "return=minimal",
    });
  } catch (error) {
    console.warn(
      `[supabase] Could not dispose temporary attempt "${generatedId}": ${describeError(error)}`,
    );
  }
}

/**
 * Purges expired or already-completed temporary attempts from
 * `generated_exam_instances` ONLY. Never deletes source exams, question bank
 * metadata, `exam_results`, or R2 media.
 */
export async function cleanupExpiredGeneratedAttemptsFromSupabase(
  nowIso: string = new Date().toISOString(),
): Promise<{ ok: boolean; deleted?: number; detail?: string }> {
  if (!isSupabaseConfigured()) {
    return { ok: false, detail: "Supabase is not configured." };
  }

  try {
    const deleted = await supabaseRequest<number>({
      method: "POST",
      path: "rpc/cleanup_expired_generated_attempts",
      body: { p_now: nowIso },
    });
    return { ok: true, deleted: typeof deleted === "number" ? deleted : 0 };
  } catch {
    // Fallback if the SQL RPC has not been applied yet: delete expired rows directly.
    try {
      await supabaseRequest({
        method: "DELETE",
        path: `generated_exam_instances?expires_at=lt.${encodeURIComponent(nowIso)}`,
        prefer: "return=minimal",
      });
      return { ok: true };
    } catch (error) {
      return { ok: false, detail: describeError(error) };
    }
  }
}

/** Locks a generated exam instance after its official submission is persisted. */
export async function markGeneratedExamSubmitted(
  generatedId: string,
  submittedAt: string,
  resultId: string | null,
): Promise<void> {
  if (!isSupabaseConfigured() || !generatedId) return;
  try {
    await supabaseRequest({
      method: "PATCH",
      path: `generated_exam_instances?generated_id=eq.${encodeURIComponent(generatedId)}&submitted_at=is.null`,
      prefer: "return=minimal",
      body: {
        submitted_at: submittedAt,
        ...(resultId ? { submission_result_id: resultId } : {}),
      },
    });
  } catch (error) {
    console.warn(
      `[supabase] Could not lock submitted_at on "${generatedId}": ${describeError(error)}`,
    );
  }
}

/**
 * Loads an immutable generated ExamData snapshot from Supabase so the existing
 * Exam Engine can execute it seamlessly.
 */
export async function readGeneratedExamFromSupabase(
  level: LevelId,
  generatedId: string,
): Promise<ExamData | null> {
  if (!isSupabaseConfigured()) return null;

  try {
    const rows = await supabaseRequest<Array<{ resolved_exam: unknown }>>({
      method: "GET",
      path: `generated_exam_instances?select=resolved_exam&level=eq.${encodeURIComponent(level)}&generated_id=eq.${encodeURIComponent(generatedId)}&limit=1`,
    });
    const raw = rows[0]?.resolved_exam;
    return isExamDataShape(raw) ? raw : null;
  } catch (error) {
    console.error(
      `[supabase] Failed to load generated exam "${level}/${generatedId}": ${describeError(error)}`,
    );
    return null;
  }
}

export interface PersistedTeacherDropProfileRow {
  id: string;
  teacher_id: string;
  scope_key: string;
  category: "certificate" | "school";
  level: string;
  grade: number | null;
  semester: number | null;
  source_weights: Record<string, SourceWeight>;
  version: number;
  updated_at: string;
}

/**
 * Sanitizes teacher source weights into sparse allowlist form:
 * - Only stores explicitly enabled sources: `1` (ON) or `3` (PRIORITY).
 * - Legacy `2` values are normalized to `3`.
 * - `0` (OFF) entries are omitted so missing keys always mean OFF.
 */
function sanitizeSourceWeights(
  raw: unknown,
): Record<string, SourceWeight> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return {};
  }
  const out: Record<string, SourceWeight> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    const normalized = normalizeSourceWeight(val);
    if (normalized === 1 || normalized === 3) {
      out[key] = normalized;
    }
  }
  return out;
}

/**
 * Reads a teacher's Drop Profile for a specific examination scope.
 * Returns null if Supabase is unconfigured or the teacher has no custom profile
 * (in which case the default pool with weight 1 applies).
 */
export async function readTeacherDropProfileFromSupabase(
  teacherId: string,
  scopeKey: string,
): Promise<TeacherDropProfileConfig | null> {
  if (!isSupabaseConfigured() || !teacherId || !scopeKey) return null;

  try {
    const rows = await supabaseRequest<Array<Record<string, unknown>>>({
      method: "GET",
      path: `teacher_drop_profiles?select=scope_key,version,source_weights&teacher_id=eq.${encodeURIComponent(teacherId)}&scope_key=eq.${encodeURIComponent(scopeKey)}&limit=1`,
    });
    const row = rows?.[0];
    if (!row) return null;
    return {
      scopeKey: String(row.scope_key),
      version: Number(row.version) || 1,
      sourceWeights: sanitizeSourceWeights(row.source_weights),
    };
  } catch (error) {
    console.warn(
      `[supabase] Could not read teacher drop profile (${teacherId}, ${scopeKey}): ${describeError(error)}`,
    );
    return null;
  }
}

/** Upserts a teacher's Drop Profile for a scope, incrementing its version on update. */
export async function saveTeacherDropProfileToSupabase(input: {
  teacherId: string;
  scopeKey: string;
  category: "certificate" | "school";
  level: string;
  grade: number | null;
  semester: number | null;
  sourceWeights: Record<string, SourceWeight>;
}): Promise<{ ok: true; profile: TeacherDropProfileConfig } | { ok: false; detail: string }> {
  if (!isSupabaseConfigured()) {
    return { ok: false, detail: "Supabase chưa được cấu hình." };
  }

  try {
    const existing = await readTeacherDropProfileFromSupabase(
      input.teacherId,
      input.scopeKey,
    );
    const nextVersion = existing ? existing.version + 1 : 1;
    const cleaned = sanitizeSourceWeights(input.sourceWeights);
    const now = new Date().toISOString();

    await supabaseRequest({
      method: "POST",
      path: "teacher_drop_profiles?on_conflict=teacher_id,scope_key",
      prefer: "resolution=merge-duplicates,return=minimal",
      body: {
        teacher_id: input.teacherId,
        scope_key: input.scopeKey,
        category: input.category,
        level: input.level,
        grade: input.grade,
        semester: input.semester,
        source_weights: cleaned,
        version: nextVersion,
        updated_at: now,
      },
    });

    return {
      ok: true,
      profile: {
        scopeKey: input.scopeKey,
        version: nextVersion,
        sourceWeights: cleaned,
      },
    };
  } catch (error) {
    return { ok: false, detail: describeError(error) };
  }
}

/** Deletes a teacher's custom Drop Profile for a scope (resets to default weight 1). */
export async function resetTeacherDropProfileInSupabase(
  teacherId: string,
  scopeKey: string,
): Promise<PersistenceOutcome> {
  if (!isSupabaseConfigured()) {
    return { status: "unconfigured", detail: "Supabase chưa được cấu hình." };
  }

  try {
    await supabaseRequest({
      method: "DELETE",
      path: `teacher_drop_profiles?teacher_id=eq.${encodeURIComponent(teacherId)}&scope_key=eq.${encodeURIComponent(scopeKey)}`,
      prefer: "return=minimal",
    });
    return { status: "saved" };
  } catch (error) {
    return { status: "failed", detail: describeError(error) };
  }
}

/**
 * Fetches source exam IDs from recent submitted `exam_results` provenance for a
 * blueprint (and optional teacher) so the compiler can softly avoid repeating
 * the exact same composition without relying on permanent `generated_exam_instances`.
 */
export async function fetchRecentGeneratedSourceExamIds(
  blueprintId: string,
  teacherId: string | null,
  limit = 3,
): Promise<string[]> {
  if (!isSupabaseConfigured() || !blueprintId) return [];
  try {
    const filters = [
      "select=provenance",
      "composition_mode=eq.generated",
      `blueprint_id=eq.${encodeURIComponent(blueprintId)}`,
      ...(teacherId ? [`teacher_id=eq.${encodeURIComponent(teacherId)}`] : []),
      "order=submitted_at.desc",
      `limit=${limit}`,
    ];
    const rows = await supabaseRequest<Array<{ provenance?: unknown }>>({
      method: "GET",
      path: `exam_results?${filters.join("&")}`,
    });
    const ids = new Set<string>();
    for (const row of rows ?? []) {
      const prov = row.provenance as { sourceExamIds?: unknown } | null;
      if (Array.isArray(prov?.sourceExamIds)) {
        for (const id of prov.sourceExamIds) {
          if (typeof id === "string" && id) ids.add(id);
        }
      }
    }
    return [...ids];
  } catch {
    return [];
  }
}
