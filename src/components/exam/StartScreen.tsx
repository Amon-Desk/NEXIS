"use client";

import { useState, type FormEvent } from "react";
import SlideButton from "@/components/ui/SlideButton";
import {
  cardClass,
  inputClass,
  labelClass,
} from "@/components/ui/styles";
import { swissMonoClass } from "@/components/ui/swissStyles";
import { countQuestions } from "@/lib/answers";
import { resolveExamCategory } from "@/lib/category";
import { LOBBY_FEEDBACK } from "@/lib/examLobby";
import { findEnabledBlueprintForScope } from "@/lib/modular/blueprints";
import type { ExamCompositionMode } from "@/lib/modular/types";
import type {
  ExamData,
  ExamDraft,
  ExamMode,
  ExamTarget,
  UserAnswersMap,
} from "@/types/exam";
import { useExamLobby } from "./useExamLobby";

/** Everything the shell needs to enter the `'active'` phase. */
export interface StartPayload {
  studentName: string;
  className: string;
  teacherName: string;
  mode: ExamMode;
  /** Verified teacher target; `null` for a Practice Mode session. */
  target: ExamTarget | null;
  answers: UserAnswersMap;
  remainingSec: number;
  currentPartIndex: number;
  flaggedQuestionIds: string[];
  /** Independent exam composition mode (`fixed` or `generated`). */
  compositionMode: ExamCompositionMode;
  /** Present when starting or resuming a generated exam instance. */
  generatedExam?: ExamData;
}

interface StartScreenProps {
  exam: ExamData;
  savedDraft: ExamDraft | null;
  onStart: (payload: StartPayload) => void;
  onDiscardDraft: () => void;
}

/**
 * Exam Lobby: bilingual Practice/Test guidance, 3-field all-or-nothing form,
 * live submission-code teacher resolution, and draft resume.
 */
