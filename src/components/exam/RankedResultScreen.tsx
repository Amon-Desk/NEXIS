"use client";

import SlideButton from "@/components/ui/SlideButton";
import {
  swissLabelClass,
  swissMonoClass,
  swissPanelClass,
  swissTagAccentClass,
  swissTagDangerClass,
  swissTagMutedClass,
  swissTagSuccessClass,
  swissTagWarnClass,
} from "@/components/ui/swissStyles";
import {
  formatScore,
  GRADING_STATUS_LABELS,
  type QuestionGradingStatus,
} from "@/lib/grading";
import { examCode } from "@/lib/hubFormat";
import { SKILL_SCOPE_LABELS } from "@/lib/modular/skillScopes";
import type { SkillScope } from "@/lib/modular/types";
import type { QuestionReview } from "@/lib/review";
import type { SubmitStatus } from "@/lib/submit";
import { formatTime } from "@/lib/time";
import type { VerifiedRankedResult } from "@/lib/types/studio";
import type { ExamData } from "@/types/exam";
import ResultReturnSlide from "./ResultReturnSlide";
import ReviewAnswerCard from "./ReviewAnswerCard";

export interface AnonymousSimulationResult {
  generatedId: string;
  blueprintId: string;
  blueprintVersion: number;
  score: number;
  total: number;
  percentage: number;
  durationSec: number;
  wrongQuestions: string;
  subjectiveCount: number;
  review: QuestionReview[];
}

interface RankedResultScreenProps {
  simulationMode: "anonymous" | "teacher";
  skillScope?: SkillScope;
  exam: ExamData;
  studentName: string;
  className: string;
  teacherName: string;
  submitStatus: SubmitStatus;
  submitMessage: string | null;
  verifiedResult: VerifiedRankedResult | null;
  anonymousResult?: AnonymousSimulationResult | null;
  anonymousLoading?: boolean;
  anonymousError?: string | null;
  onRetrySubmit: () => void;
}

const CORNER_MARKS = [
  "-top-[6px] -left-[5px]",
  "-top-[6px] -right-[5px]",
  "-bottom-[6px] -left-[5px]",
  "-bottom-[6px] -right-[5px]",
];

function statusTagClass(status: QuestionGradingStatus): string {
  switch (status) {
    case "correct":
    case "graded":
      return swissTagSuccessClass;
    case "incorrect":
      return swissTagDangerClass;
    case "pending":
      return swissTagWarnClass;
    case "unanswered":
    case "ungraded":
    default:
      return swissTagMutedClass;
  }
}

function statusBorderClass(status: QuestionGradingStatus): string {
  switch (status) {
    case "correct":
    case "graded":
      return "bg-emerald-400";
    case "incorrect":
      return "bg-rose-500";
    case "pending":
      return "bg-amber-400";
    default:
      return "bg-hub-border";
  }
}

/**
 * Exam Simulation ("Thi mô phỏng") Result Screen:
 * - Anonymous Simulation: shows objective score, full answer review with
 *   verified explanations, and marks subjective tasks as ungraded (no teacher).
 * - Teacher-Associated Simulation: shows server-verified objective results,
 *   indicates pending manual evaluation when applicable, and strictly omits
 *   correct answer keys and educational explanations.
 */
