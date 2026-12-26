"use client";

import { useEffect, useState } from "react";
import SlideToConfirm, {
  type SlideToConfirmState,
} from "@/components/SlideToConfirm";
import SlideButton from "@/components/ui/SlideButton";
import { swissSubPanelClass } from "@/components/ui/swissStyles";

/** How long the red error track stays before the slider re-arms. */
const ERROR_HOLD_MS = 2000;

interface StudioDeleteAccountPanelProps {
  /** True while the delete request is in flight. */
  deleting: boolean;
  /** Message from the last failed delete attempt, if any. */
  error: string;
  /** Runs when the teacher slides the handle to the end. */
  onConfirm: () => void;
  /** Closes the panel without deleting anything. */
  onCancel: () => void;
}

/**
 * Inline confirmation panel for account deletion. A single click never deletes
 * anything: the teacher has to drag the slider across the track first, and the
 * failure message stays visible while the slider re-arms for another try.
 */
export default function StudioDeleteAccountPanel({
  deleting,
  error,
  onConfirm,
  onCancel,
}: StudioDeleteAccountPanelProps) {
  const [prevError, setPrevError] = useState<string | null>(error);
  const [flash, setFlash] = useState<"none" | "error">(() =>
    error ? "error" : "none",
  );

  if (prevError !== error) {
    setPrevError(error);
    if (error) {
      setFlash("error");
    }
  }

  // Blink the error track for a moment whenever a fresh failure lands, then
  // fall back to `idle` so the handle returns to the start and can be retried.
  useEffect(() => {
    if (!error || flash !== "error") return;
    const timer = window.setTimeout(() => setFlash("none"), ERROR_HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [error, flash]);

  const state: SlideToConfirmState = deleting
    ? "saving"
    : flash === "error"
      ? "error"
      : "idle";

  function handleConfirm() {
    if (deleting) return;
    onConfirm();
  }

  return (
    <div
      role="group"
      aria-label="Xác nhận xoá tài khoản"
      className={`${swissSubPanelClass} space-y-3 border-rose-500/40 bg-rose-500/5`}
    >
      <p className="text-sm text-rose-200">
        Thao tác này không hoàn tác được. Tài khoản cùng toàn bộ bài nộp đã lưu
        sẽ bị xoá, và học sinh sẽ không thể nộp bài cho bạn nữa.
      </p>

      {error && (
        <p role="alert" className="text-sm font-medium text-rose-400">
          {error}
        </p>
      )}

      <SlideToConfirm
        tone="danger"
        state={state}
        disabled={deleting}
        label="Kéo để xoá tài khoản"
        savingLabel="Đang xoá..."
        successLabel="Đã xoá tài khoản"
        errorLabel="Xoá thất bại, kéo để thử lại"
        groupLabel="Xác nhận xoá tài khoản"
        handleLabel="Kéo sang phải hoặc nhấn Enter để xoá tài khoản"
        onConfirm={handleConfirm}
      />

      <div className="flex justify-end">
        <SlideButton
          type="button"
          variant="secondary"
          size="sm"
          arrow="none"
          disabled={deleting}
          onClick={onCancel}
        >
          Huỷ
        </SlideButton>
      </div>
    </div>
  );
}
