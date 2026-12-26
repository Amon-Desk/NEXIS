import { normalizeVocabLookupKey, normalizeVocabText } from "./normalize";
import type { VocabularyEntry } from "./types";

export type PracticeMode = "en_to_vi" | "vi_to_en" | "typed_recall";

export interface PracticeOption {
  id: string;
  label: string;
  entryId: string;
}

export interface PracticeQuestion {
  index: number;
  entry: VocabularyEntry;
  requestedMode: PracticeMode;
  effectiveMode: PracticeMode;
  prompt: string;
  options: PracticeOption[];
  correctOptionId: string | null;
  fellBackToTyped: boolean;
}

export interface PracticeAnswerRecord {
  questionIndex: number;
  entryId: string;
  userAnswer: string;
  isCorrect: boolean;
}

export interface PracticeSession {
  sessionId: string;
  setId: string;
  requestedMode: PracticeMode;
  questions: PracticeQuestion[];
  createdAt: string;
}

function createSessionId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return `vp_${globalThis.crypto.randomUUID()}`;
  }
  return `vp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function normalizeTypedForComparison(raw: string): string {
  return normalizeVocabText(raw).toLowerCase();
}

/**
 * Validates a typed recall answer strictly against the target word/phrase or
 * teacher-provided accepted alternatives. Normalizes NFC Unicode, leading/
 * trailing and repeated whitespace, and case differences — while preserving
 * spelling distinctions, hyphens, apostrophes, and punctuation.
 */
export function validateTypedAnswer(
  userInput: string,
  entry: Pick<VocabularyEntry, "word" | "acceptedAlternatives">,
): boolean {
  const normalizedInput = normalizeTypedForComparison(userInput);
  if (!normalizedInput) return false;

  if (normalizedInput === normalizeTypedForComparison(entry.word)) {
    return true;
  }
  for (const alt of entry.acceptedAlternatives ?? []) {
    if (normalizedInput === normalizeTypedForComparison(alt)) {
      return true;
    }
  }
  return false;
}

function getNormalizedAlternatives(
  entry: Pick<VocabularyEntry, "acceptedAlternatives">,
): Set<string> {
  const out = new Set<string>();
  for (const alt of entry.acceptedAlternatives ?? []) {
    const key = normalizeVocabLookupKey(alt);
    if (key) out.add(key);
  }
  return out;
}

/**
 * Builds ambiguity-free MCQ distractors from the provided pool:
 * - Never selects entries sharing the same id, normalized word, or normalized
 *   Vietnamese meaning.
 * - Never selects entries whose accepted alternatives collide with the target.
 * - Deduplicates rendered option labels so two distractors never look equal.
 * - Prefers matching part of speech first, then fills from remaining pool items.
 */
export function buildDistractors(
  target: VocabularyEntry,
  pool: readonly VocabularyEntry[],
  mode: "en_to_vi" | "vi_to_en",
  maxDistractors = 3,
  rng: () => number = Math.random,
): VocabularyEntry[] {
  const targetWordKey = target.wordNormalized || normalizeVocabLookupKey(target.word);
  const targetMeaningKey =
    target.meaningNormalized || normalizeVocabLookupKey(target.meaningVi);
  const targetPos = (target.partOfSpeech ?? "").trim().toLowerCase();
  const targetAlts = getNormalizedAlternatives(target);

  const usedLabels = new Set<string>([
    mode === "en_to_vi" ? targetMeaningKey : targetWordKey,
  ]);

  const samePos: VocabularyEntry[] = [];
  const otherPos: VocabularyEntry[] = [];

  for (const candidate of pool) {
    if (candidate.id === target.id) continue;

    const candWordKey =
      candidate.wordNormalized || normalizeVocabLookupKey(candidate.word);
    const candMeaningKey =
      candidate.meaningNormalized || normalizeVocabLookupKey(candidate.meaningVi);

    if (candWordKey === targetWordKey) continue;
    if (candMeaningKey === targetMeaningKey) continue;

    const candAlts = getNormalizedAlternatives(candidate);
    if (targetAlts.has(candWordKey) || candAlts.has(targetWordKey)) continue;

    const candPos = (candidate.partOfSpeech ?? "").trim().toLowerCase();
    if (targetPos && candPos === targetPos) {
      samePos.push(candidate);
    } else {
      otherPos.push(candidate);
    }
  }

  const orderedCandidates = [
    ...shuffleWithRng(samePos, rng),
    ...shuffleWithRng(otherPos, rng),
  ];

  const selected: VocabularyEntry[] = [];
  for (const candidate of orderedCandidates) {
    if (selected.length >= maxDistractors) break;
    const labelKey =
      mode === "en_to_vi"
        ? candidate.meaningNormalized || normalizeVocabLookupKey(candidate.meaningVi)
        : candidate.wordNormalized || normalizeVocabLookupKey(candidate.word);
    if (usedLabels.has(labelKey)) continue;
    usedLabels.add(labelKey);
    selected.push(candidate);
  }

  return selected;
}

export function createPracticeSession(params: {
  setId: string;
  entries: readonly VocabularyEntry[];
  fullPool?: readonly VocabularyEntry[];
  requestedMode: PracticeMode;
  rng?: () => number;
}): PracticeSession {
  const rng = params.rng ?? Math.random;
  const distractorPool = params.fullPool ?? params.entries;
  const shuffledEntries = shuffleWithRng(params.entries, rng);

  const questions: PracticeQuestion[] = shuffledEntries.map((entry, index) => {
    if (params.requestedMode === "typed_recall") {
      return {
        index,
        entry,
        requestedMode: params.requestedMode,
        effectiveMode: "typed_recall",
        prompt: entry.meaningVi,
        options: [],
        correctOptionId: null,
        fellBackToTyped: false,
      };
    }

    const distractors = buildDistractors(
      entry,
      distractorPool,
      params.requestedMode,
      3,
      rng,
    );

    // If insufficient distinct distractors exist (e.g. 1-word set or identical
    // meanings), fall back cleanly to typed recall without blocking the set.
    if (distractors.length === 0) {
      return {
        index,
        entry,
        requestedMode: params.requestedMode,
        effectiveMode: "typed_recall",
        prompt: entry.meaningVi,
        options: [],
        correctOptionId: null,
        fellBackToTyped: true,
      };
    }

    const prompt = params.requestedMode === "en_to_vi" ? entry.word : entry.meaningVi;
    const optionEntries = shuffleWithRng([entry, ...distractors], rng);
    const options: PracticeOption[] = optionEntries.map((optEntry, optIdx) => ({
      id: `opt_${index}_${optIdx}_${optEntry.id}`,
      label: params.requestedMode === "en_to_vi" ? optEntry.meaningVi : optEntry.word,
      entryId: optEntry.id,
    }));
    const correctOption = options.find((o) => o.entryId === entry.id) ?? options[0];

    return {
      index,
      entry,
      requestedMode: params.requestedMode,
      effectiveMode: params.requestedMode,
      prompt,
      options,
      correctOptionId: correctOption.id,
      fellBackToTyped: false,
    };
  });

  return {
    sessionId: createSessionId(),
    setId: params.setId,
    requestedMode: params.requestedMode,
    questions,
    createdAt: new Date().toISOString(),
  };
}
