"use client";

import { useState, type FormEvent } from "react";
import { useLocale } from "@/components/shared/LocaleContext";
import SlideButton from "@/components/ui/SlideButton";
import { cardClass, inputClass, labelClass } from "@/components/ui/styles";
import { swissMonoClass } from "@/components/ui/swissStyles";
import { pad2 } from "@/lib/hubFormat";
import type { GenerationPolicy, SkillScope } from "@/lib/modular/types";
import type { SimulacrumActiveAttempt } from "@/lib/simulacrumAttempt";
import type { RankedAvailabilityResponse } from "@/lib/types/hub";
import type { PublicTeacher } from "@/lib/types/studio";
import type { ExamData, ExamDraft, ExamTarget } from "@/types/exam";
import { useExamLobby } from "./useExamLobby";

export interface RankedStartPayload {
  resumedAttemptId?: string;
  resumedDeadlineMs?: number;
  simulationMode: "anonymous" | "teacher";
  generationPolicy?: GenerationPolicy;
  exam: ExamData;
  rankedSessionToken: string;
  anonymousSimulationToken: string;
  studentName: string;
  className: string;
  teacherName: string;
  target: ExamTarget | null;
  answers: ExamDraft["answers"];
  remainingSec: number;
  currentPartIndex: number;
  flaggedQuestionIds: string[];
}

interface RankedStartScreenProps {
  scope:
    | { category: "certificate"; level: string }
    | { category: "school"; grade: number; semester: number };
  skillScope?: SkillScope;
  availability: RankedAvailabilityResponse;
  unfinishedAttempt: SimulacrumActiveAttempt | null;
  onStart: (payload: RankedStartPayload) => void;
  onDiscardDraft: () => void;
}

