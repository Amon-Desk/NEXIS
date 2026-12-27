import { isCertificateLevelId } from "@/lib/category";
import { listPublishedVocabularySetsForHub } from "@/lib/server/vocabularyStore";

/**
 * Public read-only endpoint returning ONLY published certificate vocabulary
 * sets for the selected certificate level. Draft sets never leave the server.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const level = searchParams.get("level");
  if (!isCertificateLevelId(level)) {
    return Response.json(
      { ok: false, error: "Invalid certificate level." },
      { status: 400 },
    );
  }
  const sets = await listPublishedVocabularySetsForHub({
    certificateLevel: level,
    status: "published",
  });
  return Response.json({ ok: true, sets });
}
