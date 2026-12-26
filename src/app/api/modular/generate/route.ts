import { NextResponse } from "next/server";
import { compileAndPersistBlueprint } from "@/lib/server/modularRuntime";
import { asPlainObject, normalizeText, parseJsonBody } from "@/lib/server/validation";

/**
 * Compiles a blueprint into a resolved ExamData snapshot compatible with the
 * existing Exam Engine. Persists to Neon when `NEON_DATABASE_URL` is configured.
 */
export async function POST(request: Request) {
  const parsed = await parseJsonBody(request);
  const body = asPlainObject(parsed);
  if (!body) {
    return NextResponse.json(
      { ok: false, errors: ["Request body must be a valid JSON object."] },
      { status: 400 },
    );
  }

  const blueprintId = normalizeText(body.blueprintId, 120);
  if (!blueprintId) {
    return NextResponse.json(
      { ok: false, errors: ["blueprintId is required."] },
      { status: 400 },
    );
  }

  const seed = normalizeText(body.seed, 64) || undefined;
  const title = normalizeText(body.title, 200) || undefined;
  const persist = body.persist === false ? false : true;
  const requirePersistence = body.requirePersistence === true;
  const requireVerifiedOnly = body.requireVerifiedOnly === true;

  const result = await compileAndPersistBlueprint(blueprintId, {
    seed,
    title,
    persist,
    requireVerifiedOnly,
  });

  if (!result.ok) {
    return NextResponse.json(
      { ok: false, errors: result.errors },
      { status: 422 },
    );
  }

  if (requirePersistence && result.persistence.status !== "saved") {
    return NextResponse.json(
      {
        ok: false,
        errors: [
          result.persistence.status === "unconfigured"
            ? "Không thể khởi tạo bài kiểm tra: hệ thống lưu trữ đề sinh (Neon) chưa được cấu hình."
            : `Không thể lưu đề kiểm tra vào hệ thống: ${result.persistence.detail ?? "Lỗi lưu trữ."}`,
        ],
        persistence: result.persistence,
      },
      { status: 503 },
    );
  }

  const { instance } = result.outcome;
  return NextResponse.json({
    ok: true,
    generatedId: instance.generatedId,
    examPath: `/exam/${instance.level}/${instance.generatedId}`,
    persistence: result.persistence,
    provenance: instance.provenance,
    resolvedExam: instance.resolvedExam,
  });
}
