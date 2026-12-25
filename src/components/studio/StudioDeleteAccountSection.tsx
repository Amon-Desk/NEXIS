"use client";

import { useState } from "react";
import StudioDeleteAccountPanel from "@/components/studio/StudioDeleteAccountPanel";
import SlideButton from "@/components/ui/SlideButton";
import { readApiError, STUDIO_NETWORK_ERROR } from "@/lib/studioClient";

const DELETE_FALLBACK_ERROR =
  "Không xoá được tài khoản. Vui lòng thử lại.";

interface StudioDeleteAccountSectionProps {
  /** Called once the account is deleted and the session is gone. */
  onDeleted: () => void;
}

/**
 * Danger zone at the bottom of the settings card. Nothing is deleted on a
 * single click: the panel asks the teacher to slide a confirm handle first.
 */
export default function StudioDeleteAccountSection({
  onDeleted,
}: StudioDeleteAccountSectionProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  /** Runs only from the confirmation panel, once the handle was slid. */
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
    <div className="space-y-3 border-t border-hub-border pt-4">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-hub-text">Xoá tài khoản</h3>
        <p className="text-xs text-hub-muted">
          Toàn bộ bài nộp đã lưu sẽ bị xoá và học sinh sẽ không thể nộp bài cho
          bạn nữa.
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
        <SlideButton variant="danger" size="sm" onClick={openConfirm}>
          Xoá tài khoản
        </SlideButton>
      )}
    </div>
  );
}
