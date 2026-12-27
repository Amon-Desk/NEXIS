"use client";

import { useEffect, useRef } from "react";
import { useLocale } from "@/components/shared/LocaleContext";
import SlideActionButton from "@/components/SlideActionButton";
import {
  swissFocusRing,
  swissMonoClass,
  swissPanelClass,
  swissTagWarnClass,
} from "@/components/ui/swissStyles";
import type { MissingPart } from "@/lib/answers";
import { useOverlayBackHandler } from "./useExamNavigationGuard";

interface SubmitCheckDialogProps {
  missingParts: MissingPart[];
  answeredCount: number;
  totalQuestions: number;
  onGoToPart: (index: number) => void;
  onConfirm: () => void;
  onClose: () => void;
}

export default function SubmitCheckDialog({
  missingParts,
  answeredCount,
  totalQuestions,
  onGoToPart,
  onConfirm,
  onClose,
}: SubmitCheckDialogProps) {
  const { t } = useLocale();
  const continueRef = useRef<HTMLButtonElement | null>(null);

  useOverlayBackHandler(true, onClose);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    continueRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  const hasMissing = missingParts.length > 0;

  return (
    <div
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center sm:p-6"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="submit-check-title"
        className={`${swissPanelClass} w-full max-w-md space-y-4 p-5 sm:p-6`}
      >
        <div className="space-y-1.5">
          <p
            className={`${swissMonoClass} text-[10px] tracking-[0.16em] ${
              hasMissing ? "text-amber-300" : "text-hub-accent"
            }`}
          >
            {t.examChrome.submitCheckKicker(answeredCount, totalQuestions)}
          </p>
          <h2
            id="submit-check-title"
            className="text-base font-semibold tracking-tight text-hub-text"
          >
            {hasMissing
              ? t.examChrome.submitCheckTitleMissing
              : t.examChrome.submitCheckTitleComplete}
          </h2>
          <p className="text-sm text-hub-muted">
            {t.examChrome.submitCheckBody(answeredCount, totalQuestions)}
          </p>
        </div>

        {hasMissing && (
          <ul className="max-h-[45vh] space-y-1.5 overflow-y-auto pr-0.5">
            {missingParts.map((part) => (
              <li key={part.index}>
                <button
                  type="button"
                  onClick={() => onGoToPart(part.index)}
                  className={`${swissFocusRing} flex w-full items-center justify-between gap-3 rounded-none border border-hub-border bg-hub-bg px-3 py-2.5 text-left transition-colors duration-150 hover:border-hub-accent/60 hover:bg-hub-surface-hover`}
                >
                  <span
                    className={`${swissMonoClass} text-xs font-medium tracking-[0.08em] text-hub-text`}
                  >
                    {t.examChrome.partLabel(part.index)}
                  </span>
                  <span className={swissTagWarnClass}>
                    {t.examChrome.submitCheckLeft(part.missing, part.total)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hub-border pt-4">
          <button
            ref={continueRef}
            type="button"
            onClick={onClose}
            className={`${swissFocusRing} inline-flex min-h-[44px] items-center justify-center rounded-none border border-hub-border bg-hub-bg px-3.5 font-mono text-[11px] font-medium tracking-[0.12em] text-hub-text uppercase transition-colors duration-150 hover:border-hub-accent hover:text-hub-accent sm:min-h-[36px]`}
          >
            {t.examChrome.submitCheckKeepWorking}
          </button>

          <SlideActionButton
            label={t.examChrome.submitCheckSlideLabel}
            groupLabel={t.examChrome.submitCheckSlideGroup}
            thumbLabel={t.examChrome.submitCheckSlideThumb}
            thumbTitle={t.examChrome.submitCheckSlideTitle}
            widthClass="w-44"
            tone="swiss"
            onComplete={onConfirm}
          />
        </div>
      </div>
    </div>
  );
}
