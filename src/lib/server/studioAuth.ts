import { clearSessionCookie, getSession } from "@/lib/server/auth";
import {
  findActiveTeacherForSession,
  type TeacherAuthRow,
} from "@/lib/server/teachers";

export const STUDIO_SESSION_EXPIRED_ERROR =
  "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";

/**
 * Resolves the currently authenticated active teacher for a Studio API route.
 * Automatically clears stale, revoked, or deleted-account cookies.
 */
export async function requireAuthenticatedTeacher(): Promise<TeacherAuthRow | null> {
  const session = await getSession();
  if (!session) return null;

  const teacher = await findActiveTeacherForSession(
    session.teacherId,
    session.sv,
  );
  if (!teacher) {
    await clearSessionCookie();
    return null;
  }

  return teacher;
}

/**
 * Read-only check for Server Components (cannot mutate cookies during render).
 */
export async function getAuthenticatedTeacherReadOnly(): Promise<TeacherAuthRow | null> {
  const session = await getSession();
  if (!session) return null;

  return findActiveTeacherForSession(session.teacherId, session.sv);
}

/** Standard 401 response for Studio API routes. */
export function studioUnauthorizedResponse(): Response {
  return Response.json(
    { error: STUDIO_SESSION_EXPIRED_ERROR },
    { status: 401 },
  );
}
