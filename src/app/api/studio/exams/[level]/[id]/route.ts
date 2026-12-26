import fs from "node:fs";
import path from "node:path";
import { revalidateTag } from "next/cache";
import { CATALOG_CACHE_TAG } from "@/lib/catalog";
import { validateExamQuestions } from "@/lib/examValidate";
import { examCacheTag, isExamData } from "@/lib/exams";
import { buildExamHealthReport } from "@/lib/pipeline/healthReport";
import { getSession } from "@/lib/server/auth";
import {
  isLevelId,
  isSafeExamId,
  readExamFile,
  writeExamFile,
} from "@/lib/server/exams";
import { parseJsonBody } from "@/lib/server/validation";

const PUBLIC_ROOT = path.join(process.cwd(), "public");

function localAssetExists(objectKey: string): boolean {
  const clean = objectKey.replace(/^\/+/, "");
  return fs.existsSync(path.join(PUBLIC_ROOT, clean));
}

interface RouteContext {
  params: Promise<{ level: string; id: string }>;
}

function unauthorized(): Response {
  return Response.json(
    { error: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." },
    { status: 401 },
  );
}

function badRequest(error: string): Response {
  return Response.json({ error }, { status: 400 });
}

function serverError(): Response {
  return Response.json(
    { error: "Máy chủ gặp sự cố. Vui lòng thử lại." },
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
    overrideDetail: fields.overrideDetail ?? "Không có chi tiết nào từ Supabase.",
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
      return badRequest("Đường dẫn đề không hợp lệ.");
    }

    const exam = await readExamFile(level, id);
    if (!exam) {
      return Response.json(
        { error: "Không tìm thấy tệp đề." },
        { status: 404 },
      );
    }

    const health = buildExamHealthReport(exam, {
      assetExists: localAssetExists,
    });
    return Response.json({ exam, health });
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
      return badRequest("Đường dẫn đề không hợp lệ.");
    }

    const body = await parseJsonBody(request);
    const exam: unknown = body?.exam;
    if (!isExamData(exam)) {
      return badRequest("Dữ liệu đề không hợp lệ.");
    }
    if (exam.id !== id || exam.level !== level) {
      return badRequest("id hoặc level của đề không khớp đường dẫn yêu cầu.");
    }

    const health = buildExamHealthReport(exam, {
      assetExists: localAssetExists,
    });

    // Anti-softlock policy: draft saves are always permitted so admins can
    // save work-in-progress annotations and answers without being locked out.
    if (exam.status === "published") {
      if (!health.canPublish) {
        const reason =
          health.blockerCount > 0
            ? `${health.blockerCount} lỗi chặn xuất bản (BLOCKER).`
            : `${health.unacknowledgedWarnings.length} cảnh báo chưa được xác nhận.`;
        return badRequest(`Không thể xuất bản đề: ${reason}`);
      }
    } else if (exam.status !== "draft") {
      const errors = validateExamQuestions(exam);
      if (errors.length > 0) {
        return badRequest(`Dữ liệu đề không hợp lệ: ${errors[0]}`);
      }
    }

    // Writes the JSON file when the disk is writable (local dev) and upserts a
    // Supabase `exam_overrides` row; the save fails only when both fail.

    const result = await writeExamFile(level, id, exam);
    if (!result.ok) {
      return saveFailure(result.error ?? "Không lưu được tệp đề.", {
        overrideStatus: result.overrideStatus,
        overrideHttpStatus: result.overrideHttpStatus,
        overrideDetail: result.overrideDetail,
      });
    }

    // Expire the cached exam and catalog immediately so students see the saved version.
    revalidateTag(examCacheTag(level, id), { expire: 0 });
    revalidateTag(CATALOG_CACHE_TAG, { expire: 0 });
    return Response.json({ ok: true, exam, health });
  } catch (error) {
    console.error("[studio/exams] PUT failed:", error);
    return saveFailure("Máy chủ gặp sự cố. Vui lòng thử lại.", {
      overrideDetail: "Lỗi máy chủ chưa được xử lý; xem log của hàm.",
    });
  }
}
