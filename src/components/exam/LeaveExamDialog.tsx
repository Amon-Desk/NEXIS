"use client";

import { useEffect, useRef } from "react";
import {
  swissFocusRing,
  swissMonoClass,
  swissPanelClass,
} from "@/components/ui/swissStyles";
import { useOverlayBackHandler } from "./useExamNavigationGuard";

interface LeaveExamDialogProps {
  onStay: () => void;
  onConfirmLeave: () => void;
}

/**
 * Confirmation modal triggered only when a student presses browser/system Back
 * during an active exam with no image viewer or other overlay open.
 */
export default function LeaveExamDialog({
  onStay,
  onConfirmLeave,
}: LeaveExamDialogProps) {
  const stayRef = useRef<HTMLButtonElement | null>(null);

  useOverlayBackHandler(true, onStay);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    stayRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onStay();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onStay]);

  return (
    <div
      onClick={(event) => {
        if (event.target === event.currentTarget) onStay();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center sm:p-6"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="leave-exam-title"
        className={`${swissPanelClass} w-full max-w-md space-y-4 p-5 sm:p-6`}
      >
        <div className="space-y-1.5">
          <p
            className={`${swissMonoClass} text-[10px] tracking-[0.16em] text-amber-300 uppercase`}
          >
            Đang làm bài thi
          </p>
          <h2
            id="leave-exam-title"
            className="text-base font-semibold tracking-tight text-hub-text"
          >
            Bạn có muốn rời khỏi bài thi không?
          </h2>
          <p className="text-sm leading-relaxed text-hub-muted">
            Câu trả lời của bạn đã được lưu tạm trên thiết bị này. Đồng hồ vẫn
            tiếp tục tính giờ đối với bài thi chính thức.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-hub-border pt-4">
          <button
            ref={stayRef}
            type="button"
            onClick={onStay}
            className={`${swissFocusRing} inline-flex min-h-[44px] flex-1 items-center justify-center rounded-none border border-hub-accent bg-hub-accent px-4 font-mono text-xs font-semibold tracking-[0.1em] text-hub-accent-fg uppercase transition-colors hover:border-hub-text hover:bg-hub-text sm:flex-none`}
          >
            Tiếp tục làm bài
          </button>

          <button
            type="button"
            onClick={onConfirmLeave}
            className={`${swissFocusRing} inline-flex min-h-[44px] flex-1 items-center justify-center rounded-none border border-rose-500/60 bg-hub-bg px-4 font-mono text-xs font-medium tracking-[0.1em] text-rose-300 uppercase transition-colors hover:border-rose-400 hover:bg-rose-500/10 sm:flex-none`}
          >
            Rời bài thi
          </button>
        </div>
      </div>
    </div>
  );
}
