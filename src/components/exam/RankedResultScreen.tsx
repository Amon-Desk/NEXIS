"use client";

import { useLocale } from "@/components/shared/LocaleContext";
import YlengLogo from "@/components/shared/YlengLogo";
import SlideButton from "@/components/ui/SlideButton";
import {
  swissLabelClass,
  swissMonoClass,
  swissPanelClass,
  swissTagAccentClass,
  swissTagDangerClass,
  swissTagMutedClass,
  swissTagSuccessClass,
  swissTagWarnClass,
} from "@/components/ui/swissStyles";
import { formatScore, type QuestionGradingStatus } from "@/lib/grading";
import { examCode } from "@/lib/hubFormat";
import { isSkillScope } from "@/lib/modular/skillScopes";
import type { GenerationPolicy, SkillScope } from "@/lib/modular/types";
import type { QuestionReview } from "@/lib/review";
import type { SubmitStatus } from "@/lib/submit";
import { formatTime } from "@/lib/time";
import type { VerifiedRankedResult } from "@/lib/types/studio";
import type { ExamData } from "@/types/exam";
import ResultReturnSlide from "./ResultReturnSlide";
import ReviewAnswerCard from "./ReviewAnswerCard";

export interface AnonymousSimulationResult {
  generatedId: string;
  blueprintId: string;
  blueprintVersion: number;
  skillScope?: SkillScope;
  score: number;
  total: number;
  percentage: number;
  durationSec: number;
  wrongQuestions: string;
  subjectiveCount: number;
  review: QuestionReview[];
}

interface RankedResultScreenProps {
  simulationMode: "anonymous" | "teacher";
  generationPolicy?: GenerationPolicy;
  skillScope?: SkillScope;
  exam: ExamData;
  studentName: string;
  className: string;
  teacherName: string;
  submitStatus: SubmitStatus;
  submitMessage: string | null;
  verifiedResult: VerifiedRankedResult | null;
  anonymousResult?: AnonymousSimulationResult | null;
  anonymousLoading?: boolean;
  anonymousError?: string | null;
  onRetrySubmit: () => void;
}

const CORNER_MARKS = [
  "-top-[6px] -left-[5px]",
  "-top-[6px] -right-[5px]",
  "-bottom-[6px] -left-[5px]",
  "-bottom-[6px] -right-[5px]",
];

function statusTagClass(status: QuestionGradingStatus): string {
  switch (status) {
    case "correct":
    case "graded":
      return swissTagSuccessClass;
    case "incorrect":
      return swissTagDangerClass;
    case "pending":
      return swissTagWarnClass;
    case "unanswered":
    case "ungraded":
    default:
      return swissTagMutedClass;
  }
}

function statusBorderClass(status: QuestionGradingStatus): string {
  switch (status) {
    case "correct":
    case "graded":
      return "bg-emerald-400";
    case "incorrect":
      return "bg-rose-500";
    case "pending":
      return "bg-amber-400";
    default:
      return "bg-hub-border";
  }
}

