import {
  canonicalPosKey,
  normalizeVocabLookupKey,
} from "./normalize";
import type { DuplicateMatchResult, VocabularyEntry } from "./types";

/**
 * Sense-aware duplicate & conflict detection.
 *
 * Rules:
 * - Same word + same POS + same Vietnamese meaning -> exact match
 *   (already in set => skip idempotently; not in set => add association without duplicating row).
 * - Same word + different non-empty POS (e.g. `book` noun vs `book` verb) and different meaning
 *   -> valid distinct `new_entry`.
 * - Same word + compatible/same POS + different Vietnamese meaning
 *   -> `linguistic_conflict` (never silently merge or overwrite).
 */
export function classifyVocabularyCandidate(
  candidate: {
    word: string;
    meaningVi: string;
    partOfSpeech?: string | null;
  },
  existingEntries: readonly VocabularyEntry[],
  targetSetEntryIds: ReadonlySet<string>,
): DuplicateMatchResult {
  const wordKey = normalizeVocabLookupKey(candidate.word);
  const meaningKey = normalizeVocabLookupKey(candidate.meaningVi);
  const posKey = canonicalPosKey(candidate.partOfSpeech);

  const sameWord = existingEntries.filter(
    (entry) => entry.wordNormalized === wordKey,
  );
  if (sameWord.length === 0) {
    return {
      status: "new_entry",
      matchedEntry: null,
      conflictEntries: [],
      reason: "New vocabulary entry.",
    };
  }

  // Exact match: same word, compatible POS, same Vietnamese meaning.
  const exactMatch = sameWord.find((entry) => {
    const existingPos = canonicalPosKey(entry.partOfSpeech);
    const posCompatible = existingPos === posKey;
    return posCompatible && entry.meaningNormalized === meaningKey;
  });

  if (exactMatch) {
    if (targetSetEntryIds.has(exactMatch.id)) {
      return {
        status: "existing_match_already_in_set",
        matchedEntry: exactMatch,
        conflictEntries: [],
        reason: `Already exists in this set ("${exactMatch.word}" — ${exactMatch.meaningVi}).`,
      };
    }
    return {
      status: "existing_match_new_association",
      matchedEntry: exactMatch,
      conflictEntries: [],
      reason: `Matches existing bank entry ("${exactMatch.word}" — ${exactMatch.meaningVi}); will attach without duplicating.`,
    };
  }

  // Different explicit POS (e.g., book noun vs book verb) => distinct valid sense.
  const hasExplicitDifferentPos =
    posKey.length > 0 &&
    sameWord.every((entry) => {
      const existingPos = canonicalPosKey(entry.partOfSpeech);
      return existingPos.length > 0 && existingPos !== posKey;
    });

  if (hasExplicitDifferentPos) {
    return {
      status: "new_entry",
      matchedEntry: null,
      conflictEntries: [],
      reason: `Distinct part of speech ("${candidate.partOfSpeech}") for existing word "${candidate.word}".`,
    };
  }

  // Potential conflict: same word with same or unspecified POS and different meaning.
  const conflicts = sameWord.filter((entry) => {
    const existingPos = canonicalPosKey(entry.partOfSpeech);
    return !posKey || !existingPos || existingPos === posKey;
  });

  if (conflicts.length > 0) {
    const first = conflicts[0];
    return {
      status: "linguistic_conflict",
      matchedEntry: null,
      conflictEntries: conflicts,
      reason: `Conflicts with existing "${first.word}"${first.partOfSpeech ? ` (${first.partOfSpeech})` : ""}: "${first.meaningVi}".`,
    };
  }

  return {
    status: "new_entry",
    matchedEntry: null,
    conflictEntries: [],
    reason: "Distinct sense for existing word.",
  };
}

/** Computes informational list of missing optional linguistic/media fields. */
export function getMissingOptionalFields(entry: {
  partOfSpeech: string | null;
  ipa: string | null;
  definitionEn: string | null;
  exampleSentence: string | null;
  audioPath: string | null;
  imagePath: string | null;
}): string[] {
  const missing: string[] = [];
  if (!entry.partOfSpeech) missing.push("part_of_speech");
  if (!entry.ipa) missing.push("ipa");
  if (!entry.definitionEn) missing.push("definition_en");
  if (!entry.exampleSentence) missing.push("example_sentence");
  if (!entry.audioPath) missing.push("audio_path");
  return missing;
}
