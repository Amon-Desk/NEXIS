"use client";

import { useMemo, useRef, useState } from "react";
import SlideButton from "@/components/ui/SlideButton";
import {
  swissFocusRing,
  swissInputClass,
  swissLabelClass,
  swissMonoClass,
  swissPanelClass,
  swissSubPanelClass,
  swissTagAccentClass,
  swissTagMutedClass,
  swissTagWarnClass,
} from "@/components/ui/swissStyles";
import {
  CERTIFICATE_LEVELS,
  formatSchoolScope,
} from "@/lib/category";
import {
  VOCABULARY_QUICK_IMPORT_TEMPLATE,
  type DuplicateCandidateStatus,
  type VocabularyDryRunReport,
  type VocabularyImportCandidate,
} from "@/lib/vocab/types";
import type {
  CertificateLevelId,
  ExamCategory,
  SchoolGrade,
  SchoolSemester,
} from "@/types/exam";

interface StudioVocabularyQuickImportProps {
  category: ExamCategory;
  certificateLevel: CertificateLevelId;
  grade: SchoolGrade;
  semester: SchoolSemester;
  defaultCurriculum: string;
  onClose: () => void;
  onImported: (message: string) => Promise<void>;
}

interface EditableRow {
  key: string;
  rowNumber: number;
  word: string;
  meaningVi: string;
  partOfSpeech: string;
  ipa: string;
  definitionEn: string;
  exampleSentence: string;
  acceptedAlternatives: string[];
  audioPath: string | null;
  imagePath: string | null;
  sourceInfo: string | null;
  topic: string | null;
  subtopic: string | null;
  unit: string | null;
  status: DuplicateCandidateStatus;
  reason: string;
}

interface ImportApiResponse {
  ok?: boolean;
  error?: string;
  published?: boolean;
  publishedCount?: number;
  report?: VocabularyDryRunReport;
  outcome?: {
    setIds: string[];
    createdSets: number;
    updatedSets: number;
    insertedEntries: number;
    reusedEntries: number;
    attachedItems: number;
    skippedDuplicates: number;
    skippedConflicts: number;
  };
}

function candidateToEditableRow(
  c: VocabularyImportCandidate,
  idx: number,
): EditableRow {
  return {
    key: `row-${c.rowNumber}-${idx}`,
    rowNumber: c.rowNumber,
    word: c.word,
    meaningVi: c.meaningVi,
    partOfSpeech: c.partOfSpeech ?? "",
    ipa: c.ipa ?? "",
    definitionEn: c.definitionEn ?? "",
    exampleSentence: c.exampleSentence ?? "",
    acceptedAlternatives: c.acceptedAlternatives,
    audioPath: c.audioPath,
    imagePath: c.imagePath,
    sourceInfo: c.sourceInfo,
    topic: c.topic,
    subtopic: c.subtopic,
    unit: c.unit,
    status: c.status,
    reason: c.reason,
  };
}

function statusBadge(status: DuplicateCandidateStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case "new_entry":
      return { label: "Mới", className: swissTagAccentClass };
    case "existing_match_new_association":
      return { label: "Dùng lại", className: swissTagMutedClass };
    case "existing_match_already_in_set":
      return { label: "Đã trong bộ", className: swissTagMutedClass };
    case "linguistic_conflict":
      return { label: "Xung đột", className: swissTagWarnClass };
    case "invalid_entry":
      return {
        label: "Lỗi",
        className:
          "inline-flex items-center border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 font-mono text-[10px] font-medium tracking-[0.06em] text-rose-300 uppercase",
      };
  }
}

