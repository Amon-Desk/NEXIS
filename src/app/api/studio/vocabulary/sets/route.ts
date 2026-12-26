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
import type { VocabularyScopeFilter, VocabularySetStatus } from "@/lib/vocab/types";

export async function GET(request: Request) {
  const teacher = await requireAuthenticatedTeacher();
  if (!teacher) return studioUnauthorizedResponse();

  try {
    const { searchParams } = new URL(request.url);
    const filter: VocabularyScopeFilter = {};
    const category = searchParams.get("category");
    if (category === "certificate") {
      filter.category = "certificate";
      const level = searchParams.get("level");
      if (isCertificateLevelId(level)) filter.certificateLevel = level;
    } else if (category === "school") {
      filter.category = "school";
      const grade = parseSchoolGrade(searchParams.get("grade"));
      const semester = parseSchoolSemester(searchParams.get("semester"));
      if (grade) filter.grade = grade;
      if (semester) filter.semester = semester;
    }
    const status = searchParams.get("status");
    if (status === "draft" || status === "published") {
      filter.status = status;
    }

    const sets = await supabaseVocabularyRepository.listSets(filter);
    return Response.json({ ok: true, sets });
  } catch (error) {
    return vocabErrorResponse(error);
  }
}

export async function POST(request: Request) {
  const teacher = await requireAuthenticatedTeacher();
  if (!teacher) return studioUnauthorizedResponse();

  try {
    const body = await parseJsonBody(request);
    if (!body) {
      return Response.json({ ok: false, error: "Invalid request body." }, { status: 400 });
    }
    const created = await supabaseVocabularyRepository.createSet(
      {
        title: String(body.title ?? ""),
        description: typeof body.description === "string" ? body.description : null,
        category: body.category === "school" ? "school" : "certificate",
        certificateLevel: isCertificateLevelId(body.certificateLevel)
          ? body.certificateLevel
          : null,
        topic: typeof body.topic === "string" ? body.topic : null,
        subtopic: typeof body.subtopic === "string" ? body.subtopic : null,
        grade:
          body.grade !== undefined && body.grade !== null
            ? parseSchoolGrade(String(body.grade))
            : null,
        curriculum: typeof body.curriculum === "string" ? body.curriculum : null,
        semester:
          body.semester !== undefined && body.semester !== null
            ? parseSchoolSemester(String(body.semester))
            : null,
        unit: typeof body.unit === "string" ? body.unit : null,
        displayOrder:
          typeof body.displayOrder === "number" ? body.displayOrder : 0,
      },
      teacher.id,
    );
    return Response.json({ ok: true, set: created }, { status: 201 });
  } catch (error) {
    return vocabErrorResponse(error);
  }
}

/** Bulk publish / unpublish / reclassify sets. */
export async function PATCH(request: Request) {
  const teacher = await requireAuthenticatedTeacher();
  if (!teacher) return studioUnauthorizedResponse();

  try {
    const body = await parseJsonBody(request);
    if (!body || !Array.isArray(body.setIds)) {
      return Response.json(
        { ok: false, error: "setIds array is required." },
        { status: 400 },
      );
    }
    const setIds = body.setIds.filter(
      (id): id is string => typeof id === "string" && id.trim().length > 0,
    );
    const status: VocabularySetStatus | undefined =
      body.status === "published" || body.status === "draft"
        ? body.status
        : undefined;

    const updatedCount = await supabaseVocabularyRepository.bulkUpdateSets(
      setIds,
      {
        ...(status ? { status } : {}),
        ...(body.topic !== undefined
          ? { topic: typeof body.topic === "string" ? body.topic : null }
          : {}),
        ...(body.curriculum !== undefined
          ? {
              curriculum:
                typeof body.curriculum === "string" ? body.curriculum : null,
            }
          : {}),
        ...(body.unit !== undefined
          ? { unit: typeof body.unit === "string" ? body.unit : null }
          : {}),
      },
      teacher.id,
    );
    revalidateTag(VOCAB_PUBLISHED_CACHE_TAG, { expire: 0 });
    return Response.json({ ok: true, updatedCount });
  } catch (error) {
    return vocabErrorResponse(error);
  }
}
