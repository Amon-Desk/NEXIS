"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { QuestionReview } from "@/lib/review";
import type { RankedAvailabilityResponse } from "@/lib/types/hub";
import type {
  ExamData,
  ExamTarget,
  LevelId,
  UserAnswer,
  UserAnswersMap,
} from "@/types/exam";
import ActiveExamView from "./ActiveExamView";
import RankedResultScreen, {
  type AnonymousSimulationResult,
} from "./RankedResultScreen";
import RankedStartScreen, {
  type RankedStartPayload,
} from "./RankedStartScreen";
import { useExamDraft } from "./useExamDraft";
import { useSubmission } from "./useSubmission";

type Phase = "start" | "active" | "submitted";

interface RankedExamShellProps {
  scope:
    | { category: "certificate"; level: LevelId }
    | { category: "school"; grade: number; semester: number };
  availability: RankedAvailabilityResponse;
}

/**
 * Dedicated Exam Simulation ("Thi mô phỏng") room shell:
 * - Supports independent Anonymous Simulation (`practice` + `generated`) and
 *   Teacher-Associated Simulation (`test` + `generated`) without silently
 *   switching between them.
 * - Persists the generated Exam Instance + session token in local draft so
 *   refresh/resume never regenerates questions.
 * - Never reveals answers or explanations during an active examination.
 */
