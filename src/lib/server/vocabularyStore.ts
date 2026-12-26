import { isCertificateLevelId, isSchoolGrade, isSchoolSemester } from "@/lib/category";
import {
  isSchemaMismatchError,
  isSupabaseConfigured,
  SupabaseError,
  supabaseRequest,
} from "@/lib/server/supabase";
import {
  classifyVocabularyCandidate,
  getMissingOptionalFields,
} from "@/lib/vocab/dedupe";
import {
  buildVocabularySetSlug,
  isSafeMediaRef,
  normalizeAcceptedAlternatives,
  normalizeOptionalText,
  normalizeVocabLookupKey,
  normalizeVocabText,
} from "@/lib/vocab/normalize";
import type {
  VocabularyDryRunReport,
  VocabularyEntry,
  VocabularyEntryInput,
  VocabularyEntryWithSets,
  VocabularyScopeFilter,
  VocabularySet,
  VocabularySetDetail,
  VocabularySetInput,
  VocabularySetStatus,
  VocabularySetSummary,
} from "@/lib/vocab/types";
import type { CertificateLevelId, ExamCategory, SchoolGrade, SchoolSemester } from "@/types/exam";

export const VOCAB_PUBLISHED_CACHE_TAG = "vocab:published";

export class VocabularyStoreError extends Error {
  readonly code: "UNCONFIGURED" | "MIGRATION_REQUIRED" | "VALIDATION" | "NOT_FOUND" | "CONFLICT" | "DATABASE";
  readonly status: number;

  constructor(
    code: VocabularyStoreError["code"],
    message: string,
    status: number,
  ) {
    super(message);
    this.name = "VocabularyStoreError";
    this.code = code;
    this.status = status;
  }
}

const MIGRATION_MESSAGE =
  "Bảng Vocabulary Bank chưa được khởi tạo trên Supabase. Vui lòng chạy migration 20261229_unified_vocabulary_bank.sql.";

function handleDbError(error: unknown): never {
  if (error instanceof VocabularyStoreError) throw error;
  if (isSchemaMismatchError(error)) {
    throw new VocabularyStoreError("MIGRATION_REQUIRED", MIGRATION_MESSAGE, 503);
  }
  if (error instanceof SupabaseError) {
    if (error.code === "23503") {
      throw new VocabularyStoreError(
        "CONFLICT",
        "Từ vựng đang được sử dụng trong một hoặc nhiều bộ từ. Hãy gỡ khỏi các bộ từ trước khi xóa.",
        409,
      );
    }
    if (error.code === "23505") {
      throw new VocabularyStoreError(
        "CONFLICT",
        "Bộ từ vựng hoặc slug này đã tồn tại.",
        409,
      );
    }
    throw new VocabularyStoreError("DATABASE", error.message, error.status || 500);
  }
  throw new VocabularyStoreError(
    "DATABASE",
    error instanceof Error ? error.message : "Database error.",
    500,
  );
}

function assertConfigured(): void {
  if (!isSupabaseConfigured()) {
    throw new VocabularyStoreError(
      "UNCONFIGURED",
      "Supabase chưa được cấu hình (thiếu NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).",
      503,
    );
  }
}

export function validateVocabularyEntryInput(input: VocabularyEntryInput): {
  word: string;
  wordNormalized: string;
  partOfSpeech: string | null;
  meaningVi: string;
  meaningNormalized: string;
  definitionEn: string | null;
  exampleSentence: string | null;
  ipa: string | null;
  acceptedAlternatives: string[];
  audioPath: string | null;
  imagePath: string | null;
  sourceInfo: string | null;
} {
  const word = normalizeVocabText(input.word ?? "");
  const meaningVi = normalizeVocabText(input.meaningVi ?? "");
  if (!word) {
    throw new VocabularyStoreError("VALIDATION", "Word or phrase is required.", 400);
  }
  if (!meaningVi) {
    throw new VocabularyStoreError("VALIDATION", "Vietnamese meaning is required.", 400);
  }
  const audioPath = normalizeOptionalText(input.audioPath);
  const imagePath = normalizeOptionalText(input.imagePath);
  if (!isSafeMediaRef(audioPath)) {
    throw new VocabularyStoreError("VALIDATION", "Invalid audio reference.", 400);
  }
  if (!isSafeMediaRef(imagePath)) {
    throw new VocabularyStoreError("VALIDATION", "Invalid image reference.", 400);
  }

  return {
    word,
    wordNormalized: normalizeVocabLookupKey(word),
    partOfSpeech: normalizeOptionalText(input.partOfSpeech),
    meaningVi,
    meaningNormalized: normalizeVocabLookupKey(meaningVi),
    definitionEn: normalizeOptionalText(input.definitionEn),
    exampleSentence: normalizeOptionalText(input.exampleSentence),
    ipa: normalizeOptionalText(input.ipa),
    acceptedAlternatives: normalizeAcceptedAlternatives(input.acceptedAlternatives),
    audioPath,
    imagePath,
    sourceInfo: normalizeOptionalText(input.sourceInfo),
  };
}

export function validateVocabularySetInput(input: VocabularySetInput): {
  title: string;
  description: string | null;
  category: ExamCategory;
  certificateLevel: CertificateLevelId | null;
  topic: string | null;
  subtopic: string | null;
  grade: SchoolGrade | null;
  curriculum: string | null;
  semester: SchoolSemester | null;
  unit: string | null;
  displayOrder: number;
  slug: string;
} {
  const title = normalizeVocabText(input.title ?? "");
  if (!title) {
    throw new VocabularyStoreError("VALIDATION", "Set title is required.", 400);
  }
  if (input.category !== "certificate" && input.category !== "school") {
    throw new VocabularyStoreError("VALIDATION", "Invalid domain category.", 400);
  }

  if (input.category === "certificate") {
    if (!isCertificateLevelId(input.certificateLevel)) {
      throw new VocabularyStoreError("VALIDATION", "Valid certificate level is required.", 400);
    }
    const topic = normalizeOptionalText(input.topic);
    const subtopic = normalizeOptionalText(input.subtopic);
    return {
      title,
      description: normalizeOptionalText(input.description),
      category: "certificate",
      certificateLevel: input.certificateLevel,
      topic,
      subtopic,
      grade: null,
      curriculum: null,
      semester: null,
      unit: null,
      displayOrder: Number.isFinite(input.displayOrder) ? Math.trunc(input.displayOrder!) : 0,
      slug:
        normalizeOptionalText(input.slug) ??
        buildVocabularySetSlug(
          { category: "certificate", certificateLevel: input.certificateLevel, topic, subtopic },
          title,
        ),
    };
  }

  if (!isSchoolGrade(input.grade) || !isSchoolSemester(input.semester)) {
    throw new VocabularyStoreError(
      "VALIDATION",
      "School sets require grade (1–12) and semester (1 or 2).",
      400,
    );
  }
  const curriculum = normalizeOptionalText(input.curriculum);
  const unit = normalizeOptionalText(input.unit);
  const topic = normalizeOptionalText(input.topic);
  return {
    title,
    description: normalizeOptionalText(input.description),
    category: "school",
    certificateLevel: null,
    topic,
    subtopic: null,
    grade: input.grade,
    curriculum,
    semester: input.semester,
    unit,
    displayOrder: Number.isFinite(input.displayOrder) ? Math.trunc(input.displayOrder!) : 0,
    slug:
      normalizeOptionalText(input.slug) ??
      buildVocabularySetSlug(
        { category: "school", grade: input.grade, curriculum, semester: input.semester, unit, topic },
        title,
      ),
  };
}

