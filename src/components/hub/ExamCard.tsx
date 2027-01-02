"use client";

import Link from "next/link";
import { useLocale } from "@/components/shared/LocaleContext";
import { examCode } from "@/lib/hubFormat";
import type { LocalBestAttempt } from "@/lib/types/hub";
import type { CatalogItem } from "@/types/exam";
import { hubFocusRing, hubMonoClass, hubPanelClass } from "./hubStyles";

interface ExamCardProps {
  exam: CatalogItem;
  /** Best score this device remembers for the exam, when there is one. */
  best?: LocalBestAttempt | null;
}

/** Skill tags of the bottom row: real catalog tags, or the audio flag. */
function SkillTags({ tags }: { tags: string[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-hub-muted">
      {tags.map((tag, index) => (
        <li key={tag} className="flex items-center gap-2">
          {index > 0 && (
            <span
              aria-hidden="true"
              className="h-1 w-1 rounded-full bg-hub-muted/60"
            />
          )}
          <span>{tag}</span>
        </li>
      ))}
    </ul>
  );
}

/** Single exam entry in the hub grid. Official exam title and tags remain untranslated. */
export default function ExamCard({ exam, best }: ExamCardProps) {
  const { t } = useLocale();
  const headerCode = examCode(exam.id);

  const tags =
    exam.tags && exam.tags.length > 0
      ? exam.tags
      : exam.hasAudio
        ? [t.catalog.cardAudioTag]
        : [];

  return (
    <article
      className={`${hubPanelClass} group relative flex h-full flex-col gap-4 p-4 transition-[color,background-color,border-color,box-shadow,transform] duration-200 ease-out hover:-translate-y-1 hover:border-hub-accent/65 hover:bg-hub-surface-hover hover:shadow-[var(--accent-glow)] focus-within:border-hub-accent sm:p-5 motion-reduce:hover:translate-y-0`}
    >

      <div
        className={`${hubMonoClass} flex items-baseline justify-between gap-3 text-[11px] tracking-[0.12em] text-hub-muted`}
      >
        <span className="text-hub-text">{headerCode}</span>
        <span className="shrink-0">
          {t.catalog.cardDurationQuestions(exam.durationMin, exam.questionCount)}
        </span>
      </div>

      <h3 className="text-base leading-snug font-medium text-hub-text">
        {exam.title}
      </h3>

      <div className="mt-auto flex items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-2">
          {tags.length > 0 && <SkillTags tags={tags} />}
          {best && (
            <p
              className={`${hubMonoClass} text-[11px] tracking-[0.12em] text-hub-muted`}
            >
              {t.catalog.cardBest}{" "}
              <span className="text-hub-accent-tertiary">
                {best.score}/{best.total}
              </span>
            </p>
          )}
        </div>

        <Link
          href={`/exam/${exam.level}/${exam.id}`}
          aria-label={t.catalog.cardActionAria(exam.title)}
          className={`${hubFocusRing} inline-flex items-center text-[13px] font-medium whitespace-nowrap text-hub-muted transition-colors duration-150 after:absolute after:inset-0 after:content-[''] group-hover:text-hub-accent`}
        >
          {t.catalog.cardAction}
          <span
            aria-hidden="true"
            className="ml-1.5 inline-block transition-transform duration-150 ease-out group-hover:translate-x-1 motion-reduce:transform-none"
          >
            →
          </span>
        </Link>
      </div>
    </article>
  );
}
