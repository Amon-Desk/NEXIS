"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BookPagePane } from "@/components/exam/BookMedia";
import { notifyLeaderboardUpdated } from "@/components/hub/useLeaderboard";
import SlideButton from "@/components/ui/SlideButton";
import {
  swissFocusRing,
  swissInputClass,
  swissLabelClass,
  swissMonoClass,
  swissPanelClass,
  swissSubPanelClass,
  swissTagClass,
  swissTagDangerClass,
  swissTagMutedClass,
  swissTagSuccessClass,
} from "@/components/ui/swissStyles";
import {
  getSubjectiveScoringConfig,
  GRADING_STATUS_LABELS,
  type ManualGradesMap,
  type QuestionGradingStatus,
} from "@/lib/grading";
import { buildAnswerReview, type QuestionReview } from "@/lib/review";
import {
  buildQuestionReviewFromSnapshot,
  isResultReviewSnapshot,
  type ResultReviewSnapshot,
} from "@/lib/reviewSnapshot";
import type { ExamResultRow } from "@/lib/types/studio";
import type { ExamData, ExamPart, Question, UserAnswersMap } from "@/types/exam";

/** Semantic Pending Yellow tag, clearly distinguishable in both Certificate and School themes. */
const PENDING_TAG_CLASS = `${swissTagClass} border-yellow-400/75 bg-yellow-400/15 text-yellow-200`;

function statusTagClass(status: QuestionGradingStatus): string {
  switch (status) {
    case "correct":
    case "graded":
      return swissTagSuccessClass;
    case "incorrect":
      return swissTagDangerClass;
    case "pending":
      return PENDING_TAG_CLASS;
    case "unanswered":
    case "ungraded":
    default:
      return swissTagMutedClass;
  }
}

type DetailState =
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | {
      phase: "ready";
      exam: ExamData | null;
      reviewSnapshot: ResultReviewSnapshot | null;
      row: ExamResultRow;
      review: QuestionReview[];
    };

function asAnswersMap(value: unknown): UserAnswersMap {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return {};
  }
  return value as UserAnswersMap;
}

function asManualGradesMap(value: unknown): ManualGradesMap {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return {};
  }
  return value as ManualGradesMap;
}

function findQuestionAndPart(
  exam: ExamData,
  questionId: string,
): { part: ExamPart; question: Question } | null {
  for (const part of exam.parts) {
    const question = part.questions.find((q) => q.id === questionId);
    if (question) return { part, question };
  }
  return null;
}

/**
 * Expanded per-question review & manual grading workspace for one submission
 * in the Teacher Studio results table. Supports both fixed exams and generated
 * Exam Simulation instances.
 */
