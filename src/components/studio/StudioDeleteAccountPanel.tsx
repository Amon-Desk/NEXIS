"use client";

import { useState, type FormEvent } from "react";
import {
  dangerButtonClass,
  inputClass,
  labelClass,
  secondaryButtonClass,
} from "@/components/ui/styles";

/** Exact phrase the teacher must type before the account is deleted. */
export const DELETE_CONFIRM_PHRASE = "CONFIRM";

interface StudioDeleteAccountPanelProps {
  /** True while the delete request is in flight. */
  deleting: boolean;
  /** Message from the last failed delete attempt, if any. */
  error: string;
  /** Runs when the teacher confirms with the exact phrase. */
  onConfirm: () => void;
  /** Closes the panel; the typed phrase is discarded. */
  onCancel: () => void;
}

/**
 * Inline confirmation panel for account deletion. The destructive button stays
 * disabled until the teacher types `CONFIRM` exactly.
 */
export default function StudioDeleteAccountPanel({
  deleting,
  error,
  onConfirm,
  onCancel,
}: StudioDeleteAccountPanelProps) {
  const [phrase, setPhrase] = useState("");
  const confirmed = phrase === DELETE_CONFIRM_PHRASE;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!confirmed || deleting) return;
    onConfirm();
  }

  function handleCancel() {
    setPhrase("");
    onCancel();
  }

  return (
    <div
      role="group"
      aria-label="Confirm account deletion"
      className="space-y-3 rounded-lg border border-rose-500/40 bg-rose-500/5 p-4"
    >
      <p className="text-sm text-rose-200">
        This is permanent. Your account and every saved submission will be
        deleted, and students will no longer be able to submit to you.
      </p>

      <form onSubmit={handleSubmit} noValidate className="space-y-3">
        <div className="space-y-1.5">
          <label htmlFor="settings-delete-confirm" className={labelClass}>
            Type{" "}
            <span className="font-mono font-semibold">CONFIRM</span> to delete
            your account
          </label>
          <input
            id="settings-delete-confirm"
            name="deleteConfirm"
            type="text"
            autoComplete="off"
            spellCheck={false}
            placeholder="CONFIRM"
            value={phrase}
            onChange={(event) => setPhrase(event.target.value)}
            className={`${inputClass} font-mono tracking-[0.2em] sm:max-w-xs`}
          />
        </div>

        {error && (
          <p role="alert" className="text-sm font-medium text-rose-400">
            {error}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleCancel}
            disabled={deleting}
            className={secondaryButtonClass}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!confirmed || deleting}
            className={dangerButtonClass}
          >
            {deleting ? "Deleting..." : "Delete account"}
          </button>
        </div>
      </form>
    </div>
  );
}
