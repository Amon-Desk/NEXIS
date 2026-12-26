import { revalidateTag } from "next/cache";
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

/** Bulk attach existing entries to a set. */
export async function POST(
  request: Request,
  context: { params: Promise<{ setId: string }> },
) {
  const teacher = await requireAuthenticatedTeacher();
  if (!teacher) return studioUnauthorizedResponse();

  try {
    const { setId } = await context.params;
    const body = await parseJsonBody(request);
    if (!body || !Array.isArray(body.entryIds)) {
      return Response.json(
        { ok: false, error: "entryIds array is required." },
        { status: 400 },
      );
    }
    const entryIds = body.entryIds.filter(
      (id): id is string => typeof id === "string" && id.trim().length > 0,
    );
    const addedCount = await supabaseVocabularyRepository.attachEntriesToSet(
      setId,
      entryIds,
    );
    revalidateTag(VOCAB_PUBLISHED_CACHE_TAG, { expire: 0 });
    return Response.json({ ok: true, addedCount });
  } catch (error) {
    return vocabErrorResponse(error);
  }
}

/** Reorder entries within a set. */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ setId: string }> },
) {
  const teacher = await requireAuthenticatedTeacher();
  if (!teacher) return studioUnauthorizedResponse();

  try {
    const { setId } = await context.params;
    const body = await parseJsonBody(request);
    if (!body || !Array.isArray(body.orderedEntryIds)) {
      return Response.json(
        { ok: false, error: "orderedEntryIds array is required." },
        { status: 400 },
      );
    }
    const orderedEntryIds = body.orderedEntryIds.filter(
      (id): id is string => typeof id === "string" && id.trim().length > 0,
    );
    await supabaseVocabularyRepository.reorderSetEntries(setId, orderedEntryIds);
    revalidateTag(VOCAB_PUBLISHED_CACHE_TAG, { expire: 0 });
    return Response.json({ ok: true });
  } catch (error) {
    return vocabErrorResponse(error);
  }
}

/** Bulk detach entries from this set only (never deletes the global entry rows). */
export async function DELETE(
  request: Request,
  context: { params: Promise<{ setId: string }> },
) {
  const teacher = await requireAuthenticatedTeacher();
  if (!teacher) return studioUnauthorizedResponse();

  try {
    const { setId } = await context.params;
    const body = await parseJsonBody(request);
    if (!body || !Array.isArray(body.entryIds)) {
      return Response.json(
        { ok: false, error: "entryIds array is required." },
        { status: 400 },
      );
    }
    const entryIds = body.entryIds.filter(
      (id): id is string => typeof id === "string" && id.trim().length > 0,
    );
    const removedCount =
      await supabaseVocabularyRepository.removeEntriesFromSet(setId, entryIds);
    revalidateTag(VOCAB_PUBLISHED_CACHE_TAG, { expire: 0 });
    return Response.json({ ok: true, removedCount });
  } catch (error) {
    return vocabErrorResponse(error);
  }
}
