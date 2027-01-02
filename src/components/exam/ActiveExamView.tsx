"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import SlideButton from "@/components/ui/SlideButton";
import {
  countAnswered,
  countQuestions,
  findMissingParts,
  getPartProgress,
} from "@/lib/answers";
import {
  isBookFirstLayout,
  resolvePartLayout,
  resolvePartSkillGroup,
} from "@/lib/partLayout";
import type {
  ExamData,
  ExamPart,
  UserAnswer,
  UserAnswersMap,
} from "@/types/exam";
import { ExamChromeRenderer } from "./chrome/registry";
import {
  ExamSessionProvider,
  type ExamSessionValue,
} from "./ExamSessionContext";
import PartContent, { examShellClass } from "./PartContent";
import { PartPager } from "./PartNav";
import SubmitCheckDialog from "./SubmitCheckDialog";
import {
  useConcurrentTabGuard,
  useOnlineStatus,
} from "./useExamNavigationGuard";

interface ActiveExamViewProps {
  exam: ExamData;
  /** Current part; `undefined` only for a malformed exam with no parts. */
  part: ExamPart | undefined;
  currentPartIndex: number;
  answers: UserAnswersMap;
  remainingSec: number;
  flaggedQuestionIds: string[];
  /** Strictly true only for anonymous Practice Mode sessions. */
  isPracticeMode: boolean;
  /** Optional storage key used to warn if another tab opens this same attempt. */
  tabLockKey?: string | null;
  /** Final submission; the submit check dialog already asked the student. */
  onSubmit: () => void;
  onAnswerChange: (questionId: string, value: UserAnswer) => void;
  onGoToPart: (index: number) => void;
  onToggleFlag: (questionId: string) => void;
}

/**
 * The running exam: publishes the session, resolves the chrome registered for
 * `exam.ui.chrome` (default chrome = two compact rows above one scrolling body)
 * and renders the active part inside it. `data-level` / `data-theme` / `data-chrome`
 * stay on the shell so a level, theme or chrome can be restyled from CSS only.
 */
