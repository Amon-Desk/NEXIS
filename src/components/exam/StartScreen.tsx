"use client";

import { type FormEvent } from "react";
import { useLocale } from "@/components/shared/LocaleContext";
import SlideButton from "@/components/ui/SlideButton";
import { cardClass, inputClass, labelClass } from "@/components/ui/styles";
import { swissMonoClass } from "@/components/ui/swissStyles";
import { countQuestions } from "@/lib/answers";
import type { ExamCompositionMode } from "@/lib/modular/types";
import type {
  ExamData,
  ExamDraft,
  ExamMode,
  ExamTarget,
  UserAnswersMap,
} from "@/types/exam";
import { useExamLobby } from "./useExamLobby";

export interface StartPayload {
  studentName: string;
  className: string;
  teacherName: string;
  mode: ExamMode;
  target: ExamTarget | null;
  answers: UserAnswersMap;
  remainingSec: number;
  deadlineMs?: number;
  startedAtMs?: number;
  currentPartIndex: number;
  flaggedQuestionIds: string[];
  compositionMode: ExamCompositionMode;
  generatedExam?: ExamData;
}

interface StartScreenProps {
  exam: ExamData;
  savedDraft: ExamDraft | null;
  onStart: (payload: StartPayload) => void;
  onDiscardDraft: () => void;
}

