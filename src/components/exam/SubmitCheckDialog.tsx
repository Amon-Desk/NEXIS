"use client";

import { useEffect, useRef } from "react";
import SlideActionButton from "@/components/SlideActionButton";
import {
  swissFocusRing,
  swissMonoClass,
  swissPanelClass,
  swissTagWarnClass,
} from "@/components/ui/swissStyles";
import type { MissingPart } from "@/lib/answers";

interface SubmitCheckDialogProps {
  /** Parts that still have unanswered points, in exam order. */
  missingParts: MissingPart[];
  answeredCount: number;
  totalQuestions: number;
  /** Closes the dialog and jumps to the chosen part. */
  onGoToPart: (index: number) => void;
  /** Final submission, triggered by the slide-to-confirm control. */
  onConfirm: () => void;
  onClose: () => void;
}

/** Title of the dialog, based on whether anything is still unanswered. */
function dialogTitle(missingParts: MissingPart[]): string {
  return missingParts.length > 0
    ? "You still have unanswered questions"
    : "You have answered every question";
}

/**
 * Submit check: lists the parts that still have open points so the student can
 * jump back, then submits only after the slide-to-confirm thumb is dragged.
 */
export default function SubmitCheckDialog({
  missingParts,
  answeredCount,
  totalQuestions,
  onGoToPart,
  onConfirm,
  onClose,
}: SubmitCheckDialogProps) {
  const continueRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    // Move focus into the dialog so Escape and Tab start here.
    continueRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const hasMissing = missingParts.length > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center sm:p-6">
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
            Submit check · {answeredCount}/{totalQuestions}
          </p>
          <h2
            id="submit-check-title"
            className="text-base font-semibold tracking-tight text-hub-text"
          >
            {dialogTitle(missingParts)}
          </h2>
          <p className="text-sm text-hub-muted">
            Answered {answeredCount}/{totalQuestions}. You can still go back and
            finish before you submit.
          </p>
        </div>

        {hasMissing && (
          <ul className="max-h-[45vh] space-y-1.5 overflow-y-auto pr-0.5">
            {missingParts.map((part) => (
              <li key={part.index}>
                <button
                  type="button"
                  onClick={() => onGoToPart(part.index)}
                  className={`${swissFocusRing} flex w-full items-center justify-between gap-3 rounded-[2px] border border-hub-border bg-hub-bg px-3 py-2.5 text-left transition-colors duration-150 hover:border-hub-accent/60 hover:bg-hub-surface-hover`}
                >
                  <span
                    className={`${swissMonoClass} text-xs font-medium tracking-[0.08em] text-hub-text`}
                  >
                    Part {part.index + 1}
                  </span>
                  <span className={swissTagWarnClass}>
                    {part.missing}/{part.total} left
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex items-center justify-between gap-3 border-t border-hub-border pt-4">
          <button
            ref={continueRef}
            type="button"
            onClick={onClose}
            className={`${swissFocusRing} inline-flex min-h-[36px] items-center justify-center rounded-[2px] border border-hub-border bg-hub-bg px-3.5 font-mono text-[11px] font-medium tracking-[0.12em] text-hub-text uppercase transition-colors duration-150 hover:border-hub-accent hover:text-hub-accent`}
          >
            Keep working
          </button>

          <SlideActionButton
            label="Slide to submit"
            groupLabel="Confirm submission"
            thumbLabel="Slide to submit"
            thumbTitle="Drag to the right to submit"
            widthClass="w-44"
            tone="swiss"
            onComplete={onConfirm}
          />
        </div>
      </div>
    </div>
  );
}