import React, { useState } from "react";
import type { ExamPreviewItem, ValidationReport } from "../../shared/types.ts";

interface Props {
  report?: ValidationReport;
  running: boolean;
  onRefreshValidation: (runRepoDryRun: boolean) => Promise<void>;
  onReplaceFile: (fileName: string) => Promise<void>;
  onPreviewArtifact: (relativePath: string) => Promise<void>;
}

export function ValidationPanel({
  report,
  running,
  onRefreshValidation,
  onReplaceFile,
  onPreviewArtifact,
}: Props) {
  const [expandedFile, setExpandedFile] = useState<string | null>(null);

  if (!report || report.totalFiles === 0) {
    return (
      <div className="panel-body">
        <div className="panel" style={{ padding: 18 }}>
          <div className="panel-title" style={{ marginBottom: 6 }}>
            NO AUTHORED EXAMDATA FILES YET
          </div>
          <div className="muted" style={{ fontSize: 12 }}>
            Drop ExamData <code>.json</code> files, companion <code>.meta.json</code> files, or a <code>.zip</code> package into Source Files, or click <strong>IMPORT AUTHORED JSON</strong> to validate and preview exams before import.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: 14, display: "flex", flexDirection: "column", gap: 12 }}>
      {/* Summary Strip */}
      <div className="row-between">
        <div className="row" style={{ flexWrap: "wrap" }}>
          <span className="badge badge-muted">EXAMS: {report.totalFiles}</span>
          <span className="badge badge-ok">VALID: {report.validFiles}</span>
          {report.invalidFiles > 0 && (
            <span className="badge badge-error">INVALID: {report.invalidFiles}</span>
          )}
          {report.duplicateCount > 0 && (
            <span className="badge badge-warn">DUPLICATES: {report.duplicateCount}</span>
          )}
          <span className="badge badge-muted">WARNINGS: {report.warningCount}</span>
          {report.dryRunExecuted && (
            <span className={`badge ${report.dryRunPassed ? "badge-ok" : "badge-error"}`}>
              DRY-RUN: {report.dryRunPassed ? "PASS" : "FAILED"}
            </span>
          )}
        </div>
        <div className="row">
          <button
            type="button"
            className="btn btn-sm"
            disabled={running}
            onClick={() => void onRefreshValidation(false)}
          >
            Re-inspect JSON
          </button>
          <button
            type="button"
            className="btn btn-sm btn-outline-accent"
            disabled={running}
            onClick={() => void onRefreshValidation(true)}
          >
            Run Repo Dry-Run
          </button>
        </div>
      </div>

      {/* Preview Table */}
      <div className="panel" style={{ overflow: "auto" }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Exam ID &amp; Title</th>
              <th>Scope</th>
              <th>Structure</th>
              <th>Answers</th>
              <th>Media</th>
              <th>Metadata</th>
              <th>Status</th>
              <th style={{ textAlign: "right" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {report.items.map((item: ExamPreviewItem) => {
              const isExpanded = expandedFile === item.fileName;
              const hasIssues =
                item.errors.length > 0 ||
                item.warnings.length > 0 ||
                item.manualReviewReasons.length > 0;
              return (
                <React.Fragment key={item.relativePath}>
                  <tr>
                    <td>
                      <div className="mono" style={{ fontWeight: 700 }}>
                        {item.examId}
                      </div>
                      <div style={{ fontSize: 11.5, color: "var(--muted)" }}>
                        {item.title}
                      </div>
                      <div className="mono" style={{ fontSize: 10.5, color: "var(--muted-dim)" }}>
                        {item.fileName}
                      </div>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          item.category === "school" ? "badge-school" : "badge-cert"
                        }`}
                      >
                        {item.level}
                      </span>
                      {item.templateId && (
                        <div className="mono muted" style={{ fontSize: 10, marginTop: 3 }}>
                          {item.templateId}
                        </div>
                      )}
                      {item.category === "school" && (
                        <div className="mono muted" style={{ fontSize: 11, marginTop: 3 }}>
                          G{item.grade ?? "?"} · HK{item.semester ?? "?"}
                        </div>
                      )}
                    </td>
                    <td className="mono" style={{ fontSize: 11.5 }}>
                      <div>{item.partCount} parts</div>
                      <div className="muted">
                        {item.scorableItemCount} items ({item.questionCount} q)
                      </div>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          item.answerIntegrityOk ? "badge-ok" : "badge-error"
                        }`}
                      >
                        {item.answerIntegrityOk ? "OK" : "ERROR"}
                      </span>
                    </td>
                    <td className="mono" style={{ fontSize: 11 }}>
                      {item.mediaTotal === 0 ? (
                        <span className="muted">Text-only</span>
                      ) : item.mediaMissing.length === 0 ? (
                        <span style={{ color: "var(--cert)" }}>
                          {item.mediaTotal}/{item.mediaTotal} ready
                        </span>
                      ) : (
                        <span style={{ color: "var(--warn)" }}>
                          {item.mediaMissing.length} missing / {item.mediaTotal}
                        </span>
                      )}
                      {item.hasAudio && (
                        <div style={{ fontSize: 10, color: "var(--info)" }}>AUDIO</div>
                      )}
                    </td>
                    <td className="mono" style={{ fontSize: 11 }}>
                      {item.hasCompanionMeta ? (
                        <div>
                          <span style={{ color: "var(--cert)" }}>
                            {item.metaValidTags} valid
                          </span>
                          {item.metaInvalidTags.length > 0 && (
                            <span style={{ color: "var(--warn)" }}>
                              {" "}
                              / {item.metaInvalidTags.length} invalid
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="muted">Auto-tagger</span>
                      )}
                    </td>
                    <td>
                      <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                        {item.errors.length > 0 ? (
                          <span className="badge badge-error">
                            {item.errors.length} ERROR(S)
                          </span>
                        ) : (
                          <span className="badge badge-ok">VALID DRAFT</span>
                        )}
                        {(item.duplicateInBatch || item.duplicateInRepo) && (
                          <span className="badge badge-warn">DUPLICATE ID</span>
                        )}
                        {item.requiresManualReview && (
                          <span className="badge badge-warn">REVIEW</span>
                        )}
                      </div>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <div className="row" style={{ justifyContent: "flex-end" }}>
                        {hasIssues && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() =>
                              setExpandedFile(isExpanded ? null : item.fileName)
                            }
                          >
                            {isExpanded ? "Hide" : "Issues"}
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => void onPreviewArtifact(item.relativePath)}
                        >
                          JSON
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={running}
                          onClick={() => void onReplaceFile(item.fileName)}
                        >
                          Replace
                        </button>
                      </div>
                    </td>
                  </tr>

                  {isExpanded && hasIssues && (
                    <tr>
                      <td colSpan={8} style={{ background: "#090a0b", padding: "10px 14px" }}>
                        {item.errors.length > 0 && (
                          <div style={{ marginBottom: 8 }}>
                            <div className="mono" style={{ fontSize: 10.5, color: "var(--danger)", marginBottom: 4 }}>
                              BLOCKING ERRORS
                            </div>
                            {item.errors.map((e, i) => (
                              <div key={i} className="mono" style={{ fontSize: 11.5, color: "var(--danger)" }}>
                                • {e}
                              </div>
                            ))}
                          </div>
                        )}
                        {item.warnings.length > 0 && (
                          <div style={{ marginBottom: 8 }}>
                            <div className="mono" style={{ fontSize: 10.5, color: "var(--warn)", marginBottom: 4 }}>
                              WARNINGS
                            </div>
                            {item.warnings.map((w, i) => (
                              <div key={i} className="mono" style={{ fontSize: 11.5, color: "var(--warn)" }}>
                                • {w}
                              </div>
                            ))}
                          </div>
                        )}
                        {item.manualReviewReasons.length > 0 && (
                          <div>
                            <div className="mono" style={{ fontSize: 10.5, color: "var(--info)", marginBottom: 4 }}>
                              MANUAL REVIEW ITEMS
                            </div>
                            {item.manualReviewReasons.map((r, i) => (
                              <div key={i} className="mono" style={{ fontSize: 11.5, color: "var(--text)" }}>
                                • {r}
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
