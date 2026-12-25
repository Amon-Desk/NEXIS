import { getSession } from "@/lib/server/auth";
import { listExamFiles } from "@/lib/server/exams";

function unauthorized(): Response {
  return Response.json(
    { error: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." },
    { status: 401 },
  );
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