export default function StartScreen({
  exam,
  savedDraft,
  onStart,
  onDiscardDraft,
}: StartScreenProps) {
  const totalQuestions = countQuestions(exam);
  const lobby = useExamLobby();
  const { evaluation } = lobby;
  const [generating, setGenerating] = useState(false);
  const [generationError, setGenerationError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!evaluation.canStart || lobby.starting || generating) return;
    setGenerationError("");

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

    // Server-side validation and locked session token confirmation.
    const teacher = await lobby.confirmTestStart();
    if (!teacher) return;

    const category = resolveExamCategory(exam);
    const compatibleBlueprint = !exam.id.startsWith("gen-")
      ? findEnabledBlueprintForScope({
          category,
          level: exam.level,
          grade: exam.grade,
          semester: exam.semester,
        })
      : null;

    if (compatibleBlueprint) {
      setGenerating(true);
      try {
        const res = await fetch("/api/modular/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            blueprintId: compatibleBlueprint.blueprintId,
            persist: true,
            requirePersistence: true,
            requireVerifiedOnly: true,
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          errors?: string[];
          resolvedExam?: ExamData;
        };
        if (!res.ok || !data.ok || !data.resolvedExam) {
          setGenerationError(
            data.errors?.[0] ??
              "Không thể khởi tạo bài kiểm tra lúc này. Vui lòng báo cho giáo viên.",
          );
          return;
        }

        onStart({
          ...base,
          remainingSec: data.resolvedExam.durationMin * 60,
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
          compositionMode: "generated",
          generatedExam: data.resolvedExam,
        });
        return;
      } catch {
        setGenerationError(
          "Mất kết nối khi khởi tạo bài kiểm tra. Vui lòng thử lại.",
        );
        return;
      } finally {
        setGenerating(false);
      }
    }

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
      currentPartIndex: savedDraft.currentPartIndex,
      flaggedQuestionIds: savedDraft.flaggedQuestionIds ?? [],
      compositionMode: savedDraft.compositionMode ?? "fixed",
      generatedExam: savedDraft.generatedExam,
    });
  }

  return (
    <section className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 py-8 sm:px-6 sm:py-12">
      <div className={`${cardClass} space-y-6 p-5 sm:p-7`}>
        <header className="space-y-1.5 text-center">
          <p
            className={`${swissMonoClass} text-[11px] font-semibold tracking-[0.2em] text-hub-accent`}
          >
            Phòng thi
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-hub-text">
            {exam.title}
          </h1>
          <p className="text-sm text-hub-muted">
            {exam.durationMin} phút
            <span aria-hidden="true" className="mx-1.5">
              ·
            </span>
            {totalQuestions} câu hỏi
          </p>
        </header>

        {savedDraft && (
          <div className="space-y-3 rounded-none border border-amber-500/40 bg-amber-500/10 p-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-amber-200">
                Đã tìm thấy bài làm dở
              </p>
              <p className="text-xs text-amber-200/80">
                {savedDraft.studentName || "Luyện tập / Practice"}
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
                Tiếp tục làm
              </SlideButton>
              <SlideButton
                type="button"
                variant="secondary"
                size="md"
                arrow="none"
                onClick={onDiscardDraft}
                className="flex-1"
              >
                Làm lại từ đầu
              </SlideButton>
            </div>
          </div>
        )}

        <div className="grid gap-3 border border-hub-border bg-hub-bg p-4 sm:grid-cols-2">
          <div className="space-y-1">
            <p
              className={`${swissMonoClass} text-[10px] font-semibold tracking-[0.14em] text-hub-accent`}
            >
              Luyện tập / Practice
            </p>
            <p className="text-xs leading-relaxed text-hub-text">
              Bỏ trống tất cả các ô để luyện tập.
            </p>
            <p className="text-xs leading-relaxed text-hub-muted">
              Leave all fields blank to practise.
            </p>
          </div>
          <div className="space-y-1 border-t border-hub-border pt-3 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-3">
            <p
              className={`${swissMonoClass} text-[10px] font-semibold tracking-[0.14em] text-hub-accent`}
            >
              Làm bài thi / Test
            </p>
            <p className="text-xs leading-relaxed text-hub-text">
              Điền đầy đủ thông tin để gửi kết quả cho giáo viên.
            </p>
            <p className="text-xs leading-relaxed text-hub-muted">
              Fill in all fields to send your results to your teacher.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="student-name" className={labelClass}>
              Họ và tên / Full name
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
              Lớp / Class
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
              Mã nộp bài / Submission code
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
              placeholder="VD: AB12C"
              value={lobby.submissionCode}
              onChange={(event) => lobby.setSubmissionCode(event.target.value)}
              onBlur={lobby.handleSubmissionCodeBlur}
              className={`${inputClass} tracking-[0.22em] uppercase placeholder:tracking-normal placeholder:normal-case`}
            />

            {evaluation.isCheckingCode && (
              <p role="status" className="text-xs text-hub-muted">
                Đang kiểm tra mã... / Checking code...
              </p>
            )}

            {evaluation.isCodeValid && evaluation.resolvedTeacherName && (
              <p
                role="status"
                className="border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-300"
              >
                {LOBBY_FEEDBACK.teacherPrefix}{" "}
                <span className="font-semibold text-emerald-200">
                  {evaluation.resolvedTeacherName}
                </span>
              </p>
            )}

            {evaluation.isCodeInvalid && !lobby.serverError && (
              <div
                role="alert"
                className="space-y-0.5 border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
              >
                <p className="font-medium">{LOBBY_FEEDBACK.invalidCodeVi}</p>
                <p className="text-rose-300/90">{LOBBY_FEEDBACK.invalidCodeEn}</p>
              </div>
            )}
          </div>

          {evaluation.isFormIncomplete && (
            <div
              role="alert"
              className="flex flex-col gap-2 border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-200 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-0.5">
                <p className="font-medium">{LOBBY_FEEDBACK.incompleteVi}</p>
                <p className="text-amber-200/85">{LOBBY_FEEDBACK.incompleteEn}</p>
              </div>
              <button
                type="button"
                onClick={lobby.clearAll}
                className="shrink-0 self-start border border-amber-400/50 px-2.5 py-1 font-mono text-[10px] tracking-[0.1em] text-amber-200 uppercase transition-colors hover:border-amber-300 hover:bg-amber-400/15 sm:self-center"
              >
                Xoá tất cả / Clear all
              </button>
            </div>
          )}

          {lobby.serverError && (
            <p role="alert" className="text-xs font-medium text-rose-400">
              {lobby.serverError}
            </p>
          )}

          {generationError && (
            <div
              role="alert"
              className="border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
            >
              {generationError}
            </div>
          )}

          <SlideButton
            type="submit"
            variant="primary"
            size="md"
            arrow={
              evaluation.canStart && !lobby.starting && !generating
                ? "right"
                : "none"
            }
            className="w-full whitespace-normal text-center"
            disabled={!evaluation.canStart || lobby.starting || generating}
          >
            {generating
              ? "Đang khởi tạo đề kiểm tra..."
              : evaluation.buttonLabel}
          </SlideButton>
        </form>
      </div>
    </section>
  );
}
