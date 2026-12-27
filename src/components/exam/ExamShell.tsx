"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { resolveExamCategory } from "@/lib/category";
import { isAnonymousPracticeSession } from "@/lib/lobbyMode";
import { buildSubmitPayload, createSubmissionId } from "@/lib/submit";
import type {
  ExamData,
  ExamDraft,
  ExamMode,
  ExamTarget,
  UserAnswer,
  UserAnswersMap,
} from "@/types/exam";
import ActiveExamView from "./ActiveExamView";
import LeaveExamDialog from "./LeaveExamDialog";
import ResultScreen from "./ResultScreen";
import StartScreen, { type StartPayload } from "./StartScreen";
import { useExamDraft } from "./useExamDraft";
import { useExamLeaveGuard } from "./useExamNavigationGuard";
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
  const [leavePromptOpen, setLeavePromptOpen] = useState(false);

  const shellRef = useRef<HTMLDivElement | null>(null);
  const deadlineRef = useRef<number | null>(null);
  const submittedRef = useRef(false);
  const submissionIdRef = useRef<string | null>(null);
  const latestDraftRef = useRef<ExamDraft | null>(null);
  const { savedDraft, discardDraft, saveCurrentDraft, clearSavedDraft } =
    useExamDraft(exam.level, exam.id, phase === "start");
  const { submitStatus, submitMessage, send, retry, reset } = useSubmission();

  const { confirmLeave, cancelLeave } = useExamLeaveGuard({
    examActive: phase === "active",
    submissionInFlight: submitStatus === "sending",
    onAttemptLeave: () => setLeavePromptOpen(true),
  });

  // Pause any active audio when unmounting or leaving the active exam room.
  useLayoutEffect(() => {
    const root = shellRef.current;
    return () => {
      root?.querySelectorAll("audio").forEach((el) => {
        el.pause();
      });
    };
  }, [phase]);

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
    setLeavePromptOpen(false);
    setPhase("submitted");

    // Mock tests stay on this device and clear their draft immediately.
    // Official tests keep their draft intact until the server confirms save,
    // so an offline failure or refresh never loses student answers.
    if (mode !== "official" || !target) {
      clearSavedDraft();
      return;
    }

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

  // Clear official exam draft only after the backend confirms persistence.
  useEffect(() => {
    if (
      mode === "official" &&
      (submitStatus === "saved-with-sheets" ||
        submitStatus === "saved-no-sheets" ||
        submitStatus === "sheets-failed")
    ) {
      clearSavedDraft();
    }
  }, [mode, submitStatus, clearSavedDraft]);

  // The timer always calls the latest finishExam without restarting its interval.
  const finishRef = useRef(finishExam);
  useEffect(() => {
    finishRef.current = finishExam;
  }, [finishExam]);

  // Countdown is recomputed from the deadline so background-tab throttling can
  // never stretch the exam time. Sync immediately on visibility/focus/pageshow
  // so waking from screen lock never leaves stale time or delays auto-submit.
  useEffect(() => {
    if (phase !== "active") return;

    const syncTimer = () => {
      const deadline = deadlineRef.current;
      if (deadline === null) return;

      const next = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemainingSec(next);

      if (next <= 0) {
        finishRef.current();
      }
    };

    syncTimer();
    const timer = window.setInterval(syncTimer, 1000);
    const handleVisibility = () => {
      if (!document.hidden) syncTimer();
    };
    window.addEventListener("focus", syncTimer);
    window.addEventListener("pageshow", syncTimer);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", syncTimer);
      window.removeEventListener("pageshow", syncTimer);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [phase]);

  // Auto-save the draft whenever answers, part or remaining time change.
  useEffect(() => {
    if (phase !== "active") return;

    const draft: ExamDraft = {
      studentName,
      className,
      teacherName,
      mode,
      target,
      answers,
      remainingSec,
      ...(deadlineRef.current !== null ? { deadlineMs: deadlineRef.current } : {}),
      ...(startedAt !== null ? { startedAtMs: startedAt } : {}),
      currentPartIndex,
      flaggedQuestionIds,
      compositionMode,
      ...(compositionMode === "generated" ? { generatedExam: activeExam } : {}),
    };
    latestDraftRef.current = draft;
    saveCurrentDraft(draft);
  }, [phase, saveCurrentDraft, studentName, className, teacherName, mode, target, answers, remainingSec, startedAt, currentPartIndex, flaggedQuestionIds, compositionMode, activeExam]);

  // Flush the latest draft synchronously on pagehide/backgrounding.
  useEffect(() => {
    if (phase !== "active") return;
    const flush = () => {
      if (latestDraftRef.current) {
        saveCurrentDraft(latestDraftRef.current);
      }
    };
    const handleVisibility = () => {
      if (document.hidden) flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [phase, saveCurrentDraft]);

  function startExam(payload: StartPayload) {
    const now = Date.now();
    const resolvedExam = payload.generatedExam ?? exam;
    // For official exams resuming with a saved wall-clock deadline, honor the
    // real deadline so refreshing/closing the browser cannot freeze time.
    const nextDeadlineMs =
      payload.mode === "official" &&
      typeof payload.deadlineMs === "number" &&
      Number.isFinite(payload.deadlineMs)
        ? payload.deadlineMs
        : now + Math.max(0, payload.remainingSec) * 1000;
    const safeRemainingSec = Math.max(
      0,
      Math.ceil((nextDeadlineMs - now) / 1000),
    );
    const resolvedStartedAt =
      typeof payload.startedAtMs === "number" &&
      Number.isFinite(payload.startedAtMs)
        ? payload.startedAtMs
        : now;
    const safePartIndex = Math.min(
      Math.max(0, payload.currentPartIndex),
      Math.max(0, resolvedExam.parts.length - 1),
    );

    submittedRef.current = false;
    setLeavePromptOpen(false);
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
    setStartedAt(resolvedStartedAt);
    submissionIdRef.current =
      payload.mode === "official" ? createSubmissionId() : null;
    deadlineRef.current = nextDeadlineMs;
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
      ref={shellRef}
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
        <>
          <ActiveExamView
            exam={activeExam}
            part={currentPart}
            currentPartIndex={currentPartIndex}
            answers={answers}
            remainingSec={remainingSec}
            flaggedQuestionIds={flaggedQuestionIds}
            isPracticeMode={isPracticeMode}
            tabLockKey={`exam:${exam.level}:${exam.id}`}
            onSubmit={finishExam}
            onAnswerChange={updateAnswer}
            onGoToPart={goToPart}
            onToggleFlag={toggleFlag}
          />
          {leavePromptOpen && (
            <LeaveExamDialog
              onStay={() => {
                setLeavePromptOpen(false);
                cancelLeave();
              }}
              onConfirmLeave={() => {
                setLeavePromptOpen(false);
                confirmLeave();
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
