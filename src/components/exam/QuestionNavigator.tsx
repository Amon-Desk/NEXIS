"use client";

import { useMemo } from "react";
import { useLocale } from "@/components/shared/LocaleContext";
import { focusRingClass } from "@/components/ui/styles";
import { swissActiveGlowClass } from "@/components/ui/swissStyles";
import { isAnswerFilled } from "@/lib/answers";
import { formatLocalNumber, questionPointCount } from "@/lib/imageScoring";
import type { ExamData, UserAnswersMap } from "@/types/exam";
import { FlagIcon } from "./QuestionFlagButton";

interface QuestionNavigatorProps {
  exam: ExamData;
  currentPartIndex: number;
  answers: UserAnswersMap;
  flaggedQuestionIds: string[];
  activeQuestionId: string | null;
  onJumpToQuestion: (partIndex: number, questionId: string) => void;
}

interface NavItem {
  questionId: string;
  partIndex: number;
  partNumber: number;
  label: string;
  answered: boolean;
  flagged: boolean;
  current: boolean;
}

export default function QuestionNavigator({
  exam,
  currentPartIndex,
  answers,
  flaggedQuestionIds,
  activeQuestionId,
  onJumpToQuestion,
}: QuestionNavigatorProps) {
  const { t } = useLocale();
  const flaggedSet = useMemo(
    () => new Set(flaggedQuestionIds),
    [flaggedQuestionIds],
  );

  const items = useMemo<NavItem[]>(() => {
    const result: NavItem[] = [];
    let runningNumber = 1;

    exam.parts.forEach((part, partIndex) => {
      part.questions.forEach((question, qIndex) => {
        const count = questionPointCount(question);
        const label = formatLocalNumber(runningNumber, count);
        runningNumber += count;

        const isCurrent =
          activeQuestionId !== null
            ? activeQuestionId === question.id
            : partIndex === currentPartIndex && qIndex === 0;

        result.push({
          questionId: question.id,
          partIndex,
          partNumber: partIndex + 1,
          label,
          answered: isAnswerFilled(answers[question.id]),
          flagged: flaggedSet.has(question.id),
          current: isCurrent,
        });
      });
    });

    return result;
  }, [exam.parts, answers, flaggedSet, activeQuestionId, currentPartIndex]);

  return (
    <div
      aria-label={t.examChrome.navAria}
      className="shrink-0 border-b border-hub-border bg-hub-surface/95"
    >
      <div className="exam-container space-y-2 px-2 py-2.5 sm:px-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {items.map((item) => {
            const stateTags = [
              t.examChrome.partLabel(item.partNumber - 1),
              item.answered
                ? t.examChrome.navAnswered
                : t.examChrome.navUnanswered,
              item.flagged ? t.examChrome.navFlagged : "",
              item.current ? t.examChrome.navCurrent : "",
            ]
              .filter(Boolean)
              .join(" · ");

            const cellTone = item.current
              ? `border-2 border-hub-accent font-bold text-hub-accent ${swissActiveGlowClass} ${
                  item.answered ? "bg-hub-accent/20" : "bg-hub-surface"
                }`
              : item.answered
                ? "border border-hub-accent/45 bg-hub-accent/15 text-hub-text hover:border-hub-accent"
                : "border border-hub-border bg-hub-bg text-hub-muted hover:border-hub-muted/60 hover:text-hub-text";

            return (
              <button
                key={item.questionId}
                type="button"
                onClick={() => onJumpToQuestion(item.partIndex, item.questionId)}
                aria-current={item.current ? "step" : undefined}
                aria-label={t.examChrome.navQuestionAria(item.label, stateTags)}
                title={t.examChrome.navQuestionAria(item.label, stateTags)}
                className={`relative inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-none px-1.5 font-mono text-[11px] tabular-nums transition-colors duration-150 sm:h-7 sm:min-h-0 sm:min-w-8 ${focusRingClass} ${cellTone}`}
              >
                <span>{item.label}</span>

                {item.answered && !item.current && (
                  <span
                    aria-hidden="true"
                    className="absolute right-1 bottom-0.5 left-1 h-0.5 bg-hub-accent/70"
                  />
                )}

                {item.flagged && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-px -right-px flex h-3 w-3 items-center justify-center bg-amber-400 text-zinc-950"
                  >
                    <FlagIcon filled className="h-2 w-2" />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[10px] text-hub-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 border border-hub-border bg-hub-bg" />
            {t.examChrome.navUnanswered}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="relative inline-block h-2.5 w-2.5 border border-hub-accent/45 bg-hub-accent/15">
              <span className="absolute right-0 bottom-0 left-0 h-0.5 bg-hub-accent/70" />
            </span>
            {t.examChrome.navAnswered}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 border-2 border-hub-accent bg-hub-surface" />
            {t.examChrome.navCurrent}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-2.5 w-2.5 items-center justify-center bg-amber-400 text-zinc-950">
              <FlagIcon filled className="h-2 w-2" />
            </span>
            {t.examChrome.navFlagged}
          </span>
        </div>
      </div>
    </div>
  );
}
