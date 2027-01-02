"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { MissingPart, PartProgress } from "@/lib/answers";
import type {
  ExamData,
  ExamPart,
  UserAnswer,
  UserAnswersMap,
} from "@/types/exam";

/**
 * Exam Session Context
 *
 * Read-only snapshot of the running exam, published once by `ActiveExamView`
 * above the resolved exam chrome and the active part. Custom chrome components,
 * part layouts and row widgets read progress, audio and timer state through
 * `useExamSession()` instead of having props threaded down; every mutation
 * still flows back through the callbacks below, which belong to `ExamShell`.
 */

/** Everything a custom chrome or layout needs to know about the running exam. */
export interface ExamSessionValue {
  exam: ExamData;
  /** Current part; `undefined` only for a malformed exam with no parts. */
  part: ExamPart | undefined;
  currentPartIndex: number;
  answers: UserAnswersMap;
  remainingSec: number;
  totalQuestions: number;
  answeredCount: number;
  partProgress: PartProgress[];
  missingParts: MissingPart[];
  flaggedQuestionIds: string[];
  activeQuestionId: string | null;
  /** Option ids crossed out by the student via right-click (Answer Eliminator). */
  eliminatedByQuestion?: Record<string, string[]>;
  /** Strictly true only for anonymous Practice Mode sessions. */
  isPracticeMode: boolean;
  /** Audio of the active part, falling back to the exam-level track. */
  audioSrc: string | undefined;
  examHasAudio: boolean;
  /** True for layouts that scroll their own panes and need the full height. */
  bookFirst: boolean;
  onAnswerChange: (questionId: string, value: UserAnswer) => void;
  onGoToPart: (index: number) => void;
  onToggleFlag: (questionId: string) => void;
  onFocusQuestion?: (questionId: string) => void;
  onToggleEliminate?: (questionId: string, optionId: string) => void;
  onJumpToQuestion: (partIndex: number, questionId: string) => void;
  /** Opens the submit check dialog, which owns the final confirmation. */
  onRequestSubmit: () => void;
}

const ExamSessionContext = createContext<ExamSessionValue | null>(null);

interface ExamSessionProviderProps {
  value: ExamSessionValue;
  children: ReactNode;
}

/** Publishes the active exam session to the chrome and the exam body. */
export function ExamSessionProvider({
  value,
  children,
}: ExamSessionProviderProps) {
  return (
    <ExamSessionContext.Provider value={value}>
      {children}
    </ExamSessionContext.Provider>
  );
}

/** Running exam session; throws when used outside `ExamSessionProvider`. */
export function useExamSession(): ExamSessionValue {
  const session = useContext(ExamSessionContext);
  if (!session) {
    throw new Error("useExamSession must be used inside ExamSessionProvider.");
  }
  return session;
}

/** Optional exam session for shared components reused outside the active exam room. */
export function useOptionalExamSession(): ExamSessionValue | null {
  return useContext(ExamSessionContext);
}
