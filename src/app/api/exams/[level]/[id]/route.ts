import { NextResponse } from "next/server";
import { isLevelId } from "@/lib/category";
import { getExamById } from "@/lib/exams";

/** Returns the published exam JSON for local Wrong Answer Review. */
export async function GET(
  _request: Request,
  context: { params: Promise<{ level: string; id: string }> },
) {
  const { level, id } = await context.params;

  if (!isLevelId(level) || !id) {
    return NextResponse.json({ error: "Invalid exam reference" }, { status: 400 });
  }

  // Never expose generated SIMULACRUM snapshots (which contain answer keys)
  // through the public exam JSON endpoint.
  if (id.startsWith("gen-")) {
    return NextResponse.json({ error: "Exam not found" }, { status: 404 });
  }

  const exam = await getExamById(level, id);
  if (!exam) {
    return NextResponse.json({ error: "Exam not found" }, { status: 404 });
  }

  return NextResponse.json(exam);
}