function mapEntryRow(row: Record<string, unknown>): VocabularyEntry {
  return {
    id: String(row.id),
    word: String(row.word ?? ""),
    wordNormalized: String(row.word_normalized ?? normalizeVocabLookupKey(String(row.word ?? ""))),
    partOfSpeech: typeof row.part_of_speech === "string" ? row.part_of_speech : null,
    meaningVi: String(row.meaning_vi ?? ""),
    meaningNormalized: String(
      row.meaning_normalized ?? normalizeVocabLookupKey(String(row.meaning_vi ?? "")),
    ),
    definitionEn: typeof row.definition_en === "string" ? row.definition_en : null,
    exampleSentence: typeof row.example_sentence === "string" ? row.example_sentence : null,
    ipa: typeof row.ipa === "string" ? row.ipa : null,
    acceptedAlternatives: normalizeAcceptedAlternatives(row.accepted_alternatives),
    audioPath: typeof row.audio_path === "string" ? row.audio_path : null,
    imagePath: typeof row.image_path === "string" ? row.image_path : null,
    sourceInfo: typeof row.source_info === "string" ? row.source_info : null,
    createdBy: typeof row.created_by === "string" ? row.created_by : null,
    createdAt: String(row.created_at ?? ""),
    updatedAt: String(row.updated_at ?? ""),
  };
}

function mapSetRow(row: Record<string, unknown>): VocabularySet {
  return {
    id: String(row.id),
    slug: typeof row.slug === "string" ? row.slug : null,
    title: String(row.title ?? ""),
    description: typeof row.description === "string" ? row.description : null,
    category: row.category === "school" ? "school" : "certificate",
    certificateLevel:
      typeof row.certificate_level === "string" && isCertificateLevelId(row.certificate_level)
        ? row.certificate_level
        : null,
    topic: typeof row.topic === "string" ? row.topic : null,
    subtopic: typeof row.subtopic === "string" ? row.subtopic : null,
    grade: typeof row.grade === "number" && isSchoolGrade(row.grade) ? row.grade : null,
    curriculum: typeof row.curriculum === "string" ? row.curriculum : null,
    semester:
      typeof row.semester === "number" && isSchoolSemester(row.semester)
        ? row.semester
        : null,
    unit: typeof row.unit === "string" ? row.unit : null,
    status: row.status === "published" ? "published" : "draft",
    displayOrder: Number.isFinite(Number(row.display_order)) ? Number(row.display_order) : 0,
    publishedAt: typeof row.published_at === "string" ? row.published_at : null,
    publishedBy: typeof row.published_by === "string" ? row.published_by : null,
    createdBy: typeof row.created_by === "string" ? row.created_by : null,
    createdAt: String(row.created_at ?? ""),
    updatedAt: String(row.updated_at ?? ""),
  };
}

export interface VocabularyRepository {
  listSets(filter?: VocabularyScopeFilter): Promise<VocabularySetSummary[]>;
  getSetDetail(setId: string, options?: { publishedOnly?: boolean }): Promise<VocabularySetDetail | null>;
  createSet(input: VocabularySetInput, actorId: string | null): Promise<VocabularySet>;
  updateSet(
    setId: string,
    patch: Partial<VocabularySetInput> & { status?: VocabularySetStatus },
    actorId: string | null,
  ): Promise<VocabularySet>;
  bulkUpdateSets(
    setIds: string[],
    patch: { status?: VocabularySetStatus; topic?: string | null; curriculum?: string | null; unit?: string | null },
    actorId: string | null,
  ): Promise<number>;
  deleteSet(setId: string): Promise<void>;
  listAllEntries(): Promise<VocabularyEntry[]>;
  listEntriesWithSets(options?: {
    search?: string;
    filter?: VocabularyScopeFilter;
    duplicatesOnly?: boolean;
    missingOptionalOnly?: boolean;
  }): Promise<VocabularyEntryWithSets[]>;
  createEntry(
    input: VocabularyEntryInput,
    actorId: string | null,
    options?: { allowDistinctSense?: boolean; attachSetId?: string },
  ): Promise<{ entry: VocabularyEntry; conflict?: VocabularyEntry[] }>;
  updateEntry(entryId: string, input: Partial<VocabularyEntryInput>): Promise<VocabularyEntry>;
  deleteEntrySafely(entryId: string): Promise<void>;
  attachEntriesToSet(setId: string, entryIds: string[]): Promise<number>;
  removeEntriesFromSet(setId: string, entryIds: string[]): Promise<number>;
  reorderSetEntries(setId: string, orderedEntryIds: string[]): Promise<void>;
  ingestDraftBatch(
    report: VocabularyDryRunReport,
    actorId: string | null,
  ): Promise<{
    setIds: string[];
    createdSets: number;
    updatedSets: number;
    insertedEntries: number;
    reusedEntries: number;
    attachedItems: number;
    skippedDuplicates: number;
    skippedConflicts: number;
  }>;
}

/**
 * In-memory VocabularyRepository used by unit and integration tests.
 * Enforces identical validation, sense-aware dedupe, draft isolation, and
 * shared-entry deletion constraints as Supabase.
 */