export default function RankedResultScreen({
  simulationMode,
  skillScope = "full",
  exam,
  studentName,
  className,
  teacherName,
  submitStatus,
  submitMessage,
  verifiedResult,
  anonymousResult = null,
  anonymousLoading = false,
  anonymousError = null,
  onRetrySubmit,
}: RankedResultScreenProps) {
  const isAnonymous = simulationMode === "anonymous";

  const isConfirmed = isAnonymous
    ? Boolean(anonymousResult) && !anonymousLoading && !anonymousError
    : Boolean(verifiedResult) &&
      (submitStatus === "saved-with-sheets" ||
        submitStatus === "saved-no-sheets" ||
        submitStatus === "sheets-failed");

  const isSending = isAnonymous
    ? anonymousLoading
    : submitStatus === "sending" || submitStatus === "idle";

  const isFailed = isAnonymous
    ? Boolean(anonymousError)
    : submitStatus === "error" || submitStatus === "teacher-mismatch";

  const pendingManualCount = verifiedResult?.pendingManualCount ?? 0;
  const hasPendingManual = !isAnonymous && pendingManualCount > 0;

  const skillLabel = SKILL_SCOPE_LABELS[skillScope];
  const infoItems = isAnonymous
    ? [
        { label: "Chế độ", value: "SIMULACRUM · Tự luyện", mono: false },
        ...(skillScope !== "full"
          ? [{ label: "Phạm vi kỹ năng", value: skillLabel, mono: false }]
          : []),
        { label: "Báo cáo giáo viên", value: "Không gửi", mono: false },
        {
          label: "Thời gian làm bài",
          value: anonymousResult
            ? formatTime(anonymousResult.durationSec)
            : "—",
          mono: true,
        },
        {
          label: "Mã lượt thi",
          value: anonymousResult?.generatedId ?? exam.id,
          mono: true,
        },
      ]
    : [
        { label: "Chế độ", value: "SIMULACRUM · Giáo viên", mono: false },
        ...(skillScope !== "full"
          ? [{ label: "Phạm vi kỹ năng", value: skillLabel, mono: false }]
          : []),
        { label: "Học sinh", value: studentName, mono: false },
        { label: "Lớp", value: className, mono: false },
        { label: "Giáo viên", value: teacherName, mono: false },
        {
          label: "Thời gian làm bài",
          value: verifiedResult ? formatTime(verifiedResult.durationSec) : "—",
          mono: true,
        },
      ];

  return (
    <div className="exam-shell flex flex-1 flex-col">
      <header className="sticky top-0 z-20 border-b border-hub-border bg-hub-bg">
        <div className="mx-auto flex h-14 w-full max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <p
            className={`${swissMonoClass} text-[12px] tracking-[0.2em] text-hub-text`}
          >
            NEXIS <span className="text-hub-accent">{"//"}</span> THI MÔ PHỎNG
          </p>
          <ResultReturnSlide />
        </div>
      </header>

      <section className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hub-border pb-5">
          <div className="min-w-0 space-y-1.5">
            <p
              className={`${swissMonoClass} text-[11px] tracking-[0.18em] text-hub-accent`}
            >
              Thi mô phỏng · {examCode(exam.id)}
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-hub-text sm:text-3xl">
              {isConfirmed
                ? "Kết quả thi mô phỏng"
                : isFailed
                  ? "Chưa thể xác nhận nộp bài"
                  : "Đang chấm điểm trên máy chủ..."}
            </h1>
            <p className="text-sm text-hub-muted">{exam.title}</p>
          </div>
          <span
            className={
              hasPendingManual
                ? swissTagWarnClass
                : isConfirmed
                  ? swissTagAccentClass
                  : swissTagMutedClass
            }
          >
            {isAnonymous
              ? "Tự luyện ẩn danh"
              : hasPendingManual
                ? `Chờ chấm (${pendingManualCount} bài tự luận)`
                : isConfirmed
                  ? "Đã hoàn tất"
                  : "Thi mô phỏng"}
          </span>
        </div>

        {isSending && (
          <div
            role="status"
            className={`${swissPanelClass} flex flex-col items-center justify-center gap-3 p-8 text-center`}
          >
            <p
              className={`${swissMonoClass} text-xs tracking-[0.16em] text-hub-accent`}
            >
              ĐANG XÁC MINH & CHẤM ĐIỂM
            </p>
            <p className="text-sm text-hub-muted">
              Hệ thống đang chấm phần câu hỏi tự động trên máy chủ. Vui lòng
              không đóng trang.
            </p>
          </div>
        )}

        {isFailed && (
          <div
            role="alert"
            className="flex flex-col gap-4 border border-rose-500/50 bg-rose-500/10 p-5 text-sm text-rose-200"
          >
            <div className="space-y-1">
              <p className="font-semibold text-rose-100">
                Nộp bài chưa thành công
              </p>
              <p className="text-xs leading-relaxed text-rose-200/90">
                {(isAnonymous ? anonymousError : submitMessage) ||
                  "Không thể kết nối máy chủ để chấm điểm. Bài làm của bạn vẫn được giữ nguyên để thử gửi lại."}
              </p>
            </div>
            {(isAnonymous || submitStatus === "error") && (
              <div>
                <SlideButton
                  variant="primary"
                  size="md"
                  arrow="none"
                  onClick={onRetrySubmit}
                >
                  Thử gửi lại
                </SlideButton>
              </div>
            )}
          </div>
        )}

        {isConfirmed && isAnonymous && anonymousResult && (
          <div className="grid gap-4 lg:grid-cols-2">
            <div
              className={`${swissPanelClass} relative flex flex-col items-center justify-center p-6 text-center`}
            >
              {CORNER_MARKS.map((position) => (
                <span
                  key={position}
                  aria-hidden="true"
                  className={`pointer-events-none absolute ${position} font-mono text-[10px] leading-none text-hub-muted/50 select-none`}
                >
                  +
                </span>
              ))}
              <p
                className={`${swissMonoClass} text-[10px] tracking-[0.18em] text-hub-muted`}
              >
                Điểm phần trắc nghiệm / tự động
              </p>
              <p className="mt-2.5 font-mono text-5xl font-bold tracking-tight text-hub-accent tabular-nums">
                {Math.round(anonymousResult.percentage * 10) / 10}%
              </p>
              <p className="mt-2 font-mono text-base text-hub-text tabular-nums">
                {formatScore(anonymousResult.score)} /{" "}
                {formatScore(anonymousResult.total)} điểm
              </p>
              {anonymousResult.subjectiveCount > 0 && (
                <p className="mt-3 border border-hub-border bg-hub-bg px-3 py-1 font-mono text-[11px] text-hub-muted">
                  {anonymousResult.subjectiveCount} câu tự luận · Chưa chấm điểm
                </p>
              )}
            </div>

            <div className="flex min-w-0 flex-col gap-4">
              <dl
                className={`${swissPanelClass} grid flex-1 grid-cols-2 gap-x-4 gap-y-4 p-5`}
              >
                {infoItems.map((item) => (
                  <div key={item.label} className="min-w-0 space-y-1">
                    <dt className={swissLabelClass}>{item.label}</dt>
                    <dd
                      title={item.value}
                      className={`truncate text-sm font-medium text-hub-text ${
                        item.mono ? "font-mono tabular-nums" : ""
                      }`}
                    >
                      {item.value}
                    </dd>
                  </div>
                ))}
              </dl>

              <div
                role="status"
                className="border border-hub-border bg-hub-surface px-4 py-3 text-xs leading-relaxed text-hub-muted"
              >
                Chế độ Thi mô phỏng tự luyện ẩn danh: kết quả không gửi tới giáo
                viên và không ghi vào bảng xếp hạng.
              </div>
            </div>
          </div>
        )}

        {isConfirmed && !isAnonymous && verifiedResult && (
          <div className="grid gap-4 lg:grid-cols-2">
            <div
              className={`${swissPanelClass} relative flex flex-col items-center justify-center p-6 text-center`}
            >
              {CORNER_MARKS.map((position) => (
                <span
                  key={position}
                  aria-hidden="true"
                  className={`pointer-events-none absolute ${position} font-mono text-[10px] leading-none text-hub-muted/50 select-none`}
                >
                  +
                </span>
              ))}
              <p
                className={`${swissMonoClass} text-[10px] tracking-[0.18em] text-hub-muted`}
              >
                {hasPendingManual
                  ? "Điểm phần chấm tự động"
                  : "Điểm xác minh trên máy chủ"}
              </p>
              <p className="mt-2.5 font-mono text-5xl font-bold tracking-tight text-hub-accent tabular-nums">
                {Math.round(verifiedResult.percentage * 10) / 10}%
              </p>
              <p className="mt-2 font-mono text-base text-hub-text tabular-nums">
                {formatScore(verifiedResult.score)} /{" "}
                {formatScore(verifiedResult.total)} điểm
              </p>
              {hasPendingManual ? (
                <p className="mt-3 border border-amber-400/50 bg-amber-400/10 px-3 py-1 font-mono text-[11px] text-amber-300">
                  Còn {pendingManualCount} phần tự luận chờ giáo viên chấm
                </p>
              ) : (
                <p className="mt-3 border border-hub-accent/40 bg-hub-accent/10 px-3 py-1 font-mono text-[11px] text-hub-accent">
                  Đã xác nhận kết quả thi mô phỏng
                </p>
              )}
            </div>

            <div className="flex min-w-0 flex-col gap-4">
              <dl
                className={`${swissPanelClass} grid flex-1 grid-cols-2 gap-x-4 gap-y-4 p-5`}
              >
                {infoItems.map((item) => (
                  <div key={item.label} className="min-w-0 space-y-1">
                    <dt className={swissLabelClass}>{item.label}</dt>
                    <dd
                      title={item.value}
                      className={`truncate text-sm font-medium text-hub-text ${
                        item.mono ? "font-mono tabular-nums" : ""
                      }`}
                    >
                      {item.value}
                    </dd>
                  </div>
                ))}
              </dl>

              <div
                role="status"
                className={`border px-4 py-3 text-xs leading-relaxed ${
                  hasPendingManual
                    ? "border-amber-400/50 bg-amber-400/10 text-amber-200"
                    : "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                }`}
              >
                {hasPendingManual
                  ? "Đã lưu bài làm vào Studio của giáo viên. Các bài viết/tự luận đang ở trạng thái Chờ chấm và sẽ được cập nhật khi giáo viên chấm xong."
                  : submitStatus === "saved-with-sheets"
                    ? "Đã lưu kết quả xác minh vào Studio và gửi sang Google Sheets."
                    : submitStatus === "sheets-failed"
                      ? "Đã lưu kết quả xác minh vào Studio (gửi Google Sheets thất bại)."
                      : "Đã lưu kết quả xác minh vào Studio của giáo viên."}
              </div>

              <p className="font-mono text-[11px] text-hub-muted">
                Mã đề: {verifiedResult.generatedId} · Blueprint{" "}
                {verifiedResult.blueprintId} v{verifiedResult.blueprintVersion}
              </p>
            </div>
          </div>
        )}

        {/* Anonymous Simulation Review: full answer review + verified explanations + ungraded subjective */}
        {isConfirmed &&
          isAnonymous &&
          anonymousResult &&
          anonymousResult.review.length > 0 && (
            <section className="space-y-6 pt-2">
              <div className="flex items-center justify-between gap-3 border-b border-hub-border pb-3">
                <h2 className="text-lg font-semibold tracking-tight text-hub-text">
                  Xem lại đáp án
                </h2>
                <span className={swissTagMutedClass}>
                  {anonymousResult.review.filter((i) => i.status === "correct").length}
                  /
                  {anonymousResult.review.filter((i) => !i.isSubjective).length}{" "}
                  câu đúng
                </span>
              </div>

              {exam.parts.map((part) => {
                const partItems = anonymousResult.review.filter(
                  (item) => item.partId === part.id,
                );
                if (partItems.length === 0) return null;
                return (
                  <div key={part.id} className="space-y-3">
                    <div className="flex items-center justify-between gap-3 border-b border-hub-border pb-2">
                      <h3
                        className={`${swissMonoClass} text-xs font-semibold tracking-[0.14em] text-hub-accent`}
                      >
                        {part.title}
                      </h3>
                    </div>
                    <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                      {partItems.map((item) => (
                        <ReviewAnswerCard
                          key={item.id}
                          item={item}
                          revealImmediately
                          showExplanation
                          showImage={Boolean(item.imagePath)}
                        />
                      ))}
                    </ul>
                  </div>
                );
              })}
            </section>
          )}

        {/* Teacher-Associated Simulation Review: status + student answer only (no answer keys/explanations) */}
        {isConfirmed &&
          !isAnonymous &&
          verifiedResult?.review &&
          verifiedResult.review.length > 0 && (
            <section className="space-y-6 pt-2">
              <div className="flex items-center justify-between gap-3 border-b border-hub-border pb-3">
                <h2 className="text-lg font-semibold tracking-tight text-hub-text">
                  Xem lại bài làm
                </h2>
                <span className={swissTagMutedClass}>
                  {
                    verifiedResult.review.filter(
                      (item) => item.status === "correct",
                    ).length
                  }
                  /
                  {
                    verifiedResult.review.filter((item) => !item.isSubjective)
                      .length
                  }{" "}
                  câu đúng
                </span>
              </div>

              {exam.parts.map((part) => {
                const partItems = verifiedResult.review!.filter(
                  (item) => item.partId === part.id,
                );
                if (partItems.length === 0) return null;

                return (
                  <div key={part.id} className="space-y-3">
                    <div className="flex items-center justify-between gap-3 border-b border-hub-border pb-2">
                      <h3
                        className={`${swissMonoClass} text-xs font-semibold tracking-[0.14em] text-hub-accent`}
                      >
                        {part.title}
                      </h3>
                    </div>

                    <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                      {partItems.map((item) => {
                        const status: QuestionGradingStatus =
                          item.status ??
                          (item.isCorrect ? "correct" : "incorrect");
                        return (
                          <li
                            key={item.id}
                            className={`${swissPanelClass} relative overflow-hidden p-4 pl-5 text-sm`}
                          >
                            <span
                              aria-hidden="true"
                              className={`absolute inset-y-0 left-0 w-[2px] ${statusBorderClass(status)}`}
                            />
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 space-y-1">
                                {item.partTitle && (
                                  <p
                                    className={`${swissMonoClass} truncate text-[10px] tracking-[0.12em] text-hub-muted`}
                                  >
                                    {item.partTitle}
                                  </p>
                                )}
                                <span className="block font-mono text-sm font-semibold text-hub-text">
                                  Câu {item.number}
                                </span>
                              </div>
                              <span className={statusTagClass(status)}>
                                {GRADING_STATUS_LABELS[status]}
                              </span>
                            </div>

                            <div className="mt-3 text-xs text-hub-muted">
                              <span>Trả lời của bạn: </span>
                              {item.userAnswer.includes("\n") ? (
                                <div className="mt-1.5 border border-hub-border bg-hub-bg p-2.5 text-sm leading-6 font-normal whitespace-pre-wrap break-words text-hub-text">
                                  {item.userAnswer}
                                </div>
                              ) : (
                                <span className="text-sm font-medium whitespace-pre-wrap break-words text-hub-text">
                                  {item.userAnswer}
                                </span>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </section>
          )}

        <div className="flex flex-col gap-3 border-t border-hub-border pt-6 sm:flex-row">
          <SlideButton
            variant="primary"
            href="/"
            arrow="left"
            className="w-full sm:w-auto"
          >
            Về trang chủ
          </SlideButton>
        </div>
      </section>
    </div>
  );
}
