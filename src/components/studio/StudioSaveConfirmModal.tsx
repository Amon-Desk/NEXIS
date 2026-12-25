"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import SlideToConfirm, {
  type SlideToConfirmState,
} from "@/components/SlideToConfirm";
import type { CoordinateSaveOutcome } from "@/components/studio/useCoordinateEditor";
import SlideButton from "@/components/ui/SlideButton";
import { swissPanelClass } from "@/components/ui/swissStyles";

/** How long the success banner stays up before the modal closes itself. */
const SUCCESS_HOLD_MS = 2500;
/** How long the red error track stays before the slider re-arms. */
const ERROR_HOLD_MS = 2000;

interface StudioSaveConfirmModalProps {
  /** Runs the save; resolves once the API call settles. */
  onConfirm: () => Promise<CoordinateSaveOutcome>;
  /** Closes the modal without saving (also runs after a successful save). */
  onCancel: () => void;
}

/**
 * Slide-to-confirm guard shown before an exam file is overwritten. The teacher
 * drags the handle instead of typing a phrase, and the modal reports the save
 * outcome in place:
 *
 * - `idle` → `saving`: the handle parks and locks with a spinner.
 * - `success`: emerald track + check icon, confirmation banner, then closes.
 * - `error`: red track + the real API error, then resets to `idle` to retry.
 */
export default function StudioSaveConfirmModal({
  onConfirm,
  onCancel,
}: StudioSaveConfirmModalProps) {
  const [state, setState] = useState<SlideToConfirmState>("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const [banner, setBanner] = useState("");
  const closeTimer = useRef<number | null>(null);
  const resetTimer = useRef<number | null>(null);
  // Guards against a second slide landing before the `saving` render commits.
  const runningRef = useRef(false);

  useEffect(() => {
    return () => {
      if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
      if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
    };
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && state === "idle") onCancel();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onCancel, state]);

  const handleSlide = useCallback(async () => {
    if (state !== "idle" || runningRef.current) return;
    runningRef.current = true;
    setState("saving");
    setErrorMessage("");
    const outcome = await onConfirm();
    runningRef.current = false;

    if (outcome.ok) {
      setState("success");
      setBanner("Đã lưu thành công. Học sinh sẽ thấy thay đổi ở lần tải tiếp theo.");
      closeTimer.current = window.setTimeout(onCancel, SUCCESS_HOLD_MS);
      return;
    }

    setState("error");
    setErrorMessage(outcome.error);
    resetTimer.current = window.setTimeout(() => {
      resetTimer.current = null;
      setState("idle");
      setErrorMessage("");
    }, ERROR_HOLD_MS);
  }, [onCancel, onConfirm, state]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="save-exam-title"
        aria-describedby="save-exam-body"
        className={`${swissPanelClass} w-full max-w-md space-y-4 p-5 sm:p-6`}
      >
        <div className="space-y-2">
          <h2
            id="save-exam-title"
            className="text-lg font-semibold tracking-tight text-hub-text"
          >
            Lưu thay đổi cho đề này?
          </h2>
          <p id="save-exam-body" className="text-sm text-hub-muted">
            Thay đổi sẽ áp dụng cho mọi học sinh và giáo viên dùng đề này. Kéo
            thanh bên dưới để xác nhận lưu.
          </p>
        </div>

        {banner && (
          <p
            role="status"
            className="rounded-[2px] border border-emerald-500/50 bg-emerald-500/10 px-3 py-2 text-sm font-medium text-emerald-200"
          >
            {banner}
          </p>
        )}

        {state === "error" && errorMessage && (
          <p
            role="alert"
            className="rounded-[2px] border border-rose-500/50 bg-rose-500/10 px-3 py-2 text-sm font-medium text-rose-200"
          >
            {errorMessage}
          </p>
        )}

        <SlideToConfirm
          state={state}
          label="Kéo để lưu thay đổi"
          savingLabel="Đang lưu..."
          successLabel="Đã lưu thành công"
          errorLabel="Lưu thất bại, kéo để thử lại"
          groupLabel="Xác nhận lưu thay đổi đề thi"
          handleLabel="Kéo sang phải hoặc nhấn Enter để lưu thay đổi"
          onConfirm={() => void handleSlide()}
        />

        <div className="flex justify-end">
          <SlideButton
            type="button"
            variant="secondary"
            size="sm"
            arrow="none"
            disabled={state === "saving"}
            onClick={onCancel}
          >
            Huỷ
          </SlideButton>
        </div>
      </div>
    </div>
  );
}
