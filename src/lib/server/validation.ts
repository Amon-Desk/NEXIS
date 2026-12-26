import crypto from "node:crypto";

/** Unambiguous characters (excludes O/0 and I/1) used for random generation. */
const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const CODE_DIGITS = "23456789";
const CODE_ALPHABET = `${CODE_LETTERS}${CODE_DIGITS}`;

/**
 * Canonical 5-character submission code rule:
 * - Exactly 5 characters
 * - Allowed: A-Z and 0-9
 * - At least one letter and one digit
 */
export const SUBMISSION_CODE_PATTERN = /^(?=.*[A-Z])(?=.*[0-9])[A-Z0-9]{5}$/;

/** Legacy 3-character format accepted ONLY for in-progress session fallback. */
export const LEGACY_CODE_PATTERN = /^[A-Z0-9]{3}$/;

const PIN_PATTERN = /^\d{4}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Trims and collapses inner whitespace to single spaces. */
export function normalizeName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.trim().replace(/\s+/g, " ");
}

/** Case-insensitive comparison key for teacher names. */
export function nameKey(raw: unknown): string {
  return normalizeName(raw).toLowerCase();
}

/** Trims and lowercases an email; null when the format is invalid. */
export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const email = raw.trim().toLowerCase();
  return EMAIL_PATTERN.test(email) ? email : null;
}

/** A PIN is strictly 4 ASCII digits. */
export function isValidPin(raw: unknown): raw is string {
  return typeof raw === "string" && PIN_PATTERN.test(raw);
}

/**
 * Normalizes a 5-character submission code to uppercase and validates it.
 * Trims surrounding whitespace; rejects inner spaces, special characters,
 * wrong length, all-letter and all-digit codes.
 */
export function normalizeReportCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const code = raw.trim().toUpperCase();
  return SUBMISSION_CODE_PATTERN.test(code) ? code : null;
}

/** Validates a legacy 3-character code (used only for in-progress submission fallback). */
export function normalizeLegacyReportCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const code = raw.trim().toUpperCase();
  return LEGACY_CODE_PATTERN.test(code) ? code : null;
}

/**
 * Generates a random 5-character submission code excluding ambiguous O/0/I/1,
 * guaranteed to include at least one letter and one digit.
 */
export function generateReportCode(): string {
  const chars: string[] = [
    CODE_LETTERS[crypto.randomInt(CODE_LETTERS.length)],
    CODE_DIGITS[crypto.randomInt(CODE_DIGITS.length)],
    CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)],
    CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)],
    CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)],
  ];

  // Fisher-Yates shuffle using CSPRNG.
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join("");
}

export type OptionalUrlResult =
  | { ok: true; value: string | null }
  | { ok: false };

/**
 * Allows an empty value (clears the webhook) or a Google Apps Script
 * `https://script.google.com/.../exec` deployment URL.
 */
export function validateSheetsWebhookUrl(raw: unknown): OptionalUrlResult {
  if (typeof raw !== "string") return { ok: false };

  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: null };

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return { ok: false };
  }

  if (url.protocol !== "https:") return { ok: false };
  if (url.hostname !== "script.google.com") return { ok: false };
  if (!url.pathname.endsWith("/exec")) return { ok: false };

  return { ok: true, value: url.toString() };
}

/**
 * Allows an empty value (clears the spreadsheet URL) or a Google Sheets
 * `https://docs.google.com/spreadsheets/...` URL.
 */
export function validateSheetsSpreadsheetUrl(raw: unknown): OptionalUrlResult {
  if (typeof raw !== "string") return { ok: false };

  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: null };

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return { ok: false };
  }

  if (url.protocol !== "https:") return { ok: false };
  if (url.hostname !== "docs.google.com") return { ok: false };
  if (!url.pathname.startsWith("/spreadsheets/")) return { ok: false };

  return { ok: true, value: url.toString() };
}

/** Allows an empty worksheet name (null) or a safe non-empty sheet tab name. */
export function validateWorksheetName(raw: unknown): OptionalUrlResult {
  if (typeof raw !== "string") return { ok: false };
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: null };
  if (trimmed.length > 100 || /[\r\n\t]/.test(trimmed)) return { ok: false };
  return { ok: true, value: trimmed };
}

/** Strict UUID check used before building PostgREST filters. */
export function isUuid(raw: unknown): raw is string {
  return typeof raw === "string" && UUID_PATTERN.test(raw);
}

/** Validates a bulk delete list: 1..maxItems unique UUIDs. */
export function normalizeUuidList(
  raw: unknown,
  maxItems = 100,
): string[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > maxItems) {
    return null;
  }

  const unique = new Set<string>();
  for (const item of raw) {
    if (!isUuid(item)) return null;
    unique.add(item.toLowerCase());
  }

  return [...unique];
}

/** Trims a scalar string field and enforces a maximum length. */
export function normalizeText(raw: unknown, maxLength: number): string {
  if (typeof raw !== "string") return "";
  return raw.trim().slice(0, maxLength);
}

/** Converts an ISO-like timestamp into a UTC ISO string; null when invalid. */
export function normalizeTimestamp(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** Returns a finite number when the value is already numeric, else fallback. */
export function toFiniteNumber(raw: unknown, fallback: number): number {
  return typeof raw === "number" && Number.isFinite(raw) ? raw : fallback;
}

/** Narrows an unknown value to a plain JSON object. */
export function asPlainObject(raw: unknown): Record<string, unknown> | null {
  return typeof raw === "object" && raw !== null && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : null;
}

/** Parses a JSON request body into a plain object; null when malformed. */
export async function parseJsonBody(
  request: Request,
): Promise<Record<string, unknown> | null> {
  try {
    return asPlainObject(await request.json());
  } catch {
    return null;
  }
}
