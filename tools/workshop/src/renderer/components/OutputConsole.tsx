import React, { useEffect, useRef, useState } from "react";
import type { ActiveOperationInfo, ConsoleLogEntry } from "../../shared/types.ts";
import { CopyIcon, StopIcon } from "./Icons.tsx";

interface Props {
  projectId: string;
  logs: ConsoleLogEntry[];
  activeOp: ActiveOperationInfo;
  onCancelOp: () => Promise<void>;
  onClear: () => Promise<void>;
  onRevealArtifact: (relativePath: string) => Promise<void>;
}

export function OutputConsole({
  projectId,
  logs,
  activeOp,
  onCancelOp,
  onClear,
  onRevealArtifact,
}: Props) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [copiedNotice, setCopiedNotice] = useState<string | null>(null);
  const [onlyIssues, setOnlyIssues] = useState(false);

  const visibleLogs = onlyIssues
    ? logs.filter((l) => l.level === "warn" || l.level === "error")
    : logs;

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [visibleLogs.length]);

  const handleCopy = async () => {
    const res = await window.workshop.copySanitizedLogs(projectId);
    setCopiedNotice(`Copied ${res.copiedChars} chars (sanitized)`);
    window.setTimeout(() => setCopiedNotice(null), 2200);
  };

  return (
    <section className="console-dock" aria-label="Output Console">
      <div className="console-toolbar">
        <div className="row">
          <span className="panel-title">Output Console</span>
          {activeOp.running && activeOp.projectId === projectId ? (
            <span className="badge badge-running">
              RUNNING: {activeOp.label}
            </span>
          ) : (
            <span className="badge badge-muted">READ-ONLY · SANITIZED</span>
          )}
          {copiedNotice && (
            <span className="mono" style={{ fontSize: 11, color: "var(--cert)" }}>
              {copiedNotice}
            </span>
          )}
        </div>

        <div className="row">
          <label className="row mono" style={{ fontSize: 11, color: "var(--muted)", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={onlyIssues}
              onChange={(e) => setOnlyIssues(e.target.checked)}
            />
            Warnings/Errors
          </label>
          {activeOp.running && activeOp.projectId === projectId && (
            <button
              type="button"
              className="btn btn-sm btn-danger"
              onClick={() => void onCancelOp()}
            >
              <StopIcon /> Cancel
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm"
            disabled={logs.length === 0}
            onClick={() => void handleCopy()}
          >
            <CopyIcon /> Copy Sanitized Logs
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={logs.length === 0}
            onClick={() => void onClear()}
          >
            Clear
          </button>
        </div>
      </div>

      <div className="console-output" ref={scrollRef}>
        {visibleLogs.length === 0 ? (
          <div className="muted">
            Ready. Pipeline execution output, warnings, errors, and generated artifact paths appear here.
          </div>
        ) : (
          visibleLogs.map((entry) => (
            <div key={entry.id} className={`log-line log-${entry.level}`}>
              <span className="log-ts">{entry.timestamp.slice(11, 19)}</span>
              <span className="log-op">[{entry.operation}]</span>
              <span>
                {entry.message}
                {entry.artifactPath && (
                  <>
                    {" "}
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ padding: "0 5px", fontSize: 10, marginLeft: 4 }}
                      onClick={() => void onRevealArtifact(entry.artifactPath!)}
                    >
                      Reveal
                    </button>
                  </>
                )}
              </span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
