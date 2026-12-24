import { getSession } from "@/lib/server/auth";
import { listExamFiles } from "@/lib/server/exams";

function unauthorized(): Response {
  return Response.json(
    { error: "Your session has expired. Please sign in again." },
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
      { error: "Something went wrong on the server. Please try again." },
      { status: 500 },
    );
  }
}