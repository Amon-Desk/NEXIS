"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import SlideButton from "@/components/ui/SlideButton";
import {
  swissCardClass,
  swissFocusRing,
  swissInputClass,
  swissLabelClass,
  swissMonoClass,
  swissSelectClass,
  swissSubPanelClass,
  swissTagAccentClass,
  swissTagMutedClass,
  swissTagWarnClass,
} from "@/components/ui/swissStyles";
import {
  CERTIFICATE_LEVELS,
  isCertificateLevelId,
} from "@/lib/category";
import { pad2 } from "@/lib/hubFormat";
import {
  createExamFile,
  loadExamFile,
  saveExamFile,
  type ExamFileSummary,
} from "@/lib/studioClient";
import type {
  CertificateLevelId,
  ExamData,
  LevelId,
  Question,
} from "@/types/exam";

interface StudioExamsPanelProps {
  exams: ExamFileSummary[];
  loading: boolean;
  error: string;
  /** Active certificate level from shared navigation. */
  activeCertificateLevel: CertificateLevelId;
  onRefresh: () => void;
}

interface TextQuestionDraft {
  id: string;
  type: "mcq" | "fill_blank" | "true_false";
  prompt: string;
  options: [string, string, string, string];
  mcqAnswer: "A" | "B" | "C" | "D";
  fillAnswers: string;
  tfAnswer: "true" | "false";
}

function emptyQuestion(index: number): TextQuestionDraft {
  return {
    id: `q-${index + 1}`,
    type: "mcq",
    prompt: "",
    options: ["", "", "", ""],
    mcqAnswer: "A",
    fillAnswers: "",
    tfAnswer: "true",
  };
}

function draftToQuestion(draft: TextQuestionDraft, index: number): Question {
  const base = {
    id: draft.id.trim() || `q-${index + 1}`,
    number: index + 1,
    prompt: draft.prompt.trim(),
  };

  if (draft.type === "fill_blank") {
    const accepted = draft.fillAnswers
      .split("/")
      .map((s) => s.trim())
      .filter(Boolean);
    return {
      ...base,
      type: "fill_blank",
      acceptedAnswers: accepted.length > 0 ? accepted : [""],
    };
  }

  if (draft.type === "true_false") {
    return {
      ...base,
      type: "true_false",
      answer: draft.tfAnswer,
    };
  }

  const letters = ["A", "B", "C", "D"] as const;
  const options = letters
    .map((letter, idx) => ({
      id: letter,
      text: draft.options[idx]?.trim() ?? "",
    }))
    .filter((opt) => opt.text.length > 0);

  const safeOptions =
    options.length >= 2
      ? options
      : [
          { id: "A", text: draft.options[0]?.trim() || "Option A" },
          { id: "B", text: draft.options[1]?.trim() || "Option B" },
        ];

  const validAnswer = safeOptions.some((o) => o.id === draft.mcqAnswer)
    ? draft.mcqAnswer
    : safeOptions[0].id;

  return {
    ...base,
    type: "mcq",
    options: safeOptions,
    answer: validAnswer,
  };
}

function suggestExamId(certLevel: CertificateLevelId): string {
  const suffix = String(Date.now()).slice(-4);
  return `${certLevel}-${suffix}`;
}

/**
 * Exam Management panel inside Teacher Studio:
 * - Scoped to the active certificate level (with option to view all certificates)
 * - Create new Certificate exam (text-only supported; media optional)
 * - Edit existing exam metadata (level, title, duration, status)
 */
