"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import ExamFileTree from "@/components/studio/ExamFileTree";
import SlideButton from "@/components/ui/SlideButton";
import {
  swissCardClass,
  swissFocusRing,
  swissInputClass,
  swissLabelClass,
  swissTagDangerClass,
  swissTagMutedClass,
  swissTagWarnClass,
} from "@/components/ui/swissStyles";
import {
  buildExamHealthReport,
  compileExam,
  extractAssetManifestFromExam,
  extractSpatialAnnotations,
  getDefaultTemplateForLevel,
  listGoldenTemplates,
  parsePlainTextAnswerKey,
  warningKey,
  type AnswerKeyImportResult,
  type ExamHealthReport,
  type HealthCheckStatus,
} from "@/lib/pipeline";
import {
  loadExamFile,
  loadExamFiles,
  saveExamFile,
  type ExamFileSummary,
} from "@/lib/studioClient";
import type { ExamData, LevelId } from "@/types/exam";

const STATUS_BADGE: Record<HealthCheckStatus, string> = {
  pass: "inline-flex items-center rounded-[2px] border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] tracking-[0.1em] text-emerald-300 uppercase",
  warn: swissTagWarnClass,
  fail: swissTagDangerClass,
  skipped: swissTagMutedClass,
};

interface StudioPipelinePanelProps {
  /** Exams matching the active Studio category/scope. */
  scopedExams?: ExamFileSummary[];
}

/**
 * Teacher Studio Authoring Pipeline panel:
 * - Golden Template selector & Deterministic Exam Compiler
 * - Plain-Text Answer Key Importer
 * - Exam Health Report & Publication Gate (with warning acknowledgment)
 */
