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
      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-none border transition-colors duration-150 ${focusRingClass} ${
        flagged
          ? "border-amber-400/70 bg-amber-400/15 text-amber-300"
          : "border-hub-border bg-hub-bg text-hub-muted hover:border-hub-muted/60 hover:text-hub-text"
      }`}
    >
      <FlagIcon filled={flagged} />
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
