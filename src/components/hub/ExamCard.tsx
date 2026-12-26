"use client";

import Link from "next/link";
import { useLocale } from "@/components/shared/LocaleContext";
import {
  isSchoolGrade,
  isSchoolSemester,
  resolveExamCategory,
} from "@/lib/category";
import { examCode } from "@/lib/hubFormat";
import type { LocalBestAttempt } from "@/lib/types/hub";
import type { CatalogItem } from "@/types/exam";
import { hubFocusRing, hubMonoClass, hubPanelClass } from "./hubStyles";

interface ExamCardProps {
  exam: CatalogItem;
  /** Best score this device remembers for the exam, when there is one. */
  best?: LocalBestAttempt | null;
}

/** Crosshair marks pinned to the four corners of a card. */
const CORNER_MARKS = [
  "-top-[6px] -left-[5px]",
  "-top-[6px] -right-[5px]",
  "-bottom-[6px] -left-[5px]",
  "-bottom-[6px] -right-[5px]",
];

function CornerMarks() {
  return (
    <>
      {CORNER_MARKS.map((position) => (
        <span
          key={position}
          aria-hidden="true"
          className={`pointer-events-none absolute ${position} font-mono text-[10px] leading-none text-hub-muted/50 select-none`}
        >
          +
        </span>
      ))}
    </>
  );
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
  const isSchool = resolveExamCategory(exam) === "school";
  const headerCode =
    isSchool && isSchoolGrade(exam.grade) && isSchoolSemester(exam.semester)
      ? t.academic.schoolScope(exam.grade, exam.semester)
      : examCode(exam.id);

  const tags =
    exam.tags && exam.tags.length > 0
      ? exam.tags
      : exam.hasAudio
        ? [t.catalog.cardAudioTag]
        : [];

  return (
    <article
      className={`${hubPanelClass} group relative flex h-full flex-col gap-4 p-4 transition-colors duration-150 hover:bg-hub-surface-hover focus-within:border-hub-accent sm:p-5`}
    >
      <CornerMarks />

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
              <span className="text-hub-accent">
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
          <span aria-hidden="true" className="ml-1.5">
            →
          </span>
        </Link>
      </div>
    </article>
  );
}