export default function StudioPipelinePanel({
  scopedExams,
}: StudioPipelinePanelProps) {
  const router = useRouter();
  const [fetchedList, setFetchedList] = useState<ExamFileSummary[]>([]);
  const [fetchedLoading, setFetchedLoading] = useState(scopedExams === undefined);
  const [listError, setListError] = useState("");
  const [selectedFile, setSelectedFile] = useState("");
  const [exam, setExam] = useState<ExamData | null>(null);
  const [health, setHealth] = useState<ExamHealthReport | null>(null);
  const [templateId, setTemplateId] = useState<string>("");
  const [loadingExam, setLoadingExam] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [answerText, setAnswerText] = useState("");
  const [importPreview, setImportPreview] =
    useState<AnswerKeyImportResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const examList = scopedExams ?? fetchedList;
  const listLoading = scopedExams === undefined ? fetchedLoading : false;
  const selectionVisible =
    !selectedFile ||
    examList.some((item) => `${item.level}:${item.id}` === selectedFile);
  const visibleSelectedFile = selectionVisible ? selectedFile : "";
  const templates = listGoldenTemplates();

  const loadFile = useCallback(
    async (level: LevelId, id: string) => {
      setSelectedFile(`${level}:${id}`);
      setLoadingExam(true);
      setLoadError("");
      setStatusMsg("");
      setErrorMsg("");
      setImportPreview(null);

      const outcome = await loadExamFile(level, id);
      setLoadingExam(false);
      if (outcome.kind === "unauthorized") {
        router.replace("/studio/login");
        return;
      }
      if (outcome.kind === "error") {
        setLoadError(outcome.message);
        return;
      }

      const loaded = outcome.exam;
      const defaultTpl =
        loaded.templateId ?? getDefaultTemplateForLevel(loaded.level)?.id ?? "";
      setExam(loaded);
      setTemplateId(defaultTpl);
      setHealth(
        outcome.health ??
          buildExamHealthReport(loaded, { templateId: defaultTpl || undefined }),
      );
    },
    [router],
  );

  useEffect(() => {
    if (scopedExams !== undefined) return;
    let cancelled = false;
    void loadExamFiles().then((outcome) => {
      if (cancelled) return;
      if (outcome.unauthorized) {
        router.replace("/studio/login");
        return;
      }
      setFetchedLoading(false);
      setListError(outcome.error);
      setFetchedList(outcome.exams);
      const first = outcome.exams[0];
      if (first) void loadFile(first.level, first.id);
    });
    return () => {
      cancelled = true;
    };
  }, [scopedExams, loadFile, router]);

  useEffect(() => {
    if (scopedExams === undefined || scopedExams.length === 0) return;
    const stillVisible = scopedExams.some(
      (item) => `${item.level}:${item.id}` === selectedFile,
    );
    if (!stillVisible) {
      const first = scopedExams[0];
      if (first) {
        const timer = window.setTimeout(
          () => void loadFile(first.level, first.id),
          0,
        );
        return () => window.clearTimeout(timer);
      }
    }
  }, [scopedExams, selectedFile, loadFile]);

  function refreshLocalHealth(nextExam: ExamData, tplId: string) {
    setExam(nextExam);
    setHealth(
      buildExamHealthReport(nextExam, {
        templateId: tplId || undefined,
      }),
    );
  }

  function handleParseAndCompile() {
    if (!exam || !templateId) return;
    setErrorMsg("");
    setStatusMsg("");

    const parsed = parsePlainTextAnswerKey(answerText, templateId);
    setImportPreview(parsed);

    const compiled = compileExam({
      id: exam.id,
      level: exam.level,
      title: exam.title,
      templateId,
      durationMin: exam.durationMin,
      status: "draft",
      existingExam: exam,
      assets: extractAssetManifestFromExam(exam),
      annotations: extractSpatialAnnotations(exam),
      answerKey: parsed.parts,
    });

    refreshLocalHealth(compiled.exam, templateId);
    const partCount = Object.keys(parsed.parts).length;
    setStatusMsg(
      `Đã biên dịch nháp từ ${partCount} phần đáp án. Kiểm tra Exam Health Report trước khi lưu hoặc xuất bản.`,
    );
  }

  function toggleWarningAck(key: string) {
    if (!exam) return;
    const current = new Set(exam.acknowledgedWarnings ?? []);
    if (current.has(key)) current.delete(key);
    else current.add(key);
    const nextExam: ExamData = {
      ...exam,
      acknowledgedWarnings: [...current],
    };
    refreshLocalHealth(nextExam, templateId);
  }

  async function handlePersist(targetStatus: "draft" | "published") {
    if (!exam || saving) return;
    setSaving(true);
    setErrorMsg("");
    setStatusMsg("");

    const payload: ExamData = {
      ...exam,
      templateId: templateId || exam.templateId,
      status: targetStatus,
    };
    const outcome = await saveExamFile(exam.level, exam.id, payload);
    setSaving(false);

    if (!outcome.ok) {
      if (outcome.unauthorized) {
        router.replace("/studio/login");
        return;
      }
      setErrorMsg(outcome.error);
      return;
    }

    setExam(outcome.exam);
    if (outcome.health) setHealth(outcome.health);
    setStatusMsg(
      targetStatus === "published"
        ? "Đã xuất bản đề thi thành công."
        : "Đã lưu bản nháp (draft).",
    );
  }

  const allWarnings =
    health?.checks.flatMap((c) =>
      c.findings.filter((f) => f.severity === "WARNING"),
    ) ?? [];
  const ackSet = new Set(exam?.acknowledgedWarnings ?? []);

  return (
    <section className={`${swissCardClass} space-y-5`}>
      <div className="space-y-1">
        <h2 className="text-lg font-semibold tracking-tight text-hub-text">
          Exam Authoring Pipeline & Health Gate
        </h2>
        <p className="text-sm text-hub-muted">
          Biên dịch đề thi theo Golden Template, nhập đáp án văn bản thuần và
          kiểm tra Exam Health Report trước khi xuất bản.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
        <div className="space-y-3">
          {listLoading ? (
            <p className="text-sm text-hub-muted">Đang tải danh sách đề…</p>
          ) : listError ? (
            <p role="alert" className="text-sm font-medium text-rose-400">
              {listError}
            </p>
          ) : (
            <ExamFileTree
              files={examList}
              selectedFile={visibleSelectedFile}
              onSelect={(level, id) => void loadFile(level, id)}
            />
          )}
        </div>

        <div className="min-w-0 space-y-5">
          {loadingExam && (
            <p className="text-sm text-hub-muted">Đang tải dữ liệu đề…</p>
          )}
          {loadError && (
            <p role="alert" className="text-sm font-medium text-rose-400">
              {loadError}
            </p>
          )}

          {selectionVisible && exam && health && !loadingExam && (
            <>
              {/* Header & Template Selection */}
              <div className="flex flex-wrap items-center justify-between gap-3 border border-hub-border bg-hub-bg p-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-hub-text">
                      {exam.title}
                    </span>
                    <span
                      className={
                        exam.status === "draft"
                          ? swissTagWarnClass
                          : STATUS_BADGE.pass
                      }
                    >
                      {exam.status ?? "published"}
                    </span>
                  </div>
                  <p className="font-mono text-xs text-hub-muted">
                    {exam.level}/{exam.id} · {exam.parts.length} parts
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-2">
                    <span className={swissLabelClass}>Template</span>
                    <select
                      value={templateId}
                      onChange={(e) => {
                        setTemplateId(e.target.value);
                        refreshLocalHealth(exam, e.target.value);
                      }}
                      className={`${swissInputClass} w-auto py-1 text-xs`}
                    >
                      <option value="">Không dùng template (tự do)</option>
                      {templates.map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          {tpl.displayName} ({tpl.id})
                        </option>
                      ))}
                    </select>
                  </label>
                  <Link
                    href={`/exam/${exam.level}/${exam.id}`}
                    target="_blank"
                    className={`inline-flex min-h-[34px] items-center rounded-[2px] border border-hub-border px-3 font-mono text-[11px] tracking-[0.08em] text-hub-text uppercase hover:border-hub-accent hover:text-hub-accent ${swissFocusRing}`}
                  >
                    Preview ↗
                  </Link>
                </div>
              </div>

              {/* Exam Health Report */}
              <div className="space-y-3 border border-hub-border bg-hub-bg p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className={swissLabelClass}>Exam Health Report</h3>
                  <div className="flex items-center gap-2 font-mono text-xs">
                    <span
                      className={
                        health.blockerCount > 0
                          ? swissTagDangerClass
                          : STATUS_BADGE.pass
                      }
                    >
                      {health.blockerCount} blocker
                    </span>
                    <span
                      className={
                        health.unacknowledgedWarnings.length > 0
                          ? swissTagWarnClass
                          : swissTagMutedClass
                      }
                    >
                      {health.warningCount} warning ({health.unacknowledgedWarnings.length} unack)
                    </span>
                  </div>
                </div>

                <ul className="divide-y divide-hub-border/70 border border-hub-border/70">
                  {health.checks.map((check) => (
                    <li
                      key={check.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-hub-text">
                          {check.label}
                        </p>
                        <p className="text-hub-muted">{check.summary}</p>
                      </div>
                      <span className={STATUS_BADGE[check.status]}>
                        {check.status}
                      </span>
                    </li>
                  ))}
                </ul>

                {allWarnings.length > 0 && (
                  <div className="space-y-1.5 border-t border-hub-border pt-3">
                    <p className={swissLabelClass}>
                      Manual Review Warnings (xác nhận để cho phép xuất bản)
                    </p>
                    <ul className="space-y-1.5">
                      {allWarnings.map((w) => {
                        const key = warningKey(w);
                        const checked = ackSet.has(key);
                        return (
                          <li key={key} className="flex items-start gap-2 text-xs">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleWarningAck(key)}
                              className="mt-0.5 accent-hub-accent"
                            />
                            <span className="text-hub-muted">
                              <strong className="font-mono text-hub-text">
                                {w.path}
                              </strong>
                              : {w.message}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>

              {/* Plain-Text Answer Key Importer */}
              <div className="space-y-3 border border-hub-border bg-hub-bg p-4">
                <div className="space-y-1">
                  <h3 className={swissLabelClass}>
                    Plain-Text Answer Key Importer
                  </h3>
                  <p className="text-xs text-hub-muted">
                    Dán đáp án theo từng phần (ví dụ: LISTENING P2, LISTENING P3,
                    READING &amp; WRITING P1...). Dùng dấu &ldquo;/&rdquo; cho nhiều đáp án
                    chấp nhận.
                  </p>
                </div>

                <textarea
                  rows={8}
                  value={answerText}
                  onChange={(e) => setAnswerText(e.target.value)}
                  placeholder={`LISTENING P2\nswimming\nRiver\nbus\nschool\nwater\n\nLISTENING P3\nH\nF\nB\nG\nD`}
                  className={`${swissInputClass} w-full font-mono text-xs`}
                />

                <div className="flex flex-wrap items-center gap-2">
                  <SlideButton
                    type="button"
                    size="sm"
                    onClick={handleParseAndCompile}
                    disabled={!answerText.trim() || !templateId}
                    arrow="none"
                  >
                    Import & Recompile Draft
                  </SlideButton>
                  {importPreview && (
                    <span className="font-mono text-xs text-hub-muted">
                      Parsed {Object.keys(importPreview.parts).length} part(s),{" "}
                      {
                        importPreview.findings.filter(
                          (f) => f.severity === "BLOCKER",
                        ).length
                      }{" "}
                      blocker(s)
                    </span>
                  )}
                </div>

                {importPreview && importPreview.findings.length > 0 && (
                  <ul className="max-h-40 space-y-1 overflow-y-auto border border-hub-border/70 p-2 font-mono text-[11px]">
                    {importPreview.findings.slice(0, 12).map((f, idx) => (
                      <li
                        key={`${f.code}-${f.path}-${idx}`}
                        className={
                          f.severity === "BLOCKER"
                            ? "text-rose-300"
                            : "text-amber-300"
                        }
                      >
                        [{f.severity}] {f.path}: {f.message}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Publication Gate Actions */}
              <div className="flex flex-wrap items-center gap-3">
                <SlideButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void handlePersist("draft")}
                  disabled={saving}
                  arrow="none"
                >
                  {saving ? "Đang lưu…" : "Save Draft"}
                </SlideButton>
                <SlideButton
                  type="button"
                  onClick={() => void handlePersist("published")}
                  disabled={saving || !health.canPublish}
                  arrow="none"
                >
                  {saving ? "Đang xuất bản…" : "Publish Exam"}
                </SlideButton>
                {!health.canPublish && (
                  <span className="text-xs text-amber-300">
                    {health.blockerCount > 0
                      ? `Cần xử lý ${health.blockerCount} blocker trước khi xuất bản.`
                      : `Xác nhận ${health.unacknowledgedWarnings.length} cảnh báo ở trên để xuất bản.`}
                  </span>
                )}
              </div>

              {errorMsg && (
                <p role="alert" className="text-sm font-medium text-rose-400">
                  {errorMsg}
                </p>
              )}
              {statusMsg && (
                <p role="status" className="text-sm font-medium text-emerald-400">
                  {statusMsg}
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
