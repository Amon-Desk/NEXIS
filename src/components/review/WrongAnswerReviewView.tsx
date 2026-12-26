"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import AudioPlayer from "@/components/exam/AudioPlayer";
import QuestionCard from "@/components/exam/QuestionCard";
import ReferenceSpread, {
  hasStaticTwoPageSpread,
} from "@/components/exam/ReferenceSpread";
import { useWrongAnswers } from "@/components/hub/useWrongAnswers";
import LanguageSwitch from "@/components/hub/LanguageSwitch";
import { useLocale } from "@/components/shared/LocaleContext";
import MediaImage from "@/components/ui/MediaImage";
import SlideButton from "@/components/ui/SlideButton";
import {
  swissActiveControlClass,
  swissFocusRing,
  swissMonoClass,
  swissPanelClass,
  swissSegmentedTrackClass,
  swissTagMutedClass,
  swissTagWarnClass,
} from "@/components/ui/swissStyles";
import { CERTIFICATE_LEVELS } from "@/lib/category";
import { formatLocaleDate } from "@/lib/i18n";
import { isImageQuestion } from "@/lib/imageScoring";
import { studentText } from "@/lib/questionText";
import {
  clearAllWrongAnswers,
  recordWrongQuestion,
  removeWrongAnswer,
  type WrongAnswerRecord,
} from "@/lib/wrongAnswers";
import type {
  CertificateLevelId,
  ExamCategory,
  ExamData,
  ExamPart,
  Question,
  SchoolGrade,
  UserAnswer,
} from "@/types/exam";

type ExamFetchState =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "ready"; exam: ExamData };

function findQuestionContext(
  exam: ExamData,
  questionId: string,
): { part: ExamPart; question: Question; ordinal: number } | null {
  let running = 1;
  for (const part of exam.parts) {
    for (const question of part.questions) {
      if (question.id === questionId) {
        return { part, question, ordinal: running };
      }
      running += 1;
    }
  }
  return null;
}

