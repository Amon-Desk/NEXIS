import {
  isCertificateLevelId,
  parseSchoolGrade,
  parseSchoolSemester,
} from "@/lib/category";
import { listPublishedVocabularySetsForHub } from "@/lib/server/vocabularyStore";

/**
 * Public read-only endpoint returning ONLY published vocabulary sets for the
 * active HUB academic scope. Draft sets never leave the server here.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const category = searchParams.get("category");

  if (category === "school") {
    const grade = parseSchoolGrade(searchParams.get("grade"));
    const semester = parseSchoolSemester(searchParams.get("semester"));
    if (!grade || !semester) {
      return Response.json(
        { ok: false, error: "Invalid school grade or semester." },
        { status: 400 },
      );
    }
    const sets = await listPublishedVocabularySetsForHub({
      category: "school",
      grade,
      semester,
      status: "published",
    });
    return Response.json({ ok: true, sets });
  }

  const level = searchParams.get("level");
  if (!isCertificateLevelId(level)) {
    return Response.json(
      { ok: false, error: "Invalid certificate level." },
      { status: 400 },
    );
  }
  const sets = await listPublishedVocabularySetsForHub({
    category: "certificate",
    certificateLevel: level,
    status: "published",
  });
  return Response.json({ ok: true, sets });
}
