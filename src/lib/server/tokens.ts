import crypto from "node:crypto";
import { isSkillScope } from "@/lib/modular/skillScopes";
import type { GenerationPolicy, SkillScope } from "@/lib/modular/types";
import { isUuid } from "@/lib/server/validation";

export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
const SALT_BYTES = 16;
const PIN_HASH_BYTES = 64;
const SUBMISSION_TOKEN_TTL_SECONDS = 12 * 60 * 60;

export interface SessionPayload {
  teacherId: string;
  /** Session version for server-side revocation on PIN change or deletion. */
  sv?: number;
  /** Expiry as a Unix timestamp in seconds. */
  exp: number;
}

export interface SubmissionTokenPayload {
  teacherId: string;
  code: string;
  /** Expiry as a Unix timestamp in seconds. */
  exp: number;
}

export interface RankedSessionTokenPayload {
  generatedId: string;
  blueprintId: string;
  blueprintVersion: number;
  skillScope?: SkillScope;
  generationPolicy?: GenerationPolicy;
  teacherId: string;
  studentName: string;
  studentClass: string;
  sessionMode: "test";
  compositionMode: "generated";
  startedAt: string;
  /** Expiry as a Unix timestamp in seconds. */
  exp: number;
}

export interface AnonymousSimulationTokenPayload {
  generatedId: string;
  blueprintId: string;
  blueprintVersion: number;
  skillScope?: SkillScope;
  sessionMode: "practice";
  compositionMode: "generated";
  startedAt: string;
  /** Expiry as a Unix timestamp in seconds. */
  exp: number;
}

/** Hashes a PIN as `${saltHex}:${hashHex}` with scrypt and a random salt. */
export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(SALT_BYTES);
  const hash = crypto.scryptSync(pin, salt, PIN_HASH_BYTES);
  return `${salt.toString("hex")}:${hash.toString("hex")}`;
}

/** Compares a PIN against a stored `${saltHex}:${hashHex}` value. */
export function verifyPin(
  pin: string,
  stored: string | null | undefined,
): boolean {
  if (!stored) return false;

  const [saltHex, hashHex] = stored.split(":");
  if (!saltHex || !hashHex) return false;

  const salt = Buffer.from(saltHex, "hex");
  const expected = Buffer.from(hashHex, "hex");
  if (salt.length === 0 || expected.length === 0) return false;

  const actual = crypto.scryptSync(pin, salt, expected.length);
  return (
    actual.length === expected.length &&
    crypto.timingSafeEqual(actual, expected)
  );
}

function readSessionSecret(): string {
  const secret = process.env.STUDIO_SESSION_SECRET?.trim();
  if (!secret) {
    throw new Error("STUDIO_SESSION_SECRET is not configured.");
  }
  return secret;
}

function signPayload(segment: string): string {
  return crypto
    .createHmac("sha256", readSessionSecret())
    .update(segment)
    .digest("base64url");
}

/** Builds a signed `payload.signature` session token valid for 7 days. */
export function createSessionToken(
  teacherId: string,
  sessionVersion = 1,
  nowMs: number = Date.now(),
): string {
  const payload: SessionPayload = {
    teacherId,
    sv: sessionVersion,
    exp: Math.floor(nowMs / 1000) + SESSION_TTL_SECONDS,
  };
  const segment = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  return `${segment}.${signPayload(segment)}`;
}

