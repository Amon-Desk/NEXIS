import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import ExamShell from "@/components/exam/ExamShell";
import { secondaryButtonClass } from "@/components/ui/styles";
import { LEVELS } from "@/lib/catalog";
import { getExamById } from "@/lib/exams";
import type { LevelId } from "@/types/exam";

export const metadata: Metadata = {
  title: "Phòng thi",
};

function isLevelId(value: string): value is LevelId {
  return LEVELS.some((level) => level.id === value);
}

/** Awaits `params` inside <Suspense> so the static shell can still prerender. */
async function ExamRoom({
  params,
}: Pick<PageProps<"/exam/[level]/[id]">, "params">) {
  const { level, id } = await params;

  if (!isLevelId(level)) {
    return <ExamNotFound />;
  }

  const exam = await getExamById(level, id);
  if (!exam) {
    return <ExamNotFound />;
  }

  return <ExamShell exam={exam} />;
}

function ExamNotFound() {
  return (
    <section className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-start gap-4 px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
        Không tìm thấy đề thi này.
      </h1>
      <p className="text-sm text-zinc-400">
        Đề thi có thể đã bị xoá hoặc đường dẫn không đúng.
      </p>
      <Link href="/" className={secondaryButtonClass}>
        ← Quay lại trang chủ
      </Link>
    </section>
  );
}

function ExamLoading() {
  return (
    <p className="mx-auto w-full max-w-2xl px-4 py-10 text-sm text-zinc-400 sm:px-6">
      Đang tải đề thi...
    </p>
  );
}

export default function ExamPage({
  params,
}: PageProps<"/exam/[level]/[id]">) {
  return (
    <main className="flex w-full flex-1 flex-col">
      <Suspense fallback={<ExamLoading />}>
        <ExamRoom params={params} />
      </Suspense>
    </main>
  );
}
