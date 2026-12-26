import type { VocabularyBatchClassification } from "./types";

const SAFE_MEDIA_KEY = /^[a-zA-Z0-9._\-/]+$/;

/**
 * Normalizes whitespace and Unicode NFC composition while preserving
 * Vietnamese diacritics, valid capitalization, hyphens, apostrophes, and
 * multiword / phrasal-verb structure.
 */
export function normalizeVocabText(raw: string): string {
  return raw.normalize("NFC").trim().replace(/\s+/g, " ");
}

/** Case-insensitive lookup key preserving diacritics and punctuation. */
export function normalizeVocabLookupKey(raw: string): string {
  return normalizeVocabText(raw).toLowerCase();
}

/** Strips Vietnamese combining marks strictly for optional search convenience. */
export function foldForSearch(raw: string): string {
  return normalizeVocabLookupKey(raw)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

export function normalizeOptionalText(
  raw: string | null | undefined,
): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = normalizeVocabText(raw);
  return cleaned.length > 0 ? cleaned : null;
}

/**
 * Canonical key for part-of-speech comparison so `"n."` and `"noun"` or
 * `"VERB"` compare consistently without altering the teacher-authored label.
 */
export function canonicalPosKey(raw: string | null | undefined): string {
  const cleaned = normalizeOptionalText(raw)?.toLowerCase() ?? "";
  if (!cleaned) return "";
  const stripped = cleaned.replace(/\.+$/, "");
  switch (stripped) {
    case "n":
    case "noun":
      return "noun";
    case "v":
    case "verb":
      return "verb";
    case "adj":
    case "adjective":
      return "adjective";
    case "adv":
    case "adverb":
      return "adverb";
    case "prep":
    case "preposition":
      return "preposition";
    case "conj":
    case "conjunction":
      return "conjunction";
    case "pron":
    case "pronoun":
      return "pronoun";
    case "det":
    case "determiner":
      return "determiner";
    case "interj":
    case "interjection":
      return "interjection";
    case "phr":
    case "phrase":
      return "phrase";
    case "phr v":
    case "phrasal verb":
    case "pv":
      return "phrasal verb";
    default:
      return stripped;
  }
}

export function normalizeAcceptedAlternatives(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const cleaned = normalizeVocabText(item);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
  }
  return out;
}

/**
 * Validates optional R2 / local / HTTPS media references safely.
 * Rejects path traversal, backslashes, `javascript:`, `data:`, and `file:`.
 */
export function isSafeMediaRef(raw: string | null | undefined): boolean {
  const cleaned = normalizeOptionalText(raw);
  if (!cleaned) return true;
  if (/^(?:javascript|data|file|vbscript):/i.test(cleaned)) return false;
  if (cleaned.includes("\\") || cleaned.includes("..")) return false;
  if (/^https?:\/\//i.test(cleaned)) {
    try {
      const parsed = new URL(cleaned);
      return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch {
      return false;
    }
  }
  const key = cleaned.replace(/^\/+/, "");
  return key.length > 0 && SAFE_MEDIA_KEY.test(key);
}

function slugSegment(input: string | null | undefined): string {
  if (!input) return "";
  return foldForSearch(input)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

/** Deterministic slug for idempotent repeated vocabulary batch imports. */
export function buildVocabularySetSlug(
  scope: Pick<
    VocabularyBatchClassification,
    | "category"
    | "certificateLevel"
    | "topic"
    | "subtopic"
    | "grade"
    | "curriculum"
    | "semester"
    | "unit"
  >,
  title: string,
): string {
  const parts: string[] = [scope.category];
  if (scope.category === "certificate") {
    parts.push(slugSegment(scope.certificateLevel));
    parts.push(slugSegment(scope.topic));
    parts.push(slugSegment(scope.subtopic));
  } else {
    parts.push(`g${scope.grade ?? "0"}`);
    parts.push(slugSegment(scope.curriculum));
    parts.push(`s${scope.semester ?? "0"}`);
    parts.push(slugSegment(scope.unit));
    parts.push(slugSegment(scope.topic));
  }
  parts.push(slugSegment(title));
  return parts.filter(Boolean).join("-").slice(0, 140);
}
