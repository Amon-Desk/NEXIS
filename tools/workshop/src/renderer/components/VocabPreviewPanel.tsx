import React from "react";
import type { VocabDryRunReport } from "../../shared/types.ts";

interface Props {
  report?: VocabDryRunReport;
  running: boolean;
  onRunDryRun: () => void;
}

export function VocabPreviewPanel({ report, running, onRunDryRun }: Props) {
  return (
    <div style={{ padding: 14, display: "flex", flexDirection: "column", gap: 12 }}>
      <div className="row-between">
        <div>
          <div className="panel-title">VOCABULARY DRY-RUN &amp; DUPLICATE PREVIEW</div>
          <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>
            Only word and meaning_vi are required. Dry-run performs zero database writes.
          </div>
        </div>
        <button
          type="button"
          className="btn btn-outline-accent btn-sm"
          disabled={running}
          onClick={onRunDryRun}
        >
          Re-run Dry-Run
        </button>
      </div>

      {!report ? (
        <div className="panel" style={{ padding: 20, textAlign: "center" }}>
          <div className="muted">
            Attach a .csv, .xlsx, or .json vocabulary list and run Dry-Run Validation &amp; Duplicate Preview.
          </div>
        </div>
      ) : (
        <>
          <div className="panel" style={{ padding: 12 }}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))",
                gap: 10,
              }}
            >
              <div>
                <div className="mono muted" style={{ fontSize: 10 }}>FORMAT</div>
                <div className="mono" style={{ fontWeight: 700 }}>{report.format.toUpperCase()}</div>
              </div>
              <div>
                <div className="mono muted" style={{ fontSize: 10 }}>TOTAL ROWS</div>
                <div className="mono" style={{ fontWeight: 700 }}>{report.totalRows}</div>
              </div>
              <div>
                <div className="mono muted" style={{ fontSize: 10 }}>VALID</div>
                <div className="mono" style={{ fontWeight: 700, color: "var(--cert)" }}>{report.validRows}</div>
              </div>
              <div>
                <div className="mono muted" style={{ fontSize: 10 }}>INVALID</div>
                <div className="mono" style={{ fontWeight: 700, color: report.invalidRows > 0 ? "var(--danger)" : "var(--text)" }}>
                  {report.invalidRows}
                </div>
              </div>
              <div>
                <div className="mono muted" style={{ fontSize: 10 }}>NEW ENTRIES</div>
                <div className="mono" style={{ fontWeight: 700 }}>{report.newEntriesCount}</div>
              </div>
              <div>
                <div className="mono muted" style={{ fontSize: 10 }}>EXISTING MATCHES</div>
                <div className="mono" style={{ fontWeight: 700 }}>{report.existingMatchesCount}</div>
              </div>
              <div>
                <div className="mono muted" style={{ fontSize: 10 }}>CONFLICTS</div>
                <div className="mono" style={{ fontWeight: 700, color: report.conflictCount > 0 ? "var(--warn)" : "var(--text)" }}>
                  {report.conflictCount}
                </div>
              </div>
              <div>
                <div className="mono muted" style={{ fontSize: 10 }}>ASSOCIATIONS</div>
                <div className="mono" style={{ fontWeight: 700 }}>{report.newAssociationsCount}</div>
              </div>
            </div>
          </div>

          {report.proposedSets.length > 0 && (
            <div className="panel" style={{ padding: 12 }}>
              <div className="panel-title" style={{ marginBottom: 6 }}>
                PROPOSED DRAFT SET(S)
              </div>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Domain / Classification</th>
                    <th style={{ textAlign: "right" }}>Words</th>
                  </tr>
                </thead>
                <tbody>
                  {report.proposedSets.map((s) => (
                    <tr key={s.slug}>
                      <td style={{ fontWeight: 600 }}>{s.title}</td>
                      <td className="mono muted" style={{ fontSize: 11 }}>
                        {s.category === "school"
                          ? `School · G${s.grade ?? "?"} · S${s.semester ?? "?"}${s.curriculum ? ` · ${s.curriculum}` : ""}${s.unit ? ` · ${s.unit}` : ""}`
                          : `Certificate · ${(s.certificateLevel ?? "").toUpperCase()}${s.topic ? ` · ${s.topic}` : ""}${s.subtopic ? ` / ${s.subtopic}` : ""}`}
                      </td>
                      <td className="mono" style={{ textAlign: "right" }}>{s.itemCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {report.rowDiagnostics.length > 0 && (
            <div className="panel" style={{ padding: 12 }}>
              <div className="panel-title" style={{ marginBottom: 6, color: "var(--warn)" }}>
                ROW DIAGNOSTICS ({report.rowDiagnostics.length})
              </div>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Row</th>
                    <th>Field</th>
                    <th>Problem</th>
                    <th>Guidance</th>
                  </tr>
                </thead>
                <tbody>
                  {report.rowDiagnostics.slice(0, 50).map((d, idx) => (
                    <tr key={`${d.rowNumber}-${d.field}-${idx}`}>
                      <td className="mono">{d.rowNumber}</td>
                      <td className="mono muted" style={{ fontSize: 11 }}>{d.field}</td>
                      <td style={{ fontSize: 12 }}>{d.problem}</td>
                      <td className="muted" style={{ fontSize: 11.5 }}>{d.guidance}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