export default function StartScreen({
  exam,
  savedDraft,
  onStart,
  onDiscardDraft,
}: StartScreenProps) {
  const { t } = useLocale();
  const totalQuestions = countQuestions(exam);
  const lobby = useExamLobby();
  const { evaluation } = lobby;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!evaluation.canStart || lobby.starting) return;

    const base = {
      answers: {},
      remainingSec: exam.durationMin * 60,
      currentPartIndex: 0,
      flaggedQuestionIds: [] as string[],
    };

    if (evaluation.mode === "practice") {
      onStart({
        ...base,
        studentName: "",
        className: "",
        teacherName: "",
        mode: "mock",
        target: null,
        compositionMode: "fixed",
      });
      return;
    }

    if (evaluation.mode !== "test") return;

    const teacher = await lobby.confirmTestStart();
    if (!teacher) return;

    onStart({
      ...base,
      studentName: evaluation.trimmedName,
      className: evaluation.trimmedClass,
      teacherName: teacher.name,
      mode: "official",
      target: {
        teacherId: teacher.id,
        teacherName: teacher.name,
        reportCode: teacher.reportCode,
        token: teacher.token,
      },
      compositionMode: "fixed",
    });
  }

  function handleResume() {
    if (!savedDraft) return;

    onStart({
      studentName: savedDraft.studentName,
      className: savedDraft.className,
      teacherName: savedDraft.teacherName,
      mode: savedDraft.mode,
      target: savedDraft.target,
      answers: savedDraft.answers,
      remainingSec: savedDraft.remainingSec,
      deadlineMs: savedDraft.deadlineMs,
      startedAtMs: savedDraft.startedAtMs,
      currentPartIndex: savedDraft.currentPartIndex,
      flaggedQuestionIds: savedDraft.flaggedQuestionIds ?? [],
      compositionMode: savedDraft.compositionMode ?? "fixed",
      generatedExam: savedDraft.generatedExam,
    });
  }

  const buttonLabel = evaluation.isCheckingCode
    ? t.examChrome.startVerifyingButton
    : evaluation.mode === "practice"
      ? t.examChrome.startPracticeButton
      : evaluation.mode === "test"
        ? t.examChrome.startTestButton
        : t.examChrome.startIncompleteButton;

  return (
    <section className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 py-8 sm:px-6 sm:py-12">
      <div className={`${cardClass} space-y-6 p-5 sm:p-7`}>
        <header className="space-y-1.5 text-center">
          <p
            className={`${swissMonoClass} text-[11px] font-semibold tracking-[0.2em] text-hub-accent`}
          >
            {t.examChrome.startRoomBadge}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-hub-text">
            {exam.title}
          </h1>
          <p className="text-sm text-hub-muted">
            {t.examChrome.startDurationMinutes(exam.durationMin)}
            <span aria-hidden="true" className="mx-1.5">
              ·
            </span>
            {t.examChrome.startQuestionsCount(totalQuestions)}
          </p>
        </header>

        {savedDraft && (
          <div className="space-y-3 rounded-none border border-amber-500/40 bg-amber-500/10 p-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-amber-200">
                {t.examChrome.startDraftFound}
              </p>
              <p className="text-xs text-amber-200/80">
                {savedDraft.studentName || t.examChrome.startPracticeLabel}
                {savedDraft.className ? ` · ${savedDraft.className}` : ""}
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
                {t.examChrome.startRestartFresh}
              </SlideButton>
            </div>
          </div>
        )}

        <div className="grid gap-3 border border-hub-border bg-hub-bg p-4 sm:grid-cols-2">
          <div className="space-y-1">
            <p
              className={`${swissMonoClass} text-[10px] font-semibold tracking-[0.14em] text-hub-accent`}
            >
              {t.examChrome.startPracticeTitle}
            </p>
            <p className="text-xs leading-relaxed text-hub-text">
              {t.examChrome.startPracticeBody}
            </p>
          </div>
          <div className="space-y-1 border-t border-hub-border pt-3 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-3">
            <p
              className={`${swissMonoClass} text-[10px] font-semibold tracking-[0.14em] text-hub-accent`}
            >
              {t.examChrome.startTestTitle}
            </p>
            <p className="text-xs leading-relaxed text-hub-text">
              {t.examChrome.startTestBody}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="student-name" className={labelClass}>
              {t.examChrome.fieldFullName}
            </label>
            <input
              id="student-name"
              name="studentName"
              type="text"
              autoComplete="name"
              value={lobby.studentName}
              onChange={(event) => lobby.setStudentName(event.target.value)}
              className={inputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="class-name" className={labelClass}>
              {t.examChrome.fieldClass}
            </label>
            <input
              id="class-name"
              name="className"
              type="text"
              autoComplete="off"
              value={lobby.className}
              onChange={(event) => lobby.setClassName(event.target.value)}
              className={inputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="submission-code" className={labelClass}>
              {t.examChrome.fieldCode}
            </label>
            <input
              id="submission-code"
              name="reportCode"
              type="text"
              inputMode="text"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={16}
              placeholder={t.examChrome.fieldCodePlaceholder}
              value={lobby.submissionCode}
              onChange={(event) => lobby.setSubmissionCode(event.target.value)}
              onBlur={lobby.handleSubmissionCodeBlur}
              className={`${inputClass} tracking-[0.22em] uppercase placeholder:tracking-normal placeholder:normal-case`}
            />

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
            <div
              role="alert"
              className="flex flex-col gap-2 border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-200 sm:flex-row sm:items-center sm:justify-between"
            >
              <p className="font-medium">{t.examChrome.incompleteFields}</p>
              <button
                type="button"
                onClick={lobby.clearAll}
                className="shrink-0 self-start border border-amber-400/50 px-2.5 py-1 font-mono text-[10px] tracking-[0.1em] text-amber-200 uppercase transition-colors hover:border-amber-300 hover:bg-amber-400/15 sm:self-center"
              >
                {t.examChrome.clearAll}
              </button>
            </div>
          )}

          {lobby.serverError && (
            <p role="alert" className="text-xs font-medium text-rose-400">
              {lobby.serverError}
            </p>
          )}

          <SlideButton
            type="submit"
            variant="primary"
            size="md"
            arrow={evaluation.canStart && !lobby.starting ? "right" : "none"}
            className="w-full text-center whitespace-normal"
            disabled={!evaluation.canStart || lobby.starting}
          >
            {buttonLabel}
          </SlideButton>
        </form>
      </div>
    </section>
  );
}
