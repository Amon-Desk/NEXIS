"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
  const [studentName, setStudentName] = useState("");
  const [className, setClassName] = useState("");
  const [teacherName, setTeacherName] = useState("");
  const [mode, setMode] = useState<ExamMode>("mock");
  const [target, setTarget] = useState<ExamTarget | null>(null);
  const [answers, setAnswers] = useState<UserAnswersMap>({});
  const [remainingSec, setRemainingSec] = useState(exam.durationMin * 60);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [currentPartIndex, setCurrentPartIndex] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [seek, setSeek] = useState<{ sec?: number; trigger: number }>({
    trigger: 0,
  });

  const deadlineRef = useRef<number | null>(null);
  const submittedRef = useRef(false);
  const submissionIdRef = useRef<string | null>(null);
  const { savedDraft, discardDraft, saveCurrentDraft, clearSavedDraft } =
    useExamDraft(exam.level, exam.id, phase === "start");
  const { submitStatus, submitMessage, send, retry, reset } = useSubmission();

  const partCount = exam.parts.length;
  const currentPart = exam.parts[currentPartIndex];
  const maxDurationSec = exam.durationMin * 60;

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
      result: {
        ...buildSubmitPayload({
          exam,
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
  }, [exam, answers, studentName, className, mode, target, startedAt, maxDurationSec, clearSavedDraft, send]);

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
    });
  }, [phase, saveCurrentDraft, studentName, className, teacherName, mode, target, answers, remainingSec, currentPartIndex]);

  function startExam(payload: StartPayload) {
    const now = Date.now();
    const safeRemainingSec = Math.max(0, payload.remainingSec);
    const safePartIndex = Math.min(Math.max(0, payload.currentPartIndex), partCount - 1);

    setStudentName(payload.studentName);
    setClassName(payload.className);
    setTeacherName(payload.teacherName);
    setMode(payload.mode);
    setTarget(payload.target);
    setAnswers(payload.answers);
    setRemainingSec(safeRemainingSec);
    setCurrentPartIndex(safePartIndex);
    setStartedAt(now);
    submissionIdRef.current =
      payload.mode === "official" ? createSubmissionId() : null;
    deadlineRef.current = now + safeRemainingSec * 1000;
    setPhase("active");
  }

  function submitExam() {
    if (!window.confirm("Bạn chắc chắn muốn nộp bài?")) return;
    finishExam();
  }

  function restartExam() {
    submittedRef.current = false;
    deadlineRef.current = null;
    submissionIdRef.current = null;
    reset();
    setPhase("start");
    setMode("mock");
    setTarget(null);
    setAnswers({});
    setRemainingSec(maxDurationSec);
    setStartedAt(null);
    setCurrentPartIndex(0);
    setDurationSec(0);
    setSeek({ trigger: 0 });
  }

  function updateAnswer(questionId: string, value: UserAnswer) {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
  }

  function goToPart(index: number) {
    setCurrentPartIndex(Math.min(Math.max(0, index), Math.max(0, partCount - 1)));
    // Clear the pending seek so a new part's audio never inherits it.
    setSeek((prev) => ({ ...prev, sec: undefined }));
  }

  function jumpToPartAudio(sec: number | undefined) {
    if (sec === undefined) return;
    setSeek((prev) => ({ sec, trigger: prev.trigger + 1 }));
  }

  if (phase === "start") {
    return (
      <StartScreen
        exam={exam}
        savedDraft={savedDraft}
        onStart={startExam}
        onDiscardDraft={discardDraft}
      />
    );
  }

  if (phase === "submitted") {
    return (
      <ResultScreen
        exam={exam}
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
      />
    );
  }

  return (
    <ActiveExamView
      exam={exam}
      part={currentPart}
      currentPartIndex={currentPartIndex}
      answers={answers}
      remainingSec={remainingSec}
      seek={seek}
      onSubmit={submitExam}
      onAnswerChange={updateAnswer}
      onGoToPart={goToPart}
      onJumpToPartAudio={jumpToPartAudio}
    />
  );
}
