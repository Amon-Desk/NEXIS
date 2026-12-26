import { getPublishedVocabularySetForHub } from "@/lib/server/vocabularyStore";

/**
 * Public read-only endpoint for a single published vocabulary set + ordered entries.
 * Returns 404 for unknown or draft sets so draft content is never exposed to students.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ setId: string }> },
) {
  const { setId } = await context.params;
  if (!setId || !setId.trim()) {
    return Response.json({ ok: false, error: "Invalid set ID." }, { status: 400 });
  }
  const detail = await getPublishedVocabularySetForHub(setId.trim());
  if (!detail) {
    return Response.json(
      { ok: false, error: "Vocabulary set not found." },
      { status: 404 },
    );
  }
  return Response.json({ ok: true, set: detail });
}
