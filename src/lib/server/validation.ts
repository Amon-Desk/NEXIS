import crypto from "node:crypto";

const REPORT_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const REPORT_CODE_PATTERN = /^[A-Z0-9]{3}$/;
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

/** Trims, uppercases and validates a 3-character report code. */
export function normalizeReportCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const code = raw.trim().toUpperCase();
  return REPORT_CODE_PATTERN.test(code) ? code : null;
}

/** Random 3-character report code without ambiguous characters. */
export function generateReportCode(): string {
  let code = "";
  for (let index = 0; index < 3; index += 1) {
    code += REPORT_CODE_ALPHABET[crypto.randomInt(REPORT_CODE_ALPHABET.length)];
  }
  return code;
}

export type WebhookUrlResult =
  | { ok: true; value: string | null }
  | { ok: false };

/**
 * Allows an empty value (clears the webhook) or a Google Apps Script
 * `https://script.google.com/.../exec` deployment URL.
 */
export function validateSheetsWebhookUrl(raw: unknown): WebhookUrlResult {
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
