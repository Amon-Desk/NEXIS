import React, { useState } from "react";

export interface ConfirmDialogState {
  title: string;
  description: string;
  confirmLabel: string;
  showOverwriteOption?: boolean;
  duplicateCount?: number;
  onConfirm: (opts: { allowOverwrite: boolean }) => void;
}

interface Props {
  dialog: ConfirmDialogState | null;
  onClose: () => void;
}

export function ConfirmModal({ dialog, onClose }: Props) {
  const [allowOverwrite, setAllowOverwrite] = useState(false);

  if (!dialog) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card">
        <div className="modal-header">
          <span className="panel-title">{dialog.title}</span>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            ESC
          </button>
        </div>
        <div className="modal-body">
          <p style={{ margin: 0 }}>{dialog.description}</p>
          <div
            className="panel"
            style={{
              padding: "10px 12px",
              borderColor: "var(--warn)",
              background: "rgba(245, 158, 11, 0.06)",
            }}
          >
            <div className="mono" style={{ fontSize: 11, color: "var(--warn)" }}>
              SAFETY POLICY ENFORCED
            </div>
            <div style={{ fontSize: 12, marginTop: 4 }}>
              Newly imported examinations are registered as <code>status: "draft"</code>.
              Existing library exams are never overwritten unless explicitly authorized below.
              No git commit, push, publish, or deploy is performed.
            </div>
          </div>

          {dialog.showOverwriteOption && (dialog.duplicateCount ?? 0) > 0 && (
            <label
              className="row"
              style={{
                padding: "8px 10px",
                border: "1px solid var(--danger)",
                background: "rgba(239, 68, 68, 0.08)",
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={allowOverwrite}
                onChange={(e) => setAllowOverwrite(e.target.checked)}
              />
              <span style={{ fontSize: 12 }}>
                Explicitly authorize <code>--overwrite</code> for{" "}
                <strong>{dialog.duplicateCount}</strong> existing exam ID(s) in{" "}
                <code>data/exams/</code>
              </span>
            </label>
          )}
        </div>
        <div className="modal-footer">
          <button
            type="button"
            className="btn"
            onClick={() => {
              setAllowOverwrite(false);
              onClose();
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-accent"
            onClick={() => {
              const overwrite = allowOverwrite;
              setAllowOverwrite(false);
              dialog.onConfirm({ allowOverwrite: overwrite });
            }}
          >
            {dialog.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
