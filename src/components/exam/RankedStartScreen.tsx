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
  simulationMode: "anonymous" | "teacher";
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
  availability: RankedAvailabilityResponse;
  savedDraft: ExamDraft | null;
  onStart: (payload: RankedStartPayload) => void;
  onDiscardDraft: () => void;
}

/**
 * Dedicated Exam Simulation ("Thi mô phỏng") Lobby:
 * - All 3 fields blank -> Anonymous Exam Simulation (default verified pool, no teacher reporting).
 * - All 3 fields filled + valid submission code -> Teacher-Associated Exam Simulation
 *   (applies teacher's Drop Profile and submits to teacher reporting pipeline).
 * - Partial input (1–2 fields filled) -> blocked from starting.
 * - Supports resuming an active simulation draft without regenerating questions.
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
  const isAnonymousIntent = evaluation.mode === "practice";
  const isTeacherIntent = evaluation.mode === "test";
  const canStartSimulation =
    availability.available &&
    (isAnonymousIntent || isTeacherIntent) &&
    evaluation.canStart &&
    !starting;

  const hasResumableDraft = Boolean(
    savedDraft &&
      savedDraft.compositionMode === "generated" &&
      savedDraft.generatedExam &&
      ((savedDraft.mode === "official" &&
        savedDraft.rankedSessionToken &&
        savedDraft.target) ||
        (savedDraft.mode === "mock" && savedDraft.anonymousSimulationToken)),
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canStartSimulation) return;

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
        simulationMode?: "anonymous" | "teacher";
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
        setStartError(
          (data?.error ??
            "Không thể khởi tạo đề thi mô phỏng lúc này. Vui lòng thử lại.") +
            detailLine,
        );
        return;
      }

      if (data.simulationMode === "anonymous" && data.anonymousSimulationToken) {
        onStart({
          simulationMode: "anonymous",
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

      setStartError(
        "Phản hồi khởi tạo đề thi mô phỏng không đầy đủ. Vui lòng thử lại.",
      );
    } catch {
      setStartError(
        "Mất kết nối khi khởi tạo đề thi mô phỏng. Vui lòng thử lại.",
      );
    } finally {
      setStarting(false);
    }
  }

  function handleResume() {
    if (!savedDraft || !savedDraft.generatedExam) return;

    if (
      savedDraft.mode === "official" &&
      savedDraft.rankedSessionToken &&
      savedDraft.target
    ) {
      onStart({
        simulationMode: "teacher",
        exam: savedDraft.generatedExam,
        rankedSessionToken: savedDraft.rankedSessionToken,
        anonymousSimulationToken: "",
        studentName: savedDraft.studentName,
        className: savedDraft.className,
        teacherName: savedDraft.teacherName,
        target: savedDraft.target,
        answers: savedDraft.answers,
        remainingSec: savedDraft.remainingSec,
        currentPartIndex: savedDraft.currentPartIndex,
        flaggedQuestionIds: savedDraft.flaggedQuestionIds ?? [],
      });
      return;
    }

    if (savedDraft.mode === "mock" && savedDraft.anonymousSimulationToken) {
      onStart({
        simulationMode: "anonymous",
        exam: savedDraft.generatedExam,
        rankedSessionToken: "",
        anonymousSimulationToken: savedDraft.anonymousSimulationToken,
        studentName: "",
        className: "",
        teacherName: "",
        target: null,
        answers: savedDraft.answers,
        remainingSec: savedDraft.remainingSec,
        currentPartIndex: savedDraft.currentPartIndex,
        flaggedQuestionIds: savedDraft.flaggedQuestionIds ?? [],
      });
    }
  }

  const displayScope =
    scope.category === "school" && blueprint?.curriculum
      ? `${blueprint.curriculum} · ${availability.scopeLabel}`
      : availability.scopeLabel;

  const submitButtonText = starting
    ? "Đang khởi tạo đề thi mô phỏng..."
    : isTeacherIntent
      ? "BẮT ĐẦU THI MÔ PHỎNG (NỘP GIÁO VIÊN)"
      : isAnonymousIntent
        ? "BẮT ĐẦU THI MÔ PHỎNG (TỰ LUYỆN)"
        : "BẮT ĐẦU THI MÔ PHỎNG";

  return (
    <section className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 py-8 sm:px-6 sm:py-12">
      <div className={`${cardClass} space-y-6 p-5 sm:p-7`}>
        <header className="space-y-1.5 text-center">
          <p
            className={`${swissMonoClass} text-[11px] font-semibold tracking-[0.2em] text-hub-accent`}
          >
            THI MÔ PHỎNG · EXAM SIMULATION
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

        {hasResumableDraft && savedDraft && (
          <div className="space-y-3 rounded-none border border-amber-500/40 bg-amber-500/10 p-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-amber-200">
                Đang có bài thi mô phỏng chưa nộp
              </p>
              <p className="text-xs text-amber-200/80">
                {savedDraft.mode === "official"
                  ? `${savedDraft.studentName}${savedDraft.className ? ` · ${savedDraft.className}` : ""}`
                  : "Chế độ tự luyện ẩn danh"}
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
            Thi mô phỏng / Exam Simulation
          </p>
          <p className="text-xs leading-relaxed text-hub-text">
            Đề thi được tổ hợp ngẫu nhiên từ ngân hàng câu hỏi đã xác minh. Bỏ
            trống cả 3 ô để tự luyện ẩn danh, hoặc điền đầy đủ cả 3 thông tin để
            áp dụng phạm vi sinh đề và nộp bài cho giáo viên.
          </p>
          <p className="text-xs leading-relaxed text-hub-muted">
            Leave all three fields blank for an anonymous Exam Simulation, or
            complete all three fields to submit to your teacher.
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="ranked-student-name" className={labelClass}>
              Họ và tên / Full name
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
              Lớp / Class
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
              Mã nộp bài / Submission code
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

          {evaluation.isFormIncomplete && (
            <div
              role="status"
              className="space-y-0.5 border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-xs text-amber-200"
            >
              <p className="font-medium">{LOBBY_FEEDBACK.incompleteVi}</p>
              <p className="text-amber-200/80">{LOBBY_FEEDBACK.incompleteEn}</p>
            </div>
          )}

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
              Quay lại trang chủ
            </SlideButton>
          </div>
        </form>
      </div>
    </section>
  );
}