export default function ActiveExamView({
  exam,
  part,
  currentPartIndex,
  answers,
  remainingSec,
  flaggedQuestionIds,
  isPracticeMode,
  tabLockKey = null,
  onSubmit,
  onAnswerChange,
  onGoToPart,
  onToggleFlag,
}: ActiveExamViewProps) {
  const [submitOpen, setSubmitOpen] = useState(false);
  const [activeQuestionId, setActiveQuestionId] = useState<string | null>(null);
  const [eliminatedByQuestion, setEliminatedByQuestion] = useState<
    Record<string, string[]>
  >({});
  const pendingScrollIdRef = useRef<string | null>(null);
  const isOnline = useOnlineStatus();
  const { conflictDetected, claimTab } = useConcurrentTabGuard(tabLockKey);
  const closeSubmit = useCallback(() => setSubmitOpen(false), []);
  const requestSubmit = useCallback(() => setSubmitOpen(true), []);
  const confirmSubmit = useCallback(() => {
    setSubmitOpen(false);
    onSubmit();
  }, [onSubmit]);

  const handleToggleEliminate = useCallback(
    (questionId: string, optionId: string) => {
      setEliminatedByQuestion((prev) => {
        const current = prev[questionId] ?? [];
        const exists = current.includes(optionId);
        const nextList = exists
          ? current.filter((id) => id !== optionId)
          : [...current, optionId];
        return { ...prev, [questionId]: nextList };
      });
    },
    [],
  );

  const handleAnswerChange = useCallback(
    (questionId: string, value: UserAnswer) => {
      setActiveQuestionId(questionId);
      if (typeof value === "string" && value) {
        setEliminatedByQuestion((prev) => {
          const current = prev[questionId];
          if (!current || !current.includes(value)) return prev;
          return {
            ...prev,
            [questionId]: current.filter((id) => id !== value),
          };
        });
      }
      onAnswerChange(questionId, value);
    },
    [onAnswerChange],
  );

  const scrollToQuestionElement = useCallback((questionId: string) => {
    const escaped =
      typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(questionId)
        : questionId.replace(/"/g, '\\"');
    const target = document.querySelector<HTMLElement>(
      `[data-question-id="${escaped}"]`,
    );
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      return true;
    }
    return false;
  }, []);

  useEffect(() => {
    const pendingId = pendingScrollIdRef.current;
    if (!pendingId) return;
    const frame = window.requestAnimationFrame(() => {
      if (scrollToQuestionElement(pendingId)) {
        pendingScrollIdRef.current = null;
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [currentPartIndex, part?.id, scrollToQuestionElement]);

  const handleJumpToQuestion = useCallback(
    (partIndex: number, questionId: string) => {
      setActiveQuestionId(questionId);
      if (partIndex === currentPartIndex) {
        if (!scrollToQuestionElement(questionId)) {
          pendingScrollIdRef.current = questionId;
        }
        return;
      }
      pendingScrollIdRef.current = questionId;
      onGoToPart(partIndex);
    },
    [currentPartIndex, onGoToPart, scrollToQuestionElement],
  );

  if (!part) {
    return (
      <section className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-start gap-4 px-4 py-10 sm:px-6">
        <h1 className="text-2xl font-bold tracking-tight text-hub-text">
          {exam.title}
        </h1>
        <p className="text-hub-muted">This exam has no parts to work on yet.</p>
        <SlideButton href="/" variant="secondary" size="md" arrow="left">
          Back to home
        </SlideButton>
      </section>
    );
  }

  const totalQuestions = countQuestions(exam);
  const answeredCount = countAnswered(exam, answers);
  const partProgress = exam.parts.map((item) => getPartProgress(item, answers));
  const missingParts = findMissingParts(exam, answers);
  const skillId = resolvePartSkillGroup(part).id;
  const isNonListeningSkill =
    skillId === "rw" ||
    skillId === "reading" ||
    skillId === "writing" ||
    skillId === "speaking";
  const audioSrc =
    part.audioPath ?? (isNonListeningSkill ? undefined : exam.audioPath);
  const examHasAudio =
    Boolean(exam.audioPath) ||
    exam.parts.some((item) => Boolean(item.audioPath));
  // Book-first sections scroll their own panes, so they need the full height.
  const bookFirst = isBookFirstLayout(resolvePartLayout(part), part);
  // Level and theme CSS hooks read from `data-level` / `data-theme` below.
  const theme = typeof exam.ui?.theme === "string" ? exam.ui.theme : undefined;
  // Chrome key from the exam JSON; unknown keys fall back to the default chrome.
  const chromeKey =
    typeof exam.ui?.chrome === "string" ? exam.ui.chrome : "default";
  const pager = (
    <PartPager
      parts={exam.parts}
      currentIndex={currentPartIndex}
      onSelect={onGoToPart}
    />
  );
  const session: ExamSessionValue = {
    exam,
    part,
    currentPartIndex,
    answers,
    remainingSec,
    totalQuestions,
    answeredCount,
    partProgress,
    missingParts,
    flaggedQuestionIds,
    activeQuestionId,
    eliminatedByQuestion,
    isPracticeMode,
    audioSrc,
    examHasAudio,
    bookFirst,
    onAnswerChange: handleAnswerChange,
    onGoToPart,
    onToggleFlag,
    onFocusQuestion: setActiveQuestionId,
    onToggleEliminate: handleToggleEliminate,
    onJumpToQuestion: handleJumpToQuestion,
    onRequestSubmit: requestSubmit,
  };

  function jumpToPart(index: number) {
    onGoToPart(index);
    setSubmitOpen(false);
  }

  return (
    <div
      className={`${examShellClass} exam-shell`}
      data-level={exam.level}
      data-theme={theme}
      data-chrome={chromeKey}
    >
      <ExamSessionProvider value={session}>
        {(!isOnline || conflictDetected) && (
          <div className="shrink-0 space-y-px border-b border-hub-border bg-hub-bg">
            {!isOnline && (
              <div
                role="status"
                className="exam-container flex items-center justify-between gap-2 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-200 sm:px-4"
              >
                <span>
                  Mất kết nối mạng — bài làm vẫn đang được lưu trên máy. Vui
                  lòng kết nối lại trước khi nộp bài.
                </span>
              </div>
            )}
            {conflictDetected && (
              <div
                role="alert"
                className="exam-container flex flex-wrap items-center justify-between gap-2 bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-200 sm:px-4"
              >
                <span>
                  Bài thi này đang được mở ở một tab khác. Chỉ nên làm bài trên
                  một tab để tránh ghi đè đáp án.
                </span>
                <button
                  type="button"
                  onClick={claimTab}
                  className="shrink-0 border border-rose-400/50 bg-hub-bg px-2.5 py-1 font-mono text-[10px] tracking-[0.08em] text-rose-200 uppercase hover:border-rose-300"
                >
                  Tiếp tục ở tab này
                </button>
              </div>
            )}
          </div>
        )}

        <ExamChromeRenderer
          chromeKey={chromeKey}
          footer={<div className="lg:hidden">{pager}</div>}
        >
          <PartContent
            part={part}
            answers={answers}
            onAnswerChange={handleAnswerChange}
            footer={bookFirst ? <div className="lg:hidden">{pager}</div> : undefined}
          />
        </ExamChromeRenderer>

        {submitOpen && (
          <SubmitCheckDialog
            missingParts={missingParts}
            answeredCount={answeredCount}
            totalQuestions={totalQuestions}
            onGoToPart={jumpToPart}
            onConfirm={confirmSubmit}
            onClose={closeSubmit}
          />
        )}
      </ExamSessionProvider>
    </div>
  );
}