export default function RankedExamShell({
  scope,
  availability,
}: RankedExamShellProps) {
  const draftLevel: LevelId =
    scope.category === "school" ? "school" : scope.level;
  const draftKey =
    scope.category === "school"
      ? `ranked-school-g${scope.grade}-s${scope.semester}`
      : `ranked-cert-${scope.level}`;

  const [phase, setPhase] = useState<Phase>("start");
  const [simulationMode, setSimulationMode] = useState<"anonymous" | "teacher">(
    "teacher",
  );
  const [activeExam, setActiveExam] = useState<ExamData | null>(null);
  const [rankedSessionToken, setRankedSessionToken] = useState("");
  const [anonymousSimulationToken, setAnonymousSimulationToken] = useState("");
  const [studentName, setStudentName] = useState("");
  const [className, setClassName] = useState("");
  const [teacherName, setTeacherName] = useState("");
  const [target, setTarget] = useState<ExamTarget | null>(null);
  const [answers, setAnswers] = useState<UserAnswersMap>({});
  const [remainingSec, setRemainingSec] = useState(0);
  const [currentPartIndex, setCurrentPartIndex] = useState(0);
  const [flaggedQuestionIds, setFlaggedQuestionIds] = useState<string[]>([]);

  // Anonymous simulation grading state
  const [anonLoading, setAnonLoading] = useState(false);
  const [anonError, setAnonError] = useState<string | null>(null);
  const [anonResult, setAnonResult] = useState<AnonymousSimulationResult | null>(
    null,
  );

  const deadlineRef = useRef<number | null>(null);
  const submittedRef = useRef(false);

  const { savedDraft, discardDraft, saveCurrentDraft, clearSavedDraft } =
    useExamDraft(draftLevel, draftKey, phase === "start");
  const { submitStatus, submitMessage, verifiedResult, send, retry, reset } =
    useSubmission();

  const partCount = activeExam?.parts.length ?? 0;
  const currentPart = activeExam?.parts[currentPartIndex];

  const finishAnonymous = useCallback(
    async (token: string, currentAnswers: UserAnswersMap) => {
      setAnonLoading(true);
      setAnonError(null);
      try {
        const res = await fetch("/api/ranked/finish-anonymous", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            anonymousSimulationToken: token,
            answers: currentAnswers,
          }),
        });
        const json = (await res.json().catch(() => null)) as {
          ok?: boolean;
          error?: string;
          result?: {
            generatedId: string;
            blueprintId: string;
            blueprintVersion: number;
            score: number;
            total: number;
            percentage: number;
            durationSec: number;
            wrongQuestions: string;
            subjectiveCount: number;
            review: QuestionReview[];
          };
        } | null;

        if (!res.ok || !json?.ok || !json.result) {
          setAnonError(
            json?.error ?? "Không thể chấm bài thi mô phỏng. Vui lòng thử lại.",
          );
          return;
        }
        setAnonResult(json.result);
        clearSavedDraft();
      } catch {
        setAnonError("Mất kết nối khi chấm bài thi mô phỏng. Vui lòng thử lại.");
      } finally {
        setAnonLoading(false);
      }
    },
    [clearSavedDraft],
  );

  const finishExam = useCallback(() => {
    if (submittedRef.current || !activeExam) {
      return;
    }

    if (simulationMode === "anonymous") {
      if (!anonymousSimulationToken) return;
      submittedRef.current = true;
      deadlineRef.current = null;
      setPhase("submitted");
      void finishAnonymous(anonymousSimulationToken, answers);
      return;
    }

    if (!target || !rankedSessionToken) {
      return;
    }
    submittedRef.current = true;
    deadlineRef.current = null;
    setPhase("submitted");

    void send({
      teacherId: target.teacherId,
      reportCode: target.reportCode,
      ...(target.token ? { submissionToken: target.token } : {}),
      rankedSessionToken,
      result: {
        timestamp: new Date().toISOString(),
        teacherName: target.teacherName,
        studentName,
        className,
        examId: activeExam.id,
        examTitle: activeExam.title,
        // Server ignores client score/total/duration and grades authoritatively.
        score: 0,
        total: 0,
        durationSec: 0,
        wrongQuestions: "",
        answers,
        clientSubmissionId: `ranked-${activeExam.id}`,
      },
    });
  }, [
    activeExam,
    simulationMode,
    anonymousSimulationToken,
    finishAnonymous,
    target,
    rankedSessionToken,
    studentName,
    className,
    answers,
    send,
  ]);

  // Clear local draft only after backend confirms persistence (teacher mode).
  useEffect(() => {
    if (
      simulationMode === "teacher" &&
      verifiedResult &&
      (submitStatus === "saved-with-sheets" ||
        submitStatus === "saved-no-sheets" ||
        submitStatus === "sheets-failed")
    ) {
      clearSavedDraft();
    }
  }, [simulationMode, verifiedResult, submitStatus, clearSavedDraft]);

  const finishRef = useRef(finishExam);
  useEffect(() => {
    finishRef.current = finishExam;
  }, [finishExam]);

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

  // Persist immutable exam snapshot + token + answers so refresh/resume never regenerates.
  useEffect(() => {
    if (phase !== "active" || !activeExam) return;
    if (simulationMode === "teacher" && (!target || !rankedSessionToken)) {
      return;
    }
    if (simulationMode === "anonymous" && !anonymousSimulationToken) {
      return;
    }

    saveCurrentDraft({
      studentName,
      className,
      teacherName,
      mode: simulationMode === "teacher" ? "official" : "mock",
      target,
      answers,
      remainingSec,
      currentPartIndex,
      flaggedQuestionIds,
      compositionMode: "generated",
      generatedExam: activeExam,
      ...(simulationMode === "teacher"
        ? { rankedSessionToken }
        : { anonymousSimulationToken }),
    });
  }, [
    phase,
    simulationMode,
    activeExam,
    target,
    rankedSessionToken,
    anonymousSimulationToken,
    saveCurrentDraft,
    studentName,
    className,
    teacherName,
    answers,
    remainingSec,
    currentPartIndex,
    flaggedQuestionIds,
  ]);

  function handleStart(payload: RankedStartPayload) {
    const now = Date.now();
    const safeRemaining = Math.max(1, payload.remainingSec);
    const safePart = Math.min(
      Math.max(0, payload.currentPartIndex),
      Math.max(0, payload.exam.parts.length - 1),
    );

    submittedRef.current = false;
    reset();
    setAnonResult(null);
    setAnonError(null);
    setAnonLoading(false);
    setSimulationMode(payload.simulationMode);
    setActiveExam(payload.exam);
    setRankedSessionToken(payload.rankedSessionToken);
    setAnonymousSimulationToken(payload.anonymousSimulationToken);
    setStudentName(payload.studentName);
    setClassName(payload.className);
    setTeacherName(payload.teacherName);
    setTarget(payload.target);
    setAnswers(payload.answers);
    setRemainingSec(safeRemaining);
    setCurrentPartIndex(safePart);
    setFlaggedQuestionIds(payload.flaggedQuestionIds);
    deadlineRef.current = now + safeRemaining * 1000;
    setPhase("active");
  }

  function updateAnswer(questionId: string, value: UserAnswer) {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
  }

  function goToPart(index: number) {
    setCurrentPartIndex(
      Math.min(Math.max(0, index), Math.max(0, partCount - 1)),
    );
  }

  function toggleFlag(questionId: string) {
    setFlaggedQuestionIds((prev) =>
      prev.includes(questionId)
        ? prev.filter((id) => id !== questionId)
        : [...prev, questionId],
    );
  }

  return (
    <div
      className="exam-shell flex min-h-screen flex-1 flex-col"
      data-category={scope.category}
    >
      {phase === "start" || !activeExam ? (
        <RankedStartScreen
          scope={scope}
          availability={availability}
          savedDraft={savedDraft}
          onStart={handleStart}
          onDiscardDraft={discardDraft}
        />
      ) : phase === "submitted" ? (
        <RankedResultScreen
          simulationMode={simulationMode}
          exam={activeExam}
          studentName={studentName}
          className={className}
          teacherName={teacherName}
          submitStatus={submitStatus}
          submitMessage={submitMessage}
          verifiedResult={verifiedResult}
          anonymousResult={anonResult}
          anonymousLoading={anonLoading}
          anonymousError={anonError}
          onRetrySubmit={
            simulationMode === "anonymous"
              ? () => void finishAnonymous(anonymousSimulationToken, answers)
              : retry
          }
        />
      ) : (
        <ActiveExamView
          exam={activeExam}
          part={currentPart}
          currentPartIndex={currentPartIndex}
          answers={answers}
          remainingSec={remainingSec}
          flaggedQuestionIds={flaggedQuestionIds}
          isPracticeMode={simulationMode === "anonymous"}
          onSubmit={finishExam}
          onAnswerChange={updateAnswer}
          onGoToPart={goToPart}
          onToggleFlag={toggleFlag}
        />
      )}
    </div>
  );
}
