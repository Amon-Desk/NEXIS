"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RankedAvailabilityResponse } from "@/lib/types/hub";
import type {
  ExamData,
  ExamTarget,
  LevelId,
  UserAnswer,
  UserAnswersMap,
} from "@/types/exam";
import ActiveExamView from "./ActiveExamView";
import RankedResultScreen from "./RankedResultScreen";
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
 * Dedicated Ranked Test room shell:
 * - Enforces Test Mode + Generated Composition (`isPracticeMode = false`).
 * - Persists the generated Exam Instance + signed session token in local draft
 *   so refresh/resume never regenerates questions.
 * - Submits answers to server-side grading against the persisted instance.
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
  const [activeExam, setActiveExam] = useState<ExamData | null>(null);
  const [rankedSessionToken, setRankedSessionToken] = useState("");
  const [studentName, setStudentName] = useState("");
  const [className, setClassName] = useState("");
  const [teacherName, setTeacherName] = useState("");
  const [target, setTarget] = useState<ExamTarget | null>(null);
  const [answers, setAnswers] = useState<UserAnswersMap>({});
  const [remainingSec, setRemainingSec] = useState(0);
  const [currentPartIndex, setCurrentPartIndex] = useState(0);
  const [flaggedQuestionIds, setFlaggedQuestionIds] = useState<string[]>([]);

  const deadlineRef = useRef<number | null>(null);
  const submittedRef = useRef(false);

  const { savedDraft, discardDraft, saveCurrentDraft, clearSavedDraft } =
    useExamDraft(draftLevel, draftKey, phase === "start");
  const { submitStatus, submitMessage, verifiedResult, send, retry } =
    useSubmission();

  const partCount = activeExam?.parts.length ?? 0;
  const currentPart = activeExam?.parts[currentPartIndex];

  const finishExam = useCallback(() => {
    if (submittedRef.current || !activeExam || !target || !rankedSessionToken) {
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
  }, [activeExam, target, rankedSessionToken, studentName, className, answers, send]);

  // Clear local draft only after backend confirms persistence.
  useEffect(() => {
    if (
      verifiedResult &&
      (submitStatus === "saved-with-sheets" ||
        submitStatus === "saved-no-sheets" ||
        submitStatus === "sheets-failed")
    ) {
      clearSavedDraft();
    }
  }, [verifiedResult, submitStatus, clearSavedDraft]);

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
    if (phase !== "active" || !activeExam || !target || !rankedSessionToken) {
      return;
    }
    saveCurrentDraft({
      studentName,
      className,
      teacherName,
      mode: "official",
      target,
      answers,
      remainingSec,
      currentPartIndex,
      flaggedQuestionIds,
      compositionMode: "generated",
      generatedExam: activeExam,
      rankedSessionToken,
    });
  }, [
    phase,
    activeExam,
    target,
    rankedSessionToken,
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
    setActiveExam(payload.exam);
    setRankedSessionToken(payload.rankedSessionToken);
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
    setCurrentPartIndex(Math.min(Math.max(0, index), Math.max(0, partCount - 1)));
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
          exam={activeExam}
          studentName={studentName}
          className={className}
          teacherName={teacherName}
          submitStatus={submitStatus}
          submitMessage={submitMessage}
          verifiedResult={verifiedResult}
          onRetrySubmit={retry}
        />
      ) : (
        <ActiveExamView
          exam={activeExam}
          part={currentPart}
          currentPartIndex={currentPartIndex}
          answers={answers}
          remainingSec={remainingSec}
          flaggedQuestionIds={flaggedQuestionIds}
          isPracticeMode={false}
          onSubmit={finishExam}
          onAnswerChange={updateAnswer}
          onGoToPart={goToPart}
          onToggleFlag={toggleFlag}
        />
      )}
    </div>
  );
}