/** Verifies the HMAC signature and expiry of a session token. */
export function verifySessionToken(
  token: string | null | undefined,
  nowMs?: number,
): SessionPayload | null {
  if (!token) return null;

  const [segment, signature] = token.split(".");
  if (!segment || !signature) return null;

  const given = Buffer.from(signature, "utf8");
  const expected = Buffer.from(signPayload(segment), "utf8");
  if (
    given.length !== expected.length ||
    !crypto.timingSafeEqual(given, expected)
  ) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(
      Buffer.from(segment, "base64url").toString("utf8"),
    );
    if (typeof parsed !== "object" || parsed === null) return null;

    const { teacherId, sv, exp } = parsed as Partial<SessionPayload>;
    if (!isUuid(teacherId)) return null;
    if (typeof exp !== "number") return null;
    if (
      sv !== undefined &&
      (typeof sv !== "number" || !Number.isInteger(sv) || sv < 1)
    ) {
      return null;
    }

    const now = nowMs ?? Date.now();
    if (exp * 1000 <= now) return null;

    return sv === undefined ? { teacherId, exp } : { teacherId, sv, exp };
  } catch {
    return null;
  }
}

/**
 * Creates an HMAC-signed opaque token binding an active student exam session
 * to an immutable teacher ID so mid-exam name or code changes never orphan
 * or misroute the student's submission.
 */
export function createSubmissionToken(
  teacherId: string,
  code: string,
  nowMs: number = Date.now(),
): string {
  const payload: SubmissionTokenPayload = {
    teacherId,
    code,
    exp: Math.floor(nowMs / 1000) + SUBMISSION_TOKEN_TTL_SECONDS,
  };
  const segment = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  return `${segment}.${signPayload(`sub:${segment}`)}`;
}

/** Verifies an opaque submission token; null when invalid or expired. */
export function verifySubmissionToken(
  token: string | null | undefined,
  nowMs: number = Date.now(),
): SubmissionTokenPayload | null {
  if (!token) return null;

  const [segment, signature] = token.split(".");
  if (!segment || !signature) return null;

  const given = Buffer.from(signature, "utf8");
  const expected = Buffer.from(signPayload(`sub:${segment}`), "utf8");
  if (
    given.length !== expected.length ||
    !crypto.timingSafeEqual(given, expected)
  ) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(
      Buffer.from(segment, "base64url").toString("utf8"),
    );
    if (typeof parsed !== "object" || parsed === null) return null;

    const { teacherId, code, exp } = parsed as Partial<SubmissionTokenPayload>;
    if (!isUuid(teacherId)) return null;
    if (typeof code !== "string" || !code) return null;
    if (typeof exp !== "number" || exp * 1000 <= nowMs) return null;

    return { teacherId, code, exp };
  } catch {
    return null;
  }
}

/**
 * Creates an HMAC-signed token locking a Ranked Test session to its immutable
 * generated exam instance, blueprint, teacher, and student identity.
 */
export function createRankedSessionToken(
  input: Omit<RankedSessionTokenPayload, "exp">,
  nowMs: number = Date.now(),
): string {
  const payload: RankedSessionTokenPayload = {
    ...input,
    exp: Math.floor(nowMs / 1000) + SUBMISSION_TOKEN_TTL_SECONDS,
  };
  const segment = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  return `${segment}.${signPayload(`ranked:${segment}`)}`;
}