export default function WrongAnswerReviewView() {
  const { locale, t } = useLocale();
  const records = useWrongAnswers();

  const [categoryFilter, setCategoryFilter] = useState<"all" | ExamCategory>(
    "all",
  );
  const [certFilter, setCertFilter] = useState<"all" | CertificateLevelId>(
    "all",
  );
  const [gradeFilter, setGradeFilter] = useState<"all" | SchoolGrade>("all");
  const [confirmClear, setConfirmClear] = useState(false);

  const [examCache, setExamCache] = useState<Record<string, ExamFetchState>>(
    {},
  );
  const inFlightKeysRef = useRef<Set<string>>(new Set());
  const [reviewAnswers, setReviewAnswers] = useState<
    Record<string, UserAnswer>
  >({});

  const availableGrades = useMemo(() => {
    const grades = new Set<SchoolGrade>();
    for (const rec of records) {
      if (rec.category === "school" && rec.grade) {
        grades.add(rec.grade);
      }
    }
    return [...grades].sort((a, b) => a - b);
  }, [records]);

  const filteredRecords = useMemo(() => {
    return records.filter((rec) => {
      if (categoryFilter !== "all" && rec.category !== categoryFilter) {
        return false;
      }
      if (
        categoryFilter === "certificate" &&
        certFilter !== "all" &&
        rec.level !== certFilter
      ) {
        return false;
      }
      if (
        categoryFilter === "school" &&
        gradeFilter !== "all" &&
        rec.grade !== gradeFilter
      ) {
        return false;
      }
      return true;
    });
  }, [records, categoryFilter, certFilter, gradeFilter]);

  const missingFetchKeys = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ cacheKey: string; level: string; examId: string }> = [];
    for (const rec of filteredRecords) {
      const cacheKey = `${rec.level}:${rec.examId}`;
      if (seen.has(cacheKey) || examCache[cacheKey]) continue;
      seen.add(cacheKey);
      list.push({ cacheKey, level: rec.level, examId: rec.examId });
    }
    return list;
  }, [filteredRecords, examCache]);

  useEffect(() => {
    if (missingFetchKeys.length === 0) return;

    let cancelled = false;
    for (const item of missingFetchKeys) {
      if (inFlightKeysRef.current.has(item.cacheKey)) continue;
      inFlightKeysRef.current.add(item.cacheKey);

      void fetch(
        `/api/exams/${encodeURIComponent(item.level)}/${encodeURIComponent(item.examId)}`,
      )
        .then(async (res) => {
          if (!res.ok) return null;
          return (await res.json()) as ExamData;
        })
        .then((exam) => {
          inFlightKeysRef.current.delete(item.cacheKey);
          if (cancelled) return;
          setExamCache((prev) => ({
            ...prev,
            [item.cacheKey]: exam
              ? { status: "ready", exam }
              : { status: "missing" },
          }));
        })
        .catch(() => {
          inFlightKeysRef.current.delete(item.cacheKey);
          if (cancelled) return;
          setExamCache((prev) => ({
            ...prev,
            [item.cacheKey]: { status: "missing" },
          }));
        });
    }

    return () => {
      cancelled = true;
    };
  }, [missingFetchKeys]);

  const activeThemeCategory =
    categoryFilter === "school" ? "school" : "certificate";

  return (
    <div
      className="hub-shell flex min-h-screen flex-1 flex-col"
      data-category={activeThemeCategory}
    >
      <header className="border-b border-hub-border bg-hub-bg">
        <div className="mx-auto flex min-h-14 w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2 sm:h-14 sm:flex-nowrap sm:gap-3 sm:px-6 sm:py-0">
          <p
            className={`${swissMonoClass} text-[12px] tracking-[0.2em] text-hub-text`}
          >
            NEXIS <span className="text-hub-accent">{"//"}</span>{" "}
            {t.reviewPage.brandSuffix}
          </p>

          <div className="flex items-center gap-2">
            <LanguageSwitch />
            <SlideButton href="/" variant="secondary" size="sm" arrow="left">
              {t.header.backToHub}
            </SlideButton>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hub-border pb-5">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight text-hub-text sm:text-3xl">
              {t.reviewPage.heading}
            </h1>
            <p className="text-sm text-hub-muted">{t.reviewPage.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className={swissTagMutedClass}>
              {t.reviewPage.countRatio(filteredRecords.length, records.length)}
            </span>

            {records.length > 0 && !confirmClear && (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className={`inline-flex h-8 items-center rounded-none border border-rose-500/40 bg-rose-500/10 px-3 font-mono text-[11px] font-medium text-rose-300 transition-colors hover:border-rose-400 hover:bg-rose-500/20 ${swissFocusRing}`}
              >
                {t.reviewPage.clearHistory}
              </button>
            )}
          </div>
        </div>

        {confirmClear && (
          <div
            role="alertdialog"
            aria-label={t.reviewPage.confirmClearTitle}
            className="flex flex-wrap items-center justify-between gap-3 border border-rose-500/50 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
          >
            <p>{t.reviewPage.confirmClearBody(records.length)}</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  clearAllWrongAnswers();
                  setConfirmClear(false);
                }}
                className={`h-8 border border-rose-400 bg-rose-500 px-3 font-mono text-xs font-semibold text-zinc-950 hover:bg-rose-400 ${swissFocusRing}`}
              >
                {t.reviewPage.confirmClearButton}
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className={`h-8 border border-hub-border bg-hub-surface px-3 font-mono text-xs text-hub-text hover:border-hub-muted ${swissFocusRing}`}
              >
                {t.reviewPage.cancel}
              </button>
            </div>
          </div>
        )}

        <section
          aria-label={t.reviewPage.filterAria}
          className={`${swissPanelClass} flex flex-wrap items-center gap-3 p-3`}
        >
          <div
            role="group"
            aria-label={t.reviewPage.filterProgramAria}
            className={swissSegmentedTrackClass}
          >
            {(
              [
                { id: "all", label: t.reviewPage.filterAll },
                { id: "certificate", label: t.reviewPage.filterCertificate },
                { id: "school", label: t.reviewPage.filterSchool },
              ] as const
            ).map((option) => {
              const active = categoryFilter === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setCategoryFilter(option.id);
                    setCertFilter("all");
                    setGradeFilter("all");
                  }}
                  className={`inline-flex h-8 items-center px-3 font-mono text-[11px] transition-colors ${swissFocusRing} ${
                    active
                      ? swissActiveControlClass
                      : "text-hub-muted hover:bg-hub-surface-hover hover:text-hub-text"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          {categoryFilter === "certificate" && (
            <select
              aria-label={t.reviewPage.filterLevelAria}
              value={certFilter}
              onChange={(event) =>
                setCertFilter(event.target.value as "all" | CertificateLevelId)
              }
              className={`h-8 rounded-none border border-hub-border bg-hub-bg px-2.5 font-mono text-xs text-hub-text outline-none focus:border-hub-accent ${swissFocusRing}`}
            >
              <option value="all">{t.reviewPage.filterAllLevels}</option>
              {CERTIFICATE_LEVELS.map((level) => (
                <option key={level.id} value={level.id}>
                  {level.label}
                </option>
              ))}
            </select>
          )}

          {categoryFilter === "school" && (
            <select
              aria-label={t.reviewPage.filterGradeAria}
              value={gradeFilter}
              onChange={(event) => {
                const val = event.target.value;
                setGradeFilter(
                  val === "all" ? "all" : (Number(val) as SchoolGrade),
                );
              }}
              className={`h-8 rounded-none border border-hub-border bg-hub-bg px-2.5 font-mono text-xs text-hub-text outline-none focus:border-hub-accent ${swissFocusRing}`}
            >
              <option value="all">{t.reviewPage.filterAllGrades}</option>
              {availableGrades.map((g) => (
                <option key={g} value={g}>
                  {t.academic.gradeLabel(g)}
                </option>
              ))}
            </select>
          )}
        </section>

        {records.length === 0 ? (
          <div
            className={`${swissPanelClass} flex flex-col items-start gap-3 border-dashed px-5 py-10`}
          >
            <p className="text-sm font-medium text-hub-text">
              {t.reviewPage.emptyTitle}
            </p>
            <p className="text-xs text-hub-muted">{t.reviewPage.emptyBody}</p>
            <SlideButton href="/" variant="secondary" size="sm" arrow="left">
              {t.reviewPage.emptyBack}
            </SlideButton>
          </div>
        ) : filteredRecords.length === 0 ? (
          <div
            className={`${swissPanelClass} flex items-center justify-between gap-3 border-dashed px-5 py-8`}
          >
            <p className="text-sm text-hub-muted">{t.reviewPage.noMatches}</p>
            <button
              type="button"
              onClick={() => {
                setCategoryFilter("all");
                setCertFilter("all");
                setGradeFilter("all");
              }}
              className={`border border-hub-border bg-hub-bg px-3 py-1.5 font-mono text-xs text-hub-accent hover:border-hub-accent ${swissFocusRing}`}
            >
              {t.reviewPage.showAll}
            </button>
          </div>
        ) : (
          <ul className="space-y-6">
            {filteredRecords.map((record) => (
              <WrongAnswerItem
                key={record.key}
                record={record}
                locale={locale}
                fetchState={
                  examCache[`${record.level}:${record.examId}`] ?? {
                    status: "loading",
                  }
                }
                answer={reviewAnswers[record.key]}
                onAnswerChange={(next) =>
                  setReviewAnswers((prev) => ({ ...prev, [record.key]: next }))
                }
              />
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}

interface WrongAnswerItemProps {
  record: WrongAnswerRecord;
  locale: "en" | "vi";
  fetchState: ExamFetchState;
  answer: UserAnswer | undefined;
  onAnswerChange: (next: UserAnswer) => void;
}

function WrongAnswerItem({
  record,
  locale,
  fetchState,
  answer,
  onAnswerChange,
}: WrongAnswerItemProps) {
  const { t } = useLocale();
  const scopeTag =
    record.category === "school" && record.grade
      ? record.semester
        ? t.academic.schoolScope(record.grade, record.semester)
        : t.academic.gradeLabel(record.grade)
      : record.level.toUpperCase();

  const headerMeta = (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hub-border bg-hub-bg/60 px-4 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className={swissTagMutedClass}>{scopeTag}</span>
        <span className="text-sm font-medium text-hub-text">
          {record.examTitle}
        </span>
        <span className={`${swissMonoClass} text-[10px] text-hub-muted`}>
          ({record.examId})
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className={swissTagWarnClass}>
          {t.reviewPage.wrongCount(record.wrongCount)}
        </span>
        <span className={`${swissMonoClass} text-[10px] text-hub-muted`}>
          {formatLocaleDate(record.lastAttemptedAt, locale)}
        </span>
        <button
          type="button"
          onClick={() => removeWrongAnswer(record.key)}
          className={`border border-hub-border bg-hub-surface px-2 py-0.5 font-mono text-[10px] text-hub-muted hover:border-hub-muted hover:text-hub-text ${swissFocusRing}`}
        >
          {t.reviewPage.skip}
        </button>
      </div>
    </div>
  );

  if (fetchState.status === "loading") {
    return (
      <li className={swissPanelClass}>
        {headerMeta}
        <p className="p-4 text-xs text-hub-muted">
          {t.reviewPage.loadingQuestion}
        </p>
      </li>
    );
  }

  if (fetchState.status === "missing") {
    return (
      <li className={swissPanelClass}>
        {headerMeta}
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-xs text-hub-muted">
            {t.reviewPage.missingExam(record.examId)}
          </p>
          <button
            type="button"
            onClick={() => removeWrongAnswer(record.key)}
            className={`border border-hub-border bg-hub-bg px-3 py-1 font-mono text-xs text-hub-accent hover:border-hub-accent ${swissFocusRing}`}
          >
            {t.reviewPage.removeFromList}
          </button>
        </div>
      </li>
    );
  }

  const context = findQuestionContext(fetchState.exam, record.questionId);
  if (!context) {
    return (
      <li className={swissPanelClass}>
        {headerMeta}
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-xs text-hub-muted">
            {t.reviewPage.missingQuestion}
          </p>
          <button
            type="button"
            onClick={() => removeWrongAnswer(record.key)}
            className={`border border-hub-border bg-hub-bg px-3 py-1 font-mono text-xs text-hub-accent hover:border-hub-accent ${swissFocusRing}`}
          >
            {t.reviewPage.removeFromList}
          </button>
        </div>
      </li>
    );
  }

  const { part, question, ordinal } = context;
  const audioSrc = part.audioPath ?? fetchState.exam.audioPath;
  const passage = studentText(part.passage);
  const showPartImage =
    !isImageQuestion(question) &&
    (Boolean(part.imagePath) ||
      Boolean(part.imagePaths && part.imagePaths.length > 0));

  return (
    <li className={swissPanelClass}>
      {headerMeta}

      <div className="space-y-4 p-4">
        <div className="space-y-1">
          <p className={`${swissMonoClass} text-[10px] text-hub-accent`}>
            {part.title}
          </p>
          {studentText(part.instruction) && (
            <p className="text-xs text-hub-muted">
              {studentText(part.instruction)}
            </p>
          )}
        </div>

        {audioSrc && (
          <div className="border border-hub-border bg-hub-bg px-3 py-2">
            <AudioPlayer src={audioSrc} partStartSec={part.audioStartSec} />
          </div>
        )}

        {passage && (
          <div className="max-h-64 overflow-y-auto border border-hub-border bg-hub-bg p-3 text-sm leading-relaxed whitespace-pre-line text-hub-text">
            {passage}
          </div>
        )}

        {showPartImage &&
          (hasStaticTwoPageSpread(part) ? (
            <ReferenceSpread
              imagePath={part.imagePath}
              imagePaths={part.imagePaths}
              imageSize={part.imageSize}
              alt={`${part.title} reference`}
              zoomable={part.zoomable}
            />
          ) : (
            part.imagePath && (
              <MediaImage
                path={part.imagePath}
                alt={`${part.title} reference`}
                className="max-h-80 w-auto border border-hub-border"
              />
            )
          ))}

        <QuestionCard
          question={question}
          ordinal={ordinal}
          value={answer}
          onChange={onAnswerChange}
          fallbackImagePath={part.imagePath}
          allowInstantCheck
          hideFlag
          onInstantResult={(correct) => {
            if (correct) {
              removeWrongAnswer(record.key);
            } else {
              recordWrongQuestion(fetchState.exam, question);
            }
          }}
        />
      </div>
    </li>
  );
}
