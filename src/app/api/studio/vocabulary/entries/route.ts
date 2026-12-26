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
import type { VocabularyScopeFilter } from "@/lib/vocab/types";

export async function GET(request: Request) {
  const teacher = await requireAuthenticatedTeacher();
  if (!teacher) return studioUnauthorizedResponse();

  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("q") ?? undefined;
    const duplicatesOnly = searchParams.get("duplicatesOnly") === "1";
    const missingOptionalOnly = searchParams.get("missingOptionalOnly") === "1";

    let filter: VocabularyScopeFilter | undefined;
    const category = searchParams.get("category");
    if (category === "certificate") {
      filter = { category: "certificate" };
      const level = searchParams.get("level");
      if (isCertificateLevelId(level)) filter.certificateLevel = level;
    } else if (category === "school") {
      filter = { category: "school" };
      const grade = parseSchoolGrade(searchParams.get("grade"));
      const semester = parseSchoolSemester(searchParams.get("semester"));
      if (grade) filter.grade = grade;
      if (semester) filter.semester = semester;
    }

    const entries = await supabaseVocabularyRepository.listEntriesWithSets({
      search,
      filter,
      duplicatesOnly,
      missingOptionalOnly,
    });
    return Response.json({ ok: true, entries });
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
    const result = await supabaseVocabularyRepository.createEntry(
      {
        word: String(body.word ?? ""),
        meaningVi: String(body.meaningVi ?? ""),
        partOfSpeech:
          typeof body.partOfSpeech === "string" ? body.partOfSpeech : null,
        definitionEn:
          typeof body.definitionEn === "string" ? body.definitionEn : null,
        exampleSentence:
          typeof body.exampleSentence === "string" ? body.exampleSentence : null,
        ipa: typeof body.ipa === "string" ? body.ipa : null,
        acceptedAlternatives: Array.isArray(body.acceptedAlternatives)
          ? (body.acceptedAlternatives as string[])
          : [],
        audioPath: typeof body.audioPath === "string" ? body.audioPath : null,
        imagePath: typeof body.imagePath === "string" ? body.imagePath : null,
        sourceInfo: typeof body.sourceInfo === "string" ? body.sourceInfo : null,
      },
      teacher.id,
      {
        allowDistinctSense: body.allowDistinctSense === true,
        attachSetId:
          typeof body.attachSetId === "string" && body.attachSetId.trim()
            ? body.attachSetId.trim()
            : undefined,
      },
    );
    revalidateTag(VOCAB_PUBLISHED_CACHE_TAG, { expire: 0 });
    return Response.json({ ok: true, entry: result.entry }, { status: 201 });
  } catch (error) {
    return vocabErrorResponse(error);
  }
}