export default function StudioVocabularyQuickImport({
  category,
  certificateLevel,
  grade,
  semester,
  defaultCurriculum,
  onClose,
  onImported,
}: StudioVocabularyQuickImportProps) {
  const [setTitle, setSetTitle] = useState("");
  const [topic, setTopic] = useState("");
  const [subtopic, setSubtopic] = useState("");
  const scopeKey = `${category}:${certificateLevel}:${grade}:${semester}:${defaultCurriculum}`;
  const [curriculumEdit, setCurriculumEdit] = useState<{
    scopeKey: string;
    value: string;
  } | null>(null);
  const curriculum =
    curriculumEdit && curriculumEdit.scopeKey === scopeKey
      ? curriculumEdit.value
      : category === "school"
        ? defaultCurriculum
        : "";
  const [unit, setUnit] = useState("");
  const [rawText, setRawText] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [copiedTemplate, setCopiedTemplate] = useState(false);

  const [report, setReport] = useState<VocabularyDryRunReport | null>(null);
  const [rows, setRows] = useState<EditableRow[]>([]);
  const [dirtyRows, setDirtyRows] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const rowSeqRef = useRef(1);

  const scopeLabel = useMemo(() => {
    if (category === "certificate") {
      const label =
        CERTIFICATE_LEVELS.find((l) => l.id === certificateLevel)?.label ??
        certificateLevel.toUpperCase();
      return `Chứng chỉ · ${label}`;
    }
    const base = `Ôn thi ở trường · ${formatSchoolScope(grade, semester)}`;
    return curriculum.trim() ? `${base} · ${curriculum.trim()}` : base;
  }, [category, certificateLevel, grade, semester, curriculum]);

  const batchPayload = useMemo(
    () => ({
      category,
      certificateLevel: category === "certificate" ? certificateLevel : null,
      topic: topic.trim() || null,
      subtopic: category === "certificate" ? subtopic.trim() || null : null,
      grade: category === "school" ? grade : null,
      curriculum: category === "school" ? curriculum.trim() || null : null,
      semester: category === "school" ? semester : null,
      unit: category === "school" ? unit.trim() || null : null,
      setTitle: setTitle.trim(),
    }),
    [
      category,
      certificateLevel,
      topic,
      subtopic,
      grade,
      curriculum,
      semester,
      unit,
      setTitle,
    ],
  );

  async function handleCopyTemplate() {
    setError("");
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(VOCABULARY_QUICK_IMPORT_TEMPLATE);
      } else {
        const ta = document.createElement("textarea");
        ta.value = VOCABULARY_QUICK_IMPORT_TEMPLATE;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopiedTemplate(true);
      window.setTimeout(() => setCopiedTemplate(false), 2500);
    } catch {
      setError("Trình duyệt không cho phép sao chép tự động. Bạn có thể nhấn 'Chèn mẫu' để xem trực tiếp.");
    }
  }

  function handleFileChange(file: File | null) {
    setSelectedFile(file);
    setError("");
    if (file && !setTitle.trim()) {
      const derived = file.name
        .replace(/\.[^.]+$/, "")
        .replace(/[-_]+/g, " ")
        .trim();
      if (derived) setSetTitle(derived);
    }
  }

  async function runPreview(source: "input" | "rows") {
    if (!setTitle.trim()) {
      setError("Vui lòng nhập Tên bộ từ trước khi xem trước.");
      return;
    }
    if (source === "input" && !selectedFile && !rawText.trim()) {
      setError("Vui lòng dán dữ liệu từ vựng hoặc tải tệp lên.");
      return;
    }
    if (source === "rows" && rows.length === 0) {
      setError("Danh sách xem trước đang trống.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      let res: Response;
      if (source === "input" && selectedFile) {
        const fd = new FormData();
        fd.set("mode", "preview");
        fd.set("batch", JSON.stringify(batchPayload));
        fd.set("file", selectedFile);
        res = await fetch("/api/studio/vocabulary/import", {
          method: "POST",
          body: fd,
        });
      } else if (source === "input") {
        res = await fetch("/api/studio/vocabulary/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "preview",
            batch: batchPayload,
            rawText,
            sourceFile: "quick-paste",
          }),
        });
      } else {
        res = await fetch("/api/studio/vocabulary/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "preview",
            batch: batchPayload,
            sourceFile: report?.sourceFile ?? selectedFile?.name ?? "quick-paste",
            rows: rows.map((r) => ({
              rowNumber: r.rowNumber,
              word: r.word,
              meaningVi: r.meaningVi,
              partOfSpeech: r.partOfSpeech || null,
              ipa: r.ipa || null,
              definitionEn: r.definitionEn || null,
              exampleSentence: r.exampleSentence || null,
              acceptedAlternatives: r.acceptedAlternatives,
              audioPath: r.audioPath,
              imagePath: r.imagePath,
              sourceInfo: r.sourceInfo,
              topic: r.topic,
              subtopic: r.subtopic,
              unit: r.unit,
            })),
          }),
        });
      }

      const json = (await res.json().catch(() => null)) as ImportApiResponse | null;
      if (!res.ok || !json?.ok || !json.report) {
        setError(json?.error ?? "Không thể kiểm tra dữ liệu nhập.");
        return;
      }

      setReport(json.report);
      setRows(json.report.candidates.map(candidateToEditableRow));
      setDirtyRows(false);
    } catch {
      setError("Mất kết nối máy chủ khi kiểm tra dữ liệu.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCommit(mode: "draft" | "publish") {
    if (!setTitle.trim()) {
      setError("Vui lòng nhập Tên bộ từ.");
      return;
    }
    if (rows.length === 0) {
      setError("Chưa có dòng từ vựng nào để nhập.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/studio/vocabulary/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          batch: batchPayload,
          sourceFile: report?.sourceFile ?? selectedFile?.name ?? "quick-paste",
          rows: rows.map((r) => ({
            rowNumber: r.rowNumber,
            word: r.word,
            meaningVi: r.meaningVi,
            partOfSpeech: r.partOfSpeech || null,
            ipa: r.ipa || null,
            definitionEn: r.definitionEn || null,
            exampleSentence: r.exampleSentence || null,
            acceptedAlternatives: r.acceptedAlternatives,
            audioPath: r.audioPath,
            imagePath: r.imagePath,
            sourceInfo: r.sourceInfo,
            topic: r.topic,
            subtopic: r.subtopic,
            unit: r.unit,
          })),
        }),
      });

      const json = (await res.json().catch(() => null)) as ImportApiResponse | null;
      if (!res.ok || !json?.ok || !json.outcome) {
        if (json?.report) {
          setReport(json.report);
          setRows(json.report.candidates.map(candidateToEditableRow));
          setDirtyRows(false);
        }
        setError(json?.error ?? "Nhập từ vựng thất bại.");
        return;
      }

      const o = json.outcome;
      const summaryParts = [
        mode === "publish" ? "Đã nhập & xuất bản lên HUB" : "Đã lưu bản nháp (Draft)",
        `+${o.insertedEntries} từ mới`,
        o.reusedEntries > 0 ? `dùng lại ${o.reusedEntries} từ` : null,
        o.skippedDuplicates > 0 ? `bỏ qua ${o.skippedDuplicates} trùng lặp` : null,
        o.skippedConflicts > 0 ? `bỏ qua ${o.skippedConflicts} xung đột nghĩa` : null,
      ].filter(Boolean);

      await onImported(summaryParts.join(" · ") + ".");
    } catch {
      setError("Mất kết nối máy chủ khi nhập từ vựng.");
    } finally {
      setBusy(false);
    }
  }

  function updateRow(
    key: string,
    field: "word" | "meaningVi" | "partOfSpeech" | "ipa" | "definitionEn" | "exampleSentence",
    value: string,
  ) {
    setRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, [field]: value } : row)),
    );
    setDirtyRows(true);
  }

  function removeRow(key: string) {
    setRows((prev) => prev.filter((row) => row.key !== key));
    setDirtyRows(true);
  }

  function addEmptyRow() {
    const nextNum = rows.length > 0 ? Math.max(...rows.map((r) => r.rowNumber)) + 1 : 1;
    setRows((prev) => [
      ...prev,
      {
        key: `manual-${Date.now()}-${rowSeqRef.current++}`,
        rowNumber: nextNum,
        word: "",
        meaningVi: "",
        partOfSpeech: "",
        ipa: "",
        definitionEn: "",
        exampleSentence: "",
        acceptedAlternatives: [],
        audioPath: null,
        imagePath: null,
        sourceInfo: null,
        topic: null,
        subtopic: null,
        unit: null,
        status: "new_entry",
        reason: "Dòng mới thêm thủ công.",
      },
    ]);
    setDirtyRows(true);
  }

  return (
    <div className={`${swissPanelClass} space-y-4 p-4`}>
      {/* Header & inherited scope */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-hub-border pb-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className={`${swissMonoClass} text-xs font-semibold tracking-[0.16em] text-hub-accent`}>
              QUICK IMPORT · NHẬP NHANH TỪ VỰNG
            </h3>
            <span className={swissTagAccentClass}>{scopeLabel}</span>
          </div>
          <p className="font-mono text-[11px] text-hub-muted">
            Sao chép mẫu → Dán từ AI / Excel / TSV / CSV / Markdown / JSON → Xem trước → Lưu nháp hoặc Nhập &amp; Xuất bản
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className={`h-7 border border-hub-border px-2.5 font-mono text-[11px] text-hub-muted hover:text-hub-text ${swissFocusRing}`}
        >
          Đóng
        </button>
      </div>

      {error && (
        <p role="alert" className="border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
          {error}
        </p>
      )}

      {/* Step 1: Set metadata (auto-inherits category / level / grade / semester / curriculum) */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1 sm:col-span-2">
          <label className={swissLabelClass}>Tên bộ từ *</label>
          <input
            required
            className={swissInputClass}
            value={setTitle}
            onChange={(e) => setSetTitle(e.target.value)}
            placeholder={
              category === "school"
                ? "VD: Unit 3 - Teenagers"
                : "VD: Travel & Public Transport"
            }
          />
        </div>
        {category === "certificate" ? (
          <>
            <div className="space-y-1">
              <label className={swissLabelClass}>Chủ đề (Topic)</label>
              <input
                className={swissInputClass}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="VD: Travel"
              />
            </div>
            <div className="space-y-1">
              <label className={swissLabelClass}>Chủ đề con (Subtopic)</label>
              <input
                className={swissInputClass}
                value={subtopic}
                onChange={(e) => setSubtopic(e.target.value)}
                placeholder="Tùy chọn"
              />
            </div>
          </>
        ) : (
          <>
            <div className="space-y-1">
              <label className={swissLabelClass}>Giáo trình (Curriculum)</label>
              <input
                className={swissInputClass}
                value={curriculum}
                onChange={(e) =>
                  setCurriculumEdit({ scopeKey, value: e.target.value })
                }
                placeholder="VD: Global Success"
              />
            </div>
            <div className="space-y-1">
              <label className={swissLabelClass}>Bài học (Unit)</label>
              <input
                className={swissInputClass}
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="VD: Unit 3"
              />
            </div>
          </>
        )}
      </div>

      {/* Step 2: Copy Template + Direct Paste + File Upload */}
      <div className={`${swissSubPanelClass} space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyTemplate()}
              className={`h-8 border border-hub-accent/60 bg-hub-accent/10 px-3 font-mono text-[11px] font-semibold tracking-[0.06em] text-hub-accent hover:bg-hub-accent/20 ${swissFocusRing}`}
            >
              {copiedTemplate ? "✓ Đã sao chép mẫu TSV" : "Copy Template (TSV)"}
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedFile(null);
                setRawText(VOCABULARY_QUICK_IMPORT_TEMPLATE);
                setError("");
              }}
              className={`h-8 border border-hub-border bg-hub-bg px-2.5 font-mono text-[11px] text-hub-muted hover:border-hub-muted hover:text-hub-text ${swissFocusRing}`}
            >
              Chèn dòng mẫu
            </button>
            <label
              className={`inline-flex h-8 cursor-pointer items-center border border-hub-border bg-hub-bg px-2.5 font-mono text-[11px] text-hub-text hover:border-hub-accent ${swissFocusRing}`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.tsv,.txt,.md,.markdown,.xlsx,.json"
                className="sr-only"
                onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
              />
              Tải tệp (.csv / .tsv / .xlsx / .json / .md)
            </label>
            {selectedFile && (
              <span className="inline-flex items-center gap-1.5 border border-hub-border bg-hub-bg px-2 py-1 font-mono text-[11px] text-hub-accent">
                {selectedFile.name}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                  className="text-hub-muted hover:text-rose-300"
                  aria-label="Gỡ tệp đã chọn"
                >
                  ×
                </button>
              </span>
            )}
          </div>
          <span className="font-mono text-[10px] text-hub-muted">
            Chỉ bắt buộc: <strong className="text-hub-text">word</strong> và{" "}
            <strong className="text-hub-text">meaning_vi</strong>
          </span>
        </div>

        <textarea
          rows={6}
          className={`${swissInputClass} font-mono text-xs leading-relaxed`}
          value={rawText}
          onChange={(e) => {
            setRawText(e.target.value);
            if (selectedFile) {
              setSelectedFile(null);
              if (fileInputRef.current) fileInputRef.current.value = "";
            }
          }}
          placeholder={
            "Dán trực tiếp từ ChatGPT / Gemini / Claude, Excel, Google Sheets, TSV, CSV, bảng Markdown hoặc JSON...\n\n" +
            VOCABULARY_QUICK_IMPORT_TEMPLATE
          }
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-hub-muted">
            Tự động nhận diện định dạng TSV, CSV, Markdown table, JSON và code block từ AI.
          </span>
          <SlideButton
            type="button"
            variant="primary"
            size="sm"
            arrow="none"
            disabled={busy || (!rawText.trim() && !selectedFile)}
            onClick={() => void runPreview("input")}
          >
            {busy ? "Đang kiểm tra..." : "Xem trước & Kiểm tra"}
          </SlideButton>
        </div>
      </div>

      {/* Step 3: Editable Preview, Validation & Duplicate Detection */}
      {report && (
        <div className="space-y-3 border-t border-hub-border pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={swissTagMutedClass}>
                Định dạng: {report.format.toUpperCase()}
              </span>
              <span className={swissTagMutedClass}>
                Tổng: {rows.length} dòng
              </span>
              <span className={swissTagAccentClass}>
                Mới: {report.newEntriesCount}
              </span>
              {report.existingMatchesCount - report.alreadyInSetCount > 0 && (
                <span className={swissTagMutedClass}>
                  Dùng lại: {report.existingMatchesCount - report.alreadyInSetCount}
                </span>
              )}
              {report.alreadyInSetCount > 0 && (
                <span className={swissTagMutedClass}>
                  Đã có trong bộ: {report.alreadyInSetCount}
                </span>
              )}
              {report.conflictCount > 0 && (
                <span className={swissTagWarnClass}>
                  Xung đột nghĩa: {report.conflictCount}
                </span>
              )}
              {report.invalidRows > 0 && (
                <span className="inline-flex items-center border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 font-mono text-[10px] font-medium tracking-[0.06em] text-rose-300 uppercase">
                  Lỗi: {report.invalidRows}
                </span>
              )}
              {dirtyRows && (
                <span className={swissTagWarnClass}>Đã chỉnh sửa</span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={addEmptyRow}
                className={`h-7 border border-hub-border bg-hub-bg px-2.5 font-mono text-[11px] text-hub-text hover:border-hub-accent ${swissFocusRing}`}
              >
                + Thêm dòng
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void runPreview("rows")}
                className={`h-7 border border-hub-border bg-hub-bg px-2.5 font-mono text-[11px] text-hub-accent hover:border-hub-accent disabled:opacity-40 ${swissFocusRing}`}
              >
                Kiểm tra lại
              </button>
            </div>
          </div>

          {report.rowDiagnostics.length > 0 && (
            <div className="space-y-1 border border-amber-400/40 bg-amber-400/10 p-3 text-xs text-amber-200">
              <p className="font-mono text-[11px] font-semibold uppercase">
                Cảnh báo &amp; Gợi ý sửa ({report.rowDiagnostics.length})
              </p>
              <ul className="list-disc space-y-0.5 pl-4 text-[11px]">
                {report.rowDiagnostics.slice(0, 8).map((d, idx) => (
                  <li key={`${d.rowNumber}-${d.field}-${idx}`}>
                    {d.rowNumber > 0 ? `Dòng ${d.rowNumber}` : "Phân loại"} [{d.field}]:{" "}
                    {d.problem}
                  </li>
                ))}
                {report.rowDiagnostics.length > 8 && (
                  <li>...và {report.rowDiagnostics.length - 8} mục khác.</li>
                )}
              </ul>
            </div>
          )}

          <div className="max-h-[420px] overflow-auto border border-hub-border">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-hub-border bg-hub-surface font-mono text-[10px] tracking-[0.1em] text-hub-muted uppercase">
                <tr>
                  <th className="w-10 p-2">#</th>
                  <th className="p-2">Word *</th>
                  <th className="p-2">Meaning (VI) *</th>
                  <th className="w-24 p-2">POS</th>
                  <th className="w-28 p-2">IPA</th>
                  <th className="p-2">Definition (EN)</th>
                  <th className="p-2">Example</th>
                  <th className="w-28 p-2">Trạng thái</th>
                  <th className="w-8 p-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hub-border">
                {rows.map((row, idx) => {
                  const badge = statusBadge(row.status);
                  return (
                    <tr key={row.key} className="align-top">
                      <td className="p-1.5 font-mono text-[10px] text-hub-muted">
                        {idx + 1}
                      </td>
                      <td className="p-1.5">
                        <input
                          className={`${swissInputClass} !min-h-[30px] !px-2 !py-1 text-xs`}
                          value={row.word}
                          onChange={(e) => updateRow(row.key, "word", e.target.value)}
                          placeholder="word"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          className={`${swissInputClass} !min-h-[30px] !px-2 !py-1 text-xs`}
                          value={row.meaningVi}
                          onChange={(e) => updateRow(row.key, "meaningVi", e.target.value)}
                          placeholder="nghĩa tiếng Việt"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          className={`${swissInputClass} !min-h-[30px] !px-2 !py-1 text-xs`}
                          value={row.partOfSpeech}
                          onChange={(e) => updateRow(row.key, "partOfSpeech", e.target.value)}
                          placeholder="noun"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          className={`${swissInputClass} !min-h-[30px] !px-2 !py-1 font-mono text-xs`}
                          value={row.ipa}
                          onChange={(e) => updateRow(row.key, "ipa", e.target.value)}
                          placeholder="/.../"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          className={`${swissInputClass} !min-h-[30px] !px-2 !py-1 text-xs`}
                          value={row.definitionEn}
                          onChange={(e) => updateRow(row.key, "definitionEn", e.target.value)}
                          placeholder="optional"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          className={`${swissInputClass} !min-h-[30px] !px-2 !py-1 text-xs`}
                          value={row.exampleSentence}
                          onChange={(e) =>
                            updateRow(row.key, "exampleSentence", e.target.value)
                          }
                          placeholder="optional"
                        />
                      </td>
                      <td className="p-1.5">
                        <div className="space-y-0.5">
                          <span className={badge.className} title={row.reason}>
                            {badge.label}
                          </span>
                          {(row.status === "linguistic_conflict" ||
                            row.status === "invalid_entry") && (
                            <p className="text-[10px] leading-tight text-amber-300">
                              {row.reason}
                            </p>
                          )}
                        </div>
                      </td>
                      <td className="p-1.5 text-right">
                        <button
                          type="button"
                          onClick={() => removeRow(row.key)}
                          className="h-7 w-7 border border-hub-border font-mono text-xs text-hub-muted hover:border-rose-400 hover:text-rose-300"
                          aria-label={`Xóa dòng ${idx + 1}`}
                        >
                          ×
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <p className="text-[11px] text-hub-muted">
              Các từ trùng hoàn toàn sẽ tự động dùng lại từ kho hiện có; từ xung đột nghĩa sẽ không ghi đè dữ liệu cũ.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <SlideButton
                type="button"
                variant="secondary"
                size="sm"
                arrow="none"
                disabled={busy || rows.length === 0 || !setTitle.trim()}
                onClick={() => void handleCommit("draft")}
              >
                {busy ? "Đang lưu..." : "Lưu nháp (Save Draft)"}
              </SlideButton>
              <SlideButton
                type="button"
                variant="primary"
                size="sm"
                arrow="none"
                disabled={busy || rows.length === 0 || !setTitle.trim()}
                onClick={() => void handleCommit("publish")}
              >
                {busy ? "Đang xuất bản..." : "Nhập & Xuất bản (Import & Publish)"}
              </SlideButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
