"use client";

import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { notifyLeaderboardUpdated } from "@/components/hub/useLeaderboard";
import { isSkillScope } from "@/lib/modular/skillScopes";
import type { GenerationPolicy, SkillScope } from "@/lib/modular/types";
import type { QuestionReview } from "@/lib/review";
import {
  buildSimulacrumScopeKey,
  completeSimulacrumAttempt,
  createSimulacrumAttemptId,
  discardSimulacrumAttempt,
  readActiveSimulacrumAttempt,
  readCompletedSimulacrumSnapshot,
  readUnfinishedAttemptForScope,
  saveActiveSimulacrumAttempt,
  type SimulacrumActiveAttempt,
  type SimulacrumScope,
} from "@/lib/simulacrumAttempt";
import { clearDraft } from "@/lib/storage";
import { DEFAULT_SUBMIT_TIMEOUT_MS } from "@/lib/submit";
import type { RankedAvailabilityResponse } from "@/lib/types/hub";
import type {
  ExamData,
  ExamTarget,
  LevelId,
  UserAnswer,
  UserAnswersMap,
} from "@/types/exam";
import ActiveExamView from "./ActiveExamView";
import LeaveExamDialog from "./LeaveExamDialog";
import RankedResultScreen, {
  type AnonymousSimulationResult,
} from "./RankedResultScreen";
import RankedStartScreen, {
  type RankedStartPayload,
} from "./RankedStartScreen";
import { useExamLeaveGuard } from "./useExamNavigationGuard";
import { useSubmission } from "./useSubmission";

type Phase = "start" | "active" | "submitted";

interface RankedExamShellProps {
  scope: SimulacrumScope;
  skillScope?: SkillScope;
  availability: RankedAvailabilityResponse;
  /** Explicit attempt ID from `?attempt=` (for F5 restore of active/completed attempt). */
  initialAttemptId?: string | null;
}

function buildRankedUrl(
  scope: SimulacrumScope,
  skillScope: SkillScope,
  attemptId?: string | null,
): string {
  const params = new URLSearchParams();
  if (scope.category === "school") {
    params.set("category", "school");
    params.set("grade", String(scope.grade));
    params.set("semester", String(scope.semester));
  } else {
    params.set("category", "certificate");
    params.set("level", scope.level);
    if (skillScope !== "full") {
      params.set("skillScope", skillScope);
    }
  }
  if (attemptId) {
    params.set("attempt", attemptId);
  }
  return `/ranked?${params.toString()}`;
}

function legacyDraftKey(
  scope: SimulacrumScope,
  skillScope: SkillScope,
): { level: LevelId; id: string } {
  if (scope.category === "school") {
    return {
      level: "school",
      id: `ranked-school-g${scope.grade}-s${scope.semester}`,
    };
  }
  return {
    level: scope.level,
    id:
      skillScope === "full"
        ? `ranked-cert-${scope.level}`
        : `ranked-cert-${scope.level}-${skillScope}`,
  };
}

