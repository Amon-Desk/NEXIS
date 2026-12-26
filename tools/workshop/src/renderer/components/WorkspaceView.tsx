import React, { useState } from "react";
import type {
  ActiveOperationInfo,
  ArtifactPreview,
  FileBucket,
  PipelineStageState,
  ProjectManifest,
  StageStatus,
} from "../../shared/types.ts";
import { ConfirmModal, type ConfirmDialogState } from "./ConfirmModal.tsx";
import { FolderIcon, PackageIcon, PlayIcon } from "./Icons.tsx";
import { OutputConsole } from "./OutputConsole.tsx";
import { ValidationPanel } from "./ValidationPanel.tsx";
import { VocabPreviewPanel } from "./VocabPreviewPanel.tsx";

interface Props {
  project: ProjectManifest;
  activeOp: ActiveOperationInfo;
  onProjectChange: (project: ProjectManifest) => void;
  onBackToProjects: () => void;
}

const STAGE_BADGE_MAP: Record<StageStatus, { cls: string; label: string }> = {
  waiting: { cls: "badge-muted", label: "WAITING" },
  ready: { cls: "badge-muted", label: "READY" },
  running: { cls: "badge-running", label: "RUNNING" },
  completed: { cls: "badge-ok", label: "COMPLETED" },
  requires_review: { cls: "badge-warn", label: "REQUIRES REVIEW" },
  failed: { cls: "badge-error", label: "FAILED" },
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function WorkspaceView({
  project,
  activeOp,
  onProjectChange,
  onBackToProjects,
}: Props) {
  const [centerTab, setCenterTab] = useState<"pipeline" | "validation" | "artifacts">(
    "pipeline",
  );
  const [dragOver, setDragOver] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "warn" | "error"; text: string } | null>(
    null,
  );
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [previewModal, setPreviewModal] = useState<ArtifactPreview | null>(null);

  const isRunning = activeOp.running;
  const isVocab = project.projectKind === "vocabulary";

  const flash = (tone: "ok" | "warn" | "error", text: string) => {
    setNotice({ tone, text });
  };

  const handleAddFiles = async (
    bucket: "pdfs" | "audio" | "keys" | "manifests" | "vocabSources",
  ) => {
    const filterMap = {
      pdfs: [{ name: "PDF Documents", extensions: ["pdf"] }],
      audio: [{ name: "Audio Files", extensions: ["mp3", "m4a", "wav", "ogg"] }],
      keys: [{ name: "Answer Keys", extensions: ["pdf", "txt", "md", "json"] }],
      manifests: [{ name: "Media Manifests", extensions: ["json"] }],
      vocabSources: [{ name: "Vocabulary Lists", extensions: ["csv", "xlsx", "json"] }],
    };
    const paths = await window.workshop.pickFiles({
      title: `Select ${bucket.toUpperCase()} files`,
      filters: filterMap[bucket],
      multi: true,
    });
    if (paths.length === 0) return;
    const updated = await window.workshop.addSourceFiles(project.id, bucket, paths);
    onProjectChange(updated);
    flash("ok", `Staged ${paths.length} file(s) into ${bucket}.`);
  };

  const handleImportAuthored = async (replaceFileName?: string) => {
    const paths = await window.workshop.pickFiles({
      title: replaceFileName
        ? `Replace ${replaceFileName}`
        : "Import Authored ExamData JSON or ZIP Package",
      filters: [
        { name: "ExamData JSON / ZIP", extensions: ["json", "zip"] },
      ],
      multi: !replaceFileName,
    });
    if (paths.length === 0) return;
    const res = await window.workshop.importAuthoredFiles(
      project.id,
      paths,
      replaceFileName,
    );
    onProjectChange(res.project);
    setCenterTab("validation");
    flash(
      res.project.validation && res.project.validation.invalidFiles > 0
        ? "warn"
        : "ok",
      `Imported ${res.importedFiles.length} authored file(s). Validation updated.`,
    );
  };

  const handleExportAiPack = async () => {
    try {
      const res = await window.workshop.exportAiPack(project.id);
      onProjectChange(res.project);
      flash(
        "ok",
        `Exported portable AI Pack (${res.includedFiles.length} files): ${res.relativePath}`,
      );
    } catch (err) {
      flash("error", (err as Error).message);
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const droppedFiles = Array.from(e.dataTransfer.files);
    if (droppedFiles.length === 0) return;

    const pdfs: string[] = [];
    const audio: string[] = [];
    const keys: string[] = [];
    const manifests: string[] = [];
    const authoredOrZip: string[] = [];
    const vocabSources: string[] = [];

    for (const f of droppedFiles) {
      const fullPath = window.workshop.getPathForFile(f);
      if (!fullPath) continue;
      const lower = f.name.toLowerCase();
      if (isVocab) {
        if (/\.(csv|xlsx|json)$/i.test(lower)) {
          vocabSources.push(fullPath);
        }
        continue;
      }
      if (lower.endsWith(".manifest.json")) {
        manifests.push(fullPath);
      } else if (lower.endsWith(".json") || lower.endsWith(".zip")) {
        authoredOrZip.push(fullPath);
      } else if (lower.endsWith(".pdf")) {
        if (/key|answer/i.test(lower)) keys.push(fullPath);
        else pdfs.push(fullPath);
      } else if (/\.(mp3|m4a|wav|ogg)$/i.test(lower)) {
        audio.push(fullPath);
      } else if (lower.endsWith(".txt") || lower.endsWith(".md")) {
        keys.push(fullPath);
      }
    }

    let latest = project;
    if (vocabSources.length) {
      latest = await window.workshop.addSourceFiles(
        project.id,
        "vocabSources",
        vocabSources,
      );
      setCenterTab("validation");
    }
    if (pdfs.length) latest = await window.workshop.addSourceFiles(project.id, "pdfs", pdfs);
    if (audio.length) latest = await window.workshop.addSourceFiles(project.id, "audio", audio);
    if (keys.length) latest = await window.workshop.addSourceFiles(project.id, "keys", keys);
    if (manifests.length)
      latest = await window.workshop.addSourceFiles(project.id, "manifests", manifests);
    if (authoredOrZip.length) {
      const res = await window.workshop.importAuthoredFiles(project.id, authoredOrZip);
      latest = res.project;
      setCenterTab("validation");
    }

    onProjectChange(latest);
    flash("ok", `Dropped ${droppedFiles.length} file(s) into isolated project workspace.`);
  };

  const executeStage = async (
    stage: PipelineStageState,
    opts?: { confirmed?: boolean; allowOverwrite?: boolean; dryRunOnly?: boolean },
  ) => {
    if (stage.requiresConfirmation && !opts?.confirmed && !opts?.dryRunOnly) {
      setConfirmDialog({
        title: `CONFIRM: ${stage.label.toUpperCase()}`,
        description:
          stage.confirmationWarning ||
          `Run "${stage.label}" against the connected NEXIS repository?`,
        confirmLabel: `Confirm & Run ${stage.label}`,
        showOverwriteOption:
          stage.id === "draft_import" || stage.id === "compile_or_import",
        duplicateCount: project.validation?.duplicateCount ?? 0,
        onConfirm: ({ allowOverwrite }) => {
          setConfirmDialog(null);
          void executeStage(stage, { confirmed: true, allowOverwrite });
        },
      });
      return;
    }

    const res = await window.workshop.runStage(project.id, stage.id, opts);
    onProjectChange(res.project);
    flash(res.ok ? "ok" : "error", res.message);
  };

  const handleRunRemaining = async () => {
    const res = await window.workshop.runRemainingEligible(project.id);
    onProjectChange(res.project);
    flash(res.requiresConfirmation ? "warn" : res.ok ? "ok" : "error", res.message);
  };

  const handleOpenPreview = async (relativePath: string) => {
    try {
      const data = await window.workshop.readArtifactPreview(project.id, relativePath);
      setPreviewModal(data);
    } catch (err) {
      flash("error", (err as Error).message);
    }
  };

  const allArtifacts = [
    ...project.files.vocabSources,
    ...project.files.aiPacks,
    ...project.files.extracted,
    ...project.files.media,
    ...project.files.manifests,
    ...project.files.authored,
  ];

  const sourceBuckets: Array<{
    key: "pdfs" | "audio" | "keys" | "manifests";
    label: string;
  }> = [
    { key: "pdfs", label: "Source PDFs" },
    { key: "audio", label: "Listening Audio" },
    { key: "keys", label: "Answer Keys" },
    { key: "manifests", label: "Media Manifests" },
  ];

  const handleRemoveFile = async (bucket: FileBucket, fileId: string) => {
    const updated = await window.workshop.removeProjectFile(project.id, bucket, fileId);
    onProjectChange(updated);
  };

  return (
    <div className="main-pane">
      {/* Top Project Header */}
      <div className="view-header">
        <div style={{ minWidth: 0 }}>
          <div className="row">
            <button
              type="button"
              className="btn btn-sm"
              onClick={onBackToProjects}
            >
              &larr; Projects
            </button>
            <h1 className="view-title" style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
              {project.name}
            </h1>
            <span
              className={`badge ${
                project.category === "school" ? "badge-school" : "badge-cert"
              }`}
            >
              {project.category === "school"
                ? `SCHOOL · G${project.grade ?? "?"} HK${project.semester ?? "?"}`
                : `CERTIFICATE · ${project.level.toUpperCase()}`}
            </span>
            {isVocab && <span className="badge badge-warn">VOCABULARY</span>}
          </div>
          <div className="view-subtitle">
            {isVocab
              ? `Set: ${project.vocabMeta?.setTitle || project.name}${project.vocabMeta?.unit ? ` · ${project.vocabMeta.unit}` : ""}${project.vocabMeta?.topic ? ` · ${project.vocabMeta.topic}` : ""}`
              : `${project.qualification} · adapter: ${project.bookAdapter}${project.sourceExamIds.length > 0 ? ` · IDs: ${project.sourceExamIds.join(", ")}` : ""}`}
          </div>
        </div>

        <div className="row">
          {isVocab ? (
            <button
              type="button"
              className="btn btn-accent"
              disabled={isRunning}
              onClick={() => void handleAddFiles("vocabSources")}
            >
              + ADD VOCAB FILE
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-outline-accent"
                disabled={isRunning}
                onClick={() => void handleExportAiPack()}
              >
                <PackageIcon /> EXPORT AI PACK
              </button>
              <button
                type="button"
                className="btn btn-accent"
                disabled={isRunning}
                onClick={() => void handleImportAuthored()}
              >
                IMPORT AUTHORED JSON
              </button>
            </>
          )}
          <button
            type="button"
            className="btn"
            disabled={isRunning}
            onClick={() => void handleRunRemaining()}
          >
            <PlayIcon /> Run Remaining
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => void window.workshop.openProjectFolder(project.id)}
          >
            <FolderIcon /> Folder
          </button>
        </div>
      </div>

      {notice && (
        <div
          className="row-between"
          style={{
            padding: "6px 18px",
            borderBottom: "1px solid var(--border)",
            background:
              notice.tone === "error"
                ? "rgba(239, 68, 68, 0.12)"
                : notice.tone === "warn"
                  ? "rgba(245, 158, 11, 0.1)"
                  : "rgba(0, 229, 153, 0.08)",
            fontSize: 12,
          }}
        >
          <span className="mono">{notice.text}</span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setNotice(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Workspace Body + Bottom Output Console */}
      <div className="workspace-body">
        <div className="workspace-columns">
          {/* Left Column: Dropzone + Sources + Authored Files */}
          <aside className="workspace-left">
            <div style={{ padding: 12, borderBottom: "1px solid var(--border)" }}>
              <div
                className={`dropzone ${dragOver ? "drag-over" : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => void handleDrop(e)}
              >
                <div className="mono" style={{ fontSize: 11, fontWeight: 700 }}>
                  DROP FILES HERE
                </div>
                <div className="muted" style={{ fontSize: 11, marginTop: 3 }}>
                  {isVocab
                    ? "Vocabulary .csv, .xlsx, or .json spreadsheets"
                    : project.category === "school"
                      ? "ExamData .json, .meta.json, or .zip packages"
                      : "PDFs, audio, answer keys, .manifest.json, or authored .json/.zip"}
                </div>
              </div>
            </div>

            {isVocab ? (
              <div style={{ borderBottom: "1px solid var(--border)", padding: "8px 12px" }}>
                <div className="row-between" style={{ marginBottom: 6 }}>
                  <span className="panel-title">
                    Vocabulary Sources ({project.files.vocabSources.length})
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={isRunning}
                    onClick={() => void handleAddFiles("vocabSources")}
                  >
                    + Add
                  </button>
                </div>
                {project.files.vocabSources.length === 0 ? (
                  <div className="muted" style={{ fontSize: 11 }}>
                    No CSV / XLSX / JSON files attached yet
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    {project.files.vocabSources.map((f) => (
                      <div
                        key={f.id}
                        className="row-between"
                        style={{
                          fontSize: 11.5,
                          padding: "3px 6px",
                          background: "var(--bg)",
                          border: "1px solid var(--border)",
                        }}
                      >
                        <button
                          type="button"
                          className="mono"
                          style={{
                            background: "none",
                            border: "none",
                            color: "var(--text)",
                            cursor: "pointer",
                            textAlign: "left",
                            padding: 0,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                          onClick={() => void handleOpenPreview(f.relativePath)}
                        >
                          {f.name}
                        </button>
                        <div className="row" style={{ gap: 4 }}>
                          <span className="mono muted" style={{ fontSize: 10 }}>
                            {formatBytes(f.sizeBytes)}
                          </span>
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ padding: "1px 5px", fontSize: 10 }}
                            disabled={isRunning}
                            onClick={() => void handleRemoveFile("vocabSources", f.id)}
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <>
            {project.category === "certificate" && (
              <div>
                {sourceBuckets.map((b) => {
                  const list = project.files[b.key];
                  return (
                    <div
                      key={b.key}
                      style={{ borderBottom: "1px solid var(--border)", padding: "8px 12px" }}
                    >
                      <div className="row-between" style={{ marginBottom: 6 }}>
                        <span className="panel-title">
                          {b.label} ({list.length})
                        </span>
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={isRunning}
                          onClick={() => void handleAddFiles(b.key)}
                        >
                          + Add
                        </button>
                      </div>
                      {list.length === 0 ? (
                        <div className="muted" style={{ fontSize: 11 }}>
                          None attached
                        </div>
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                          {list.map((f) => (
                            <div
                              key={f.id}
                              className="row-between"
                              style={{
                                fontSize: 11.5,
                                padding: "3px 6px",
                                background: "var(--bg)",
                                border: "1px solid var(--border)",
                              }}
                            >
                              <span
                                className="mono"
                                title={f.relativePath}
                                style={{
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                {f.name}
                              </span>
                              <div className="row" style={{ gap: 4 }}>
                                <span className="mono muted" style={{ fontSize: 10 }}>
                                  {formatBytes(f.sizeBytes)}
                                </span>
                                <button
                                  type="button"
                                  className="btn btn-sm"
                                  style={{ padding: "1px 5px", fontSize: 10 }}
                                  disabled={isRunning}
                                  onClick={() => void handleRemoveFile(b.key, f.id)}
                                >
                                  ×
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Authored JSON files */}
            <div style={{ borderBottom: "1px solid var(--border)", padding: "8px 12px" }}>
              <div className="row-between" style={{ marginBottom: 6 }}>
                <span className="panel-title">
                  Authored JSON ({project.files.authored.length})
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={isRunning}
                  onClick={() => void handleImportAuthored()}
                >
                  + Import
                </button>
              </div>
              {project.files.authored.length === 0 ? (
                <div className="muted" style={{ fontSize: 11 }}>
                  No authored ExamData JSON imported
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {project.files.authored.map((f) => (
                    <div
                      key={f.id}
                      className="row-between"
                      style={{
                        fontSize: 11.5,
                        padding: "3px 6px",
                        background: "var(--bg)",
                        border: "1px solid var(--border)",
                      }}
                    >
                      <button
                        type="button"
                        className="mono"
                        style={{
                          background: "none",
                          border: "none",
                          color: "var(--text)",
                          cursor: "pointer",
                          textAlign: "left",
                          padding: 0,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                        onClick={() => void handleOpenPreview(f.relativePath)}
                      >
                        {f.name}
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ padding: "1px 5px", fontSize: 10 }}
                        disabled={isRunning}
                        onClick={() => void handleRemoveFile("authored", f.id)}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* AI Packs */}
            <div style={{ padding: "8px 12px" }}>
              <div className="row-between" style={{ marginBottom: 6 }}>
                <span className="panel-title">
                  AI Packs ({project.files.aiPacks.length})
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={isRunning}
                  onClick={() => void handleExportAiPack()}
                >
                  Export
                </button>
              </div>
              {project.files.aiPacks.length === 0 ? (
                <div className="muted" style={{ fontSize: 11 }}>
                  No AI Packs generated yet
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {project.files.aiPacks.map((f) => (
                    <div
                      key={f.id}
                      className="row-between"
                      style={{
                        fontSize: 11,
                        padding: "4px 6px",
                        background: "var(--bg)",
                        border: "1px solid var(--border)",
                      }}
                    >
                      <span
                        className="mono"
                        style={{
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {f.name}
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ padding: "1px 6px", fontSize: 10 }}
                        onClick={() =>
                          void window.workshop.revealArtifact(project.id, f.relativePath)
                        }
                      >
                        Reveal
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
              </>
            )}
          </aside>

          {/* Center Column: Tabs (Pipeline Stages / Validation & Preview / Artifacts) */}
          <div className="workspace-center">
            <div className="tab-strip">
              <button
                type="button"
                className={`tab-btn ${centerTab === "pipeline" ? "active" : ""}`}
                onClick={() => setCenterTab("pipeline")}
              >
                Pipeline Stages ({project.stages.filter((s) => s.status === "completed").length}/
                {project.stages.length})
              </button>
              <button
                type="button"
                className={`tab-btn ${centerTab === "validation" ? "active" : ""}`}
                onClick={() => setCenterTab("validation")}
              >
                Validation &amp; Preview (
                {isVocab
                  ? (project.vocabReport?.totalRows ?? project.files.vocabSources.length)
                  : (project.validation?.totalFiles ?? project.files.authored.length)}
                )
              </button>
              <button
                type="button"
                className={`tab-btn ${centerTab === "artifacts" ? "active" : ""}`}
                onClick={() => setCenterTab("artifacts")}
              >
                Artifacts ({allArtifacts.length})
              </button>
            </div>

            <div style={{ flex: 1, overflow: "auto" }}>
              {centerTab === "pipeline" && (
                <div>
                  {/* Mandatory Text-First Policy Report Banner */}
                  {project.textFirstReport && (
                    <div
                      style={{
                        padding: "10px 14px",
                        borderBottom: "1px solid var(--border)",
                        background: "rgba(0, 229, 153, 0.05)",
                      }}
                    >
                      <div className="row-between">
                        <span className="mono" style={{ fontSize: 11, fontWeight: 700, color: "var(--cert)" }}>
                          TEXT-FIRST EXTRACTION REPORT — {project.textFirstReport.sourcePdf}
                        </span>
                        {project.textFirstReport.outputTextPath && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() =>
                              void handleOpenPreview(
                                project.textFirstReport!.outputTextPath!,
                              )
                            }
                          >
                            View text.txt
                          </button>
                        )}
                      </div>
                      <div className="mono" style={{ fontSize: 11.5, marginTop: 4 }}>
                        {project.textFirstReport.summary}
                      </div>
                      {project.textFirstReport.flaggedReviewPages.length > 0 && (
                        <div className="mono" style={{ fontSize: 11, color: "var(--warn)", marginTop: 3 }}>
                          Flagged for OCR / manual review: pages{" "}
                          {project.textFirstReport.flaggedReviewPages.slice(0, 20).join(", ")}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Stage Rows */}
                  {project.stages.map((stage, idx) => {
                    const badge = STAGE_BADGE_MAP[stage.status];
                    const isStageRunning =
                      activeOp.running &&
                      activeOp.projectId === project.id &&
                      activeOp.stageId === stage.id;

                    return (
                      <div
                        key={stage.id}
                        className={`stage-row ${isStageRunning ? "active-stage" : ""}`}
                      >
                        <div className="stage-index">
                          {String(idx + 1).padStart(2, "0")}
                        </div>
                        <div>
                          <div className="row" style={{ flexWrap: "wrap" }}>
                            <span style={{ fontWeight: 700, fontSize: 13 }}>
                              {stage.label}
                            </span>
                            <span className={`badge ${badge.cls}`}>{badge.label}</span>
                            {stage.requiresConfirmation && (
                              <span className="badge badge-muted">CONFIRMATION GATE</span>
                            )}
                            {stage.durationMs !== undefined && (
                              <span className="mono muted" style={{ fontSize: 10.5 }}>
                                {(stage.durationMs / 1000).toFixed(1)}s
                              </span>
                            )}
                          </div>
                          <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>
                            {stage.description}
                          </div>
                          {stage.manualNote && (
                            <div
                              className="mono"
                              style={{
                                fontSize: 11,
                                color: "var(--warn)",
                                marginTop: 4,
                              }}
                            >
                              NOTE: {stage.manualNote}
                            </div>
                          )}
                          {stage.summary && (
                            <div
                              className="mono"
                              style={{
                                fontSize: 11.5,
                                color:
                                  stage.status === "completed"
                                    ? "var(--cert)"
                                    : stage.status === "requires_review"
                                      ? "var(--warn)"
                                      : "var(--text)",
                                marginTop: 4,
                              }}
                            >
                              {stage.summary}
                            </div>
                          )}
                          {stage.errorMessage && (
                            <div
                              className="mono"
                              style={{
                                fontSize: 11.5,
                                color: "var(--danger)",
                                marginTop: 4,
                              }}
                            >
                              ERROR: {stage.errorMessage}
                            </div>
                          )}
                        </div>

                        <div className="row">
                          {(stage.id === "r2_upload_verify" ||
                            stage.id === "question_bank_sync") && (
                            <button
                              type="button"
                              className="btn btn-sm"
                              disabled={isRunning}
                              onClick={() =>
                                void executeStage(stage, { dryRunOnly: true })
                              }
                            >
                              Dry-Run
                            </button>
                          )}
                          <button
                            type="button"
                            className={`btn btn-sm ${
                              stage.status === "failed"
                                ? "btn-danger"
                                : stage.status === "ready" ||
                                    stage.status === "requires_review"
                                  ? "btn-outline-accent"
                                  : ""
                            }`}
                            disabled={isRunning}
                            onClick={() => void executeStage(stage)}
                          >
                            {stage.status === "failed"
                              ? "Retry"
                              : stage.status === "completed"
                                ? "Re-run"
                                : "Run"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {centerTab === "validation" &&
                (isVocab ? (
                  <VocabPreviewPanel
                    report={project.vocabReport}
                    running={isRunning}
                    onRunDryRun={() => {
                      const stage = project.stages.find((s) => s.id === "vocab_dry_run");
                      if (stage) void executeStage(stage, { dryRunOnly: true });
                    }}
                  />
                ) : (
                  <ValidationPanel
                    report={project.validation}
                    running={isRunning}
                    onRefreshValidation={async (runRepoDryRun) => {
                      const updated = await window.workshop.validateProjectAuthored(
                        project.id,
                        runRepoDryRun,
                      );
                      onProjectChange(updated);
                    }}
                    onReplaceFile={(fileName) => handleImportAuthored(fileName)}
                    onPreviewArtifact={handleOpenPreview}
                  />
                ))}

              {centerTab === "artifacts" && (
                <div style={{ padding: 14 }}>
                  {allArtifacts.length === 0 ? (
                    <div className="muted">No generated artifacts yet.</div>
                  ) : (
                    <div className="panel">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Bucket</th>
                            <th>Artifact Path</th>
                            <th>Size</th>
                            <th style={{ textAlign: "right" }}>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {allArtifacts.map((a) => (
                            <tr key={a.id}>
                              <td>
                                <span className="badge badge-muted">{a.bucket}</span>
                              </td>
                              <td className="mono" style={{ fontSize: 11.5 }}>
                                {a.relativePath}
                              </td>
                              <td className="mono muted" style={{ fontSize: 11 }}>
                                {formatBytes(a.sizeBytes)}
                              </td>
                              <td style={{ textAlign: "right" }}>
                                <div className="row" style={{ justifyContent: "flex-end" }}>
                                  {/\.(json|txt|md|log)$/i.test(a.name) && (
                                    <button
                                      type="button"
                                      className="btn btn-sm"
                                      onClick={() =>
                                        void handleOpenPreview(a.relativePath)
                                      }
                                    >
                                      Inspect
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="btn btn-sm"
                                    onClick={() =>
                                      void window.workshop.revealArtifact(
                                        project.id,
                                        a.relativePath,
                                      )
                                    }
                                  >
                                    Reveal
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Integrated Output Console */}
        <OutputConsole
          projectId={project.id}
          logs={project.consoleHistory}
          activeOp={activeOp}
          onCancelOp={async () => {
            await window.workshop.cancelActiveOperation();
          }}
          onClear={async () => {
            const updated = await window.workshop.clearConsoleHistory(project.id);
            onProjectChange(updated);
          }}
          onRevealArtifact={(rel) =>
            window.workshop.revealArtifact(project.id, rel)
          }
        />
      </div>

      {/* Explicit Confirmation Modal */}
      <ConfirmModal
        dialog={confirmDialog}
        onClose={() => setConfirmDialog(null)}
      />

      {/* Artifact Preview Modal */}
      {previewModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card modal-card-wide">
            <div className="modal-header">
              <span className="panel-title">{previewModal.relativePath}</span>
              <div className="row">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    void window.workshop.revealArtifact(
                      project.id,
                      previewModal.relativePath,
                    )
                  }
                >
                  Reveal in Explorer
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setPreviewModal(null)}
                >
                  Close
                </button>
              </div>
            </div>
            <div className="modal-body">
              {previewModal.kind === "binary" ? (
                <div className="muted mono">
                  Binary artifact ({formatBytes(previewModal.sizeBytes)}). Use "Reveal in Explorer" to open externally.
                </div>
              ) : (
                <>
                  <pre className="code-preview">{previewModal.content}</pre>
                  {previewModal.truncated && (
                    <div className="mono muted" style={{ fontSize: 11 }}>
                      Preview truncated at 128 KB. Reveal in Explorer to inspect full file.
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
