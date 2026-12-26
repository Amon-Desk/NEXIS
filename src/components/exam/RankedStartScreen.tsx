"use client";

import { useState, type FormEvent } from "react";
import SlideButton from "@/components/ui/SlideButton";
import { cardClass, inputClass, labelClass } from "@/components/ui/styles";
import { swissMonoClass } from "@/components/ui/swissStyles";
import { LOBBY_FEEDBACK } from "@/lib/examLobby";
import { pad2 } from "@/lib/hubFormat";
import type { RankedAvailabilityResponse } from "@/lib/types/hub";
import type { PublicTeacher } from "@/lib/types/studio";
import type { ExamData, ExamDraft, ExamTarget } from "@/types/exam";
import { useExamLobby } from "./useExamLobby";

export interface RankedStartPayload {
  exam: ExamData;
  rankedSessionToken: string;
  studentName: string;
  className: string;
  teacherName: string;
  target: ExamTarget;
  answers: ExamDraft["answers"];
  remainingSec: number;
  currentPartIndex: number;
  flaggedQuestionIds: string[];
}

interface RankedStartScreenProps {
  scope:
    | { category: "certificate"; level: string }
    | { category: "school"; grade: number; semester: number };
  availability: RankedAvailabilityResponse;
  savedDraft: ExamDraft | null;
  onStart: (payload: RankedStartPayload) => void;
  onDiscardDraft: () => void;
}

/**
 * Dedicated Ranked Test Lobby:
 * - Strictly requires Full name, Class, and Submission code (no anonymous entry).
 * - Resolves submission code and displays confirmed teacher name.
 * - Generates & persists a unique immutable Exam Instance on start.
 * - Supports resuming an active ranked draft without regenerating questions.
 * - Provides a clear return-to-Hub action for students who only want to practise.
 */
