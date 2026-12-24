import { clearSessionCookie, getSession } from "@/lib/server/auth";
import { SupabaseError } from "@/lib/server/supabase";
import {
  deleteTeacher,
  findTeacherProfileById,
  isReportCodeTaken,
  updateTeacherProfile,
} from "@/lib/server/teachers";
import {
  normalizeName,
  normalizeReportCode,
  parseJsonBody,
  validateSheetsWebhookUrl,
} from "@/lib/server/validation";
import type { TeacherResponse } from "@/lib/types/studio";

const SESSION_EXPIRED = "Your session has expired. Please sign in again.";
const INVALID_WEBHOOK =
  "Invalid Google Sheets link. Only https://script.google.com/.../exec links are allowed.";
const REPORT_CODE_TAKEN = "This report code is already taken by another teacher.";

function unauthorized(): Response {
  return Response.json({ error: SESSION_EXPIRED }, { status: 401 });
}

function badRequest(error: string): Response {
  return Response.json({ error }, { status: 400 });
}

function serverError(): Response {
  return Response.json(
    { error: "Something went wrong on the server. Please try again." },
    { status: 500 },
  );
}

export async function GET() {
  try {
    const session = await getSession();
    if (!session) return unauthorized();

    const teacher = await findTeacherProfileById(session.teacherId);
    if (!teacher) {
      await clearSessionCookie();
      return unauthorized();
    }

    const payload: TeacherResponse = { teacher };
    return Response.json(payload);
  } catch (error) {
    console.error("[studio/me] GET failed:", error);
    return serverError();
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await getSession();
    if (!session) return unauthorized();

    const body = await parseJsonBody(request);
    if (!body) return badRequest("Invalid request.");

    const patch: Record<string, string | null> = {};

    if ("name" in body) {
      const name = normalizeName(body.name);
      if (!name) return badRequest("Teacher name is required.");
      if (name.length > 120) return badRequest("Teacher name is too long.");
      patch.name = name;
    }

    if ("reportCode" in body) {
      const reportCode = normalizeReportCode(body.reportCode);
      if (!reportCode) {
        return badRequest("Report code must be exactly 3 letters or digits.");
      }
      if (await isReportCodeTaken(reportCode, session.teacherId)) {
        return Response.json({ error: REPORT_CODE_TAKEN }, { status: 409 });
      }
      patch.report_code = reportCode;
    }

    if ("sheetsWebhookUrl" in body) {
      const webhook = validateSheetsWebhookUrl(body.sheetsWebhookUrl);
      if (!webhook.ok) return badRequest(INVALID_WEBHOOK);
      patch.sheets_webhook_url = webhook.value;
    }

    if (Object.keys(patch).length === 0) {
      return badRequest("There is nothing to update.");
    }

    const teacher = await updateTeacherProfile(session.teacherId, patch);
    if (!teacher) {
      await clearSessionCookie();
      return unauthorized();
    }

    const payload: TeacherResponse = { teacher };
    return Response.json(payload);
  } catch (error) {
    if (error instanceof SupabaseError && error.code === "23505") {
      return Response.json({ error: REPORT_CODE_TAKEN }, { status: 409 });
    }

    console.error("[studio/me] PATCH failed:", error);
    return serverError();
  }
}

export async function DELETE() {
  try {
    const session = await getSession();
    if (!session) return unauthorized();

    await deleteTeacher(session.teacherId);
    await clearSessionCookie();
    return Response.json({ ok: true });
  } catch (error) {
    console.error("[studio/me] DELETE failed:", error);
    return serverError();
  }
}
