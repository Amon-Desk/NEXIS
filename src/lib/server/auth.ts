import crypto from "node:crypto";
import { cookies } from "next/headers";
import { isUuid } from "@/lib/server/validation";

/** Cookie carrying the signed Teacher Studio session. */
export const SESSION_COOKIE_NAME = "studio_session";

const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
const SALT_BYTES = 16;
const PIN_HASH_BYTES = 64;

export interface SessionPayload {
  teacherId: string;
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
  nowMs: number = Date.now(),
): string {
  const payload: SessionPayload = {
    teacherId,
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

    const { teacherId, exp } = parsed as Partial<SessionPayload>;
    if (!isUuid(teacherId)) return null;
    if (typeof exp !== "number") return null;

    // Read the clock only once a well-formed token exists. Calling Date.now()
    // as a parameter default would run it while prerendering a missing token,
    // which Next.js rejects under `cacheComponents`.
    const now = nowMs ?? Date.now();
    if (exp * 1000 <= now) return null;

    return { teacherId, exp };
  } catch {
    return null;
  }
}

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
  };
}

/** Sets the signed session cookie (route handlers only). */
export async function setSessionCookie(teacherId: string): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, createSessionToken(teacherId), {
    ...cookieOptions(),
    maxAge: SESSION_TTL_SECONDS,
  });
}

/** Expires the session cookie while keeping its attributes identical. */
export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, "", { ...cookieOptions(), maxAge: 0 });
}

/** Reads and verifies the current session; null when missing or invalid. */
export async function getSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  return verifySessionToken(store.get(SESSION_COOKIE_NAME)?.value);
}
