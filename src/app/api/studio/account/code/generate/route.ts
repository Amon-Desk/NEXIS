import {
  requireAuthenticatedTeacher,
  studioUnauthorizedResponse,
} from "@/lib/server/studioAuth";
import { generateUniqueReportCode } from "@/lib/server/teachers";

export async function POST() {
  try {
    const teacher = await requireAuthenticatedTeacher();
    if (!teacher) return studioUnauthorizedResponse();

    const code = await generateUniqueReportCode();
    if (!code) {
      return Response.json(
        { error: "Không thể tạo mã nộp bài ngẫu nhiên lúc này. Vui lòng thử lại." },
        { status: 500 },
      );
    }

    return Response.json({ code });
  } catch (error) {
    console.error("[studio/account/code/generate] POST failed:", error);
    return Response.json(
      { error: "Không thể tạo mã nộp bài. Vui lòng thử lại." },
      { status: 500 },
    );
  }
}
