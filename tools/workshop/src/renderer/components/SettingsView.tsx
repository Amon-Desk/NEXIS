import React, { useState } from "react";
import type { EnvReadinessReport, WorkshopSettings } from "../../shared/types.ts";

interface Props {
  settings: WorkshopSettings;
  envReport: EnvReadinessReport | null;
  checking: boolean;
  onUpdateSettings: (patch: Partial<WorkshopSettings>) => Promise<void>;
  onRefreshEnv: () => Promise<void>;
}

export function SettingsView({
  settings,
  envReport,
  checking,
  onUpdateSettings,
  onRefreshEnv,
}: Props) {
  const [repoPath, setRepoPath] = useState(settings.repoPath);
  const [workspaceDir, setWorkspaceDir] = useState(settings.workspaceDir);
  const [r2Bucket, setR2Bucket] = useState(settings.defaultR2Bucket);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleBrowseRepo = async () => {
    const picked = await window.workshop.pickDirectory(
      "Select NEXIS Repository Directory",
    );
    if (picked) {
      setRepoPath(picked);
      await onUpdateSettings({ repoPath: picked });
      setSavedMsg("Repository location updated.");
    }
  };

  const handleBrowseWorkspace = async () => {
    const picked = await window.workshop.pickDirectory(
      "Select Local Workshop Workspace Directory",
    );
    if (picked) {
      setWorkspaceDir(picked);
      await onUpdateSettings({ workspaceDir: picked });
      setSavedMsg("Workspace directory updated.");
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdateSettings({
      repoPath: repoPath.trim(),
      workspaceDir: workspaceDir.trim(),
      defaultR2Bucket: r2Bucket.trim() || "nexis-media",
    });
    setSavedMsg("Settings saved and environment re-verified.");
    window.setTimeout(() => setSavedMsg(null), 2600);
  };

  return (
    <div className="main-pane">
      <div className="view-header">
        <div>
          <h1 className="view-title">SETTINGS</h1>
          <div className="view-subtitle">
            Local NEXIS repository connection, isolated workspace path, and runtime readiness
          </div>
        </div>
        <button
          type="button"
          className="btn"
          disabled={checking}
          onClick={() => void onRefreshEnv()}
        >
          {checking ? "Checking..." : "Refresh Environment"}
        </button>
      </div>

      <div className="scroll-body" style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 960 }}>
        <form className="panel" onSubmit={(e) => void handleSave(e)}>
          <div className="panel-header">
            <span className="panel-title">Paths &amp; Pipeline Defaults</span>
            {savedMsg && (
              <span className="mono" style={{ fontSize: 11, color: "var(--cert)" }}>
                {savedMsg}
              </span>
            )}
          </div>
          <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="field">
              <label className="field-label">NEXIS Repository Directory</label>
              <div className="row">
                <input
                  className="input input-mono"
                  value={repoPath}
                  onChange={(e) => setRepoPath(e.target.value)}
                  placeholder="D:\nexis-project\esl-exam-web"
                />
                <button type="button" className="btn" onClick={() => void handleBrowseRepo()}>
                  Browse...
                </button>
              </div>
            </div>

            <div className="field">
              <label className="field-label">Isolated Local Workspace Directory</label>
              <div className="row">
                <input
                  className="input input-mono"
                  value={workspaceDir}
                  onChange={(e) => setWorkspaceDir(e.target.value)}
                />
                <button
                  type="button"
                  className="btn"
                  onClick={() => void handleBrowseWorkspace()}
                >
                  Browse...
                </button>
              </div>
              <div className="muted" style={{ fontSize: 11.5 }}>
                Stores persistent project manifests, copied source inputs, extracted text, AI Packs, authored JSON files, validation reports, and sanitized logs outside the NEXIS repo.
              </div>
            </div>

            <div className="field" style={{ maxWidth: 320 }}>
              <label className="field-label">Default Cloudflare R2 Bucket</label>
              <input
                className="input input-mono"
                value={r2Bucket}
                onChange={(e) => setR2Bucket(e.target.value)}
              />
            </div>

            <div className="row">
              <button type="submit" className="btn btn-accent">
                Save &amp; Verify
              </button>
            </div>
          </div>
        </form>

        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">Environment Readiness (Credentials Redacted)</span>
            <span className="mono muted" style={{ fontSize: 11 }}>
              Last checked: {envReport?.checkedAt?.slice(0, 19).replace("T", " ") ?? "—"}
            </span>
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 200 }}>Check</th>
                <th style={{ width: 96 }}>Status</th>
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
      </div>
    </div>
  );
}
