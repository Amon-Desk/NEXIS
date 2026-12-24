import crypto from "node:crypto";
import { hashPin, setSessionCookie } from "@/lib/server/auth";
import { SupabaseError } from "@/lib/server/supabase";
import {
  generateUniqueReportCode,
  insertTeacher,
  isEmailTaken,
} from "@/lib/server/teachers";
import {
  isValidPin,
  normalizeEmail,
  normalizeName,
  parseJsonBody,
} from "@/lib/server/validation";
import type { TeacherResponse } from "@/lib/types/studio";

const EMAIL_TAKEN = "This email is already registered.";
const CREATE_FAILED = "Could not create the account. Please try again.";

/** Compares the invite code case-insensitively in constant time. */
function isValidInviteCode(inviteCode: string): boolean {
  const expected = process.env.TEACHER_INVITE_CODE?.trim() ?? "";
  if (!expected) return false;

  const given = Buffer.from(inviteCode.toLowerCase(), "utf8");
  const wanted = Buffer.from(expected.toLowerCase(), "utf8");
  if (given.length !== wanted.length) return false;

  return crypto.timingSafeEqual(given, wanted);
}

function badRequest(error: string): Response {
  return Response.json({ error }, { status: 400 });
}

export async function POST(request: Request) {
  const body = await parseJsonBody(request);
  if (!body) return badRequest("Invalid request.");

  const name = normalizeName(body.name);
  const email = normalizeEmail(body.email);
  const pin = body.pin;
  const inviteCode =
    typeof body.inviteCode === "string" ? body.inviteCode.trim() : "";

  if (!name) return badRequest("Enter your full name.");
  if (name.length > 120) return badRequest("Teacher name is too long.");
  if (!email) return badRequest("Invalid email.");
  if (!isValidPin(pin)) return badRequest("PIN must be exactly 4 digits.");
  if (!isValidInviteCode(inviteCode)) {
    return Response.json(
      { error: "Wrong invite code. Check it and try again." },
      { status: 403 },
    );
  }

  try {
    if (await isEmailTaken(email)) {
      return Response.json({ error: EMAIL_TAKEN }, { status: 409 });
    }

    const reportCode = await generateUniqueReportCode();
    if (!reportCode) {
      return Response.json(
        { error: "Could not create a report code. Please try again." },
        { status: 500 },
      );
    }

    const teacher = await insertTeacher({
      name,
      email,
      pinHash: hashPin(pin),
      reportCode,
    });
    if (!teacher) {
      return Response.json({ error: CREATE_FAILED }, { status: 500 });
    }

    await setSessionCookie(teacher.id);
    const payload: TeacherResponse = { teacher };
    return Response.json(payload, { status: 201 });
  } catch (error) {
    if (error instanceof SupabaseError && error.code === "23505") {
      const isReportCode = error.message.toLowerCase().includes("report_code");
      return Response.json(
        {
          error: isReportCode
            ? "Report code was just taken. Please try again."
            : EMAIL_TAKEN,
        },
        { status: 409 },
      );
    }

    console.error("[studio/register] Failed:", error);
    return Response.json({ error: CREATE_FAILED }, { status: 500 });
  }
}
