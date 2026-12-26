import { cookies } from "next/headers";
import {
  createSessionToken,
  SESSION_TTL_SECONDS,
  verifySessionToken,
  type SessionPayload,
} from "@/lib/server/tokens";

export {
  createAnonymousSimulationToken,
  createRankedSessionToken,
  createSessionToken,
  createSubmissionToken,
  hashPin,
  verifyAnonymousSimulationToken,
  verifyPin,
  verifyRankedSessionToken,
  verifySessionToken,
  verifySubmissionToken,
  type AnonymousSimulationTokenPayload,
  type RankedSessionTokenPayload,
  type SessionPayload,
  type SubmissionTokenPayload,
} from "@/lib/server/tokens";

/** Cookie carrying the signed Teacher Studio session. */
export const SESSION_COOKIE_NAME = "studio_session";

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
  };
}

/** Sets the signed session cookie (route handlers only). */
export async function setSessionCookie(
  teacherId: string,
  sessionVersion = 1,
): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, createSessionToken(teacherId, sessionVersion), {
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