export default function RankedExamShell({
  scope,
  skillScope = "full",
  availability,
  initialAttemptId = null,
}: RankedExamShellProps) {
  const router = useRouter();
  const effectiveSkillScope: SkillScope =
    scope.category === "school" ? "full" : skillScope;
  const scopeKey = buildSimulacrumScopeKey(scope, effectiveSkillScope);

  const shellRef = useRef<HTMLDivElement | null>(null);
  const deadlineRef = useRef<number | null>(null);
  const startedAtMsRef = useRef<number>(0);
  const submittedRef = useRef(false);
  const anonInFlightRef = useRef(false);
  const latestActiveRecordRef = useRef<SimulacrumActiveAttempt | null>(null);

  const [restoring, setRestoring] = useState<boolean>(Boolean(initialAttemptId));
  const [leavePromptOpen, setLeavePromptOpen] = useState(false);
  const [unfinishedAttempt, setUnfinishedAttempt] =
    useState<SimulacrumActiveAttempt | null>(null);

  const [attemptId, setAttemptId] = useState<string>("");
  const [phase, setPhase] = useState<Phase>("start");
  const [simulationMode, setSimulationMode] = useState<"anonymous" | "teacher">(
    "teacher",
  );
  const [generationPolicy, setGenerationPolicy] =
    useState<GenerationPolicy>("default");
  const [activeExam, setActiveExam] = useState<ExamData | null>(null);
  const [attemptSkillScope, setAttemptSkillScope] =
    useState<SkillScope>(effectiveSkillScope);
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
  // Snapshot overrides for restoring completed teacher submissions on F5
  const [restoredTeacherResult, setRestoredTeacherResult] = useState<{
    submitStatus: ReturnType<typeof useSubmission>["submitStatus"];
    submitMessage: string | null;
    verifiedResult: ReturnType<typeof useSubmission>["verifiedResult"];
  } | null>(null);

  const { submitStatus, submitMessage, verifiedResult, send, retry, reset } =
    useSubmission();

  const { confirmLeave, cancelLeave } = useExamLeaveGuard({
    examActive: phase === "active",
    submissionInFlight: submitStatus === "sending" || anonLoading,
    onAttemptLeave: () => setLeavePromptOpen(true),
  });

  const partCount = activeExam?.parts.length ?? 0;
  const currentPart = activeExam?.parts[currentPartIndex];

  // Pause any embedded audio when Next.js 16 `<Activity>` hides this route.
  useLayoutEffect(() => {
    const root = shellRef.current;
    return () => {
      root?.querySelectorAll("audio").forEach((el) => {
        el.pause();
      });
    };
  }, []);

  // Deterministic mount-time initialization:
  // - If `?attempt=<id>` is present: restore completed snapshot (F5 on result)
  //   OR unfinished active attempt (F5 mid-exam). Never generate a new exam.
  // - If absent (fresh HUB launch): start cleanly on lobby and only surface an
  //   explicit Resume banner when an active non-expired attempt exists.
  useEffect(() => {
    let active = true;
    const legacy = legacyDraftKey(scope, effectiveSkillScope);

    const applyRestore = () => {
      if (!active) return;

      if (initialAttemptId) {
        const completed = readCompletedSimulacrumSnapshot(initialAttemptId);
        if (completed) {
          submittedRef.current = true;
          deadlineRef.current = null;
          setAttemptId(completed.attemptId);
          setAttemptSkillScope(completed.skillScope);
          setSimulationMode(completed.simulationMode);
          setActiveExam(completed.exam);
          setStudentName(completed.studentName);
          setClassName(completed.className);
          setTeacherName(completed.teacherName);
          setTarget(null);
          setAnonResult(completed.anonymousResult);
          setAnonLoading(false);
          setAnonError(null);
          if (completed.simulationMode === "teacher") {
            setRestoredTeacherResult({
              submitStatus: completed.submitStatus,
              submitMessage: completed.submitMessage,
              verifiedResult: completed.verifiedResult,
            });
          } else {
            setRestoredTeacherResult(null);
          }
          setPhase("submitted");
          setRestoring(false);
          return;
        }

        const activeRecord = readActiveSimulacrumAttempt(
          initialAttemptId,
          Date.now(),
          { includeExpired: true },
        );
        if (activeRecord) {
          submittedRef.current = false;
          deadlineRef.current = activeRecord.deadlineMs;
          startedAtMsRef.current = activeRecord.startedAtMs;
          setAttemptId(activeRecord.attemptId);
          setAttemptSkillScope(activeRecord.skillScope);
          setSimulationMode(activeRecord.simulationMode);
          setActiveExam(activeRecord.exam);
          setRankedSessionToken(activeRecord.rankedSessionToken);
          setAnonymousSimulationToken(activeRecord.anonymousSimulationToken);
          setStudentName(activeRecord.studentName);
          setClassName(activeRecord.className);
          setTeacherName(activeRecord.teacherName);
          setTarget(activeRecord.target);
          setAnswers(activeRecord.answers);
          setRemainingSec(activeRecord.remainingSec);
          setCurrentPartIndex(activeRecord.currentPartIndex);
          setFlaggedQuestionIds(activeRecord.flaggedQuestionIds ?? []);
          setPhase("active");
          setRestoring(false);
          return;
        }

        // Unknown/expired attempt param: return cleanly to fresh lobby URL.
        setUnfinishedAttempt(readUnfinishedAttemptForScope(scopeKey));
        setPhase("start");
        setRestoring(false);
        router.replace(buildRankedUrl(scope, effectiveSkillScope));
        return;
      }

      // Clean up legacy drafts only if an old completed entry cannot be trusted,
      // never restoring completed exams automatically.
      setUnfinishedAttempt(readUnfinishedAttemptForScope(scopeKey));
      setRestoring(false);
      // Legacy draft key reference kept solely for discard cleanup.
      void legacy;
    };

    const frame = window.requestAnimationFrame(applyRestore);
    return () => {
      active = false;
      window.cancelAnimationFrame(frame);
    };
  }, [initialAttemptId, scopeKey, scope, effectiveSkillScope, router]);

  const finishAnonymous = useCallback(
    async (
      currentAttemptId: string,
      currentExam: ExamData,
      currentScope: SkillScope,
      token: string,
      currentAnswers: UserAnswersMap,
    ) => {
      if (anonInFlightRef.current) return;
      anonInFlightRef.current = true;
      setAnonLoading(true);
      setAnonError(null);

      const controller = new AbortController();
      let timedOut = false;
      const timeoutId = window.setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, DEFAULT_SUBMIT_TIMEOUT_MS);

      try {
        const res = await fetch("/api/ranked/finish-anonymous", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            anonymousSimulationToken: token,
            answers: currentAnswers,
          }),
          signal: controller.signal,
        });
        const json = (await res.json().catch(() => null)) as {
          ok?: boolean;
          error?: string;
          result?: {
            generatedId: string;
            blueprintId: string;
            blueprintVersion: number;
            skillScope?: SkillScope;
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

        const resolvedSkillScope: SkillScope = isSkillScope(
          json.result.skillScope,
        )
          ? json.result.skillScope
          : currentScope;
        const finalAnonResult: AnonymousSimulationResult = {
          ...json.result,
          skillScope: resolvedSkillScope,
        };

        setAnonResult(finalAnonResult);
        setAttemptSkillScope(resolvedSkillScope);
        setUnfinishedAttempt(null);

        const legacy = legacyDraftKey(scope, effectiveSkillScope);
        clearDraft(legacy.level, legacy.id);

        if (currentAttemptId) {
          completeSimulacrumAttempt({
            status: "completed",
            attemptId: currentAttemptId,
            scope,
            scopeKey,
            skillScope: resolvedSkillScope,
            simulationMode: "anonymous",
            generatedId: finalAnonResult.generatedId,
            blueprintId: finalAnonResult.blueprintId,
            blueprintVersion: finalAnonResult.blueprintVersion,
            exam: currentExam,
            studentName: "",
            className: "",
            teacherName: "",
            submitStatus: "idle",
            submitMessage: null,
            verifiedResult: null,
            anonymousResult: finalAnonResult,
            completedAtMs: Date.now(),
          });
        }
      } catch {
        setAnonError(
          timedOut
            ? "Yêu cầu chấm bài quá thời gian phản hồi. Vui lòng kiểm tra kết nối mạng và thử lại."
            : "Mất kết nối khi chấm bài thi mô phỏng. Vui lòng thử lại.",
        );
      } finally {
        window.clearTimeout(timeoutId);
        anonInFlightRef.current = false;
        setAnonLoading(false);
      }
    },
    [scope, effectiveSkillScope, scopeKey],
  );

  const finishExam = useCallback(() => {
    if (submittedRef.current || !activeExam) {
      return;
    }

    if (simulationMode === "anonymous") {
      if (!anonymousSimulationToken) return;
      submittedRef.current = true;
      deadlineRef.current = null;
      setLeavePromptOpen(false);
      setPhase("submitted");
      void finishAnonymous(
        attemptId,
        activeExam,
        attemptSkillScope,
        anonymousSimulationToken,
        answers,
      );
      return;
    }

    if (!target || !rankedSessionToken) {
      return;
    }
    submittedRef.current = true;
    deadlineRef.current = null;
    setLeavePromptOpen(false);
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
    attemptId,
    attemptSkillScope,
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

  // Persist immutable completed snapshot & clear active attempt once backend confirms teacher submission.
  useEffect(() => {
    if (
      simulationMode === "teacher" &&
      activeExam &&
      attemptId &&
      verifiedResult &&
      (submitStatus === "saved-with-sheets" ||
        submitStatus === "saved-no-sheets" ||
        submitStatus === "sheets-failed")
    ) {
      const resolvedSkillScope: SkillScope = isSkillScope(
        verifiedResult.skillScope,
      )
        ? verifiedResult.skillScope
        : attemptSkillScope;
      const legacy = legacyDraftKey(scope, effectiveSkillScope);
      clearDraft(legacy.level, legacy.id);
      completeSimulacrumAttempt({
        status: "completed",
        attemptId,
        scope,
        scopeKey,
        skillScope: resolvedSkillScope,
        simulationMode: "teacher",
        generatedId: verifiedResult.generatedId,
        blueprintId: verifiedResult.blueprintId,
        blueprintVersion: verifiedResult.blueprintVersion,
        exam: activeExam,
        studentName,
        className,
        teacherName,
        submitStatus,
        submitMessage,
        verifiedResult: { ...verifiedResult, skillScope: resolvedSkillScope },
        anonymousResult: null,
        completedAtMs: Date.now(),
      });
      if (verifiedResult.rankedEligible) {
        notifyLeaderboardUpdated();
      }
    }
  }, [
    simulationMode,
    activeExam,
    attemptId,
    attemptSkillScope,
    verifiedResult,
    submitStatus,
    submitMessage,
    studentName,
    className,
    teacherName,
    scope,
    effectiveSkillScope,
    scopeKey,
  ]);

  const finishRef = useRef(finishExam);
  useEffect(() => {
    finishRef.current = finishExam;
  }, [finishExam]);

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

  // Persist immutable exam snapshot + individual attemptId + answers for F5 resume.
  useEffect(() => {
    if (phase !== "active" || !activeExam || !attemptId) return;
    if (simulationMode === "teacher" && (!target || !rankedSessionToken)) {
      return;
    }
    if (simulationMode === "anonymous" && !anonymousSimulationToken) {
      return;
    }
    const deadlineMs = deadlineRef.current ?? Date.now() + remainingSec * 1000;

    const record: SimulacrumActiveAttempt = {
      status: "active",
      attemptId,
      scope,
      scopeKey,
      skillScope: attemptSkillScope,
      simulationMode,
      generatedId: activeExam.id,
      blueprintId: availability.blueprint?.blueprintId ?? "",
      blueprintVersion: availability.blueprint?.version ?? 1,
      exam: activeExam,
      answers,
      deadlineMs,
      remainingSec,
      currentPartIndex,
      flaggedQuestionIds,
      studentName,
      className,
      teacherName,
      target,
      rankedSessionToken,
      anonymousSimulationToken,
      startedAtMs: startedAtMsRef.current || Date.now(),
      updatedAtMs: Date.now(),
    };
    latestActiveRecordRef.current = record;
    saveActiveSimulacrumAttempt(record);
  }, [
    phase,
    attemptId,
    scope,
    scopeKey,
    attemptSkillScope,
    simulationMode,
    activeExam,
    availability.blueprint?.blueprintId,
    availability.blueprint?.version,
    target,
    rankedSessionToken,
    anonymousSimulationToken,
    studentName,
    className,
    teacherName,
    answers,
    remainingSec,
    currentPartIndex,
    flaggedQuestionIds,
  ]);

  // Flush the latest active Simulacrum attempt synchronously on pagehide/backgrounding.
  useEffect(() => {
    if (phase !== "active") return;
    const flush = () => {
      if (latestActiveRecordRef.current) {
        saveActiveSimulacrumAttempt({
          ...latestActiveRecordRef.current,
          updatedAtMs: Date.now(),
        });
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
  }, [phase]);

  function handleStart(payload: RankedStartPayload) {
    const now = Date.now();
    const safeRemaining = Math.max(1, payload.remainingSec);
    const safePart = Math.min(
      Math.max(0, payload.currentPartIndex),
      Math.max(0, payload.exam.parts.length - 1),
    );
    const nextAttemptId =
      payload.resumedAttemptId ?? createSimulacrumAttemptId();
    const nextDeadlineMs =
      payload.resumedDeadlineMs ?? now + safeRemaining * 1000;
    const resolvedSkillScope: SkillScope = isSkillScope(
      payload.exam.ui?.skillScope,
    )
      ? payload.exam.ui.skillScope
      : effectiveSkillScope;

    submittedRef.current = false;
    deadlineRef.current = nextDeadlineMs;
    startedAtMsRef.current = now;
    reset();
    setRestoredTeacherResult(null);
    setAnonResult(null);
    setAnonError(null);
    setAnonLoading(false);
    setUnfinishedAttempt(null);
    setAttemptId(nextAttemptId);
    setAttemptSkillScope(resolvedSkillScope);
    setSimulationMode(payload.simulationMode);
    setGenerationPolicy(payload.generationPolicy ?? "default");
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
    setPhase("active");

    saveActiveSimulacrumAttempt({
      status: "active",
      attemptId: nextAttemptId,
      scope,
      scopeKey,
      skillScope: resolvedSkillScope,
      simulationMode: payload.simulationMode,
      generatedId: payload.exam.id,
      blueprintId: availability.blueprint?.blueprintId ?? "",
      blueprintVersion: availability.blueprint?.version ?? 1,
      exam: payload.exam,
      answers: payload.answers,
      deadlineMs: nextDeadlineMs,
      remainingSec: safeRemaining,
      currentPartIndex: safePart,
      flaggedQuestionIds: payload.flaggedQuestionIds,
      studentName: payload.studentName,
      className: payload.className,
      teacherName: payload.teacherName,
      target: payload.target,
      rankedSessionToken: payload.rankedSessionToken,
      anonymousSimulationToken: payload.anonymousSimulationToken,
      startedAtMs: now,
      updatedAtMs: now,
    });

    router.replace(buildRankedUrl(scope, effectiveSkillScope, nextAttemptId), {
      scroll: false,
    });
  }

  function handleDiscardDraft() {
    if (unfinishedAttempt) {
      discardSimulacrumAttempt(unfinishedAttempt.attemptId, scopeKey);
    }
    const legacy = legacyDraftKey(scope, effectiveSkillScope);
    clearDraft(legacy.level, legacy.id);
    setUnfinishedAttempt(null);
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

  const effectiveSubmitStatus =
    restoredTeacherResult?.submitStatus ?? submitStatus;
  const effectiveSubmitMessage =
    restoredTeacherResult?.submitMessage ?? submitMessage;
  const effectiveVerifiedResult =
    restoredTeacherResult?.verifiedResult ?? verifiedResult;

  if (restoring) {
    return (
      <div
        ref={shellRef}
        className="exam-shell flex min-h-screen flex-1 items-center justify-center px-4 py-10"
        data-category={scope.category}
      >
        <p className="font-mono text-xs tracking-[0.14em] text-hub-muted uppercase">
          Restoring session...
        </p>
      </div>
    );
  }

  return (
    <div
      ref={shellRef}
      className="exam-shell flex min-h-screen flex-1 flex-col"
      data-category={scope.category}
    >
      {phase === "start" || !activeExam ? (
        <RankedStartScreen
          scope={scope}
          skillScope={effectiveSkillScope}
          availability={availability}
          unfinishedAttempt={unfinishedAttempt}
          onStart={handleStart}
          onDiscardDraft={handleDiscardDraft}
        />
      ) : phase === "submitted" ? (
        <RankedResultScreen
          simulationMode={simulationMode}
          generationPolicy={generationPolicy}
          skillScope={attemptSkillScope}
          exam={activeExam}
          studentName={studentName}
          className={className}
          teacherName={teacherName}
          submitStatus={effectiveSubmitStatus}
          submitMessage={effectiveSubmitMessage}
          verifiedResult={effectiveVerifiedResult}
          anonymousResult={anonResult}
          anonymousLoading={anonLoading}
          anonymousError={anonError}
          onRetrySubmit={
            simulationMode === "anonymous"
              ? () =>
                  void finishAnonymous(
                    attemptId,
                    activeExam,
                    attemptSkillScope,
                    anonymousSimulationToken,
                    answers,
                  )
              : retry
          }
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
            isPracticeMode={simulationMode === "anonymous"}
            tabLockKey={attemptId ? `simulacrum:${attemptId}` : `simulacrum:${scopeKey}`}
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
