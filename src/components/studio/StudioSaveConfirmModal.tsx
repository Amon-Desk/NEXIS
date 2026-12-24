"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  cardClass,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/ui/styles";

/** Phrase the teacher must type before an exam file is overwritten. */
export const SAVE_CONFIRM_PHRASE = "confirm";

interface StudioSaveConfirmModalProps {
  /** Runs once the teacher typed the phrase and confirmed. */
  onConfirm: () => void;
  /** Closes the modal without saving; the typed phrase is discarded. */
  onCancel: () => void;
}

/**
 * Modal guard shown before an exam file is overwritten. The confirm button
 * stays disabled until the teacher types `confirm` (trimmed, any case).
 */
export default function StudioSaveConfirmModal({
  onConfirm,
  onCancel,
}: StudioSaveConfirmModalProps) {
  const [phrase, setPhrase] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const confirmed = phrase.trim().toLowerCase() === SAVE_CONFIRM_PHRASE;

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onCancel();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onCancel]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!confirmed) return;
    onConfirm();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="save-exam-title"
        aria-describedby="save-exam-body"
        className={`${cardClass} w-full max-w-md space-y-4 p-5 sm:p-6`}
      >
        <div className="space-y-2">
          <h2
            id="save-exam-title"
            className="text-lg font-semibold text-zinc-100"
          >
            Save changes to this exam?
          </h2>
          <p id="save-exam-body" className="text-sm text-zinc-400">
            Your changes will affect all students and teachers using this exam.
            Are you sure you want to continue?
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="save-exam-confirm" className={labelClass}>
              Type{" "}
              <span className="font-mono font-semibold text-emerald-300">
                &quot;confirm&quot;
              </span>{" "}
              to proceed.
            </label>
            <input
              ref={inputRef}
              id="save-exam-confirm"
              name="saveConfirm"
              type="text"
              autoComplete="off"
              spellCheck={false}
              placeholder="confirm"
              value={phrase}
              onChange={(event) => setPhrase(event.target.value)}
              className={`${inputClass} font-mono tracking-[0.2em]`}
            />
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={onCancel}
              className={secondaryButtonClass}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!confirmed}
              className={primaryButtonClass}
            >
              Save changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
