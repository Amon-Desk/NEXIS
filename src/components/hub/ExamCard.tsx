import Link from "next/link";
import { cardClass, primaryButtonClass } from "@/components/ui/styles";
import type { CatalogItem } from "@/types/exam";

interface ExamCardProps {
  exam: CatalogItem;
}

/** Single exam entry in the hub list. */
export default function ExamCard({ exam }: ExamCardProps) {
  return (
    <article
      className={`${cardClass} flex h-full flex-col justify-between gap-4 p-4 transition hover:border-emerald-500/40 sm:p-5`}
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-base font-semibold text-zinc-100">
            {exam.title}
          </h3>
          {exam.hasAudio && (
            <span className="shrink-0 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-300">
              Có nghe
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-2 text-xs text-zinc-400">
          <span className="rounded-md border border-zinc-800 bg-zinc-950/60 px-2 py-1">
            {exam.durationMin} phút
          </span>
          <span className="rounded-md border border-zinc-800 bg-zinc-950/60 px-2 py-1">
            {exam.questionCount} câu
          </span>
        </div>

        {exam.tags && exam.tags.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {exam.tags.map((tag) => (
              <li
                key={tag}
                className="rounded bg-zinc-800/80 px-2 py-0.5 text-xs text-zinc-300"
              >
                {tag}
              </li>
            ))}
          </ul>
        )}
      </div>

      <Link
        href={`/exam/${exam.level}/${exam.id}`}
        className={`${primaryButtonClass} w-full`}
      >
        Làm bài
      </Link>
    </article>
  );
}