export default function RankedStartScreen({
  scope,
  availability,
  savedDraft,
  onStart,
  onDiscardDraft,
}: RankedStartScreenProps) {
  const lobby = useExamLobby();
  const { evaluation } = lobby;
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState("");

  const blueprint = availability.blueprint;
  // Strictly require Test Mode (all 3 fields filled + valid resolved teacher).
  const canStartRanked =
    availability.available &&
    evaluation.mode === "test" &&
    evaluation.canStart &&
    !starting;

  const hasResumableRankedDraft = Boolean(
    savedDraft &&
      savedDraft.compositionMode === "generated" &&
      savedDraft.generatedExam &&
      savedDraft.rankedSessionToken &&
      savedDraft.target,
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canStartRanked) return;

    setStarting(true);
    setStartError("");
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
            : { category: "certificate", level: scope.level }),
          studentName: evaluation.trimmedName,
          className: evaluation.trimmedClass,
          reportCode: evaluation.trimmedCode,
        }),
      });

      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        rankedSessionToken?: string;
        teacher?: PublicTeacher;
        exam?: ExamData;
      } | null;

      if (
        !response.ok ||
        !data?.ok ||
        !data.exam ||
        !data.rankedSessionToken ||
        !data.teacher
      ) {
        setStartError(
          data?.error ??
            "Không thể khởi tạo đề thi xếp hạng lúc này. Vui lòng thử lại.",
        );
        return;
      }

      onStart({
        exam: data.exam,
        rankedSessionToken: data.rankedSessionToken,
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
    } catch {
      setStartError(
        "Mất kết nối khi khởi tạo đề thi xếp hạng. Vui lòng thử lại.",
      );
    } finally {
      setStarting(false);
    }
  }

  function handleResume() {
    if (
      !savedDraft ||
      !savedDraft.generatedExam ||
      !savedDraft.rankedSessionToken ||
      !savedDraft.target
    ) {
      return;
    }

    onStart({
      exam: savedDraft.generatedExam,
      rankedSessionToken: savedDraft.rankedSessionToken,
      studentName: savedDraft.studentName,
      className: savedDraft.className,
      teacherName: savedDraft.teacherName,
      target: savedDraft.target,
      answers: savedDraft.answers,
      remainingSec: savedDraft.remainingSec,
      currentPartIndex: savedDraft.currentPartIndex,
      flaggedQuestionIds: savedDraft.flaggedQuestionIds ?? [],
    });
  }

  const displayScope =
    scope.category === "school" && blueprint?.curriculum
      ? `${blueprint.curriculum} · ${availability.scopeLabel}`
      : availability.scopeLabel;

  return (
    <section className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 py-8 sm:px-6 sm:py-12">
      <div className={`${cardClass} space-y-6 p-5 sm:p-7`}>
        <header className="space-y-1.5 text-center">
          <p
            className={`${swissMonoClass} text-[11px] font-semibold tracking-[0.2em] text-hub-accent`}
          >
            THI XẾP HẠNG · RANKED TEST
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-hub-text">
            {displayScope}
          </h1>
          {blueprint && (
            <p className="font-mono text-xs text-hub-muted">
              {blueprint.durationMin} phút
              <span aria-hidden="true" className="mx-1.5">
                ·
              </span>
              {pad2(blueprint.questionCount)} câu hỏi
            </p>
          )}
        </header>

        {hasResumableRankedDraft && savedDraft && (
          <div className="space-y-3 rounded-none border border-amber-500/40 bg-amber-500/10 p-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-amber-200">
                Đang có bài thi xếp hạng chưa nộp
              </p>
              <p className="text-xs text-amber-200/80">
                {savedDraft.studentName}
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
                Tiếp tục bài thi
              </SlideButton>
              <SlideButton
                type="button"
                variant="secondary"
                size="md"
                arrow="none"
                onClick={onDiscardDraft}
                className="flex-1"
              >
                Bỏ bài dở
              </SlideButton>
            </div>
          </div>
        )}

        <div className="space-y-1.5 border border-hub-accent/35 bg-hub-bg p-4">
          <p
            className={`${swissMonoClass} text-[10px] font-semibold tracking-[0.14em] text-hub-accent`}
          >
            Thi xếp hạng / Ranked Examination
          </p>
          <p className="text-xs leading-relaxed text-hub-text">
            Bạn đang vào phòng thi xếp hạng. Đề thi được tổ hợp từ ngân hàng câu
            hỏi, chấm điểm trên máy chủ và tính vào bảng xếp hạng. Vui lòng điền
            đầy đủ cả 3 thông tin bên dưới.
          </p>
          <p className="text-xs leading-relaxed text-hub-muted">
            You are entering a ranked examination generated from the Question
            Bank and graded server-side. All three fields are required.
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="ranked-student-name" className={labelClass}>
              Họ và tên / Full name *
            </label>
            <input
              id="ranked-student-name"
              name="studentName"
              type="text"
              required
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
              Lớp / Class *
            </label>
            <input
              id="ranked-class-name"
              name="className"
              type="text"
              required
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
              Mã nộp bài / Submission code *
            </label>
            <input
              id="ranked-submission-code"
              name="reportCode"
              type="text"
              required
              inputMode="text"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={16}
              placeholder="VD: AB12C"
              value={lobby.submissionCode}
              onChange={(event) => {
                lobby.setSubmissionCode(event.target.value);
                setStartError("");
              }}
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
                <p className="text-rose-300/90">
                  {LOBBY_FEEDBACK.invalidCodeEn}
                </p>
              </div>
            )}
          </div>

          {lobby.serverError && (
            <p role="alert" className="text-xs font-medium text-rose-400">
              {lobby.serverError}
            </p>
          )}

          {startError && (
            <div
              role="alert"
              className="border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
            >
              {startError}
            </div>
          )}

          <div className="space-y-2.5 pt-1">
            <SlideButton
              type="submit"
              variant="primary"
              size="md"
              arrow={canStartRanked ? "right" : "none"}
              className="w-full"
              disabled={!canStartRanked}
            >
              {starting
                ? "Đang khởi tạo đề thi xếp hạng..."
                : "BẮT ĐẦU THI XẾP HẠNG"}
            </SlideButton>

            <SlideButton
              href="/"
              variant="secondary"
              size="md"
              arrow="left"
              className="w-full"
            >
              Quay lại trang chủ để luyện tập
            </SlideButton>
          </div>
        </form>
      </div>
    </section>
  );
}
