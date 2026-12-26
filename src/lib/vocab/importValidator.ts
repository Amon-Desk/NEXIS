import {
  isCertificateLevelId,
  isSchoolGrade,
  isSchoolSemester,
} from "@/lib/category";
import { classifyVocabularyCandidate } from "./dedupe";
import {
  buildVocabularySetSlug,
  canonicalPosKey,
  isSafeMediaRef,
  normalizeAcceptedAlternatives,
  normalizeOptionalText,
  normalizeVocabLookupKey,
  normalizeVocabText,
} from "./normalize";
import type { ParsedVocabularyFile } from "./parsers";
import type {
  DuplicateCandidateStatus,
  VocabularyBatchClassification,
  VocabularyDryRunReport,
  VocabularyEntry,
  VocabularyImportCandidate,
  VocabularyProposedSet,
  VocabularyRowDiagnostic,
  VocabularySetSummary,
} from "./types";

export interface ExistingVocabularySnapshot {
  entries: readonly VocabularyEntry[];
  sets: readonly VocabularySetSummary[];
  /** Map of setId -> entryIds already attached to that set. */
  setMemberships: ReadonlyMap<string, ReadonlySet<string>>;
}

function validateBatchClassification(
  batch: VocabularyBatchClassification,
): string[] {
  const errors: string[] = [];
  if (!normalizeVocabText(batch.setTitle)) {
    errors.push("Batch setTitle is required.");
  }
  if (batch.category === "certificate") {
    if (!isCertificateLevelId(batch.certificateLevel)) {
      errors.push("Certificate batch requires a valid certificateLevel.");
    }
  } else if (batch.category === "school") {
    if (!isSchoolGrade(batch.grade) || !isSchoolSemester(batch.semester)) {
      errors.push("School batch requires valid grade (1–12) and semester (1 or 2).");
    }
  } else {
    errors.push('Batch category must be "certificate" or "school".');
  }
  return errors;
}

/**
 * Validates parsed vocabulary rows against batch classification and existing
 * Vocabulary Bank inventory. Zero mutation: produces a deterministic dry-run
 * preview report suitable for CLI, WORKSHOP UI, and draft ingestion.
 */
