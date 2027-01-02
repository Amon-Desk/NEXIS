"use client";

import { useLocale } from "@/components/shared/LocaleContext";
import { focusRingClass } from "@/components/ui/styles";

interface QuestionFlagButtonProps {
  flagged: boolean;
  onToggle: () => void;
  questionLabel?: string;
}

export default function QuestionFlagButton({
  flagged,
  onToggle,
  questionLabel = "question",
}: QuestionFlagButtonProps) {
  const { t } = useLocale();

  return (
    <button
      type="button"
      aria-pressed={flagged}
      aria-label={
        flagged
          ? t.examChrome.flagRemove(questionLabel)
          : t.examChrome.flagAdd(questionLabel)
      }
      title={flagged ? t.examChrome.flagTitleRemove : t.examChrome.flagTitleAdd}
      onClick={onToggle}
      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors duration-150 active:translate-y-px ${focusRingClass} ${
        flagged
          ? "border-amber-400/70 bg-amber-400/15 text-amber-400 shadow-xs"
          : "border-transparent bg-transparent text-hub-muted/75 hover:border-hub-border hover:bg-hub-bg hover:text-hub-text"
      }`}
    >
      <FlagIcon filled={flagged} className="h-3.5 w-3.5" />
    </button>
  );
}

export function FlagIcon({
  filled = false,
  className = "h-3 w-3",
}: {
  filled?: boolean;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 12 12"
      className={className}
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={1.3}
      strokeLinecap="square"
      strokeLinejoin="miter"
    >
      <path d="M2.5 1.5v9M2.5 2h6.5l-1.5 2.5L9 7H2.5" />
    </svg>
  );
}
