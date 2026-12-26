"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { resolveExamCategory } from "@/lib/category";
import { isAnonymousPracticeSession } from "@/lib/lobbyMode";
import { buildSubmitPayload, createSubmissionId } from "@/lib/submit";
import type {
  ExamData,
  ExamMode,
  ExamTarget,
  UserAnswer,
  UserAnswersMap,
} from "@/types/exam";
import ActiveExamView from "./ActiveExamView";
import ResultScreen from "./ResultScreen";
import StartScreen, { type StartPayload } from "./StartScreen";
import { useExamDraft } from "./useExamDraft";
import { useSubmission } from "./useSubmission";

type Phase = "start" | "active" | "submitted";

interface ExamShellProps {
  exam: ExamData;
}

/** Exam room state machine: start form, active exam with timer/draft, submitted. */
export default function ExamShell({ exam }: ExamShellProps) {
  const [phase, setPhase] = useState<Phase>("start");
  const [activeExam, setActiveExam] = useState<ExamData>(exam);
  const [compositionMode, setCompositionMode] = useState<"fixed" | "generated">(
    "fixed",
  );
  const [studentName, setStudentName] = useState("");
  const [className, setClassName] = useState("");
  const [teacherName, setTeacherName] = useState("");
  const [mode, setMode] = useState<ExamMode>("mock");
  const [target, setTarget] = useState<ExamTarget | null>(null);
  const [answers, setAnswers] = useState<UserAnswersMap>({});
  const [remainingSec, setRemainingSec] = useState(exam.durationMin * 60);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [currentPartIndex, setCurrentPartIndex] = useState(0);
  const [flaggedQuestionIds, setFlaggedQuestionIds] = useState<string[]>([]);
  const [durationSec, setDurationSec] = useState(0);

  const deadlineRef = useRef<number | null>(null);
  const submittedRef = useRef(false);
  const submissionIdRef = useRef<string | null>(null);
  const { savedDraft, discardDraft, saveCurrentDraft, clearSavedDraft } =
    useExamDraft(exam.level, exam.id, phase === "start");
  const { submitStatus, submitMessage, send, retry, reset } = useSubmission();

  const partCount = activeExam.parts.length;
  const currentPart = activeExam.parts[currentPartIndex];
  const maxDurationSec = activeExam.durationMin * 60;

  const finishExam = useCallback(() => {
    if (submittedRef.current) return;
    submittedRef.current = true;

    const now = Date.now();
    const elapsedSec = Math.round((now - (startedAt ?? now)) / 1000);
    const cappedSec = Math.min(Math.max(0, elapsedSec), maxDurationSec);

    setDurationSec(cappedSec);
    deadlineRef.current = null;
    clearSavedDraft();
    setPhase("submitted");

    // Mock tests stay on this device; official ones go to the teacher.
    if (mode !== "official" || !target) return;

    const submissionId = submissionIdRef.current ?? createSubmissionId();
    submissionIdRef.current = submissionId;

    void send({
      teacherId: target.teacherId,
      reportCode: target.reportCode,
      ...(target.token ? { submissionToken: target.token } : {}),
      result: {
        ...buildSubmitPayload({
          exam: activeExam,
          answers,
          studentName,
          className,
          teacherName: target.teacherName,
          durationSec: cappedSec,
        }),
        answers,
        clientSubmissionId: submissionId,
      },
    });
  }, [activeExam, answers, studentName, className, mode, target, startedAt, maxDurationSec, clearSavedDraft, send]);

  // The timer always calls the latest finishExam without restarting its interval.
  const finishRef = useRef(finishExam);
  useEffect(() => {
    finishRef.current = finishExam;
  }, [finishExam]);

  // Countdown is recomputed from the deadline so background-tab throttling can
  // never stretch the exam time. Reaching zero submits automatically.
  useEffect(() => {
    if (phase !== "active") return;

    const timer = window.setInterval(() => {
      const deadline = deadlineRef.current;
      if (deadline === null) return;

      const next = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemainingSec(next);

      if (next <= 0) {
        finishRef.current();
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [phase]);

  // Auto-save the draft whenever answers, part or remaining time change.
  useEffect(() => {
    if (phase !== "active") return;

    saveCurrentDraft({
      studentName,
      className,
      teacherName,
      mode,
      target,
      answers,
      remainingSec,
      currentPartIndex,
      flaggedQuestionIds,
      compositionMode,
      ...(compositionMode === "generated" ? { generatedExam: activeExam } : {}),
    });
  }, [phase, saveCurrentDraft, studentName, className, teacherName, mode, target, answers, remainingSec, currentPartIndex, flaggedQuestionIds, compositionMode, activeExam]);

  function startExam(payload: StartPayload) {
    const now = Date.now();
    const resolvedExam = payload.generatedExam ?? exam;
    const safeRemainingSec = Math.max(0, payload.remainingSec);
    const safePartIndex = Math.min(
      Math.max(0, payload.currentPartIndex),
      Math.max(0, resolvedExam.parts.length - 1),
    );

    setActiveExam(resolvedExam);
    setCompositionMode(payload.compositionMode);
    setStudentName(payload.studentName);
    setClassName(payload.className);
    setTeacherName(payload.teacherName);
    setMode(payload.mode);
    setTarget(payload.target);
    setAnswers(payload.answers);
    setRemainingSec(safeRemainingSec);
    setCurrentPartIndex(safePartIndex);
    setFlaggedQuestionIds(payload.flaggedQuestionIds);
    setStartedAt(now);
    submissionIdRef.current =
      payload.mode === "official" ? createSubmissionId() : null;
    deadlineRef.current = now + safeRemainingSec * 1000;
    setPhase("active");
  }

  function restartExam() {
    submittedRef.current = false;
    deadlineRef.current = null;
    submissionIdRef.current = null;
    reset();
    setPhase("start");
    setActiveExam(exam);
    setCompositionMode("fixed");
    setMode("mock");
    setTarget(null);
    setAnswers({});
    setRemainingSec(exam.durationMin * 60);
    setStartedAt(null);
    setCurrentPartIndex(0);
    setFlaggedQuestionIds([]);
    setDurationSec(0);
  }

  /**
   * Starts a fresh Practice attempt of the exact same fixed exam immediately:
   * resets timer, clears previous answers/flags/draft/submission state, and
   * enters the active exam room on Part 1.
   */
  function retakePracticeExam() {
    const now = Date.now();
    const fullDurationSec = exam.durationMin * 60;
    submittedRef.current = false;
    submissionIdRef.current = null;
    deadlineRef.current = now + fullDurationSec * 1000;
    clearSavedDraft();
    reset();
    setActiveExam(exam);
    setCompositionMode("fixed");
    setStudentName("");
    setClassName("");
    setTeacherName("");
    setMode("mock");
    setTarget(null);
    setAnswers({});
    setRemainingSec(fullDurationSec);
    setStartedAt(now);
    setCurrentPartIndex(0);
    setFlaggedQuestionIds([]);
    setDurationSec(0);
    setPhase("active");
    if (typeof window !== "undefined") {
      window.scrollTo(0, 0);
    }
  }

  function updateAnswer(questionId: string, value: UserAnswer) {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
  }

  function goToPart(index: number) {
    setCurrentPartIndex(Math.min(Math.max(0, index), Math.max(0, partCount - 1)));
  }

  function toggleFlag(questionId: string) {
    setFlaggedQuestionIds((prev) =>
      prev.includes(questionId)
        ? prev.filter((id) => id !== questionId)
        : [...prev, questionId],
    );
  }

  const isPracticeMode = isAnonymousPracticeSession({
    mode,
    target,
    studentName,
    className,
    teacherName,
  });

  const examCategory = resolveExamCategory(exam);

  return (
    <div
      className="exam-shell flex min-h-screen flex-1 flex-col"
      data-category={examCategory}
    >
      {phase === "start" ? (
        <StartScreen
          exam={exam}
          savedDraft={savedDraft}
          onStart={startExam}
          onDiscardDraft={discardDraft}
        />
      ) : phase === "submitted" ? (
        <ResultScreen
          exam={activeExam}
          answers={answers}
          studentName={studentName}
          className={className}
          teacherName={teacherName}
          durationSec={durationSec}
          mode={mode}
          submitStatus={submitStatus}
          submitMessage={submitMessage}
          onRetrySubmit={retry}
          onRestart={restartExam}
          onRetakePractice={isPracticeMode ? retakePracticeExam : undefined}
        />
      ) : (
        <ActiveExamView
          exam={activeExam}
          part={currentPart}
          currentPartIndex={currentPartIndex}
          answers={answers}
          remainingSec={remainingSec}
          flaggedQuestionIds={flaggedQuestionIds}
          isPracticeMode={isPracticeMode}
          onSubmit={finishExam}
          onAnswerChange={updateAnswer}
          onGoToPart={goToPart}
          onToggleFlag={toggleFlag}
        />
      )}
    </div>
  );
}
