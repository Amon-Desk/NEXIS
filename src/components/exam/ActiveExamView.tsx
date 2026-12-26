"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import SlideButton from "@/components/ui/SlideButton";
import {
  countAnswered,
  countQuestions,
  findMissingParts,
  getPartProgress,
} from "@/lib/answers";
import { isBookFirstLayout, resolvePartLayout } from "@/lib/partLayout";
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
  onSubmit,
  onAnswerChange,
  onGoToPart,
  onToggleFlag,
}: ActiveExamViewProps) {
  const [submitOpen, setSubmitOpen] = useState(false);
  const [activeQuestionId, setActiveQuestionId] = useState<string | null>(null);
  const pendingScrollIdRef = useRef<string | null>(null);
  const closeSubmit = useCallback(() => setSubmitOpen(false), []);
  const requestSubmit = useCallback(() => setSubmitOpen(true), []);
  const confirmSubmit = useCallback(() => {
    setSubmitOpen(false);
    onSubmit();
  }, [onSubmit]);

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
  const audioSrc = part.audioPath ?? exam.audioPath;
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
    isPracticeMode,
    audioSrc,
    examHasAudio,
    bookFirst,
    onAnswerChange,
    onGoToPart,
    onToggleFlag,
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
        <ExamChromeRenderer chromeKey={chromeKey} footer={pager}>
          <PartContent
            part={part}
            answers={answers}
            onAnswerChange={onAnswerChange}
            footer={bookFirst ? pager : undefined}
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
