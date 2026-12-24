import { revalidateTag } from "next/cache";
import { validateExamQuestions } from "@/lib/examValidate";
import { examCacheTag, isExamData } from "@/lib/exams";
import { getSession } from "@/lib/server/auth";
import {
  isLevelId,
  isSafeExamId,
  readExamFile,
  writeExamFile,
} from "@/lib/server/exams";
import { parseJsonBody } from "@/lib/server/validation";

interface RouteContext {
  params: Promise<{ level: string; id: string }>;
}

function unauthorized(): Response {
  return Response.json(
    { error: "Your session has expired. Please sign in again." },
    { status: 401 },
  );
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

interface SaveFailureFields {
  overrideStatus?: string;
  overrideHttpStatus?: number;
  overrideDetail?: string;
}

/**
 * 500 body for a failed save. Always carries the Supabase override status,
 * HTTP status and short detail so production saves are diagnosable.
 */
function saveFailure(error: string, fields: SaveFailureFields): Response {
  const payload = {
    error,
    overrideStatus: fields.overrideStatus ?? "not_attempted",
    overrideHttpStatus: fields.overrideHttpStatus ?? null,
    overrideDetail: fields.overrideDetail ?? "No Supabase detail was reported.",
  };

  console.error(
    `[studio/exams] Save failed: overrideStatus=${payload.overrideStatus} overrideHttpStatus=${payload.overrideHttpStatus ?? "n/a"} overrideDetail=${payload.overrideDetail} error=${payload.error}`,
  );

  return Response.json(payload, { status: 500 });
}

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const session = await getSession();
    if (!session) return unauthorized();

    const { level, id } = await params;
    if (!isLevelId(level) || !isSafeExamId(id)) {
      return badRequest("Invalid exam path.");
    }

    const exam = await readExamFile(level, id);
    if (!exam) {
      return Response.json(
        { error: "Exam file not found." },
        { status: 404 },
      );
    }

    return Response.json({ exam });
  } catch (error) {
    console.error("[studio/exams] GET one failed:", error);
    return serverError();
  }
}

export async function PUT(request: Request, { params }: RouteContext) {
  try {
    const session = await getSession();
    if (!session) return unauthorized();

    const { level, id } = await params;
    if (!isLevelId(level) || !isSafeExamId(id)) {
      return badRequest("Invalid exam path.");
    }

    const body = await parseJsonBody(request);
    const exam: unknown = body?.exam;
    if (!isExamData(exam)) {
      return badRequest("Invalid exam payload.");
    }
    if (exam.id !== id || exam.level !== level) {
      return badRequest("Exam id or level does not match the request path.");
    }

    const errors = validateExamQuestions(exam);
    if (errors.length > 0) {
      return badRequest(`Exam data is invalid: ${errors[0]}`);
    }

    // Writes the JSON file when the disk is writable (local dev) and upserts a
    // Supabase `exam_overrides` row; the save fails only when both fail.

    const result = await writeExamFile(level, id, exam);
    if (!result.ok) {
      return saveFailure(result.error ?? "Could not save the exam file.", {
        overrideStatus: result.overrideStatus,
        overrideHttpStatus: result.overrideHttpStatus,
        overrideDetail: result.overrideDetail,
      });
    }

    // Expire the cached exam immediately so students see the saved version.
    revalidateTag(examCacheTag(level, id), { expire: 0 });
    return Response.json({ ok: true, exam });
  } catch (error) {
    console.error("[studio/exams] PUT failed:", error);
    return saveFailure("Something went wrong on the server. Please try again.", {
      overrideDetail: "Unhandled server error; see function logs.",
    });
  }
}