export function buildVocabularyDryRunReport(input: {
  sourceFile: string;
  parsed: ParsedVocabularyFile;
  batch: VocabularyBatchClassification;
  existing: ExistingVocabularySnapshot;
}): VocabularyDryRunReport {
  const { sourceFile, parsed, batch, existing } = input;
  const rowDiagnostics: VocabularyRowDiagnostic[] = [];
  const candidates: VocabularyImportCandidate[] = [];
  const proposedSetsMap = new Map<string, VocabularyProposedSet>();

  const batchErrors = validateBatchClassification(batch);
  for (const err of batchErrors) {
    rowDiagnostics.push({
      rowNumber: 0,
      field: "batch_classification",
      problem: err,
      guidance: "Provide valid domain, level/grade/semester, and set title before importing.",
    });
  }

  let emptyRowsSkipped = 0;
  let validRows = 0;
  let invalidRows = 0;
  let newEntriesCount = 0;
  let existingMatchesCount = 0;
  let alreadyInSetCount = 0;
  let newAssociationsCount = 0;
  let potentialDuplicatesCount = 0;
  let conflictCount = 0;

  // Track seen entries inside this same batch to catch duplicate / conflicting rows.
  const seenInBatchByWord = new Map<
    string,
    Array<{ rowNumber: number; posKey: string; meaningKey: string; meaningRaw: string; setSlug: string }>
  >();

  for (const row of parsed.rows) {
    if (row.isBlank) {
      emptyRowsSkipped += 1;
      continue;
    }

    const rowErrors: VocabularyRowDiagnostic[] = [];
    for (const warn of row.warnings) {
      rowDiagnostics.push({
        rowNumber: row.rowNumber,
        field: "row",
        problem: warn,
        guidance: "Ensure spreadsheet cells contain static text/values without uncached formulas.",
      });
    }

    const wordRaw = row.fields.word ?? "";
    const meaningRaw = row.fields.meaning_vi ?? "";
    const word = normalizeVocabText(wordRaw);
    const meaningVi = normalizeVocabText(meaningRaw);
    const partOfSpeech = normalizeOptionalText(row.fields.part_of_speech);
    const definitionEn = normalizeOptionalText(row.fields.definition_en);
    const exampleSentence = normalizeOptionalText(row.fields.example);
    const ipa = normalizeOptionalText(row.fields.ipa);
    const sourceInfo = normalizeOptionalText(row.fields.source);
    const audioPath = normalizeOptionalText(row.fields.audio_ref);
    const imagePath = normalizeOptionalText(row.fields.image_ref);
    const acceptedAlternatives = normalizeAcceptedAlternatives(
      (row.fields.accepted_alternatives ?? "").split(/[|;]/),
    );

    const rowTopic = normalizeOptionalText(row.fields.topic) ?? normalizeOptionalText(batch.topic);
    const rowSubtopic =
      normalizeOptionalText(row.fields.subtopic) ?? normalizeOptionalText(batch.subtopic);
    const rowUnit = normalizeOptionalText(row.fields.unit) ?? normalizeOptionalText(batch.unit);

    if (!word) {
      rowErrors.push({
        rowNumber: row.rowNumber,
        field: "word",
        problem: "Missing required word or phrase.",
        guidance: 'Fill in the "word" column with a non-empty English word or phrase.',
      });
    }
    if (!meaningVi) {
      rowErrors.push({
        rowNumber: row.rowNumber,
        field: "meaning_vi",
        problem: "Missing required Vietnamese meaning.",
        guidance: 'Fill in the "meaning_vi" column with a non-empty Vietnamese meaning.',
      });
    }
    if (!isSafeMediaRef(audioPath)) {
      rowErrors.push({
        rowNumber: row.rowNumber,
        field: "audio_ref",
        problem: `Invalid or unsafe audio reference "${audioPath}".`,
        guidance: "Use a relative R2 key (e.g. vocab/pet/audio/word.mp3) or https:// URL without '..'.",
      });
    }
    if (!isSafeMediaRef(imagePath)) {
      rowErrors.push({
        rowNumber: row.rowNumber,
        field: "image_ref",
        problem: `Invalid or unsafe image reference "${imagePath}".`,
        guidance: "Use a relative R2 key or https:// URL without '..'.",
      });
    }

    // Resolve target set title & deterministic slug (batch-level, honoring explicit per-row overrides).
    const baseTitle = normalizeVocabText(batch.setTitle);
    const hasPerRowUnitOverride =
      batch.category === "school" &&
      Boolean(normalizeOptionalText(row.fields.unit)) &&
      normalizeOptionalText(row.fields.unit) !== normalizeOptionalText(batch.unit);
    const hasPerRowTopicOverride =
      batch.category === "certificate" &&
      Boolean(normalizeOptionalText(row.fields.topic)) &&
      normalizeOptionalText(row.fields.topic) !== normalizeOptionalText(batch.topic);

    const targetSetTitle = hasPerRowUnitOverride
      ? `${baseTitle} · ${rowUnit}`
      : hasPerRowTopicOverride
        ? `${baseTitle} · ${rowTopic}`
        : baseTitle;

    const targetSetSlug = buildVocabularySetSlug(
      {
        category: batch.category,
        certificateLevel: batch.certificateLevel ?? null,
        topic: rowTopic,
        subtopic: rowSubtopic,
        grade: batch.grade ?? null,
        curriculum: normalizeOptionalText(batch.curriculum),
        semester: batch.semester ?? null,
        unit: rowUnit,
      },
      targetSetTitle,
    );

    if (rowErrors.length > 0 || batchErrors.length > 0) {
      invalidRows += 1;
      rowDiagnostics.push(...rowErrors);
      candidates.push({
        rowNumber: row.rowNumber,
        word,
        meaningVi,
        partOfSpeech,
        definitionEn,
        exampleSentence,
        ipa,
        acceptedAlternatives,
        audioPath,
        imagePath,
        sourceInfo,
        topic: rowTopic,
        subtopic: rowSubtopic,
        unit: rowUnit,
        targetSetKey: targetSetSlug,
        targetSetTitle,
        targetSetSlug,
        status: "invalid_entry",
        matchedEntryId: null,
        reason: rowErrors[0]?.problem ?? batchErrors[0] ?? "Invalid row.",
      });
      continue;
    }

    validRows += 1;
    const existingSet = existing.sets.find((s) => s.slug === targetSetSlug);
    const targetMemberIds = existingSet
      ? (existing.setMemberships.get(existingSet.id) ?? new Set<string>())
      : new Set<string>();

    // Record proposed set for this valid row.
    const existingProposed = proposedSetsMap.get(targetSetSlug);
    if (existingProposed) {
      existingProposed.itemCount += 1;
    } else {
      proposedSetsMap.set(targetSetSlug, {
        setKey: targetSetSlug,
        slug: targetSetSlug,
        title: targetSetTitle,
        category: batch.category,
        certificateLevel: batch.category === "certificate" ? (batch.certificateLevel ?? null) : null,
        topic: rowTopic,
        subtopic: batch.category === "certificate" ? rowSubtopic : null,
        grade: batch.category === "school" ? (batch.grade ?? null) : null,
        curriculum: batch.category === "school" ? normalizeOptionalText(batch.curriculum) : null,
        semester: batch.category === "school" ? (batch.semester ?? null) : null,
        unit: batch.category === "school" ? rowUnit : null,
        itemCount: 1,
      });
    }

    // Check against existing DB entries first.
    const dbMatch = classifyVocabularyCandidate(
      { word, meaningVi, partOfSpeech },
      existing.entries,
      targetMemberIds,
    );

    let status: DuplicateCandidateStatus = dbMatch.status;
    const matchedEntryId: string | null = dbMatch.matchedEntry?.id ?? null;
    let reason = dbMatch.reason;

    // Then check within-batch duplicates / conflicts for new entries.
    const wordKey = normalizeVocabLookupKey(word);
    const meaningKey = normalizeVocabLookupKey(meaningVi);
    const posKey = canonicalPosKey(partOfSpeech);
    const seenList = seenInBatchByWord.get(wordKey) ?? [];

    if (status === "new_entry") {
      const sameBatchDup = seenList.find(
        (prev) => prev.posKey === posKey && prev.meaningKey === meaningKey,
      );
      if (sameBatchDup) {
        status =
          sameBatchDup.setSlug === targetSetSlug
            ? "existing_match_already_in_set"
            : "existing_match_new_association";
        reason = `Duplicate of row ${sameBatchDup.rowNumber} in this file.`;
        potentialDuplicatesCount += 1;
      } else {
        const sameBatchConflict = seenList.find(
          (prev) =>
            (!posKey || !prev.posKey || prev.posKey === posKey) &&
            prev.meaningKey !== meaningKey,
        );
        if (sameBatchConflict) {
          status = "linguistic_conflict";
          reason = `Conflicts with row ${sameBatchConflict.rowNumber} ("${sameBatchConflict.meaningRaw}").`;
        }
      }
    }

    seenList.push({
      rowNumber: row.rowNumber,
      posKey,
      meaningKey,
      meaningRaw: meaningVi,
      setSlug: targetSetSlug,
    });
    seenInBatchByWord.set(wordKey, seenList);

    if (status === "new_entry") {
      newEntriesCount += 1;
      newAssociationsCount += 1;
    } else if (status === "existing_match_already_in_set") {
      existingMatchesCount += 1;
      alreadyInSetCount += 1;
      potentialDuplicatesCount += 1;
    } else if (status === "existing_match_new_association") {
      existingMatchesCount += 1;
      newAssociationsCount += 1;
    } else if (status === "linguistic_conflict") {
      conflictCount += 1;
      potentialDuplicatesCount += 1;
      rowDiagnostics.push({
        rowNumber: row.rowNumber,
        field: "meaning_vi",
        problem: reason,
        guidance:
          "Confirm whether this is a separate word sense (specify part_of_speech) or fix the conflicting meaning before publishing.",
      });
    }

    candidates.push({
      rowNumber: row.rowNumber,
      word,
      meaningVi,
      partOfSpeech,
      definitionEn,
      exampleSentence,
      ipa,
      acceptedAlternatives,
      audioPath,
      imagePath,
      sourceInfo,
      topic: rowTopic,
      subtopic: rowSubtopic,
      unit: rowUnit,
      targetSetKey: targetSetSlug,
      targetSetTitle,
      targetSetSlug,
      status,
      matchedEntryId,
      reason,
    });
  }

  return {
    generatedAt: new Date().toISOString(),
    sourceFile,
    format: parsed.format,
    batchClassification: batch,
    totalRows: parsed.rows.length - emptyRowsSkipped,
    emptyRowsSkipped,
    validRows,
    invalidRows,
    newEntriesCount,
    existingMatchesCount,
    alreadyInSetCount,
    newAssociationsCount,
    potentialDuplicatesCount,
    conflictCount,
    proposedSets: [...proposedSetsMap.values()],
    rowDiagnostics,
    candidates,
  };
}