/** Verifies a signed Ranked Test session token; null if invalid, tampered, or expired. */
export function verifyRankedSessionToken(
  token: string | null | undefined,
  nowMs: number = Date.now(),
): RankedSessionTokenPayload | null {
  if (!token) return null;

  const [segment, signature] = token.split(".");
  if (!segment || !signature) return null;

  const given = Buffer.from(signature, "utf8");
  const expected = Buffer.from(signPayload(`ranked:${segment}`), "utf8");
  if (
    given.length !== expected.length ||
    !crypto.timingSafeEqual(given, expected)
  ) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(
      Buffer.from(segment, "base64url").toString("utf8"),
    );
    if (typeof parsed !== "object" || parsed === null) return null;

    const p = parsed as Partial<RankedSessionTokenPayload>;
    if (typeof p.generatedId !== "string" || !p.generatedId.startsWith("gen-")) {
      return null;
    }
    if (typeof p.blueprintId !== "string" || !p.blueprintId) return null;
    if (typeof p.blueprintVersion !== "number" || !Number.isInteger(p.blueprintVersion)) {
      return null;
    }
    if (!isUuid(p.teacherId)) return null;
    if (typeof p.studentName !== "string" || !p.studentName.trim()) return null;
    if (typeof p.studentClass !== "string" || !p.studentClass.trim()) return null;
    if (p.sessionMode !== "test" || p.compositionMode !== "generated") return null;
    if (typeof p.startedAt !== "string" || !Number.isFinite(Date.parse(p.startedAt))) {
      return null;
    }
    if (typeof p.exp !== "number" || p.exp * 1000 <= nowMs) return null;

    const generationPolicy: GenerationPolicy | undefined =
      p.generationPolicy === "default" || p.generationPolicy === "teacher_controlled"
        ? p.generationPolicy
        : undefined;

    return {
      generatedId: p.generatedId,
      blueprintId: p.blueprintId,
      blueprintVersion: p.blueprintVersion,
      ...(isSkillScope(p.skillScope) ? { skillScope: p.skillScope } : {}),
      ...(generationPolicy ? { generationPolicy } : {}),
      teacherId: p.teacherId,
      studentName: p.studentName,
      studentClass: p.studentClass,
      sessionMode: "test",
      compositionMode: "generated",
      startedAt: p.startedAt,
      exp: p.exp,
    };
  } catch {
    return null;
  }
}

/**
 * Creates an HMAC-signed token locking an anonymous Exam Simulation session
 * (`sessionMode: "practice"`, `compositionMode: "generated"`) to its immutable
 * generated exam instance without any teacher association.
 */
export function createAnonymousSimulationToken(
  input: Omit<AnonymousSimulationTokenPayload, "exp">,
  nowMs: number = Date.now(),
): string {
  const payload: AnonymousSimulationTokenPayload = {
    ...input,
    exp: Math.floor(nowMs / 1000) + SUBMISSION_TOKEN_TTL_SECONDS,
  };
  const segment = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  return `${segment}.${signPayload(`sim-anon:${segment}`)}`;
}

/** Verifies a signed anonymous Exam Simulation token; null if invalid, tampered, or expired. */
export function verifyAnonymousSimulationToken(
  token: string | null | undefined,
  nowMs: number = Date.now(),
): AnonymousSimulationTokenPayload | null {
  if (!token) return null;

  const [segment, signature] = token.split(".");
  if (!segment || !signature) return null;

  const given = Buffer.from(signature, "utf8");
  const expected = Buffer.from(signPayload(`sim-anon:${segment}`), "utf8");
  if (
    given.length !== expected.length ||
    !crypto.timingSafeEqual(given, expected)
  ) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(
      Buffer.from(segment, "base64url").toString("utf8"),
    );
    if (typeof parsed !== "object" || parsed === null) return null;

    const p = parsed as Partial<AnonymousSimulationTokenPayload>;
    if (typeof p.generatedId !== "string" || !p.generatedId.startsWith("gen-")) {
      return null;
    }
    if (typeof p.blueprintId !== "string" || !p.blueprintId) return null;
    if (
      typeof p.blueprintVersion !== "number" ||
      !Number.isInteger(p.blueprintVersion)
    ) {
      return null;
    }
    if (p.sessionMode !== "practice" || p.compositionMode !== "generated") {
      return null;
    }
    if (typeof p.startedAt !== "string" || !Number.isFinite(Date.parse(p.startedAt))) {
      return null;
    }
    if (typeof p.exp !== "number" || p.exp * 1000 <= nowMs) return null;

    return {
      generatedId: p.generatedId,
      blueprintId: p.blueprintId,
      blueprintVersion: p.blueprintVersion,
      ...(isSkillScope(p.skillScope) ? { skillScope: p.skillScope } : {}),
      sessionMode: "practice",
      compositionMode: "generated",
      startedAt: p.startedAt,
      exp: p.exp,
    };
  } catch {
    return null;
  }
}
