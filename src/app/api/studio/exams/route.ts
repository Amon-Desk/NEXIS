import fs from "node:fs";
import path from "node:path";
import { revalidateTag } from "next/cache";
import { CATALOG_CACHE_TAG } from "@/lib/catalog";
import {
  isCertificateLevelId,
  isSchoolGrade,
  isSchoolSemester,
  resolveExamCategory,
} from "@/lib/category";
import { examCacheTag, isExamData } from "@/lib/exams";
import { buildExamHealthReport } from "@/lib/pipeline/healthReport";
import { getSession } from "@/lib/server/auth";
import {
  createExamFile,
  isLevelId,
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

function unauthorized(): Response {
  return Response.json(
    { error: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." },
    { status: 401 },
  );
}

function badRequest(error: string): Response {
  return Response.json({ error }, { status: 400 });
}

export async function GET() {
  const session = await getSession();
  if (!session) return unauthorized();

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
  const session = await getSession();
  if (!session) return unauthorized();

  try {
    const body = await parseJsonBody(request);
    const rawExam: unknown = body?.exam;
    if (!isExamData(rawExam)) {
      return badRequest("Dữ liệu đề thi không hợp lệ.");
    }

    if (!isLevelId(rawExam.level) || !isSafeExamId(rawExam.id)) {
      return badRequest("Mã đề hoặc cấp độ không hợp lệ.");
    }

    const category = resolveExamCategory(rawExam);
    const normalized: ExamData = {
      ...rawExam,
      category,
      level: category === "school" ? "school" : rawExam.level,
    };

    if (category === "certificate") {
      if (!isCertificateLevelId(normalized.level)) {
        return badRequest("Cấp độ chứng chỉ không hợp lệ.");
      }
      delete normalized.grade;
      delete normalized.semester;
    } else {
      if (
        !isSchoolGrade(normalized.grade) ||
        !isSchoolSemester(normalized.semester)
      ) {
        return badRequest("Đề ôn thi ở trường cần chọn lớp (1–12) và học kỳ (HK1/HK2).");
      }
    }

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