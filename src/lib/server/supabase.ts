/**
 * Minimal Supabase PostgREST client built on the Web Fetch API.
 * Server-only: never import this file from client components.
 */

export class SupabaseError extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(message: string, status: number, code: string | null = null) {
    super(message);
    this.name = "SupabaseError";
    this.status = status;
    this.code = code;
  }
}

const SCHEMA_MISMATCH_CODES = new Set([
  "42703", // undefined_column
  "42P01", // undefined_table
  "PGRST202", // function not found in schema cache
  "PGRST204", // column not found in schema cache
  "PGRST205", // table not found in schema cache
]);

/** True when PostgREST/Postgres rejected the query due to a missing migration. */
export function isSchemaMismatchError(error: unknown): error is SupabaseError {
  return (
    error instanceof SupabaseError &&
    error.code !== null &&
    SCHEMA_MISMATCH_CODES.has(error.code)
  );
}

interface SupabaseConfig {
  url: string;
  key: string;
}

/** True when the Supabase env vars are present. Server-side only. */
export function isSupabaseConfigured(): boolean {
  // Literal `NEXT_PUBLIC_*` access keeps the value explicit and inlinable.
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
  );
}

function readConfig(): SupabaseConfig {
  // Literal `NEXT_PUBLIC_*` access keeps the value explicit and inlinable.
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!rawUrl || !key) {
    throw new SupabaseError("Supabase is not configured.", 500);
  }

  return { url: rawUrl.replace(/\/+$/, ""), key };
}

export interface SupabaseRequestOptions {
  method: "GET" | "POST" | "PATCH" | "DELETE";
  /** Path below `/rest/v1`, including any query string. */
  path: string;
  body?: unknown;
  /** Raw `Prefer` header value, e.g. `return=representation`. */
  prefer?: string;
}

function parseErrorText(text: string, status: number): SupabaseError {
  try {
    const parsed = JSON.parse(text) as { message?: unknown; code?: unknown };
    const message =
      typeof parsed.message === "string" && parsed.message
        ? parsed.message
        : `Supabase request failed with HTTP ${status}.`;
    const code = typeof parsed.code === "string" ? parsed.code : null;
    return new SupabaseError(message, status, code);
  } catch {
    const trimmed = text.trim().slice(0, 300);
    return new SupabaseError(trimmed || `Supabase request failed with HTTP ${status}.`, status);
  }
}

/**
 * Auth headers for one PostgREST call. `sb_secret_...`/`sb_publishable_...`
 * keys are not JWTs, so they travel only in `apikey` (Supabase rejects them on
 * `Authorization: Bearer`). Legacy `eyJ...` JWT keys are sent on both headers
 * so PostgREST resolves `service_role` instead of falling back to `anon`.
 */
function authHeaders(key: string): Record<string, string> {
  if (key.startsWith("sb_")) return { apikey: key };
  return { apikey: key, Authorization: `Bearer ${key}` };
}

/** Performs one PostgREST request; non-2xx responses throw `SupabaseError`. */
export async function supabaseRequest<T>(
  options: SupabaseRequestOptions,
): Promise<T> {
  const { url, key } = readConfig();
  const headers: Record<string, string> = {
    ...authHeaders(key),
    "Content-Type": "application/json",
    Accept: "application/json",
  };

  if (options.prefer) {
    headers.Prefer = options.prefer;
  }

  const response = await fetch(`${url}/rest/v1/${options.path}`, {
    method: options.method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    cache: "no-store",
  });

  const text = await response.text();

  if (!response.ok) {
    console.error(
      `[supabase] ${options.method} ${options.path} failed with HTTP ${response.status}: ${text.slice(0, 500)}`,
    );
    throw parseErrorText(text, response.status);
  }

  if (!text) {
    return undefined as unknown as T;
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    throw new SupabaseError("Supabase returned a non-JSON response.", response.status);
  }
}
