"use client";

import { useMemo } from "react";
import { useLocale } from "@/components/shared/LocaleContext";
import { focusRingClass } from "@/components/ui/styles";
import { swissActiveGlowClass } from "@/components/ui/swissStyles";
import { isAnswerFilled } from "@/lib/answers";
import { formatLocalNumber, questionPointCount } from "@/lib/imageScoring";
import {
  formatPartTabLabel,
  numberQuestions,
  resolvePartSkillGroup,
} from "@/lib/partLayout";
import type { ExamData, UserAnswersMap } from "@/types/exam";
import { FlagIcon } from "./QuestionFlagButton";

interface QuestionNavigatorProps {
  exam: ExamData;
  currentPartIndex: number;
  answers: UserAnswersMap;
  flaggedQuestionIds: string[];
  activeQuestionId: string | null;
  onJumpToQuestion: (partIndex: number, questionId: string) => void;
  /** Compact single-row mode showing only the active part's questions. */
  compact?: boolean;
  /** Embedded mode for the right-hand overview sidebar (no outer borders). */
  embedded?: boolean;
}

interface NavItem {
  questionId: string;
  partIndex: number;
  partNumber: number;
  partShortLabel: string;
  skillId: string;
  skillLabel: string;
  ordinal: number;
  label: string;
  answered: boolean;
  flagged: boolean;
  current: boolean;
}

interface NavGroup {
  key: string;
  label: string;
  items: NavItem[];
}

export default function QuestionNavigator({
  exam,
  currentPartIndex,
  answers,
  flaggedQuestionIds,
  activeQuestionId,
  onJumpToQuestion,
  compact = false,
  embedded = false,
}: QuestionNavigatorProps) {
  const { t } = useLocale();
  const flaggedSet = useMemo(
    () => new Set(flaggedQuestionIds),
    [flaggedQuestionIds],
  );

  const items = useMemo<NavItem[]>(() => {
    const result: NavItem[] = [];

    exam.parts.forEach((part, partIndex) => {
      const skill = resolvePartSkillGroup(part);
      const partShortLabel = formatPartTabLabel(
        part,
        t.examChrome.partLabel(partIndex),
      );
      const numbered = numberQuestions(part.questions);

      numbered.forEach(({ question, ordinal }, qIndex) => {
        const count = questionPointCount(question);
        const label = formatLocalNumber(ordinal, count);

        const isCurrent =
          activeQuestionId !== null
            ? activeQuestionId === question.id
            : partIndex === currentPartIndex && qIndex === 0;

        result.push({
          questionId: question.id,
          partIndex,
          partNumber: partIndex + 1,
          partShortLabel,
          skillId: skill.id,
          skillLabel: skill.label,
          ordinal,
          label,
          answered: isAnswerFilled(answers[question.id]),
          flagged: flaggedSet.has(question.id),
          current: isCurrent,
        });
      });
    });

    return result;
  }, [
    exam.parts,
    answers,
    flaggedSet,
    activeQuestionId,
    currentPartIndex,
    t.examChrome,
  ]);

  // Group by skill section (e.g. Reading & Writing 1–32, Listening 1–25) when
  // numbers are continuous within a skill; otherwise (YLE where every part
  // restarts at 1) group by part so duplicate "1..5" cells are clearly labeled.
  const groups = useMemo<NavGroup[]>(() => {
    if (compact) return [];

    // Check if any skill section contains duplicate display labels across parts.
    const seenBySkill = new Map<string, Set<string>>();
    const skillHasDuplicateNumbers = new Set<string>();
    for (const item of items) {
      let seen = seenBySkill.get(item.skillId);
      if (!seen) {
        seen = new Set<string>();
        seenBySkill.set(item.skillId, seen);
      }
      if (seen.has(item.label)) {
        skillHasDuplicateNumbers.add(item.skillId);
      } else {
        seen.add(item.label);
      }
    }

    const result: NavGroup[] = [];
    const byKey = new Map<string, NavGroup>();

    for (const item of items) {
      const splitByPart = skillHasDuplicateNumbers.has(item.skillId);
      const key = splitByPart ? `part-${item.partIndex}` : `skill-${item.skillId}`;
      const label = splitByPart ? item.partShortLabel : item.skillLabel;
      let group = byKey.get(key);
      if (!group) {
        group = { key, label, items: [] };
        byKey.set(key, group);
        result.push(group);
      }
      group.items.push(item);
    }

    return result;
  }, [compact, items]);

  const visibleItems = compact
    ? items.filter((item) => item.partIndex === currentPartIndex)
    : items;

  function renderNavButton(item: NavItem) {
    const stateTags = [
      item.partShortLabel,
      item.answered ? t.examChrome.navAnswered : t.examChrome.navUnanswered,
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
        className={`relative inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md px-1.5 font-mono text-[11px] tabular-nums transition-colors duration-150 sm:h-7 sm:min-h-0 sm:min-w-8 ${focusRingClass} ${cellTone}`}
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
  }

  return (
    <div
      aria-label={t.examChrome.navAria}
      className={
        embedded
          ? "space-y-2.5"
          : compact
            ? "shrink-0 border-b border-hub-border bg-hub-surface/90"
            : "shrink-0 border-b border-hub-border bg-hub-surface/95 shadow-lg"
      }
    >
      <div
        className={
          embedded
            ? "space-y-2.5"
            : `exam-container ${
                compact
                  ? "flex items-center gap-2 overflow-x-auto px-2.5 py-1.5 sm:px-6"
                  : "space-y-2 px-2 py-2.5 sm:px-4"
              }`
        }
      >
        {embedded && (
          <p className="font-sans text-[10px] font-semibold tracking-[0.06em] text-hub-muted uppercase">
            Questions
          </p>
        )}
        {compact && (
          <span className="shrink-0 font-sans text-[10px] font-semibold tracking-[0.06em] text-hub-muted uppercase">
            {t.examChrome.partLabel(currentPartIndex)}
          </span>
        )}
        {compact ? (
          <div className="flex shrink-0 items-center gap-1">
            {visibleItems.map(renderNavButton)}
          </div>
        ) : (
          <div className="space-y-2.5">
            {groups.map((group) => (
              <div key={group.key} className="space-y-1">
                {groups.length > 1 && (
                  <p className="font-mono text-[9px] font-semibold tracking-[0.08em] text-hub-muted/80 uppercase">
                    {group.label}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-1.5">
                  {group.items.map(renderNavButton)}
                </div>
              </div>
            ))}
          </div>
        )}

        {!compact && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-sans text-[11px] text-hub-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm border border-hub-border bg-hub-bg" />
              {t.examChrome.navUnanswered}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="relative inline-block h-2.5 w-2.5 rounded-sm border border-hub-accent/45 bg-hub-accent/15">
                <span className="absolute right-0 bottom-0 left-0 h-0.5 bg-hub-accent/70" />
              </span>
              {t.examChrome.navAnswered}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm border-2 border-hub-accent bg-hub-surface" />
              {t.examChrome.navCurrent}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex h-2.5 w-2.5 items-center justify-center rounded-sm bg-amber-400 text-zinc-950">
                <FlagIcon filled className="h-2 w-2" />
              </span>
              {t.examChrome.navFlagged}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
