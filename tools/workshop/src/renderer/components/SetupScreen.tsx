import React, { useState } from "react";
import type { EnvReadinessReport, WorkshopSettings } from "../../shared/types.ts";

interface Props {
  settings: WorkshopSettings;
  envReport: EnvReadinessReport | null;
  checking: boolean;
  onSelectRepo: (repoPath: string) => Promise<void>;
  onRefreshEnv: () => Promise<void>;
  onContinue: () => Promise<void>;
}

export function SetupScreen({
  settings,
  envReport,
  checking,
  onSelectRepo,
  onRefreshEnv,
  onContinue,
}: Props) {
  const [manualPath, setManualPath] = useState(
    settings.repoPath || "D:\\nexis-project\\esl-exam-web",
  );

  const handleBrowse = async () => {
    const picked = await window.workshop.pickDirectory(
      "Select NEXIS Repository Directory (esl-exam-web)",
    );
    if (picked) {
      setManualPath(picked);
      await onSelectRepo(picked);
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        backgroundColor: "var(--bg)",
        backgroundImage:
          "radial-gradient(rgba(255, 255, 255, 0.04) 1px, transparent 1px)",
        backgroundSize: "24px 24px",
      }}
    >
      <div className="panel" style={{ width: "100%", maxWidth: 740 }}>
        <div className="panel-header" style={{ padding: "14px 18px" }}>
          <div>
            <div className="brand-kicker">NEXIS // INTERNAL PRODUCTION UTILITY</div>
            <div className="brand-title" style={{ fontSize: 17 }}>
              WORKSHOP INITIAL SETUP
            </div>
          </div>
          <span className="badge badge-cert">DESKTOP V1</span>
        </div>

        <div className="panel-body" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="field">
            <label className="field-label">NEXIS Repository Directory (esl-exam-web)</label>
            <div className="row">
              <input
                className="input input-mono"
                value={manualPath}
                onChange={(e) => setManualPath(e.target.value)}
                placeholder="D:\nexis-project\esl-exam-web"
              />
              <button type="button" className="btn" onClick={handleBrowse}>
                Browse...
              </button>
              <button
                type="button"
                className="btn btn-outline-accent"
                disabled={checking}
                onClick={() => void onSelectRepo(manualPath)}
              >
                {checking ? "Verifying..." : "Verify"}
              </button>
            </div>
            <div className="muted" style={{ fontSize: 11.5 }}>
              Workshop reuses the existing scripts, Authoring Kit, and local configuration in this repository without duplicating or exposing credentials.
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <span className="panel-title">Environment Readiness</span>
              <button
                type="button"
                className="btn btn-sm"
                disabled={checking}
                onClick={() => void onRefreshEnv()}
              >
                {checking ? "Checking..." : "Re-check"}
              </button>
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: 190 }}>Component</th>
                  <th style={{ width: 92 }}>Status</th>
                  <th>Detail</th>
                </tr>
              </thead>
              <tbody>
                {(envReport?.checks ?? []).map((item) => (
                  <tr key={item.id}>
                    <td style={{ fontWeight: 600 }}>{item.label}</td>
                    <td>
                      <span
                        className={`badge ${
                          item.status === "ok"
                            ? "badge-ok"
                            : item.status === "warn"
                              ? "badge-warn"
                              : "badge-error"
                        }`}
                      >
                        {item.status === "ok"
                          ? "READY"
                          : item.status === "warn"
                            ? "OPTIONAL"
                            : "MISSING"}
                      </span>
                    </td>
                    <td className="mono" style={{ fontSize: 11.5, color: "var(--muted)" }}>
                      {item.detail}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="row-between">
            <div className="mono muted" style={{ fontSize: 11 }}>
              Local workspace: {settings.workspaceDir}
            </div>
            <button
              type="button"
              className="btn btn-accent"
              disabled={!envReport?.repoValid}
              onClick={() => void onContinue()}
            >
              Open Workshop
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