export function createInMemoryVocabularyRepository(): VocabularyRepository {
  const entries = new Map<string, VocabularyEntry>();
  const sets = new Map<string, VocabularySet>();
  const memberships = new Map<string, string[]>(); // setId -> ordered entryIds
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}-${seq++}`;
  const nowIso = () => new Date().toISOString();

  function matchesScope(set: VocabularySet, filter?: VocabularyScopeFilter): boolean {
    if (!filter) return true;
    if (filter.status && set.status !== filter.status) return false;
    if (filter.category && set.category !== filter.category) return false;
    if (filter.category === "certificate" && filter.certificateLevel && set.certificateLevel !== filter.certificateLevel) {
      return false;
    }
    if (filter.category === "school") {
      if (filter.grade && set.grade !== filter.grade) return false;
      if (filter.semester && set.semester !== filter.semester) return false;
    }
    return true;
  }

  return {
    async listSets(filter) {
      return [...sets.values()]
        .filter((s) => matchesScope(s, filter))
        .sort((a, b) => a.displayOrder - b.displayOrder || a.title.localeCompare(b.title))
        .map((s) => ({
          ...s,
          entryCount: (memberships.get(s.id) ?? []).length,
        }));
    },
    async getSetDetail(setId, options) {
      const set = sets.get(setId);
      if (!set) return null;
      if (options?.publishedOnly && set.status !== "published") return null;
      const orderedIds = memberships.get(set.id) ?? [];
      return {
        ...set,
        entries: orderedIds
          .map((id) => entries.get(id))
          .filter((e): e is VocabularyEntry => Boolean(e)),
      };
    },
    async createSet(input, actorId) {
      const v = validateVocabularySetInput(input);
      for (const existing of sets.values()) {
        if (existing.slug === v.slug) {
          throw new VocabularyStoreError("CONFLICT", "Vocabulary set slug already exists.", 409);
        }
      }
      const now = nowIso();
      const set: VocabularySet = {
        id: nextId("set"),
        ...v,
        status: "draft",
        publishedAt: null,
        publishedBy: null,
        createdBy: actorId,
        createdAt: now,
        updatedAt: now,
      };
      sets.set(set.id, set);
      memberships.set(set.id, []);
      return set;
    },
    async updateSet(setId, patch, actorId) {
      const existing = sets.get(setId);
      if (!existing) throw new VocabularyStoreError("NOT_FOUND", "Vocabulary set not found.", 404);
      const merged = validateVocabularySetInput({
        title: patch.title ?? existing.title,
        description: patch.description !== undefined ? patch.description : existing.description,
        category: patch.category ?? existing.category,
        certificateLevel:
          patch.certificateLevel !== undefined ? patch.certificateLevel : existing.certificateLevel,
        topic: patch.topic !== undefined ? patch.topic : existing.topic,
        subtopic: patch.subtopic !== undefined ? patch.subtopic : existing.subtopic,
        grade: patch.grade !== undefined ? patch.grade : existing.grade,
        curriculum: patch.curriculum !== undefined ? patch.curriculum : existing.curriculum,
        semester: patch.semester !== undefined ? patch.semester : existing.semester,
        unit: patch.unit !== undefined ? patch.unit : existing.unit,
        displayOrder: patch.displayOrder ?? existing.displayOrder,
        slug: patch.slug ?? existing.slug,
      });
      const nextStatus = patch.status ?? existing.status;
      const now = nowIso();
      const updated: VocabularySet = {
        ...existing,
        ...merged,
        status: nextStatus,
        publishedAt: nextStatus === "published" ? existing.publishedAt ?? now : null,
        publishedBy: nextStatus === "published" ? actorId : null,
        updatedAt: now,
      };
      sets.set(setId, updated);
      return updated;
    },
    async bulkUpdateSets(setIds, patch, actorId) {
      let count = 0;
      for (const id of setIds) {
        const existing = sets.get(id);
        if (!existing) continue;
        const now = nowIso();
        const nextStatus = patch.status ?? existing.status;
        sets.set(id, {
          ...existing,
          status: nextStatus,
          topic: patch.topic !== undefined ? normalizeOptionalText(patch.topic) : existing.topic,
          curriculum:
            patch.curriculum !== undefined ? normalizeOptionalText(patch.curriculum) : existing.curriculum,
          unit: patch.unit !== undefined ? normalizeOptionalText(patch.unit) : existing.unit,
          publishedAt: nextStatus === "published" ? existing.publishedAt ?? now : null,
          publishedBy: nextStatus === "published" ? actorId : null,
          updatedAt: now,
        });
        count += 1;
      }
      return count;
    },
    async deleteSet(setId) {
      sets.delete(setId);
      memberships.delete(setId);
    },
    async listAllEntries() {
      return [...entries.values()].sort((a, b) => a.word.localeCompare(b.word));
    },
    async listEntriesWithSets(options) {
      const q = normalizeVocabLookupKey(options?.search ?? "");
      const wordCounts = new Map<string, number>();
      for (const e of entries.values()) {
        wordCounts.set(e.wordNormalized, (wordCounts.get(e.wordNormalized) ?? 0) + 1);
      }

      const result: VocabularyEntryWithSets[] = [];
      for (const entry of entries.values()) {
        const linkedSets = [...sets.values()]
          .filter((s) => (memberships.get(s.id) ?? []).includes(entry.id))
          .map((s) => ({
            id: s.id,
            title: s.title,
            status: s.status,
            category: s.category,
            certificateLevel: s.certificateLevel,
            grade: s.grade,
            semester: s.semester,
            topic: s.topic,
            unit: s.unit,
          }));
        if (options?.filter && !linkedSets.some((s) => matchesScope(sets.get(s.id)!, options.filter))) {
          continue;
        }
        if (q) {
          const hit =
            entry.wordNormalized.includes(q) ||
            entry.meaningNormalized.includes(q) ||
            (entry.definitionEn?.toLowerCase().includes(q) ?? false);
          if (!hit) continue;
        }
        const missingFields = getMissingOptionalFields(entry);
        const hasPotentialDuplicate = (wordCounts.get(entry.wordNormalized) ?? 0) > 1;
        if (options?.duplicatesOnly && !hasPotentialDuplicate) continue;
        if (options?.missingOptionalOnly && missingFields.length === 0) continue;
        result.push({ ...entry, sets: linkedSets, missingFields, hasPotentialDuplicate });
      }
      return result.sort((a, b) => a.word.localeCompare(b.word));
    },
    async createEntry(input, actorId, options) {
      const v = validateVocabularyEntryInput(input);
      const targetSetIds = new Set(
        options?.attachSetId ? (memberships.get(options.attachSetId) ?? []) : [],
      );
      const check = classifyVocabularyCandidate(
        { word: v.word, meaningVi: v.meaningVi, partOfSpeech: v.partOfSpeech },
        [...entries.values()],
        targetSetIds,
      );

      if (check.status === "existing_match_already_in_set" && check.matchedEntry) {
        return { entry: check.matchedEntry };
      }
      if (check.status === "existing_match_new_association" && check.matchedEntry) {
        if (options?.attachSetId) {
          const list = memberships.get(options.attachSetId) ?? [];
          if (!list.includes(check.matchedEntry.id)) {
            memberships.set(options.attachSetId, [...list, check.matchedEntry.id]);
          }
        }
        return { entry: check.matchedEntry };
      }
      if (check.status === "linguistic_conflict" && !options?.allowDistinctSense) {
        throw new VocabularyStoreError("CONFLICT", check.reason, 409);
      }

      const now = nowIso();
      const entry: VocabularyEntry = {
        id: nextId("entry"),
        ...v,
        createdBy: actorId,
        createdAt: now,
        updatedAt: now,
      };
      entries.set(entry.id, entry);
      if (options?.attachSetId && sets.has(options.attachSetId)) {
        const list = memberships.get(options.attachSetId) ?? [];
        memberships.set(options.attachSetId, [...list, entry.id]);
      }
      return { entry };
    },
    async updateEntry(entryId, input) {
      const existing = entries.get(entryId);
      if (!existing) throw new VocabularyStoreError("NOT_FOUND", "Vocabulary entry not found.", 404);
      const v = validateVocabularyEntryInput({
        word: input.word ?? existing.word,
        meaningVi: input.meaningVi ?? existing.meaningVi,
        partOfSpeech: input.partOfSpeech !== undefined ? input.partOfSpeech : existing.partOfSpeech,
        definitionEn: input.definitionEn !== undefined ? input.definitionEn : existing.definitionEn,
        exampleSentence:
          input.exampleSentence !== undefined ? input.exampleSentence : existing.exampleSentence,
        ipa: input.ipa !== undefined ? input.ipa : existing.ipa,
        acceptedAlternatives:
          input.acceptedAlternatives !== undefined
            ? input.acceptedAlternatives
            : existing.acceptedAlternatives,
        audioPath: input.audioPath !== undefined ? input.audioPath : existing.audioPath,
        imagePath: input.imagePath !== undefined ? input.imagePath : existing.imagePath,
        sourceInfo: input.sourceInfo !== undefined ? input.sourceInfo : existing.sourceInfo,
      });
      const updated: VocabularyEntry = { ...existing, ...v, updatedAt: nowIso() };
      entries.set(entryId, updated);
      return updated;
    },
    async deleteEntrySafely(entryId) {
      const refs = [...sets.values()].filter((s) =>
        (memberships.get(s.id) ?? []).includes(entryId),
      );
      if (refs.length > 0) {
        throw new VocabularyStoreError(
          "CONFLICT",
          `Cannot delete entry referenced by ${refs.length} set(s): ${refs.map((r) => r.title).join(", ")}`,
          409,
        );
      }
      entries.delete(entryId);
    },
    async attachEntriesToSet(setId, entryIds) {
      if (!sets.has(setId)) throw new VocabularyStoreError("NOT_FOUND", "Set not found.", 404);
      const list = [...(memberships.get(setId) ?? [])];
      const existing = new Set(list);
      let added = 0;
      for (const id of entryIds) {
        if (!entries.has(id) || existing.has(id)) continue;
        existing.add(id);
        list.push(id);
        added += 1;
      }
      memberships.set(setId, list);
      return added;
    },
    async removeEntriesFromSet(setId, entryIds) {
      if (!sets.has(setId)) throw new VocabularyStoreError("NOT_FOUND", "Set not found.", 404);
      const removeSet = new Set(entryIds);
      const prev = memberships.get(setId) ?? [];
      const next = prev.filter((id) => !removeSet.has(id));
      memberships.set(setId, next);
      return prev.length - next.length;
    },
    async reorderSetEntries(setId, orderedEntryIds) {
      if (!sets.has(setId)) throw new VocabularyStoreError("NOT_FOUND", "Set not found.", 404);
      const current = new Set(memberships.get(setId) ?? []);
      const next = orderedEntryIds.filter((id) => current.has(id));
      for (const id of current) {
        if (!next.includes(id)) next.push(id);
      }
      memberships.set(setId, next);
    },
    async ingestDraftBatch(report, actorId) {
      let createdSets = 0;
      let updatedSets = 0;
      let insertedEntries = 0;
      let reusedEntries = 0;
      let attachedItems = 0;
      let skippedDuplicates = 0;
      let skippedConflicts = 0;

      const setIdBySlug = new Map<string, string>();
      for (const proposed of report.proposedSets) {
        const existingSet = [...sets.values()].find((s) => s.slug === proposed.slug);
        if (existingSet) {
          setIdBySlug.set(proposed.slug, existingSet.id);
          updatedSets += 1;
        } else {
          const created = await this.createSet(
            {
              title: proposed.title,
              category: proposed.category,
              certificateLevel: proposed.certificateLevel,
              topic: proposed.topic,
              subtopic: proposed.subtopic,
              grade: proposed.grade,
              curriculum: proposed.curriculum,
              semester: proposed.semester,
              unit: proposed.unit,
              slug: proposed.slug,
              description: report.batchClassification.description,
            },
            actorId,
          );
          setIdBySlug.set(proposed.slug, created.id);
          createdSets += 1;
        }
      }

      for (const c of report.candidates) {
        if (c.status === "invalid_entry") continue;
        if (c.status === "linguistic_conflict") {
          skippedConflicts += 1;
          continue;
        }
        const targetSetId = setIdBySlug.get(c.targetSetSlug);
        if (!targetSetId) continue;

        if (c.status === "existing_match_already_in_set") {
          skippedDuplicates += 1;
          continue;
        }

        if (c.status === "existing_match_new_association" && c.matchedEntryId) {
          const added = await this.attachEntriesToSet(targetSetId, [c.matchedEntryId]);
          reusedEntries += 1;
          attachedItems += added;
          continue;
        }

        // Re-check against live state for intra-batch repeated rows.
        const currentSetIds = new Set(memberships.get(targetSetId) ?? []);
        const recheck = classifyVocabularyCandidate(
          { word: c.word, meaningVi: c.meaningVi, partOfSpeech: c.partOfSpeech },
          [...entries.values()],
          currentSetIds,
        );
        if (recheck.status === "existing_match_already_in_set") {
          skippedDuplicates += 1;
          continue;
        }
        if (recheck.status === "existing_match_new_association" && recheck.matchedEntry) {
          const added = await this.attachEntriesToSet(targetSetId, [recheck.matchedEntry.id]);
          reusedEntries += 1;
          attachedItems += added;
          continue;
        }
        if (recheck.status === "linguistic_conflict") {
          skippedConflicts += 1;
          continue;
        }

        const created = await this.createEntry(
          {
            word: c.word,
            meaningVi: c.meaningVi,
            partOfSpeech: c.partOfSpeech,
            definitionEn: c.definitionEn,
            exampleSentence: c.exampleSentence,
            ipa: c.ipa,
            acceptedAlternatives: c.acceptedAlternatives,
            audioPath: c.audioPath,
            imagePath: c.imagePath,
            sourceInfo: c.sourceInfo,
          },
          actorId,
          { attachSetId: targetSetId },
        );
        if (created.entry) {
          insertedEntries += 1;
          attachedItems += 1;
        }
      }

      const setIds = [
        ...new Set(
          report.proposedSets
            .map((p) => setIdBySlug.get(p.slug))
            .filter((id): id is string => Boolean(id)),
        ),
      ];

      return {
        setIds,
        createdSets,
        updatedSets,
        insertedEntries,
        reusedEntries,
        attachedItems,
        skippedDuplicates,
        skippedConflicts,
      };
    },
  };
}

function buildSetFilterQuery(filter?: VocabularyScopeFilter): string {
  const clauses: string[] = [];
  if (filter?.status) clauses.push(`status=eq.${encodeURIComponent(filter.status)}`);
  if (filter?.category) clauses.push(`category=eq.${encodeURIComponent(filter.category)}`);
  if (filter?.category === "certificate" && filter.certificateLevel) {
    clauses.push(`certificate_level=eq.${encodeURIComponent(filter.certificateLevel)}`);
  }
  if (filter?.category === "school") {
    if (filter.grade) clauses.push(`grade=eq.${filter.grade}`);
    if (filter.semester) clauses.push(`semester=eq.${filter.semester}`);
  }
  return clauses.join("&");
}

/** Default PostgREST repository backed by Supabase `service_role`. */
export const supabaseVocabularyRepository: VocabularyRepository = {
  async listSets(filter) {
    assertConfigured();
    try {
      const qs = buildSetFilterQuery(filter);
      const rows = await supabaseRequest<Array<Record<string, unknown>>>({
        method: "GET",
        path: `vocabulary_sets?select=*${qs ? `&${qs}` : ""}&order=display_order.asc,title.asc`,
      });
      const sets = (rows ?? []).map(mapSetRow);
      if (sets.length === 0) return [];

      const idList = sets.map((s) => s.id).join(",");
      const items = await supabaseRequest<Array<{ set_id: string }>>({
        method: "GET",
        path: `vocabulary_set_items?select=set_id&set_id=in.(${encodeURIComponent(idList).replace(/%2C/g, ",")})`,
      });
      const counts = new Map<string, number>();
      for (const row of items ?? []) {
        counts.set(row.set_id, (counts.get(row.set_id) ?? 0) + 1);
      }
      return sets.map((s) => ({ ...s, entryCount: counts.get(s.id) ?? 0 }));
    } catch (error) {
      handleDbError(error);
    }
  },

  async getSetDetail(setId, options) {
    assertConfigured();
    try {
      const statusClause = options?.publishedOnly ? "&status=eq.published" : "";
      const rows = await supabaseRequest<Array<Record<string, unknown>>>({
        method: "GET",
        path: `vocabulary_sets?select=*&id=eq.${encodeURIComponent(setId)}${statusClause}&limit=1`,
      });
      const rawSet = rows?.[0];
      if (!rawSet) return null;
      const set = mapSetRow(rawSet);

      const links = await supabaseRequest<Array<{ entry_id: string; display_order: number }>>({
        method: "GET",
        path: `vocabulary_set_items?select=entry_id,display_order&set_id=eq.${encodeURIComponent(set.id)}&order=display_order.asc`,
      });
      if (!links || links.length === 0) {
        return { ...set, entries: [] };
      }

      const ids = links.map((l) => l.entry_id).join(",");
      const entryRows = await supabaseRequest<Array<Record<string, unknown>>>({
        method: "GET",
        path: `vocabulary_entries?select=*&id=in.(${encodeURIComponent(ids).replace(/%2C/g, ",")})`,
      });
      const byId = new Map((entryRows ?? []).map((r) => [String(r.id), mapEntryRow(r)]));
      return {
        ...set,
        entries: links
          .map((l) => byId.get(l.entry_id))
          .filter((e): e is VocabularyEntry => Boolean(e)),
      };
    } catch (error) {
      handleDbError(error);
    }
  },

  async createSet(input, actorId) {
    assertConfigured();
    const v = validateVocabularySetInput(input);
    try {
      const rows = await supabaseRequest<Array<Record<string, unknown>>>({
        method: "POST",
        path: "vocabulary_sets",
        prefer: "return=representation",
        body: {
          slug: v.slug,
          title: v.title,
          description: v.description,
          category: v.category,
          certificate_level: v.certificateLevel,
          topic: v.topic,
          subtopic: v.subtopic,
          grade: v.grade,
          curriculum: v.curriculum,
          semester: v.semester,
          unit: v.unit,
          status: "draft",
          display_order: v.displayOrder,
          created_by: actorId,
        },
      });
      return mapSetRow(rows[0]);
    } catch (error) {
      handleDbError(error);
    }
  },

  async updateSet(setId, patch, actorId) {
    assertConfigured();
    const existingDetail = await this.getSetDetail(setId);
    if (!existingDetail) {
      throw new VocabularyStoreError("NOT_FOUND", "Vocabulary set not found.", 404);
    }
    const merged = validateVocabularySetInput({
      title: patch.title ?? existingDetail.title,
      description:
        patch.description !== undefined ? patch.description : existingDetail.description,
      category: patch.category ?? existingDetail.category,
      certificateLevel:
        patch.certificateLevel !== undefined
          ? patch.certificateLevel
          : existingDetail.certificateLevel,
      topic: patch.topic !== undefined ? patch.topic : existingDetail.topic,
      subtopic: patch.subtopic !== undefined ? patch.subtopic : existingDetail.subtopic,
      grade: patch.grade !== undefined ? patch.grade : existingDetail.grade,
      curriculum:
        patch.curriculum !== undefined ? patch.curriculum : existingDetail.curriculum,
      semester: patch.semester !== undefined ? patch.semester : existingDetail.semester,
      unit: patch.unit !== undefined ? patch.unit : existingDetail.unit,
      displayOrder: patch.displayOrder ?? existingDetail.displayOrder,
      slug: patch.slug ?? existingDetail.slug,
    });
    const nextStatus = patch.status ?? existingDetail.status;
    try {
      const rows = await supabaseRequest<Array<Record<string, unknown>>>({
        method: "PATCH",
        path: `vocabulary_sets?id=eq.${encodeURIComponent(setId)}`,
        prefer: "return=representation",
        body: {
          slug: merged.slug,
          title: merged.title,
          description: merged.description,
          category: merged.category,
          certificate_level: merged.certificateLevel,
          topic: merged.topic,
          subtopic: merged.subtopic,
          grade: merged.grade,
          curriculum: merged.curriculum,
          semester: merged.semester,
          unit: merged.unit,
          display_order: merged.displayOrder,
          status: nextStatus,
          published_at:
            nextStatus === "published"
              ? existingDetail.publishedAt ?? new Date().toISOString()
              : null,
          published_by: nextStatus === "published" ? actorId : null,
        },
      });
      return mapSetRow(rows[0]);
    } catch (error) {
      handleDbError(error);
    }
  },

  async bulkUpdateSets(setIds, patch, actorId) {
    assertConfigured();
    if (setIds.length === 0) return 0;
    try {
      const body: Record<string, unknown> = {};
      if (patch.status) {
        body.status = patch.status;
        body.published_at = patch.status === "published" ? new Date().toISOString() : null;
        body.published_by = patch.status === "published" ? actorId : null;
      }
      if (patch.topic !== undefined) body.topic = normalizeOptionalText(patch.topic);
      if (patch.curriculum !== undefined) body.curriculum = normalizeOptionalText(patch.curriculum);
      if (patch.unit !== undefined) body.unit = normalizeOptionalText(patch.unit);
      if (Object.keys(body).length === 0) return 0;

      const ids = setIds.join(",");
      await supabaseRequest({
        method: "PATCH",
        path: `vocabulary_sets?id=in.(${encodeURIComponent(ids).replace(/%2C/g, ",")})`,
        prefer: "return=minimal",
        body,
      });
      return setIds.length;
    } catch (error) {
      handleDbError(error);
    }
  },

  async deleteSet(setId) {
    assertConfigured();
    try {
      await supabaseRequest({
        method: "DELETE",
        path: `vocabulary_sets?id=eq.${encodeURIComponent(setId)}`,
        prefer: "return=minimal",
      });
    } catch (error) {
      handleDbError(error);
    }
  },

  async listAllEntries() {
    assertConfigured();
    try {
      const rows = await supabaseRequest<Array<Record<string, unknown>>>({
        method: "GET",
        path: "vocabulary_entries?select=*&order=word.asc&limit=10000",
      });
      return (rows ?? []).map(mapEntryRow);
    } catch (error) {
      handleDbError(error);
    }
  },

  async listEntriesWithSets(options) {
    assertConfigured();
    try {
      const [allEntries, allSets, allLinks] = await Promise.all([
        this.listAllEntries(),
        supabaseRequest<Array<Record<string, unknown>>>({
          method: "GET",
          path: "vocabulary_sets?select=*&order=title.asc&limit=2000",
        }),
        supabaseRequest<Array<{ set_id: string; entry_id: string }>>({
          method: "GET",
          path: "vocabulary_set_items?select=set_id,entry_id&limit=20000",
        }),
      ]);

      const setById = new Map((allSets ?? []).map((r) => [String(r.id), mapSetRow(r)]));
      const setsByEntry = new Map<string, VocabularySet[]>();
      for (const link of allLinks ?? []) {
        const s = setById.get(link.set_id);
        if (!s) continue;
        const arr = setsByEntry.get(link.entry_id) ?? [];
        arr.push(s);
        setsByEntry.set(link.entry_id, arr);
      }

      const wordCounts = new Map<string, number>();
      for (const entry of allEntries) {
        wordCounts.set(entry.wordNormalized, (wordCounts.get(entry.wordNormalized) ?? 0) + 1);
      }

      const q = normalizeVocabLookupKey(options?.search ?? "");
      const filter = options?.filter;

      return allEntries
        .map((entry) => {
          const linked = setsByEntry.get(entry.id) ?? [];
          return {
            ...entry,
            sets: linked.map((s) => ({
              id: s.id,
              title: s.title,
              status: s.status,
              category: s.category,
              certificateLevel: s.certificateLevel,
              grade: s.grade,
              semester: s.semester,
              topic: s.topic,
              unit: s.unit,
            })),
            missingFields: getMissingOptionalFields(entry),
            hasPotentialDuplicate: (wordCounts.get(entry.wordNormalized) ?? 0) > 1,
          };
        })
        .filter((item) => {
          if (filter && filter.category) {
            const matched = item.sets.some((s) => {
              if (s.category !== filter.category) return false;
              if (filter.category === "certificate" && filter.certificateLevel) {
                return s.certificateLevel === filter.certificateLevel;
              }
              if (filter.category === "school") {
                if (filter.grade && s.grade !== filter.grade) return false;
                if (filter.semester && s.semester !== filter.semester) return false;
              }
              return true;
            });
            if (!matched) return false;
          }
          if (q) {
            const hit =
              item.wordNormalized.includes(q) ||
              item.meaningNormalized.includes(q) ||
              (item.definitionEn?.toLowerCase().includes(q) ?? false);
            if (!hit) return false;
          }
          if (options?.duplicatesOnly && !item.hasPotentialDuplicate) return false;
          if (options?.missingOptionalOnly && item.missingFields.length === 0) return false;
          return true;
        });
    } catch (error) {
      handleDbError(error);
    }
  },

  async createEntry(input, actorId, options) {
    assertConfigured();
    const v = validateVocabularyEntryInput(input);
    const existingAll = await this.listAllEntries();
    let targetEntryIds = new Set<string>();
    if (options?.attachSetId) {
      const detail = await this.getSetDetail(options.attachSetId);
      if (!detail) throw new VocabularyStoreError("NOT_FOUND", "Target vocabulary set not found.", 404);
      targetEntryIds = new Set(detail.entries.map((e) => e.id));
    }

    const check = classifyVocabularyCandidate(
      { word: v.word, meaningVi: v.meaningVi, partOfSpeech: v.partOfSpeech },
      existingAll,
      targetEntryIds,
    );

    if (check.status === "existing_match_already_in_set" && check.matchedEntry) {
      return { entry: check.matchedEntry };
    }
    if (check.status === "existing_match_new_association" && check.matchedEntry) {
      if (options?.attachSetId) {
        await this.attachEntriesToSet(options.attachSetId, [check.matchedEntry.id]);
      }
      return { entry: check.matchedEntry };
    }
    if (check.status === "linguistic_conflict" && !options?.allowDistinctSense) {
      throw new VocabularyStoreError("CONFLICT", check.reason, 409);
    }

    try {
      const rows = await supabaseRequest<Array<Record<string, unknown>>>({
        method: "POST",
        path: "vocabulary_entries",
        prefer: "return=representation",
        body: {
          word: v.word,
          word_normalized: v.wordNormalized,
          part_of_speech: v.partOfSpeech,
          meaning_vi: v.meaningVi,
          meaning_normalized: v.meaningNormalized,
          definition_en: v.definitionEn,
          example_sentence: v.exampleSentence,
          ipa: v.ipa,
          accepted_alternatives: v.acceptedAlternatives,
          audio_path: v.audioPath,
          image_path: v.imagePath,
          source_info: v.sourceInfo,
          created_by: actorId,
        },
      });
      const entry = mapEntryRow(rows[0]);
      if (options?.attachSetId) {
        await this.attachEntriesToSet(options.attachSetId, [entry.id]);
      }
      return { entry };
    } catch (error) {
      handleDbError(error);
    }
  },

  async updateEntry(entryId, input) {
    assertConfigured();
    try {
      const existingRows = await supabaseRequest<Array<Record<string, unknown>>>({
        method: "GET",
        path: `vocabulary_entries?select=*&id=eq.${encodeURIComponent(entryId)}&limit=1`,
      });
      const raw = existingRows?.[0];
      if (!raw) throw new VocabularyStoreError("NOT_FOUND", "Vocabulary entry not found.", 404);
      const existing = mapEntryRow(raw);
      const v = validateVocabularyEntryInput({
        word: input.word ?? existing.word,
        meaningVi: input.meaningVi ?? existing.meaningVi,
        partOfSpeech: input.partOfSpeech !== undefined ? input.partOfSpeech : existing.partOfSpeech,
        definitionEn: input.definitionEn !== undefined ? input.definitionEn : existing.definitionEn,
        exampleSentence:
          input.exampleSentence !== undefined ? input.exampleSentence : existing.exampleSentence,
        ipa: input.ipa !== undefined ? input.ipa : existing.ipa,
        acceptedAlternatives:
          input.acceptedAlternatives !== undefined
            ? input.acceptedAlternatives
            : existing.acceptedAlternatives,
        audioPath: input.audioPath !== undefined ? input.audioPath : existing.audioPath,
        imagePath: input.imagePath !== undefined ? input.imagePath : existing.imagePath,
        sourceInfo: input.sourceInfo !== undefined ? input.sourceInfo : existing.sourceInfo,
      });
      const rows = await supabaseRequest<Array<Record<string, unknown>>>({
        method: "PATCH",
        path: `vocabulary_entries?id=eq.${encodeURIComponent(entryId)}`,
        prefer: "return=representation",
        body: {
          word: v.word,
          word_normalized: v.wordNormalized,
          part_of_speech: v.partOfSpeech,
          meaning_vi: v.meaningVi,
          meaning_normalized: v.meaningNormalized,
          definition_en: v.definitionEn,
          example_sentence: v.exampleSentence,
          ipa: v.ipa,
          accepted_alternatives: v.acceptedAlternatives,
          audio_path: v.audioPath,
          image_path: v.imagePath,
          source_info: v.sourceInfo,
        },
      });
      return mapEntryRow(rows[0]);
    } catch (error) {
      handleDbError(error);
    }
  },

  async deleteEntrySafely(entryId) {
    assertConfigured();
    try {
      const links = await supabaseRequest<Array<{ set_id: string }>>({
        method: "GET",
        path: `vocabulary_set_items?select=set_id&entry_id=eq.${encodeURIComponent(entryId)}`,
      });
      if (links && links.length > 0) {
        const ids = links.map((l) => l.set_id).join(",");
        const sets = await supabaseRequest<Array<{ title: string }>>({
          method: "GET",
          path: `vocabulary_sets?select=title&id=in.(${encodeURIComponent(ids).replace(/%2C/g, ",")})`,
        });
        const names = (sets ?? []).map((s) => s.title).join(", ");
        throw new VocabularyStoreError(
          "CONFLICT",
          `Không thể xóa từ đang thuộc ${links.length} bộ từ (${names}). Hãy gỡ khỏi bộ từ trước.`,
          409,
        );
      }
      await supabaseRequest({
        method: "DELETE",
        path: `vocabulary_entries?id=eq.${encodeURIComponent(entryId)}`,
        prefer: "return=minimal",
      });
    } catch (error) {
      handleDbError(error);
    }
  },

  async attachEntriesToSet(setId, entryIds) {
    assertConfigured();
    if (entryIds.length === 0) return 0;
    try {
      const existing = await supabaseRequest<Array<{ entry_id: string; display_order: number }>>({
        method: "GET",
        path: `vocabulary_set_items?select=entry_id,display_order&set_id=eq.${encodeURIComponent(setId)}&order=display_order.desc`,
      });
      const existingSet = new Set((existing ?? []).map((r) => r.entry_id));
      let nextOrder = (existing?.[0]?.display_order ?? -1) + 1;
      const toInsert = [];
      for (const entryId of entryIds) {
        if (existingSet.has(entryId)) continue;
        existingSet.add(entryId);
        toInsert.push({ set_id: setId, entry_id: entryId, display_order: nextOrder++ });
      }
      if (toInsert.length === 0) return 0;
      await supabaseRequest({
        method: "POST",
        path: "vocabulary_set_items?on_conflict=set_id,entry_id",
        prefer: "resolution=ignore-duplicates,return=minimal",
        body: toInsert,
      });
      return toInsert.length;
    } catch (error) {
      handleDbError(error);
    }
  },

  async removeEntriesFromSet(setId, entryIds) {
    assertConfigured();
    if (entryIds.length === 0) return 0;
    try {
      const ids = entryIds.join(",");
      await supabaseRequest({
        method: "DELETE",
        path: `vocabulary_set_items?set_id=eq.${encodeURIComponent(setId)}&entry_id=in.(${encodeURIComponent(ids).replace(/%2C/g, ",")})`,
        prefer: "return=minimal",
      });
      return entryIds.length;
    } catch (error) {
      handleDbError(error);
    }
  },

  async reorderSetEntries(setId, orderedEntryIds) {
    assertConfigured();
    try {
      for (let i = 0; i < orderedEntryIds.length; i += 1) {
        const entryId = orderedEntryIds[i];
        await supabaseRequest({
          method: "PATCH",
          path: `vocabulary_set_items?set_id=eq.${encodeURIComponent(setId)}&entry_id=eq.${encodeURIComponent(entryId)}`,
          prefer: "return=minimal",
          body: { display_order: i },
        });
      }
    } catch (error) {
      handleDbError(error);
    }
  },

  async ingestDraftBatch(report, actorId) {
    assertConfigured();
    let createdSets = 0;
    let updatedSets = 0;
    let insertedEntries = 0;
    let reusedEntries = 0;
    let attachedItems = 0;
    let skippedDuplicates = 0;
    let skippedConflicts = 0;

    const existingSets = await this.listSets();
    const setIdBySlug = new Map<string, string>();
    for (const s of existingSets) {
      if (s.slug) setIdBySlug.set(s.slug, s.id);
    }

    for (const proposed of report.proposedSets) {
      if (setIdBySlug.has(proposed.slug)) {
        updatedSets += 1;
      } else {
        const created = await this.createSet(
          {
            title: proposed.title,
            category: proposed.category,
            certificateLevel: proposed.certificateLevel,
            topic: proposed.topic,
            subtopic: proposed.subtopic,
            grade: proposed.grade,
            curriculum: proposed.curriculum,
            semester: proposed.semester,
            unit: proposed.unit,
            slug: proposed.slug,
            description: report.batchClassification.description,
          },
          actorId,
        );
        setIdBySlug.set(proposed.slug, created.id);
        createdSets += 1;
      }
    }

    for (const c of report.candidates) {
      if (c.status === "invalid_entry") continue;
      if (c.status === "linguistic_conflict") {
        skippedConflicts += 1;
        continue;
      }
      const targetSetId = setIdBySlug.get(c.targetSetSlug);
      if (!targetSetId) continue;

      if (c.status === "existing_match_already_in_set") {
        skippedDuplicates += 1;
        continue;
      }
      if (c.status === "existing_match_new_association" && c.matchedEntryId) {
        const added = await this.attachEntriesToSet(targetSetId, [c.matchedEntryId]);
        reusedEntries += 1;
        attachedItems += added;
        continue;
      }

      const res = await this.createEntry(
        {
          word: c.word,
          meaningVi: c.meaningVi,
          partOfSpeech: c.partOfSpeech,
          definitionEn: c.definitionEn,
          exampleSentence: c.exampleSentence,
          ipa: c.ipa,
          acceptedAlternatives: c.acceptedAlternatives,
          audioPath: c.audioPath,
          imagePath: c.imagePath,
          sourceInfo: c.sourceInfo,
        },
        actorId,
        { attachSetId: targetSetId },
      );
      if (res.entry) {
        insertedEntries += 1;
        attachedItems += 1;
      }
    }

    const setIds = [
      ...new Set(
        report.proposedSets
          .map((p) => setIdBySlug.get(p.slug))
          .filter((id): id is string => Boolean(id)),
      ),
    ];

    return {
      setIds,
      createdSets,
      updatedSets,
      insertedEntries,
      reusedEntries,
      attachedItems,
      skippedDuplicates,
      skippedConflicts,
    };
  },
};

/** Loads current Vocabulary Bank snapshot for dry-run validation & duplicate detection. */
export async function loadVocabularyExistingSnapshot(): Promise<{
  entries: VocabularyEntry[];
  sets: VocabularySetSummary[];
  setMemberships: Map<string, Set<string>>;
}> {
  assertConfigured();
  try {
    const [entries, sets, links] = await Promise.all([
      supabaseVocabularyRepository.listAllEntries(),
      supabaseVocabularyRepository.listSets(),
      supabaseRequest<Array<{ set_id: string; entry_id: string }>>({
        method: "GET",
        path: "vocabulary_set_items?select=set_id,entry_id&limit=20000",
      }),
    ]);
    const setMemberships = new Map<string, Set<string>>();
    for (const row of links ?? []) {
      const bucket = setMemberships.get(row.set_id) ?? new Set<string>();
      bucket.add(row.entry_id);
      setMemberships.set(row.set_id, bucket);
    }
    return { entries, sets, setMemberships };
  } catch (error) {
    handleDbError(error);
  }
}

/** Safe public reader: returns `[]` gracefully if unconfigured or not yet migrated. */
export async function listPublishedVocabularySetsForHub(
  filter: VocabularyScopeFilter,
): Promise<VocabularySetSummary[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    return await supabaseVocabularyRepository.listSets({
      ...filter,
      status: "published",
    });
  } catch (error) {
    if (
      error instanceof VocabularyStoreError &&
      (error.code === "UNCONFIGURED" || error.code === "MIGRATION_REQUIRED")
    ) {
      return [];
    }
    console.warn("[vocab] Failed to list published sets:", error);
    return [];
  }
}

/** Safe public set detail reader: strictly excludes draft sets. */
export async function getPublishedVocabularySetForHub(
  setId: string,
): Promise<VocabularySetDetail | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    return await supabaseVocabularyRepository.getSetDetail(setId, {
      publishedOnly: true,
    });
  } catch (error) {
    if (
      error instanceof VocabularyStoreError &&
      (error.code === "UNCONFIGURED" || error.code === "MIGRATION_REQUIRED")
    ) {
      return null;
    }
    console.warn("[vocab] Failed to load published set:", error);
    return null;
  }
}

export function vocabErrorResponse(error: unknown): Response {
  if (error instanceof VocabularyStoreError) {
    return Response.json(
      { ok: false, code: error.code, error: error.message },
      { status: error.status },
    );
  }
  console.error("[vocab] Unexpected API error:", error);
  return Response.json(
    { ok: false, error: "Máy chủ gặp sự cố. Vui lòng thử lại." },
    { status: 500 },
  );
}
