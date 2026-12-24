"use client";

import { useState } from "react";
import StudioDeleteAccountPanel from "@/components/studio/StudioDeleteAccountPanel";
import { dangerButtonClass } from "@/components/ui/styles";
import { readApiError, STUDIO_NETWORK_ERROR } from "@/lib/studioClient";

const DELETE_FALLBACK_ERROR = "Could not delete the account. Please try again.";

interface StudioDeleteAccountSectionProps {
  /** Called once the account is deleted and the session is gone. */
  onDeleted: () => void;
}

/**
 * Danger zone at the bottom of the settings card. Nothing is deleted on a
 * single click: the panel asks the teacher to type `CONFIRM` first.
 */
export default function StudioDeleteAccountSection({
  onDeleted,
}: StudioDeleteAccountSectionProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  /** Runs only from the confirmation panel, once `CONFIRM` was typed. */
  async function handleDelete() {
    if (deleting) return;

    setError("");
    setDeleting(true);
    try {
      const response = await fetch("/api/studio/me", { method: "DELETE" });
      if (!response.ok) {
        setError(await readApiError(response, DELETE_FALLBACK_ERROR));
        return;
      }
      setConfirmOpen(false);
      onDeleted();
    } catch {
      setError(STUDIO_NETWORK_ERROR);
    } finally {
      setDeleting(false);
    }
  }

  function openConfirm() {
    setError("");
    setConfirmOpen(true);
  }

  function closeConfirm() {
    setError("");
    setConfirmOpen(false);
  }

  return (
    <div className="space-y-3 border-t border-zinc-800 pt-4">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-zinc-200">Delete account</h3>
        <p className="text-xs text-zinc-500">
          All saved submissions will be deleted and students will no longer be
          able to submit to you.
        </p>
      </div>

      {confirmOpen ? (
        <StudioDeleteAccountPanel
          deleting={deleting}
          error={error}
          onConfirm={handleDelete}
          onCancel={closeConfirm}
        />
      ) : (
        <button
          type="button"
          onClick={openConfirm}
          className={dangerButtonClass}
        >
          Delete account
        </button>
      )}
    </div>
  );
}
