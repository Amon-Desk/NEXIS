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

export async function PATCH(
  request: Request,
  context: { params: Promise<{ entryId: string }> },
) {
  const teacher = await requireAuthenticatedTeacher();
  if (!teacher) return studioUnauthorizedResponse();

  try {
    const { entryId } = await context.params;
    const body = await parseJsonBody(request);
    if (!body) {
      return Response.json({ ok: false, error: "Invalid request body." }, { status: 400 });
    }
    const updated = await supabaseVocabularyRepository.updateEntry(entryId, {
      ...(typeof body.word === "string" ? { word: body.word } : {}),
      ...(typeof body.meaningVi === "string"
        ? { meaningVi: body.meaningVi }
        : {}),
      ...(body.partOfSpeech !== undefined
        ? {
            partOfSpeech:
              typeof body.partOfSpeech === "string" ? body.partOfSpeech : null,
          }
        : {}),
      ...(body.definitionEn !== undefined
        ? {
            definitionEn:
              typeof body.definitionEn === "string" ? body.definitionEn : null,
          }
        : {}),
      ...(body.exampleSentence !== undefined
        ? {
            exampleSentence:
              typeof body.exampleSentence === "string"
                ? body.exampleSentence
                : null,
          }
        : {}),
      ...(body.ipa !== undefined
        ? { ipa: typeof body.ipa === "string" ? body.ipa : null }
        : {}),
      ...(body.acceptedAlternatives !== undefined &&
      Array.isArray(body.acceptedAlternatives)
        ? { acceptedAlternatives: body.acceptedAlternatives as string[] }
        : {}),
      ...(body.audioPath !== undefined
        ? {
            audioPath:
              typeof body.audioPath === "string" ? body.audioPath : null,
          }
        : {}),
      ...(body.imagePath !== undefined
        ? {
            imagePath:
              typeof body.imagePath === "string" ? body.imagePath : null,
          }
        : {}),
      ...(body.sourceInfo !== undefined
        ? {
            sourceInfo:
              typeof body.sourceInfo === "string" ? body.sourceInfo : null,
          }
        : {}),
    });
    revalidateTag(VOCAB_PUBLISHED_CACHE_TAG, { expire: 0 });
    return Response.json({ ok: true, entry: updated });
  } catch (error) {
    return vocabErrorResponse(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ entryId: string }> },
) {
  const teacher = await requireAuthenticatedTeacher();
  if (!teacher) return studioUnauthorizedResponse();

  try {
    const { entryId } = await context.params;
    await supabaseVocabularyRepository.deleteEntrySafely(entryId);
    revalidateTag(VOCAB_PUBLISHED_CACHE_TAG, { expire: 0 });
    return Response.json({ ok: true });
  } catch (error) {
    return vocabErrorResponse(error);
  }
}
