"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { secondaryButtonClass } from "@/components/ui/styles";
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
import { resolveExamChrome } from "./chrome/registry";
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
  /** Final submission; the submit check dialog already asked the student. */
  onSubmit: () => void;
  onAnswerChange: (questionId: string, value: UserAnswer) => void;
  onGoToPart: (index: number) => void;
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
  onSubmit,
  onAnswerChange,
  onGoToPart,
}: ActiveExamViewProps) {
  const [submitOpen, setSubmitOpen] = useState(false);
  const closeSubmit = useCallback(() => setSubmitOpen(false), []);
  const requestSubmit = useCallback(() => setSubmitOpen(true), []);
  const confirmSubmit = useCallback(() => {
    setSubmitOpen(false);
    onSubmit();
  }, [onSubmit]);

  if (!part) {
    return (
      <section className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-start gap-4 px-4 py-10 sm:px-6">
        <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
          {exam.title}
        </h1>
        <p className="text-zinc-400">This exam has no parts to work on yet.</p>
        <Link href="/" className={secondaryButtonClass}>
          ← Back to home
        </Link>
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
  const Chrome = resolveExamChrome(chromeKey);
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
    audioSrc,
    examHasAudio,
    bookFirst,
    onAnswerChange,
    onGoToPart,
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
        <Chrome footer={pager}>
          <PartContent
            part={part}
            answers={answers}
            onAnswerChange={onAnswerChange}
            footer={bookFirst ? pager : undefined}
          />
        </Chrome>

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
