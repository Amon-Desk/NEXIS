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
  loadVocabularyExistingSnapshot,
  supabaseVocabularyRepository,
  VOCAB_PUBLISHED_CACHE_TAG,
  vocabErrorResponse,
} from "@/lib/server/vocabularyStore";
import { buildVocabularyDryRunReport } from "@/lib/vocab/importValidator";
import {
  parseVocabularyBuffer,
  parseVocabularyText,
  type ParsedVocabularyFile,
  type ParsedVocabularyRawRow,
} from "@/lib/vocab/parsers";
import type { VocabularyBatchClassification } from "@/lib/vocab/types";

type QuickImportMode = "preview" | "draft" | "publish";

interface EditableImportRowInput {
  rowNumber?: number;
  word?: string;
  meaningVi?: string;
  partOfSpeech?: string | null;
  ipa?: string | null;
  definitionEn?: string | null;
  exampleSentence?: string | null;
  acceptedAlternatives?: string[] | string;
  audioPath?: string | null;
  imagePath?: string | null;
  sourceInfo?: string | null;
  topic?: string | null;
  subtopic?: string | null;
  unit?: string | null;
}

function readOptionalString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseBatchFromRecord(
  raw: Record<string, unknown>,
): VocabularyBatchClassification {
  const category = raw.category === "school" ? "school" : "certificate";
  const certificateLevel =
    category === "certificate" && isCertificateLevelId(raw.certificateLevel)
      ? raw.certificateLevel
      : null;
  const grade =
    category === "school" && raw.grade !== undefined && raw.grade !== null
      ? parseSchoolGrade(String(raw.grade))
      : null;
  const semester =
    category === "school" && raw.semester !== undefined && raw.semester !== null
      ? parseSchoolSemester(String(raw.semester))
      : null;

  return {
    category,
    certificateLevel,
    topic: readOptionalString(raw.topic),
    subtopic: category === "certificate" ? readOptionalString(raw.subtopic) : null,
    grade,
    curriculum: category === "school" ? readOptionalString(raw.curriculum) : null,
    semester,
    unit: category === "school" ? readOptionalString(raw.unit) : null,
    setTitle: typeof raw.setTitle === "string" ? raw.setTitle.trim() : "",
    description: readOptionalString(raw.description),
  };
}

function parsedFromEditableRows(
  rowsInput: EditableImportRowInput[],
): ParsedVocabularyFile {
  const rows: ParsedVocabularyRawRow[] = rowsInput.map((row, index) => {
    const alts = Array.isArray(row.acceptedAlternatives)
      ? row.acceptedAlternatives.filter((x): x is string => typeof x === "string").join("|")
      : typeof row.acceptedAlternatives === "string"
        ? row.acceptedAlternatives
        : "";
    const fields: Record<string, string> = {
      word: typeof row.word === "string" ? row.word : "",
      meaning_vi: typeof row.meaningVi === "string" ? row.meaningVi : "",
      part_of_speech: typeof row.partOfSpeech === "string" ? row.partOfSpeech : "",
      ipa: typeof row.ipa === "string" ? row.ipa : "",
      definition_en: typeof row.definitionEn === "string" ? row.definitionEn : "",
      example: typeof row.exampleSentence === "string" ? row.exampleSentence : "",
      accepted_alternatives: alts,
      audio_ref: typeof row.audioPath === "string" ? row.audioPath : "",
      image_ref: typeof row.imagePath === "string" ? row.imagePath : "",
      source: typeof row.sourceInfo === "string" ? row.sourceInfo : "",
      topic: typeof row.topic === "string" ? row.topic : "",
      subtopic: typeof row.subtopic === "string" ? row.subtopic : "",
      unit: typeof row.unit === "string" ? row.unit : "",
    };
    const nonEmpty = Object.values(fields).some((v) => v.trim().length > 0);
    return {
      rowNumber:
        typeof row.rowNumber === "number" && Number.isInteger(row.rowNumber) && row.rowNumber > 0
          ? row.rowNumber
          : index + 1,
      fields,
      isBlank: !nonEmpty,
      warnings: [],
    };
  });

  return {
    format: "tsv",
    rows,
  };
}

function parseMode(raw: unknown): QuickImportMode {
  if (raw === "draft" || raw === "publish") return raw;
  return "preview";
}

