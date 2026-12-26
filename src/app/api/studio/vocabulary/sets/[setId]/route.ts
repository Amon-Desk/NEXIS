import { revalidateTag } from "next/cache";
import {
  isCertificateLevelId,
  parseSchoolGrade,
  parseSchoolSemester,
} from "@/lib/category";
import {
  requireAuthenticatedTeacher,
  studioUnauthorizedResponse,
} from "@/lib/server/studioAuth";
import { parseJsonBody } from "@/lib/server/validation";
import {
  supabaseVocabularyRepository,
  VOCAB_PUBLISHED_CACHE_TAG,
  vocabErrorResponse,
} from "@/lib/server/vocabularyStore";

export async function GET(
  _request: Request,
  context: { params: Promise<{ setId: string }> },
) {
  const teacher = await requireAuthenticatedTeacher();
  if (!teacher) return studioUnauthorizedResponse();

  try {
    const { setId } = await context.params;
    const detail = await supabaseVocabularyRepository.getSetDetail(setId);
    if (!detail) {
      return Response.json(
        { ok: false, error: "Vocabulary set not found." },
        { status: 404 },
      );
    }
    return Response.json({ ok: true, set: detail });
  } catch (error) {
    return vocabErrorResponse(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ setId: string }> },
) {
  const teacher = await requireAuthenticatedTeacher();
  if (!teacher) return studioUnauthorizedResponse();

  try {
    const { setId } = await context.params;
    const body = await parseJsonBody(request);
    if (!body) {
      return Response.json({ ok: false, error: "Invalid request body." }, { status: 400 });
    }
    const updated = await supabaseVocabularyRepository.updateSet(
      setId,
      {
        ...(typeof body.title === "string" ? { title: body.title } : {}),
        ...(body.description !== undefined
          ? { description: typeof body.description === "string" ? body.description : null }
          : {}),
        ...(body.category === "school" || body.category === "certificate"
          ? { category: body.category }
          : {}),
        ...(body.certificateLevel !== undefined
          ? {
              certificateLevel: isCertificateLevelId(body.certificateLevel)
                ? body.certificateLevel
                : null,
            }
          : {}),
        ...(body.topic !== undefined
          ? { topic: typeof body.topic === "string" ? body.topic : null }
          : {}),
        ...(body.subtopic !== undefined
          ? { subtopic: typeof body.subtopic === "string" ? body.subtopic : null }
          : {}),
        ...(body.grade !== undefined
          ? {
              grade:
                body.grade === null ? null : parseSchoolGrade(String(body.grade)),
            }
          : {}),
        ...(body.curriculum !== undefined
          ? { curriculum: typeof body.curriculum === "string" ? body.curriculum : null }
          : {}),
        ...(body.semester !== undefined
          ? {
              semester:
                body.semester === null
                  ? null
                  : parseSchoolSemester(String(body.semester)),
            }
          : {}),
        ...(body.unit !== undefined
          ? { unit: typeof body.unit === "string" ? body.unit : null }
          : {}),
        ...(typeof body.displayOrder === "number"
          ? { displayOrder: body.displayOrder }
          : {}),
        ...(body.status === "published" || body.status === "draft"
          ? { status: body.status }
          : {}),
      },
      teacher.id,
    );
    revalidateTag(VOCAB_PUBLISHED_CACHE_TAG, { expire: 0 });
    return Response.json({ ok: true, set: updated });
  } catch (error) {
    return vocabErrorResponse(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ setId: string }> },
) {
  const teacher = await requireAuthenticatedTeacher();
  if (!teacher) return studioUnauthorizedResponse();

  try {
    const { setId } = await context.params;
    await supabaseVocabularyRepository.deleteSet(setId);
    revalidateTag(VOCAB_PUBLISHED_CACHE_TAG, { expire: 0 });
    return Response.json({ ok: true });
  } catch (error) {
    return vocabErrorResponse(error);
  }
}