export default function RankedResultScreen({
  simulationMode,
  generationPolicy = "default",
  skillScope = "full",
  exam,
  studentName,
  className,
  teacherName,
  submitStatus,
  submitMessage,
  verifiedResult,
  anonymousResult = null,
  anonymousLoading = false,
  anonymousError = null,
  onRetrySubmit,
}: RankedResultScreenProps) {
  const { t } = useLocale();
  const isAnonymous = simulationMode === "anonymous";

  const isConfirmed = isAnonymous
    ? Boolean(anonymousResult) && !anonymousLoading && !anonymousError
    : Boolean(verifiedResult) &&
      (submitStatus === "saved-with-sheets" ||
        submitStatus === "saved-no-sheets" ||
        submitStatus === "sheets-failed");

  const isSending = isAnonymous
    ? anonymousLoading
    : submitStatus === "sending" || submitStatus === "idle";

  const isFailed = isAnonymous
    ? Boolean(anonymousError)
    : submitStatus === "error" || submitStatus === "teacher-mismatch";

  const pendingManualCount = verifiedResult?.pendingManualCount ?? 0;
  const hasPendingManual = !isAnonymous && pendingManualCount > 0;

  // Derive skill scope strictly from the submitted attempt's provenance.
  const attemptSkillScope: SkillScope = isAnonymous
    ? isSkillScope(anonymousResult?.skillScope)
      ? anonymousResult.skillScope
      : isSkillScope(exam.ui?.skillScope)
        ? exam.ui.skillScope
        : skillScope
    : isSkillScope(verifiedResult?.skillScope)
      ? verifiedResult.skillScope
      : isSkillScope(exam.ui?.skillScope)
        ? exam.ui.skillScope
        : skillScope;

  const skillLabel = t.simulacrum.scopes[attemptSkillScope];
  const infoItems = isAnonymous
    ? [
        {
          label: t.examChrome.rankedResultHeader,
          value: t.examChrome.rankedResultModeAnon,
          mono: false,
        },
        ...(attemptSkillScope !== "full"
          ? [
              {
                label: t.examChrome.rankedResultSkillScope,
                value: skillLabel,
                mono: false,
              },
            ]
          : []),
        {
          label: t.examChrome.rankedResultTeacherReport,
          value: t.examChrome.rankedResultNotSent,
          mono: false,
        },
        {
          label: t.examChrome.resultInfoDuration,
          value: anonymousResult
            ? formatTime(anonymousResult.durationSec)
            : "—",
          mono: true,
        },
        {
          label: t.examChrome.rankedResultAttemptCode,
          value: anonymousResult?.generatedId ?? exam.id,
          mono: true,
        },
      ]
    : [
        {
          label: t.examChrome.rankedResultHeader,
          value:
            generationPolicy === "teacher_controlled"
              ? "SIMULACRUM · Giáo viên"
              : "SIMULACRUM · Tiêu chuẩn",
          mono: false,
        },
        ...(attemptSkillScope !== "full"
          ? [
              {
                label: t.examChrome.rankedResultSkillScope,
                value: skillLabel,
                mono: false,
              },
            ]
          : []),
        {
          label: t.examChrome.resultInfoStudent,
          value: studentName,
          mono: false,
        },
        { label: t.examChrome.resultInfoClass, value: className, mono: false },
        {
          label: t.examChrome.resultInfoTeacher,
          value: teacherName,
          mono: false,
        },
        {
          label: t.examChrome.resultInfoDuration,
          value: verifiedResult ? formatTime(verifiedResult.durationSec) : "—",
          mono: true,
        },
      ];

  return (
    <div className="exam-shell flex flex-1 flex-col">
      <header className="sticky top-0 z-20 border-b border-hub-border bg-hub-bg">
        <div className="mx-auto flex h-14 w-full max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <p
            className={`${swissMonoClass} inline-flex items-center gap-2 text-[12px] tracking-[0.2em] text-hub-text`}
          >
            <YlengLogo className="h-5 w-5" />
            <span>
              YLENG <span className="text-hub-accent">{"//"}</span>{" "}
              {t.examChrome.rankedResultHeader}
            </span>
          </p>
          <ResultReturnSlide />
        </div>
      </header>

      <section className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hub-border pb-5">
          <div className="min-w-0 space-y-1.5">
            <p
              className={`${swissMonoClass} text-[11px] tracking-[0.18em] text-hub-accent`}
            >
              {t.simulacrum.badgeTitle} · {examCode(exam.id)}
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-hub-text sm:text-3xl">
              {isConfirmed
                ? t.examChrome.rankedResultTitleConfirmed
                : isFailed
                  ? t.examChrome.rankedResultTitleFailed
                  : t.examChrome.rankedResultTitleGrading}
            </h1>
            <p className="text-sm text-hub-muted">{exam.title}</p>
          </div>
          <span
            className={
              hasPendingManual
                ? swissTagWarnClass
                : isConfirmed
                  ? swissTagAccentClass
                  : swissTagMutedClass
            }
          >
            {isAnonymous
              ? t.examChrome.rankedResultBadgeAnon
              : hasPendingManual
                ? t.examChrome.rankedResultBadgePending(pendingManualCount)
                : isConfirmed
                  ? t.examChrome.rankedResultBadgeDone
                  : t.examChrome.rankedResultBadgeDefault}
          </span>
        </div>

        {isSending && (
          <div
            role="status"
            className={`${swissPanelClass} flex flex-col items-center justify-center gap-3 p-8 text-center`}
          >
            <p
              className={`${swissMonoClass} text-xs tracking-[0.16em] text-hub-accent`}
            >
              {t.examChrome.rankedResultGradingTitle}
            </p>
            <p className="text-sm text-hub-muted">
              {t.examChrome.rankedResultGradingBody}
            </p>
          </div>
        )}

        {isFailed && (
          <div
            role="alert"
            className="flex flex-col gap-4 border border-rose-500/50 bg-rose-500/10 p-5 text-sm text-rose-200"
          >
            <div className="space-y-1">
              <p className="font-semibold text-rose-100">
                {t.examChrome.rankedResultSubmitFailedTitle}
              </p>
              <p className="text-xs leading-relaxed text-rose-200/90">
                {(isAnonymous ? anonymousError : submitMessage) ||
                  t.examChrome.rankedResultSubmitFailedFallback}
              </p>
            </div>
            {(isAnonymous || submitStatus === "error") && (
              <div>
                <SlideButton
                  variant="primary"
                  size="md"
                  arrow="none"
                  onClick={onRetrySubmit}
                >
                  {t.examChrome.resultRetrySubmit}
                </SlideButton>
              </div>
            )}
          </div>
        )}

        {isConfirmed && isAnonymous && anonymousResult && (
          <div className="grid gap-4 lg:grid-cols-2">
            <div
              className={`${swissPanelClass} relative flex flex-col items-center justify-center p-6 text-center`}
            >
              {CORNER_MARKS.map((position) => (
                <span
                  key={position}
                  aria-hidden="true"
                  className={`pointer-events-none absolute ${position} font-mono text-[10px] leading-none text-hub-muted/50 select-none`}
                >
                  +
                </span>
              ))}
              <p
                className={`${swissMonoClass} text-[10px] tracking-[0.18em] text-hub-muted`}
              >
                {t.examChrome.rankedResultObjectiveScore}
              </p>
              <p className="mt-2.5 font-mono text-5xl font-bold tracking-tight text-hub-accent tabular-nums">
                {Math.round(anonymousResult.percentage * 10) / 10}%
              </p>
              <p className="mt-2 font-mono text-base text-hub-text tabular-nums">
                {formatScore(anonymousResult.score)} /{" "}
                {formatScore(anonymousResult.total)}{" "}
                {t.examChrome.rankedResultPointsUnit}
              </p>
              {anonymousResult.subjectiveCount > 0 && (
                <p className="mt-3 border border-hub-border bg-hub-bg px-3 py-1 font-mono text-[11px] text-hub-muted">
                  {t.examChrome.rankedResultSubjectiveUngraded(
                    anonymousResult.subjectiveCount,
                  )}
                </p>
              )}
            </div>

            <div className="flex min-w-0 flex-col gap-4">
              <dl
                className={`${swissPanelClass} grid flex-1 grid-cols-2 gap-x-4 gap-y-4 p-5`}
              >
                {infoItems.map((item) => (
                  <div key={item.label} className="min-w-0 space-y-1">
                    <dt className={swissLabelClass}>{item.label}</dt>
                    <dd
                      title={item.value}
                      className={`truncate text-sm font-medium text-hub-text ${
                        item.mono ? "font-mono tabular-nums" : ""
                      }`}
                    >
                      {item.value}
                    </dd>
                  </div>
                ))}
              </dl>

              <div
                role="status"
                className="border border-hub-border bg-hub-surface px-4 py-3 text-xs leading-relaxed text-hub-muted"
              >
                {t.examChrome.rankedResultAnonNotice}
              </div>
            </div>
          </div>
        )}

        {isConfirmed && !isAnonymous && verifiedResult && (
          <div className="grid gap-4 lg:grid-cols-2">
            <div
              className={`${swissPanelClass} relative flex flex-col items-center justify-center p-6 text-center`}
            >
              {CORNER_MARKS.map((position) => (
                <span
                  key={position}
                  aria-hidden="true"
                  className={`pointer-events-none absolute ${position} font-mono text-[10px] leading-none text-hub-muted/50 select-none`}
                >
                  +
                </span>
              ))}
              <p
                className={`${swissMonoClass} text-[10px] tracking-[0.18em] text-hub-muted`}
              >
                {hasPendingManual
                  ? t.examChrome.rankedResultAutoScore
                  : t.examChrome.rankedResultVerifiedScore}
              </p>
              <p className="mt-2.5 font-mono text-5xl font-bold tracking-tight text-hub-accent tabular-nums">
                {Math.round(verifiedResult.percentage * 10) / 10}%
              </p>
              <p className="mt-2 font-mono text-base text-hub-text tabular-nums">
                {formatScore(verifiedResult.score)} /{" "}
                {formatScore(verifiedResult.total)}{" "}
                {t.examChrome.rankedResultPointsUnit}
              </p>
              {hasPendingManual ? (
                <p className="mt-3 border border-amber-400/50 bg-amber-400/10 px-3 py-1 font-mono text-[11px] text-amber-300">
                  {t.examChrome.rankedResultPendingManualBanner(
                    pendingManualCount,
                  )}
                </p>
              ) : (
                <p className="mt-3 border border-hub-accent/40 bg-hub-accent/10 px-3 py-1 font-mono text-[11px] text-hub-accent">
                  {t.examChrome.rankedResultConfirmedBanner}
                </p>
              )}
            </div>

            <div className="flex min-w-0 flex-col gap-4">
              <dl
                className={`${swissPanelClass} grid flex-1 grid-cols-2 gap-x-4 gap-y-4 p-5`}
              >
                {infoItems.map((item) => (
                  <div key={item.label} className="min-w-0 space-y-1">
                    <dt className={swissLabelClass}>{item.label}</dt>
                    <dd
                      title={item.value}
                      className={`truncate text-sm font-medium text-hub-text ${
                        item.mono ? "font-mono tabular-nums" : ""
                      }`}
                    >
                      {item.value}
                    </dd>
                  </div>
                ))}
              </dl>

              <div
                role="status"
                className={`space-y-1 border px-4 py-3 text-xs leading-relaxed ${
                  hasPendingManual
                    ? "border-amber-400/50 bg-amber-400/10 text-amber-200"
                    : "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                }`}
              >
                <p>
                  {hasPendingManual
                    ? t.examChrome.rankedResultSavedPending
                    : submitStatus === "saved-with-sheets"
                      ? t.examChrome.rankedResultSavedSheets
                      : submitStatus === "sheets-failed"
                        ? t.examChrome.rankedResultSavedSheetsFailed
                        : t.examChrome.rankedResultSavedStudio}
                </p>
                <p className="opacity-90">
                  {hasPendingManual
                    ? t.examChrome.rankedResultLeaderboardPending
                    : t.examChrome.rankedResultLeaderboardImmediate}
                </p>
              </div>

              <p className="font-mono text-[11px] text-hub-muted">
                {t.examChrome.rankedResultBlueprintMeta(
                  verifiedResult.generatedId,
                  verifiedResult.blueprintId,
                  verifiedResult.blueprintVersion,
                )}
              </p>
            </div>
          </div>
        )}

        {isConfirmed &&
          isAnonymous &&
          anonymousResult &&
          anonymousResult.review.length > 0 && (
            <section className="space-y-6 pt-2">
              <div className="flex items-center justify-between gap-3 border-b border-hub-border pb-3">
                <h2 className="text-lg font-semibold tracking-tight text-hub-text">
                  {t.examChrome.rankedResultReviewAnswers}
                </h2>
                <span className={swissTagMutedClass}>
                  {t.examChrome.resultCorrectCount(
                    anonymousResult.review.filter((i) => i.status === "correct")
                      .length,
                    anonymousResult.review.filter((i) => !i.isSubjective)
                      .length,
                  )}
                </span>
              </div>

              {exam.parts.map((part) => {
                const partItems = anonymousResult.review.filter(
                  (item) => item.partId === part.id,
                );
                if (partItems.length === 0) return null;
                return (
                  <div key={part.id} className="space-y-3">
                    <div className="flex items-center justify-between gap-3 border-b border-hub-border pb-2">
                      <h3
                        className={`${swissMonoClass} text-xs font-semibold tracking-[0.14em] text-hub-accent`}
                      >
                        {part.title}
                      </h3>
                    </div>
                    <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                      {partItems.map((item) => (
                        <ReviewAnswerCard
                          key={item.id}
                          item={item}
                          revealImmediately
                          showExplanation
                          showImage={Boolean(item.imagePath)}
                        />
                      ))}
                    </ul>
                  </div>
                );
              })}
            </section>
          )}

        {isConfirmed &&
          !isAnonymous &&
          verifiedResult?.review &&
          verifiedResult.review.length > 0 && (
            <section className="space-y-6 pt-2">
              <div className="flex items-center justify-between gap-3 border-b border-hub-border pb-3">
                <h2 className="text-lg font-semibold tracking-tight text-hub-text">
                  {t.examChrome.rankedResultReviewWork}
                </h2>
                <span className={swissTagMutedClass}>
                  {t.examChrome.resultCorrectCount(
                    verifiedResult.review.filter(
                      (item) => item.status === "correct",
                    ).length,
                    verifiedResult.review.filter((item) => !item.isSubjective)
                      .length,
                  )}
                </span>
              </div>

              {exam.parts.map((part) => {
                const partItems = verifiedResult.review!.filter(
                  (item) => item.partId === part.id,
                );
                if (partItems.length === 0) return null;

                return (
                  <div key={part.id} className="space-y-3">
                    <div className="flex items-center justify-between gap-3 border-b border-hub-border pb-2">
                      <h3
                        className={`${swissMonoClass} text-xs font-semibold tracking-[0.14em] text-hub-accent`}
                      >
                        {part.title}
                      </h3>
                    </div>

                    <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                      {partItems.map((item) => {
                        const status: QuestionGradingStatus =
                          item.status ??
                          (item.isCorrect ? "correct" : "incorrect");
                        return (
                          <li
                            key={item.id}
                            className={`${swissPanelClass} relative overflow-hidden p-4 pl-5 text-sm`}
                          >
                            <span
                              aria-hidden="true"
                              className={`absolute inset-y-0 left-0 w-[2px] ${statusBorderClass(status)}`}
                            />
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 space-y-1">
                                {item.partTitle && (
                                  <p
                                    className={`${swissMonoClass} truncate text-[10px] tracking-[0.12em] text-hub-muted`}
                                  >
                                    {item.partTitle}
                                  </p>
                                )}
                                <span className="block font-mono text-sm font-semibold text-hub-text">
                                  {t.examChrome.reviewQuestionPrefix(
                                    item.number,
                                  )}
                                </span>
                              </div>
                              <span className={statusTagClass(status)}>
                                {t.examChrome.reviewStatusLabels[status]}
                              </span>
                            </div>

                            <div className="mt-3 text-xs text-hub-muted">
                              <span>{t.examChrome.reviewYourAnswer}</span>
                              {item.userAnswer.includes("\n") ? (
                                <div className="mt-1.5 border border-hub-border bg-hub-bg p-2.5 text-sm leading-6 font-normal whitespace-pre-wrap break-words text-hub-text">
                                  {item.userAnswer}
                                </div>
                              ) : (
                                <span className="text-sm font-medium whitespace-pre-wrap break-words text-hub-text">
                                  {item.userAnswer}
                                </span>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </section>
          )}

        <div className="flex flex-col gap-3 border-t border-hub-border pt-6 sm:flex-row">
          <SlideButton
            variant="primary"
            arrow="left"
            onClick={() => window.location.assign("/")}
            className="w-full sm:w-auto"
          >
            {t.header.backToHub}
          </SlideButton>
        </div>
      </section>
    </div>
  );
}
