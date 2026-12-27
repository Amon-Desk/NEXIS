import fs from "node:fs";
import path from "node:path";
import { revalidateTag } from "next/cache";
import { CATALOG_CACHE_TAG } from "@/lib/catalog";
import { isCertificateLevelId } from "@/lib/category";
import { examCacheTag, isExamData } from "@/lib/exams";
import { buildExamHealthReport } from "@/lib/pipeline/healthReport";
import {
  requireAuthenticatedTeacher,
  studioUnauthorizedResponse,
} from "@/lib/server/studioAuth";
import {
  createExamFile,
  isSafeExamId,
  listExamFiles,
} from "@/lib/server/exams";
import { parseJsonBody } from "@/lib/server/validation";
import type { ExamData } from "@/types/exam";

const PUBLIC_ROOT = path.join(process.cwd(), "public");

function localAssetExists(objectKey: string): boolean {
  const clean = objectKey.replace(/^\/+/, "");
  return fs.existsSync(path.join(PUBLIC_ROOT, clean));
}

function badRequest(error: string): Response {
  return Response.json({ error }, { status: 400 });
}

export async function GET() {
  const teacher = await requireAuthenticatedTeacher();
  if (!teacher) return studioUnauthorizedResponse();

  try {
    const exams = await listExamFiles();
    return Response.json({ exams });
  } catch (error) {
    console.error("[studio/exams] GET failed:", error);
    return Response.json(
      { error: "Máy chủ gặp sự cố. Vui lòng thử lại." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const teacher = await requireAuthenticatedTeacher();
  if (!teacher) return studioUnauthorizedResponse();

  try {
    const body = await parseJsonBody(request);
    const rawExam: unknown = body?.exam;
    if (!isExamData(rawExam)) {
      return badRequest("Dữ liệu đề thi không hợp lệ.");
    }

    if (!isCertificateLevelId(rawExam.level) || !isSafeExamId(rawExam.id)) {
      return badRequest("Mã đề hoặc cấp độ chứng chỉ không hợp lệ.");
    }

    const normalized: ExamData = {
      ...rawExam,
      level: rawExam.level,
    };

    const health = buildExamHealthReport(normalized, {
      assetExists: localAssetExists,
    });

    if (normalized.status === "published" && !health.canPublish) {
      const reason =
        health.blockerCount > 0
          ? `${health.blockerCount} lỗi chặn xuất bản.`
          : `${health.unacknowledgedWarnings.length} cảnh báo chưa xác nhận.`;
      return badRequest(`Không thể xuất bản đề: ${reason}`);
    }

    const result = await createExamFile(normalized);
    if (!result.ok) {
      const status = result.error?.includes("đã tồn tại") ? 409 : 500;
      return Response.json(
        { error: result.error ?? "Không tạo được đề mới." },
        { status },
      );
    }

    revalidateTag(CATALOG_CACHE_TAG, { expire: 0 });
    revalidateTag(examCacheTag(normalized.level, normalized.id), { expire: 0 });

    return Response.json(
      { ok: true, exam: normalized, health },
      { status: 201 },
    );
  } catch (error) {
    console.error("[studio/exams] POST failed:", error);
    return Response.json(
      { error: "Máy chủ gặp sự cố. Vui lòng thử lại." },
      { status: 500 },
    );
  }
}