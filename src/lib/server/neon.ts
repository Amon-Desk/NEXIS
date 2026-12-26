/**
 * Minimal Neon PostgreSQL SQL-over-HTTP client built on the Web Fetch API.
 * Server-only: never import this file from client components.
 *
 * Uses `NEON_DATABASE_URL` (`postgresql://user:pass@host/db?sslmode=require`)
 * to call Neon's official HTTPS `/sql` endpoint with parameterized queries and
 * atomic transactions. Credentials are never exposed to the client or logs.
 */

export type NeonErrorCode =
  | "NEON_UNCONFIGURED"
  | "NEON_INVALID_URL"
  | "NEON_HTTP_ERROR"
  | "NEON_PARSE_ERROR";

export class NeonError extends Error {
  readonly code: NeonErrorCode;
  readonly status: number;

  constructor(message: string, code: NeonErrorCode, status = 500) {
    super(message);
    this.name = "NeonError";
    this.code = code;
    this.status = status;
  }
}

export interface NeonQueryInput {
  query: string;
  params?: unknown[];
}

export interface NeonQueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number;
}

const CONNECTION_SECRET_RE = /postgres(?:ql)?:\/\/[^\s"']+/gi;

function redactSecrets(text: string): string {
  return text.replace(CONNECTION_SECRET_RE, "postgresql://[redacted]");
}

/** True when `NEON_DATABASE_URL` is configured on the server. */
export function isNeonConfigured(): boolean {
  return Boolean(process.env.NEON_DATABASE_URL?.trim());
}

/** Parses `NEON_DATABASE_URL` and derives Neon's HTTPS SQL endpoint. */
export function resolveNeonHttpEndpoint(connectionString: string): {
  endpointUrl: string;
  connectionString: string;
} {
  const trimmed = connectionString.trim();
  if (!trimmed) {
    throw new NeonError(
      "Neon PostgreSQL is not configured (missing NEON_DATABASE_URL).",
      "NEON_UNCONFIGURED",
      503,
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new NeonError(
      "NEON_DATABASE_URL is not a valid PostgreSQL connection URL.",
      "NEON_INVALID_URL",
      500,
    );
  }

  if (
    parsed.protocol !== "postgres:" &&
    parsed.protocol !== "postgresql:"
  ) {
    throw new NeonError(
      "NEON_DATABASE_URL must use the postgres:// or postgresql:// protocol.",
      "NEON_INVALID_URL",
      500,
    );
  }

  if (!parsed.hostname) {
    throw new NeonError(
      "NEON_DATABASE_URL is missing a host.",
      "NEON_INVALID_URL",
      500,
    );
  }

  return {
    endpointUrl: `https://${parsed.hostname}/sql`,
    connectionString: trimmed,
  };
}

function readNeonConfig() {
  return resolveNeonHttpEndpoint(process.env.NEON_DATABASE_URL ?? "");
}

/** Executes a single parameterized SQL query against Neon over HTTPS. */
export async function neonQuery<T = Record<string, unknown>>(
  input: NeonQueryInput,
): Promise<NeonQueryResult<T>> {
  const { endpointUrl, connectionString } = readNeonConfig();

  const response = await fetch(endpointUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Neon-Connection-String": connectionString,
    },
    body: JSON.stringify({
      query: input.query,
      params: input.params ?? [],
    }),
    cache: "no-store",
  });

  const text = await response.text();
  if (!response.ok) {
    throw new NeonError(
      `Neon SQL query failed with HTTP ${response.status}: ${redactSecrets(text).slice(0, 240)}`,
      "NEON_HTTP_ERROR",
      response.status,
    );
  }

  try {
    const parsed = JSON.parse(text) as { rows?: T[]; rowCount?: number };
    const rows = Array.isArray(parsed.rows) ? parsed.rows : [];
    return {
      rows,
      rowCount: typeof parsed.rowCount === "number" ? parsed.rowCount : rows.length,
    };
  } catch {
    throw new NeonError(
      "Neon SQL endpoint returned a non-JSON response.",
      "NEON_PARSE_ERROR",
      502,
    );
  }
}

/**
 * Executes multiple parameterized SQL statements inside a single atomic
 * transaction using Neon's HTTP batch transaction protocol.
 */
export async function neonTransaction(
  queries: readonly NeonQueryInput[],
): Promise<NeonQueryResult[]> {
  if (queries.length === 0) return [];
  const { endpointUrl, connectionString } = readNeonConfig();

  const response = await fetch(endpointUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Neon-Connection-String": connectionString,
      "Neon-Batch-Isolation-Level": "ReadCommitted",
    },
    body: JSON.stringify({
      queries: queries.map((item) => ({
        query: item.query,
        params: item.params ?? [],
      })),
    }),
    cache: "no-store",
  });

  const text = await response.text();
  if (!response.ok) {
    throw new NeonError(
      `Neon transaction failed with HTTP ${response.status}: ${redactSecrets(text).slice(0, 240)}`,
      "NEON_HTTP_ERROR",
      response.status,
    );
  }

  try {
    const parsed = JSON.parse(text) as {
      results?: Array<{ rows?: Record<string, unknown>[]; rowCount?: number }>;
    };
    const results = Array.isArray(parsed.results) ? parsed.results : [];
    return results.map((entry) => {
      const rows = Array.isArray(entry.rows) ? entry.rows : [];
      return {
        rows,
        rowCount:
          typeof entry.rowCount === "number" ? entry.rowCount : rows.length,
      };
    });
  } catch {
    throw new NeonError(
      "Neon transaction endpoint returned a non-JSON response.",
      "NEON_PARSE_ERROR",
      502,
    );
  }
}