export default function StudioSubmissionDetail({
  row,
  onRowUpdated,
}: {
  row: ExamResultRow;
  onRowUpdated?: (updated: ExamResultRow) => void;
}) {
  const router = useRouter();
  const [state, setState] = useState<DetailState>({ phase: "loading" });
  const [gradingQuestionId, setGradingQuestionId] = useState<string | null>(
    null,
  );
  const [scoreInput, setScoreInput] = useState("");
  const [feedbackInput, setFeedbackInput] = useState("");
  const [savingGrade, setSavingGrade] = useState(false);
  const [gradeError, setGradeError] = useState("");
  const [gradeNotice, setGradeNotice] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const res = await fetch(`/api/studio/results/${row.id}`, {
          cache: "no-store",
        });
        if (cancelled) return;
        if (res.status === 401) {
          router.replace("/studio/login");
          return;
        }
        const json = (await res.json().catch(() => null)) as {
          row?: ExamResultRow;
          exam?: ExamData | null;
          reviewSnapshot?: ResultReviewSnapshot | null;
          error?: string;
        } | null;

        if (!res.ok || !json?.row) {
          setState({
            phase: "error",
            message: json?.error ?? "Không tải được chi tiết bài nộp.",
          });
          return;
        }

        const snapshot = isResultReviewSnapshot(json.reviewSnapshot)
          ? json.reviewSnapshot
          : isResultReviewSnapshot(json.row.review_snapshot_json)
            ? json.row.review_snapshot_json
            : null;
        const exam = json.exam ?? null;

        if (!snapshot && !exam) {
          setState({
            phase: "error",
            message: `Không tìm thấy đề thi gốc khớp với "${row.exam_id}".`,
          });
          return;
        }

        const manualGrades = asManualGradesMap(json.row.manual_grades_json);
        const review = snapshot
          ? buildQuestionReviewFromSnapshot(snapshot, manualGrades)
          : buildAnswerReview(exam!, asAnswersMap(json.row.answers_json), {
              showZoneNotes: true,
              manualGrades,
              isAnonymous: false,
            });

        setState({
          phase: "ready",
          exam,
          reviewSnapshot: snapshot,
          row: json.row,
          review,
        });
      } catch {
        if (!cancelled) {
          setState({
            phase: "error",
            message: "Lỗi kết nối khi tải chi tiết bài nộp.",
          });
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [row.id, row.exam_id, router]);

  function openGradingPanel(item: QuestionReview) {
    setGradingQuestionId(item.id);
    setScoreInput(
      item.manualGrade ? String(item.manualGrade.score) : "",
    );
    setFeedbackInput(item.manualGrade?.feedback ?? "");
    setGradeError("");
    setGradeNotice("");
  }

  async function handleSaveManualGrade(questionId: string) {
    if (state.phase !== "ready" || savingGrade) return;
    const numericScore = Number(scoreInput.trim().replace(",", "."));
    if (!Number.isFinite(numericScore)) {
      setGradeError("Vui lòng nhập điểm hợp lệ.");
      return;
    }

    setSavingGrade(true);
    setGradeError("");
    setGradeNotice("");
    try {
      const res = await fetch(`/api/studio/results/${state.row.id}/grade`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionId,
          score: numericScore,
          feedback: feedbackInput.trim(),
        }),
      });
      if (res.status === 401) {
        router.replace("/studio/login");
        return;
      }
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        finalized?: boolean;
        row?: ExamResultRow;
        sheetsConfigured?: boolean;
        sentToSheets?: boolean;
        sheetsError?: string;
        error?: string;
      } | null;

      if (!res.ok || !json?.ok || !json.row) {
        setGradeError(json?.error ?? "Không thể lưu điểm chấm.");
        return;
      }

      const updatedRow = json.row;
      const updatedManualGrades = asManualGradesMap(updatedRow.manual_grades_json);
      const updatedReview = state.reviewSnapshot
        ? buildQuestionReviewFromSnapshot(state.reviewSnapshot, updatedManualGrades)
        : buildAnswerReview(
            state.exam!,
            asAnswersMap(updatedRow.answers_json),
            {
              showZoneNotes: true,
              manualGrades: updatedManualGrades,
              isAnonymous: false,
            },
          );

      setState({
        phase: "ready",
        exam: state.exam,
        reviewSnapshot: state.reviewSnapshot,
        row: updatedRow,
        review: updatedReview,
      });
      onRowUpdated?.(updatedRow);
      if (json.finalized) {
        notifyLeaderboardUpdated();
      }
      setGradingQuestionId(null);

      if (json.finalized) {
        if (json.sheetsConfigured && json.sentToSheets) {
          setGradeNotice(
            "Đã hoàn tất chấm bài và đồng bộ kết quả sang Google Sheets.",
          );
        } else if (json.sheetsConfigured && !json.sentToSheets) {
          setGradeNotice(
            `Đã hoàn tất chấm bài và lưu vào Studio (đồng bộ Google Sheets thất bại${json.sheetsError ? `: ${json.sheetsError}` : ""}).`,
          );
        } else {
          setGradeNotice("Đã hoàn tất chấm bài và cập nhật kết quả vào Studio.");
        }
      } else {
        setGradeNotice(
          `Đã lưu điểm câu này. Còn ${updatedRow.pending_manual_count ?? 0} câu tự luận chờ chấm.`,
        );
      }
    } catch {
      setGradeError("Lỗi kết nối khi lưu điểm chấm.");
    } finally {
      setSavingGrade(false);
    }
  }

  if (state.phase === "loading") {
    return <p className="px-4 py-4 text-sm text-hub-muted">Đang tải chi tiết bài làm…</p>;
  }

  if (state.phase === "error") {
    return (
      <p role="alert" className="px-4 py-4 text-sm font-medium text-rose-400">
        {state.message}
      </p>
    );
  }

  if (state.review.length === 0) {
    return (
      <p className="px-4 py-4 text-sm text-hub-muted">
        Bài nộp này không có câu trả lời nào để xem lại.
      </p>
    );
  }

  return (
    <div className="space-y-4 bg-hub-bg px-4 py-4">
      {gradeNotice && (
        <p
          role="status"
          className="border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200"
        >
          {gradeNotice}
        </p>
      )}

      <ul className="space-y-3 text-sm">
        {state.review.map((item) => {
          const isEditingThis = gradingQuestionId === item.id;
          const canManuallyGrade =
            Boolean(item.isSubjective) && item.status !== "unanswered";
          const snapshotItem = isEditingThis
            ? state.reviewSnapshot?.items.find((entry) => entry.id === item.id) ?? null
            : null;
          const examTaskContext =
            isEditingThis && state.exam
              ? findQuestionAndPart(state.exam, item.id)
              : null;
          const sampleAnswer =
            examTaskContext &&
            typeof examTaskContext.question.ui?.sampleAnswer === "string" &&
            examTaskContext.question.ui.sampleAnswer.trim().length > 0
              ? examTaskContext.question.ui.sampleAnswer.trim()
              : null;
          const taskContext = examTaskContext
            ? {
                partTitle: examTaskContext.part.title,
                instruction: examTaskContext.part.instruction,
                prompt: examTaskContext.question.prompt,
                imageSize: examTaskContext.part.imageSize,
                sampleAnswer,
              }
            : snapshotItem
              ? {
                  partTitle: snapshotItem.partTitle ?? item.partTitle ?? "",
                  instruction: snapshotItem.instruction ?? "",
                  prompt: snapshotItem.prompt ?? "",
                  imageSize: snapshotItem.imageSize,
                  sampleAnswer: null,
                }
              : null;
          const scoringConfig = examTaskContext && state.exam
            ? getSubjectiveScoringConfig(state.exam, examTaskContext.question)
            : snapshotItem?.scoringConfig ?? null;
          const taskImages = examTaskContext
            ? examTaskContext.part.imagePaths && examTaskContext.part.imagePaths.length > 0
              ? examTaskContext.part.imagePaths
              : examTaskContext.part.imagePath
                ? [examTaskContext.part.imagePath]
                : examTaskContext.question.imagePath
                  ? [examTaskContext.question.imagePath]
                  : []
            : snapshotItem?.imagePaths ?? [];

          return (
            <li
              key={item.id}
              className="space-y-2 border-b border-hub-border/60 pb-3 last:border-b-0 last:pb-0"
            >
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
                <span
                  className={`w-24 shrink-0 text-[10px] text-hub-muted ${swissMonoClass}`}
                >
                  Câu {item.number}
                </span>
                <span className={statusTagClass(item.status)}>
                  {GRADING_STATUS_LABELS[item.status]}
                </span>
                <span className="min-w-0 flex-1 text-hub-text">
                  <span className="text-hub-muted">Đã trả lời: </span>
                  {item.userAnswer.includes("\n") || item.isSubjective ? (
                    <div className="mt-1.5 border border-hub-border bg-hub-surface p-2.5 text-sm leading-6 whitespace-pre-wrap break-words text-hub-text">
                      {item.userAnswer}
                    </div>
                  ) : (
                    <span className="whitespace-pre-wrap break-words">
                      {item.userAnswer}
                    </span>
                  )}
                </span>

                {item.isSubjective ? (
                  <div className="flex shrink-0 items-center gap-2">
                    {typeof item.wordCount === "number" && item.wordCount > 0 && (
                      <span className="font-mono text-[11px] text-hub-muted tabular-nums">
                        {item.wordCount} từ
                      </span>
                    )}
                    {item.manualGrade && (
                      <span className="font-mono text-xs font-semibold text-emerald-300 tabular-nums">
                        {item.manualGrade.scoringFormat === "ielts_band"
                          ? `Band ${item.manualGrade.score}`
                          : `${item.manualGrade.score}/${item.manualGrade.maxScore}`}
                      </span>
                    )}
                    {canManuallyGrade && (
                      <button
                        type="button"
                        onClick={() =>
                          isEditingThis
                            ? setGradingQuestionId(null)
                            : openGradingPanel(item)
                        }
                        className={`min-h-[28px] rounded-[2px] border px-2.5 font-mono text-[10px] tracking-[0.08em] uppercase transition-colors ${swissFocusRing} ${
                          item.status === "pending"
                            ? "border-yellow-400/75 bg-yellow-400/15 text-yellow-200 hover:bg-yellow-400/25"
                            : "border-hub-border bg-hub-surface text-hub-text hover:border-hub-accent hover:text-hub-accent"
                        }`}
                      >
                        {isEditingThis
                          ? "Đóng"
                          : item.status === "graded"
                            ? "Sửa điểm"
                            : "Chấm bài"}
                      </button>
                    )}
                  </div>
                ) : (
                  <span className="text-xs text-hub-muted">
                    <span className="text-hub-muted/70">Đáp án: </span>
                    {item.correctAnswer || "—"}
                  </span>
                )}
              </div>

              {item.manualGrade?.feedback && !isEditingThis && (
                <p className="pl-0 text-xs text-hub-muted sm:pl-28">
                  <span className="font-mono text-[10px] uppercase">Nhận xét: </span>
                  {item.manualGrade.feedback}
                </p>
              )}

              {/* Focused manual grading workspace */}
              {isEditingThis && taskContext && scoringConfig && (
                <div className={`${swissPanelClass} mt-2 space-y-4 p-4`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hub-border pb-2.5">
                    <div>
                      <p
                        className={`${swissMonoClass} text-[10px] tracking-[0.14em] text-hub-accent`}
                      >
                        CHẤM BÀI THỦ CÔNG · {taskContext.partTitle}
                      </p>
                      <p className="mt-1 text-sm font-medium text-hub-text">
                        {taskContext.prompt}
                      </p>
                    </div>
                    {typeof item.wordCount === "number" && (
                      <span className={swissTagMutedClass}>
                        {item.wordCount} từ
                      </span>
                    )}
                  </div>

                  {taskContext.instruction && (
                    <p className="text-xs leading-relaxed text-hub-muted">
                      {taskContext.instruction}
                    </p>
                  )}

                  <div
                    className={
                      taskImages.length > 0
                        ? "grid grid-cols-1 gap-4 lg:grid-cols-2"
                        : "space-y-4"
                    }
                  >
                    {taskImages.length > 0 && (
                      <div className="space-y-2">
                        <p className={swissLabelClass}>Hình ảnh / Biểu đồ đề bài</p>
                        <div className="space-y-2">
                          {taskImages.map((imgPath, idx) => (
                            <BookPagePane
                              key={imgPath}
                              path={imgPath}
                              alt={`Đề bài ${taskContext.partTitle}${taskImages.length > 1 ? ` (${idx + 1})` : ""}`}
                              size={taskContext.imageSize}
                              zoomable
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="space-y-4">
                      <div className="space-y-1.5">
                        <p className={swissLabelClass}>
                          Bài làm của học sinh ({item.wordCount ?? 0} từ)
                        </p>
                        <div
                          className={`${swissSubPanelClass} max-h-96 overflow-y-auto text-sm leading-6 whitespace-pre-wrap break-words text-hub-text`}
                        >
                          {item.userAnswer}
                        </div>
                      </div>

                      {taskContext.sampleAnswer && (
                        <div className="space-y-1.5">
                          <p className={swissLabelClass}>
                            Đáp án mẫu tham khảo (chỉ giáo viên thấy)
                          </p>
                          <div className="border border-hub-accent/35 bg-hub-accent/5 px-3 py-2.5 text-xs leading-relaxed whitespace-pre-wrap text-hub-text/90">
                            {taskContext.sampleAnswer}
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="space-y-1.5">
                          <label
                            htmlFor={`grade-score-${item.id}`}
                            className={swissLabelClass}
                          >
                            {scoringConfig.label}
                          </label>
                          <input
                            id={`grade-score-${item.id}`}
                            type="number"
                            min={scoringConfig.min}
                            max={scoringConfig.max}
                            step={scoringConfig.step}
                            value={scoreInput}
                            onChange={(e) => {
                              setScoreInput(e.target.value);
                              setGradeError("");
                            }}
                            placeholder={
                              scoringConfig.scoringFormat === "ielts_band"
                                ? "VD: 6.5"
                                : `0–${scoringConfig.max}`
                            }
                            className={`${swissInputClass} font-mono tabular-nums`}
                          />
                        </div>

                        <div className="space-y-1.5 sm:col-span-2">
                          <label
                            htmlFor={`grade-feedback-${item.id}`}
                            className={swissLabelClass}
                          >
                            Nhận xét (tuỳ chọn)
                          </label>
                          <textarea
                            id={`grade-feedback-${item.id}`}
                            rows={3}
                            value={feedbackInput}
                            onChange={(e) => setFeedbackInput(e.target.value)}
                            placeholder="Ghi chú cho học sinh về bố cục, từ vựng, ngữ pháp…"
                            className={`${swissInputClass} min-h-[76px] resize-y`}
                          />
                        </div>
                      </div>

                      {gradeError && (
                        <p
                          role="alert"
                          className="text-xs font-medium text-rose-400"
                        >
                          {gradeError}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <SlideButton
                          type="button"
                          variant="secondary"
                          size="sm"
                          arrow="none"
                          onClick={() => setGradingQuestionId(null)}
                          disabled={savingGrade}
                        >
                          Huỷ
                        </SlideButton>
                        <SlideButton
                          type="button"
                          variant="primary"
                          size="sm"
                          arrow="none"
                          onClick={() => void handleSaveManualGrade(item.id)}
                          disabled={savingGrade || !scoreInput.trim()}
                        >
                          {savingGrade ? "Đang lưu…" : "Lưu điểm"}
                        </SlideButton>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