export default function RankedStartScreen({
  scope,
  skillScope = "full",
  availability,
  unfinishedAttempt,
  onStart,
  onDiscardDraft,
}: RankedStartScreenProps) {
  const { t } = useLocale();
  const lobby = useExamLobby();
  const { evaluation } = lobby;
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState("");
  const [canRetryDefaultPool, setCanRetryDefaultPool] = useState(false);
  const [applyTeacherBias, setApplyTeacherBias] = useState(false);
  const hasTeacherCode = evaluation.trimmedCode.length > 0;
  const effectiveApplyTeacherBias = hasTeacherCode && applyTeacherBias;

  const blueprint = availability.blueprint;
  const isAnonymousIntent = evaluation.mode === "practice";
  const isTeacherIntent = evaluation.mode === "test";
  const canStartSimulation =
    availability.available &&
    (isAnonymousIntent || isTeacherIntent) &&
    evaluation.canStart &&
    !starting;

  const hasResumableDraft = Boolean(unfinishedAttempt);

  async function startSimulation(useTeacherBias: boolean) {
    if (!canStartSimulation) return;

    setStarting(true);
    setStartError("");
    setCanRetryDefaultPool(false);
    try {
      const response = await fetch("/api/ranked/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(scope.category === "school"
            ? {
                category: "school",
                grade: scope.grade,
                semester: scope.semester,
              }
            : { category: "certificate", level: scope.level, skillScope }),
          studentName: evaluation.trimmedName,
          className: evaluation.trimmedClass,
          reportCode: evaluation.trimmedCode,
          applyTeacherBias: hasTeacherCode && useTeacherBias,
        }),
      });

      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        simulationMode?: "anonymous" | "teacher";
        generationPolicy?: GenerationPolicy;
        canRetryWithDefaultPool?: boolean;
        error?: string;
        details?: string[];
        rankedSessionToken?: string;
        anonymousSimulationToken?: string;
        teacher?: PublicTeacher;
        exam?: ExamData;
      } | null;

      if (!response.ok || !data?.ok || !data.exam) {
        const detailLine =
          Array.isArray(data?.details) && data.details.length > 0
            ? ` (${data.details[0]})`
            : "";
        setCanRetryDefaultPool(Boolean(data?.canRetryWithDefaultPool));
        setStartError(
          (data?.error ?? t.examChrome.rankedResultSubmitFailedFallback) +
            detailLine,
        );
        return;
      }

      if (data.simulationMode === "anonymous" && data.anonymousSimulationToken) {
        onStart({
          simulationMode: "anonymous",
          generationPolicy: "default",
          exam: data.exam,
          rankedSessionToken: "",
          anonymousSimulationToken: data.anonymousSimulationToken,
          studentName: "",
          className: "",
          teacherName: "",
          target: null,
          answers: {},
          remainingSec: data.exam.durationMin * 60,
          currentPartIndex: 0,
          flaggedQuestionIds: [],
        });
        return;
      }

      if (
        data.simulationMode === "teacher" &&
        data.rankedSessionToken &&
        data.teacher
      ) {
        onStart({
          simulationMode: "teacher",
          generationPolicy:
            data.generationPolicy ??
            (useTeacherBias ? "teacher_controlled" : "default"),
          exam: data.exam,
          rankedSessionToken: data.rankedSessionToken,
          anonymousSimulationToken: "",
          studentName: evaluation.trimmedName,
          className: evaluation.trimmedClass,
          teacherName: data.teacher.name,
          target: {
            teacherId: data.teacher.id,
            teacherName: data.teacher.name,
            reportCode: data.teacher.reportCode,
            token: data.teacher.token,
          },
          answers: {},
          remainingSec: data.exam.durationMin * 60,
          currentPartIndex: 0,
          flaggedQuestionIds: [],
        });
        return;
      }

      setStartError(t.examChrome.rankedResultSubmitFailedFallback);
    } catch {
      setStartError(t.examChrome.rankedResultSubmitFailedFallback);
    } finally {
      setStarting(false);
    }
  }

  function handleResume() {
    if (!unfinishedAttempt) return;

    const liveRemaining = Math.max(
      1,
      Math.ceil((unfinishedAttempt.deadlineMs - Date.now()) / 1000),
    );
    onStart({
      resumedAttemptId: unfinishedAttempt.attemptId,
      resumedDeadlineMs: unfinishedAttempt.deadlineMs,
      simulationMode: unfinishedAttempt.simulationMode,
      exam: unfinishedAttempt.exam,
      rankedSessionToken: unfinishedAttempt.rankedSessionToken,
      anonymousSimulationToken: unfinishedAttempt.anonymousSimulationToken,
      studentName: unfinishedAttempt.studentName,
      className: unfinishedAttempt.className,
      teacherName: unfinishedAttempt.teacherName,
      target: unfinishedAttempt.target,
      answers: unfinishedAttempt.answers,
      remainingSec: liveRemaining,
      currentPartIndex: unfinishedAttempt.currentPartIndex,
      flaggedQuestionIds: unfinishedAttempt.flaggedQuestionIds ?? [],
    });
  }

  const displayScope =
    scope.category === "school" && blueprint?.curriculum
      ? `${blueprint.curriculum} · ${t.academic.schoolScope(
          scope.grade as Parameters<typeof t.academic.schoolScope>[0],
          scope.semester as Parameters<typeof t.academic.schoolScope>[1],
        )}`
      : scope.category === "school"
        ? t.academic.schoolScope(
            scope.grade as Parameters<typeof t.academic.schoolScope>[0],
            scope.semester as Parameters<typeof t.academic.schoolScope>[1],
          )
        : skillScope !== "full"
          ? `${availability.scopeLabel} · ${t.simulacrum.scopes[skillScope]}`
          : availability.scopeLabel;

  const submitButtonText = starting
    ? t.examChrome.rankedStartStarting
    : isTeacherIntent
      ? t.examChrome.rankedStartTeacher
      : isAnonymousIntent
        ? t.examChrome.rankedStartAnon
        : t.examChrome.rankedStartDefault;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await startSimulation(effectiveApplyTeacherBias);
  }

  return (
    <section className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 py-8 sm:px-6 sm:py-12">
      <div className={`${cardClass} space-y-6 p-5 sm:p-7`}>
        <header className="space-y-1.5 text-center">
          <p
            className={`${swissMonoClass} text-[11px] font-semibold tracking-[0.2em] text-hub-accent`}
          >
            {t.examChrome.rankedStartBadge}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-hub-text">
            {displayScope}
          </h1>
          {blueprint && (
            <p className="font-mono text-xs text-hub-muted">
              {t.examChrome.startDurationMinutes(blueprint.durationMin)}
              <span aria-hidden="true" className="mx-1.5">
                ·
              </span>
              {t.examChrome.startQuestionsCount(Number(pad2(blueprint.questionCount)))}
            </p>
          )}
        </header>

        {hasResumableDraft && unfinishedAttempt && (
          <div className="space-y-3 rounded-none border border-amber-500/40 bg-amber-500/10 p-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-amber-200">
                {t.examChrome.rankedDraftFound}
              </p>
              <p className="text-xs text-amber-200/80">
                {unfinishedAttempt.simulationMode === "teacher"
                  ? `${unfinishedAttempt.studentName}${unfinishedAttempt.className ? ` · ${unfinishedAttempt.className}` : ""}`
                  : t.examChrome.rankedAnonDraft}
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <SlideButton
                type="button"
                variant="primary"
                size="md"
                arrow="right"
                onClick={handleResume}
                className="flex-1"
              >
                {t.examChrome.startResume}
              </SlideButton>
              <SlideButton
                type="button"
                variant="secondary"
                size="md"
                arrow="none"
                onClick={onDiscardDraft}
                className="flex-1"
              >
                {t.examChrome.rankedDiscardDraft}
              </SlideButton>
            </div>
          </div>
        )}

        <div className="space-y-1.5 border border-hub-accent/35 bg-hub-bg p-4">
          <p
            className={`${swissMonoClass} text-[10px] font-semibold tracking-[0.14em] text-hub-accent`}
          >
            {t.examChrome.rankedModeBoxTitle}
          </p>
          <p className="text-xs leading-relaxed text-hub-text">
            {t.examChrome.rankedModeBoxBody}
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="ranked-student-name" className={labelClass}>
              {t.examChrome.fieldFullName}
            </label>
            <input
              id="ranked-student-name"
              name="studentName"
              type="text"
              autoComplete="name"
              value={lobby.studentName}
              onChange={(event) => {
                lobby.setStudentName(event.target.value);
                setStartError("");
              }}
              className={inputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ranked-class-name" className={labelClass}>
              {t.examChrome.fieldClass}
            </label>
            <input
              id="ranked-class-name"
              name="className"
              type="text"
              autoComplete="off"
              value={lobby.className}
              onChange={(event) => {
                lobby.setClassName(event.target.value);
                setStartError("");
              }}
              className={inputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ranked-submission-code" className={labelClass}>
              {t.examChrome.fieldCode}
            </label>
            <input
              id="ranked-submission-code"
              name="reportCode"
              type="text"
              inputMode="text"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={16}
              placeholder={t.examChrome.fieldCodePlaceholder}
              value={lobby.submissionCode}
              onChange={(event) => {
                lobby.setSubmissionCode(event.target.value);
                if (!event.target.value.trim()) {
                  setApplyTeacherBias(false);
                }
                setCanRetryDefaultPool(false);
                setStartError("");
              }}
              onBlur={lobby.handleSubmissionCodeBlur}
              className={`${inputClass} tracking-[0.22em] uppercase placeholder:tracking-normal placeholder:normal-case`}
            />

            {hasTeacherCode && (
              <label
                htmlFor="ranked-apply-teacher-bias"
                className="flex cursor-pointer items-center gap-2 pt-1 text-xs text-hub-text select-none"
              >
                <input
                  id="ranked-apply-teacher-bias"
                  type="checkbox"
                  checked={effectiveApplyTeacherBias}
                  onChange={(event) => {
                    setApplyTeacherBias(event.target.checked);
                    setCanRetryDefaultPool(false);
                    setStartError("");
                  }}
                  className="h-3.5 w-3.5 accent-hub-accent"
                />
                <span>Áp dụng cấu hình đề của giáo viên</span>
              </label>
            )}

            {evaluation.isCheckingCode && (
              <p role="status" className="text-xs text-hub-muted">
                {t.examChrome.checkingCode}
              </p>
            )}

            {evaluation.isCodeValid && evaluation.resolvedTeacherName && (
              <p
                role="status"
                className="border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-300"
              >
                {t.examChrome.teacherPrefix}{" "}
                <span className="font-semibold text-emerald-200">
                  {evaluation.resolvedTeacherName}
                </span>
              </p>
            )}

            {evaluation.isCodeInvalid && !lobby.serverError && (
              <p
                role="alert"
                className="border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300"
              >
                {t.examChrome.invalidCode}
              </p>
            )}
          </div>

          {evaluation.isFormIncomplete && (
            <p
              role="status"
              className="border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-xs font-medium text-amber-200"
            >
              {t.examChrome.incompleteFields}
            </p>
          )}

          {lobby.serverError && (
            <p role="alert" className="text-xs font-medium text-rose-400">
              {lobby.serverError}
            </p>
          )}

          {startError && (
            <div
              role="alert"
              className="space-y-2 border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
            >
              <p>{startError}</p>
              {canRetryDefaultPool && effectiveApplyTeacherBias && (
                <button
                  type="button"
                  onClick={() => {
                    setApplyTeacherBias(false);
                    setCanRetryDefaultPool(false);
                    void startSimulation(false);
                  }}
                  className="border border-hub-border bg-hub-bg px-2.5 py-1 font-mono text-[10px] tracking-[0.08em] text-hub-accent uppercase hover:border-hub-accent"
                >
                  Bỏ chọn &amp; thử lại với nguồn mặc định
                </button>
              )}
            </div>
          )}

          <div className="space-y-2.5 pt-1">
            <SlideButton
              type="submit"
              variant="primary"
              size="md"
              arrow={canStartSimulation ? "right" : "none"}
              className="w-full"
              disabled={!canStartSimulation}
            >
              {submitButtonText}
            </SlideButton>

            <SlideButton
              href="/"
              variant="secondary"
              size="md"
              arrow="left"
              className="w-full"
            >
              {t.header.backToHub}
            </SlideButton>
          </div>
        </form>
      </div>
    </section>
  );
}
