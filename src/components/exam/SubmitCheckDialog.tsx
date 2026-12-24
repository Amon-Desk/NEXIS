"use client";

import { useEffect, useRef } from "react";
import SlideActionButton from "@/components/SlideActionButton";
import { secondaryButtonClass } from "@/components/ui/styles";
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
    ? "Bạn còn câu chưa làm"
    : "Bạn đã làm hết các câu";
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
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="submit-check-title"
        className="w-full max-w-md space-y-4 rounded-xl border border-zinc-800 bg-zinc-900 p-4 shadow-lg shadow-black/40 sm:p-5"
      >
        <div className="space-y-1">
          <h2
            id="submit-check-title"
            className="text-base font-semibold text-zinc-100"
          >
            {dialogTitle(missingParts)}
          </h2>
          <p className="text-sm text-zinc-400">
            Đã làm {answeredCount}/{totalQuestions} câu. Bạn vẫn có thể quay lại
            làm tiếp trước khi nộp.
          </p>
        </div>

        {hasMissing && (
          <ul className="space-y-2">
            {missingParts.map((part) => (
              <li key={part.index}>
                <button
                  type="button"
                  onClick={() => onGoToPart(part.index)}
                  className={`${secondaryButtonClass} w-full justify-between text-sm`}
                >
                  <span>Phần {part.index + 1}</span>
                  <span className="font-mono text-xs tabular-nums text-amber-300">
                    còn {part.missing}/{part.total} câu
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex items-center justify-between gap-3 border-t border-zinc-800 pt-4">
          <button
            ref={continueRef}
            type="button"
            onClick={onClose}
            className={`${secondaryButtonClass} text-sm`}
          >
            Làm tiếp
          </button>

          <SlideActionButton
            label="Trượt để nộp"
            groupLabel="Xác nhận nộp bài"
            thumbLabel="Trượt để nộp bài"
            thumbTitle="Kéo sang phải để nộp bài"
            widthClass="w-40"
            onComplete={onConfirm}
          />
        </div>
      </div>
    </div>
  );
}