export async function POST(request: Request) {
  const teacher = await requireAuthenticatedTeacher();
  if (!teacher) return studioUnauthorizedResponse();

  try {
    const contentType = request.headers.get("content-type") ?? "";
    let mode: QuickImportMode = "preview";
    let batch: VocabularyBatchClassification;
    let parsed: ParsedVocabularyFile;
    let sourceFile = "quick-paste";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      mode = parseMode(formData.get("mode"));
      const batchRaw = formData.get("batch");
      let batchObj: Record<string, unknown> = {};
      if (typeof batchRaw === "string" && batchRaw.trim()) {
        try {
          const decoded = JSON.parse(batchRaw) as unknown;
          if (decoded && typeof decoded === "object" && !Array.isArray(decoded)) {
            batchObj = decoded as Record<string, unknown>;
          }
        } catch {
          return Response.json(
            { ok: false, error: "Thông tin phân loại bộ từ không hợp lệ." },
            { status: 400 },
          );
        }
      } else {
        batchObj = {
          category: formData.get("category"),
          certificateLevel: formData.get("certificateLevel"),
          grade: formData.get("grade"),
          semester: formData.get("semester"),
          curriculum: formData.get("curriculum"),
          topic: formData.get("topic"),
          subtopic: formData.get("subtopic"),
          unit: formData.get("unit"),
          setTitle: formData.get("setTitle"),
          description: formData.get("description"),
        };
      }
      batch = parseBatchFromRecord(batchObj);

      const fileEntry = formData.get("file");
      const rawTextEntry = formData.get("rawText");

      if (fileEntry instanceof File && fileEntry.size > 0) {
        sourceFile = fileEntry.name || "uploaded-file";
        const buffer = Buffer.from(await fileEntry.arrayBuffer());
        try {
          parsed = parseVocabularyBuffer(sourceFile, buffer);
        } catch (err) {
          return Response.json(
            {
              ok: false,
              error: err instanceof Error ? err.message : "Không đọc được tệp từ vựng.",
            },
            { status: 400 },
          );
        }
      } else if (typeof rawTextEntry === "string" && rawTextEntry.trim()) {
        try {
          parsed = parseVocabularyText(rawTextEntry);
        } catch (err) {
          return Response.json(
            {
              ok: false,
              error: err instanceof Error ? err.message : "Không phân tích được dữ liệu dán.",
            },
            { status: 400 },
          );
        }
      } else {
        return Response.json(
          { ok: false, error: "Vui lòng dán dữ liệu từ vựng hoặc chọn tệp để tải lên." },
          { status: 400 },
        );
      }
    } else {
      const body = await parseJsonBody(request);
      if (!body) {
        return Response.json(
          { ok: false, error: "Dữ liệu yêu cầu không hợp lệ." },
          { status: 400 },
        );
      }
      mode = parseMode(body.mode);
      const batchRecord =
        body.batch && typeof body.batch === "object" && !Array.isArray(body.batch)
          ? (body.batch as Record<string, unknown>)
          : body;
      batch = parseBatchFromRecord(batchRecord);

      if (typeof body.sourceFile === "string" && body.sourceFile.trim()) {
        sourceFile = body.sourceFile.trim();
      }

      if (Array.isArray(body.rows)) {
        parsed = parsedFromEditableRows(body.rows as EditableImportRowInput[]);
      } else if (typeof body.rawText === "string" && body.rawText.trim()) {
        try {
          parsed = parseVocabularyText(body.rawText);
        } catch (err) {
          return Response.json(
            {
              ok: false,
              error: err instanceof Error ? err.message : "Không phân tích được dữ liệu dán.",
            },
            { status: 400 },
          );
        }
      } else {
        return Response.json(
          { ok: false, error: "Vui lòng dán dữ liệu từ vựng hoặc chọn tệp để tải lên." },
          { status: 400 },
        );
      }
    }

    const existing = await loadVocabularyExistingSnapshot();
    const report = buildVocabularyDryRunReport({
      sourceFile,
      parsed,
      batch,
      existing,
    });

    if (mode === "preview") {
      return Response.json({ ok: true, report });
    }

    if (report.validRows === 0) {
      const firstIssue = report.rowDiagnostics[0]?.problem ?? "Không có dòng từ vựng hợp lệ để nhập.";
      return Response.json(
        { ok: false, error: firstIssue, report },
        { status: 400 },
      );
    }

    const outcome = await supabaseVocabularyRepository.ingestDraftBatch(
      report,
      teacher.id,
    );

    let publishedCount = 0;
    if (mode === "publish" && outcome.setIds.length > 0) {
      publishedCount = await supabaseVocabularyRepository.bulkUpdateSets(
        outcome.setIds,
        { status: "published" },
        teacher.id,
      );
    }

    revalidateTag(VOCAB_PUBLISHED_CACHE_TAG, { expire: 0 });

    return Response.json({
      ok: true,
      published: mode === "publish",
      publishedCount,
      report,
      outcome,
    });
  } catch (error) {
    return vocabErrorResponse(error);
  }
}