export default function StudioExamsPanel({
  exams,
  loading,
  error,
  activeCertificateLevel,
  onRefresh,
}: StudioExamsPanelProps) {
  const router = useRouter();

  const [showAllLevels, setShowAllLevels] = useState(false);
  const [search, setSearch] = useState("");

  // Create form state
  const [creating, setCreating] = useState(false);
  const [newCertLevel, setNewCertLevel] = useState<CertificateLevelId>(
    activeCertificateLevel,
  );
  const [newId, setNewId] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newDuration, setNewDuration] = useState(45);
  const [newAudioPath, setNewAudioPath] = useState("");
  const [newStatus, setNewStatus] = useState<"draft" | "published">("published");
  const [newQuestions, setNewQuestions] = useState<TextQuestionDraft[]>([
    emptyQuestion(0),
  ]);

  // Edit existing exam metadata state
  const [editingExam, setEditingExam] = useState<ExamData | null>(null);
  const [editLoading, setEditLoading] = useState(false);
  const [editCertLevel, setEditCertLevel] =
    useState<CertificateLevelId>("movers");
  const [editTitle, setEditTitle] = useState("");
  const [editDuration, setEditDuration] = useState(45);
  const [editAudioPath, setEditAudioPath] = useState("");
  const [editStatus, setEditStatus] = useState<"draft" | "published">(
    "published",
  );

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [actionError, setActionError] = useState("");

  const filteredExams = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exams.filter((item) => {
      if (!showAllLevels && item.level !== activeCertificateLevel) {
        return false;
      }

      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
      );
    });
  }, [exams, showAllLevels, activeCertificateLevel, search]);

  function openCreateForm() {
    setEditingExam(null);
    setActionError("");
    setFeedback("");
    setNewCertLevel(activeCertificateLevel);
    setNewId(suggestExamId(activeCertificateLevel));
    setNewTitle("");
    setNewDuration(45);
    setNewAudioPath("");
    setNewStatus("published");
    setNewQuestions([emptyQuestion(0)]);
    setCreating(true);
  }

  async function openEditExam(level: LevelId, id: string) {
    setCreating(false);
    setActionError("");
    setFeedback("");
    setEditLoading(true);
    const outcome = await loadExamFile(level, id);
    setEditLoading(false);

    if (outcome.kind === "unauthorized") {
      router.replace("/studio/login");
      return;
    }
    if (outcome.kind === "error") {
      setActionError(outcome.message);
      return;
    }

    const loaded = outcome.exam;
    setEditingExam(loaded);
    setEditCertLevel(
      isCertificateLevelId(loaded.level)
        ? loaded.level
        : activeCertificateLevel,
    );
    setEditTitle(loaded.title);
    setEditDuration(loaded.durationMin);
    setEditAudioPath(loaded.audioPath ?? "");
    setEditStatus(loaded.status ?? "published");
  }

  async function handleCreateSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setActionError("");
    setFeedback("");

    const trimmedId = newId.trim();
    const trimmedTitle = newTitle.trim();
    if (!trimmedId || !trimmedTitle) {
      setActionError("Vui lòng nhập mã đề và tiêu đề đề thi.");
      return;
    }

    const validQuestions = newQuestions.filter(
      (q) => q.prompt.trim().length > 0,
    );
    if (validQuestions.length === 0) {
      setActionError("Cần ít nhất 1 câu hỏi có nội dung.");
      return;
    }

    const payload: ExamData = {
      id: trimmedId,
      level: newCertLevel,
      title: trimmedTitle,
      durationMin: Math.max(1, Number(newDuration) || 45),
      ...(newAudioPath.trim() ? { audioPath: newAudioPath.trim() } : {}),
      status: newStatus,
      parts: [
        {
          id: "part-1",
          title: "Phần 1",
          instruction: "Trả lời các câu hỏi sau.",
          layout: "question_list",
          questions: validQuestions.map(draftToQuestion),
        },
      ],
    };

    setSubmitting(true);
    const outcome = await createExamFile(payload);
    setSubmitting(false);

    if (!outcome.ok) {
      if (outcome.unauthorized) {
        router.replace("/studio/login");
        return;
      }
      setActionError(outcome.error);
      return;
    }

    setCreating(false);
    setFeedback(`Đã tạo đề thi "${trimmedTitle}" (${trimmedId}).`);
    onRefresh();
  }

  async function handleEditSave(event: React.FormEvent) {
    event.preventDefault();
    if (!editingExam || submitting) return;
    setActionError("");
    setFeedback("");

    const targetLevel: LevelId = editCertLevel;

    const updated: ExamData = {
      ...editingExam,
      level: targetLevel,
      title: editTitle.trim() || editingExam.title,
      durationMin: Math.max(1, Number(editDuration) || editingExam.durationMin),
      status: editStatus,
    };

    if (editAudioPath.trim()) {
      updated.audioPath = editAudioPath.trim();
    } else {
      delete updated.audioPath;
    }

    setSubmitting(true);
    const outcome =
      targetLevel === editingExam.level
        ? await saveExamFile(editingExam.level, editingExam.id, updated)
        : await createExamFile(updated);
    setSubmitting(false);

    if (!outcome.ok) {
      if (outcome.unauthorized) {
        router.replace("/studio/login");
        return;
      }
      setActionError(outcome.error);
      return;
    }

    setEditingExam(outcome.exam);
    setFeedback(`Đã lưu thông tin đề "${updated.title}".`);
    onRefresh();
  }

  function updateQuestionDraft(
    index: number,
    patch: Partial<TextQuestionDraft>,
  ) {
    setNewQuestions((prev) =>
      prev.map((q, i) => (i === index ? { ...q, ...patch } : q)),
    );
  }

  return (
    <section className={`${swissCardClass} space-y-5`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold tracking-tight text-hub-text">
            Quản lý đề thi
          </h2>
          <p className="text-sm text-hub-muted">
            Tạo đề mới, chỉnh thông tin danh mục và lọc theo Chứng chỉ hoặc Ôn
            thi ở trường.
          </p>
        </div>

        <SlideButton
          variant="primary"
          size="sm"
          arrow="none"
          onClick={openCreateForm}
        >
          + Tạo đề mới
        </SlideButton>
      </div>

      {/* Scope & search filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-y border-hub-border py-3">
        <label className="flex items-center gap-2 font-mono text-xs text-hub-muted">
          <input
            type="checkbox"
            checked={showAllLevels}
            onChange={(e) => setShowAllLevels(e.target.checked)}
            className="accent-hub-accent"
          />
          Hiển thị tất cả cấp độ chứng chỉ
        </label>

        <input
          type="search"
          aria-label="Tìm đề thi theo tên hoặc mã"
          placeholder="Tìm tiêu đề hoặc mã đề…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={`${swissInputClass} min-h-[34px] py-1.5 text-xs sm:w-56`}
        />
      </div>

      {actionError && (
        <p role="alert" className="text-sm font-medium text-rose-400">
          {actionError}
        </p>
      )}
      {feedback && (
        <p role="status" className="text-sm font-medium text-hub-accent">
          {feedback}
        </p>
      )}

      {/* Create New Exam Form */}
      {creating && (
        <form
          onSubmit={handleCreateSubmit}
          className={`${swissSubPanelClass} space-y-4 border-hub-accent/50`}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-hub-text">
              Tạo đề thi mới
            </h3>
            <button
              type="button"
              onClick={() => setCreating(false)}
              className={`${swissFocusRing} font-mono text-xs text-hub-muted hover:text-hub-text`}
            >
              Đóng ×
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="space-y-1.5">
              <span className={swissLabelClass}>Cấp độ chứng chỉ</span>
              <select
                value={newCertLevel}
                onChange={(e) => {
                  const next = e.target.value as CertificateLevelId;
                  setNewCertLevel(next);
                  setNewId(suggestExamId(next));
                }}
                className={swissSelectClass}
              >
                {CERTIFICATE_LEVELS.map((lvl) => (
                  <option key={lvl.id} value={lvl.id}>
                    {lvl.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5">
              <span className={swissLabelClass}>Mã đề (ID)</span>
              <input
                type="text"
                required
                value={newId}
                onChange={(e) => setNewId(e.target.value)}
                placeholder="mv1-04"
                className={`${swissInputClass} font-mono text-xs`}
              />
            </label>

            <label className="space-y-1.5">
              <span className={swissLabelClass}>Thời lượng (phút)</span>
              <input
                type="number"
                min={1}
                max={180}
                required
                value={newDuration}
                onChange={(e) => setNewDuration(Number(e.target.value))}
                className={swissInputClass}
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="space-y-1.5 sm:col-span-2">
              <span className={swissLabelClass}>Tiêu đề đề thi</span>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Cambridge Movers - Practice Test"
                className={swissInputClass}
              />
            </label>

            <label className="space-y-1.5">
              <span className={swissLabelClass}>Trạng thái</span>
              <select
                value={newStatus}
                onChange={(e) =>
                  setNewStatus(e.target.value as "draft" | "published")
                }
                className={swissSelectClass}
              >
                <option value="published">Published (hiển thị ở Hub)</option>
                <option value="draft">Draft (nháp)</option>
              </select>
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className={swissLabelClass}>
              Đường dẫn Audio (không bắt buộc — để trống nếu đề chỉ có văn bản)
            </span>
            <input
              type="text"
              value={newAudioPath}
              onChange={(e) => setNewAudioPath(e.target.value)}
              placeholder="/audio/..."
              className={`${swissInputClass} font-mono text-xs`}
            />
          </label>

          {/* Text-only Question Builder */}
          <div className="space-y-3 border-t border-hub-border pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className={swissLabelClass}>
                Câu hỏi văn bản ({newQuestions.length}) — không yêu cầu ảnh/PDF
              </span>
              <button
                type="button"
                onClick={() =>
                  setNewQuestions((prev) => [
                    ...prev,
                    emptyQuestion(prev.length),
                  ])
                }
                className={`${swissFocusRing} rounded-[2px] border border-hub-border px-2.5 py-1 font-mono text-[11px] text-hub-text hover:border-hub-accent hover:text-hub-accent`}
              >
                + Thêm câu
              </button>
            </div>

            <div className="space-y-3">
              {newQuestions.map((q, idx) => (
                <div
                  key={q.id}
                  className="space-y-2 rounded-[2px] border border-hub-border bg-hub-surface p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`${swissMonoClass} text-[11px] text-hub-accent`}
                    >
                      Câu {pad2(idx + 1)}
                    </span>
                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`Loại câu hỏi ${idx + 1}`}
                        value={q.type}
                        onChange={(e) =>
                          updateQuestionDraft(idx, {
                            type: e.target.value as TextQuestionDraft["type"],
                          })
                        }
                        className={`${swissSelectClass} min-h-[28px] w-auto py-0.5 text-xs`}
                      >
                        <option value="mcq">Trắc nghiệm (MCQ)</option>
                        <option value="fill_blank">Điền từ</option>
                        <option value="true_false">Đúng / Sai</option>
                      </select>
                      {newQuestions.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setNewQuestions((prev) =>
                              prev.filter((_, i) => i !== idx),
                            )
                          }
                          className="font-mono text-[11px] text-rose-300 hover:text-rose-200"
                        >
                          Xoá
                        </button>
                      )}
                    </div>
                  </div>

                  <input
                    type="text"
                    required
                    placeholder="Nội dung câu hỏi…"
                    value={q.prompt}
                    onChange={(e) =>
                      updateQuestionDraft(idx, { prompt: e.target.value })
                    }
                    className={swissInputClass}
                  />

                  {q.type === "mcq" && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {(["A", "B", "C", "D"] as const).map((letter, optIdx) => (
                        <div key={letter} className="flex items-center gap-1.5">
                          <input
                            type="radio"
                            name={`mcq-${q.id}`}
                            checked={q.mcqAnswer === letter}
                            onChange={() =>
                              updateQuestionDraft(idx, { mcqAnswer: letter })
                            }
                            aria-label={`Đáp án đúng ${letter}`}
                            className="accent-hub-accent"
                          />
                          <input
                            type="text"
                            placeholder={`Đáp án ${letter}`}
                            value={q.options[optIdx]}
                            onChange={(e) => {
                              const nextOpts: [string, string, string, string] = [
                                ...q.options,
                              ];
                              nextOpts[optIdx] = e.target.value;
                              updateQuestionDraft(idx, { options: nextOpts });
                            }}
                            className={`${swissInputClass} min-h-[34px] py-1 text-xs`}
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {q.type === "fill_blank" && (
                    <input
                      type="text"
                      placeholder="Đáp án chấp nhận (dùng dấu / cho nhiều đáp án)"
                      value={q.fillAnswers}
                      onChange={(e) =>
                        updateQuestionDraft(idx, {
                          fillAnswers: e.target.value,
                        })
                      }
                      className={`${swissInputClass} min-h-[34px] py-1 text-xs`}
                    />
                  )}

                  {q.type === "true_false" && (
                    <select
                      value={q.tfAnswer}
                      onChange={(e) =>
                        updateQuestionDraft(idx, {
                          tfAnswer: e.target.value as "true" | "false",
                        })
                      }
                      className={`${swissSelectClass} min-h-[34px] w-auto py-1 text-xs`}
                    >
                      <option value="true">True</option>
                      <option value="false">False</option>
                    </select>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <SlideButton
              type="submit"
              variant="primary"
              size="sm"
              arrow="none"
              disabled={submitting}
            >
              {submitting ? "Đang tạo…" : "Lưu đề thi"}
            </SlideButton>
            <SlideButton
              type="button"
              variant="secondary"
              size="sm"
              arrow="none"
              onClick={() => setCreating(false)}
            >
              Huỷ
            </SlideButton>
          </div>
        </form>
      )}

      {/* Edit Existing Exam Metadata Form */}
      {editLoading && (
        <p className="text-sm text-hub-muted">Đang tải thông tin đề…</p>
      )}
      {editingExam && !editLoading && (
        <form
          onSubmit={handleEditSave}
          className={`${swissSubPanelClass} space-y-4 border-hub-accent/50`}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-hub-text">
              Chỉnh sửa đề ·{" "}
              <span className="font-mono text-hub-accent">{editingExam.id}</span>
            </h3>
            <button
              type="button"
              onClick={() => setEditingExam(null)}
              className={`${swissFocusRing} font-mono text-xs text-hub-muted hover:text-hub-text`}
            >
              Đóng ×
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="space-y-1.5">
              <span className={swissLabelClass}>Cấp độ chứng chỉ</span>
              <select
                value={editCertLevel}
                onChange={(e) =>
                  setEditCertLevel(e.target.value as CertificateLevelId)
                }
                className={swissSelectClass}
              >
                {CERTIFICATE_LEVELS.map((lvl) => (
                  <option key={lvl.id} value={lvl.id}>
                    {lvl.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5">
              <span className={swissLabelClass}>Thời lượng (phút)</span>
              <input
                type="number"
                min={1}
                max={180}
                required
                value={editDuration}
                onChange={(e) => setEditDuration(Number(e.target.value))}
                className={swissInputClass}
              />
            </label>

            <label className="space-y-1.5">
              <span className={swissLabelClass}>Trạng thái</span>
              <select
                value={editStatus}
                onChange={(e) =>
                  setEditStatus(e.target.value as "draft" | "published")
                }
                className={swissSelectClass}
              >
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </select>
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1.5">
              <span className={swissLabelClass}>Tiêu đề đề thi</span>
              <input
                type="text"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className={swissInputClass}
              />
            </label>

            <label className="space-y-1.5">
              <span className={swissLabelClass}>
                Đường dẫn Audio (không bắt buộc)
              </span>
              <input
                type="text"
                value={editAudioPath}
                onChange={(e) => setEditAudioPath(e.target.value)}
                placeholder="/audio/..."
                className={`${swissInputClass} font-mono text-xs`}
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SlideButton
              type="submit"
              variant="primary"
              size="sm"
              arrow="none"
              disabled={submitting}
            >
              {submitting ? "Đang lưu…" : "Lưu thay đổi"}
            </SlideButton>
            <SlideButton
              type="button"
              variant="secondary"
              size="sm"
              arrow="none"
              onClick={() => setEditingExam(null)}
            >
              Huỷ
            </SlideButton>
          </div>
        </form>
      )}

      {/* Exam List */}
      {loading ? (
        <p className="text-sm text-hub-muted">Đang tải danh sách đề…</p>
      ) : error ? (
        <p role="alert" className="text-sm font-medium text-rose-400">
          {error}
        </p>
      ) : filteredExams.length === 0 ? (
        <div className="rounded-[2px] border border-dashed border-hub-border px-4 py-10 text-center">
          <p className="text-sm text-hub-muted">Chưa có đề thi.</p>
        </div>
      ) : (
        <ul className="divide-y divide-hub-border border border-hub-border bg-hub-bg">
          {filteredExams.map((item) => {
            const scopeTag = item.level.toUpperCase();

            return (
              <li
                key={`${item.level}:${item.id}`}
                className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={swissTagAccentClass}>{scopeTag}</span>
                    {item.status === "draft" && (
                      <span className={swissTagWarnClass}>Draft</span>
                    )}
                    {item.hasAudio && (
                      <span className={swissTagMutedClass}>Có nghe</span>
                    )}
                    <span className="truncate text-sm font-medium text-hub-text">
                      {item.title}
                    </span>
                  </div>
                  <p
                    className={`${swissMonoClass} text-[11px] tracking-[0.08em] text-hub-muted`}
                  >
                    {item.id}
                    {item.durationMin !== undefined
                      ? ` · ${item.durationMin} phút`
                      : ""}
                    {item.questionCount !== undefined
                      ? ` · ${pad2(item.questionCount)} câu`
                      : ""}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void openEditExam(item.level, item.id)}
                    className={`${swissFocusRing} inline-flex min-h-[32px] items-center rounded-[2px] border border-hub-border px-3 font-mono text-[11px] tracking-[0.08em] text-hub-text uppercase transition-colors hover:border-hub-accent hover:text-hub-accent`}
                  >
                    Sửa
                  </button>
                  <Link
                    href={`/exam/${item.level}/${item.id}`}
                    target="_blank"
                    className={`${swissFocusRing} inline-flex min-h-[32px] items-center rounded-[2px] border border-hub-border px-3 font-mono text-[11px] tracking-[0.08em] text-hub-muted uppercase transition-colors hover:border-hub-accent hover:text-hub-accent`}
                  >
                    Mở ↗
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
