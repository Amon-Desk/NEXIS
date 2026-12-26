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
} from "@/components/ui/swissStyles";
import { formatScore } from "@/lib/grading";
import { examCode } from "@/lib/hubFormat";
import type { SubmitStatus } from "@/lib/submit";
import { formatTime } from "@/lib/time";
import type { VerifiedRankedResult } from "@/lib/types/studio";
import type { ExamData } from "@/types/exam";
import ResultReturnSlide from "./ResultReturnSlide";

interface RankedResultScreenProps {
  exam: ExamData;
  studentName: string;
  className: string;
  teacherName: string;
  submitStatus: SubmitStatus;
  submitMessage: string | null;
  verifiedResult: VerifiedRankedResult | null;
  onRetrySubmit: () => void;
}

const CORNER_MARKS = [
  "-top-[6px] -left-[5px]",
  "-top-[6px] -right-[5px]",
  "-bottom-[6px] -left-[5px]",
  "-bottom-[6px] -right-[5px]",
];

/**
 * Ranked Test Result Screen:
 * - Displays authoritative server-graded score and ranking eligibility ONLY
 *   after the backend has confirmed persistence.
 * - Never exposes correct answer previews, Wrong Answer Review, or an
 *   unrestricted retry that could alter the official submitted result.
 */
export default function RankedResultScreen({
  exam,
  studentName,
  className,
  teacherName,
  submitStatus,
  submitMessage,
  verifiedResult,
  onRetrySubmit,
}: RankedResultScreenProps) {
  const isConfirmed =
    Boolean(verifiedResult) &&
    (submitStatus === "saved-with-sheets" ||
      submitStatus === "saved-no-sheets" ||
      submitStatus === "sheets-failed");

  const isSending = submitStatus === "sending" || submitStatus === "idle";
  const isFailed =
    submitStatus === "error" || submitStatus === "teacher-mismatch";

  const infoItems = [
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
            NEXIS <span className="text-hub-accent">{"//"}</span> THI XẾP HẠNG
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
              Thi xếp hạng · {examCode(exam.id)}
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-hub-text sm:text-3xl">
              {isConfirmed
                ? "Kết quả thi xếp hạng"
                : isFailed
                  ? "Chưa thể xác nhận nộp bài"
                  : "Đang chấm điểm trên máy chủ..."}
            </h1>
            <p className="text-sm text-hub-muted">{exam.title}</p>
          </div>
          <span
            className={isConfirmed ? swissTagAccentClass : swissTagMutedClass}
          >
            {isConfirmed ? "Đủ điều kiện xếp hạng" : "Thi xếp hạng"}
          </span>
        </div>

        {isSending && (
          <div
            role="status"
            className={`${swissPanelClass} flex flex-col items-center justify-center gap-3 p-8 text-center`}
          >
            <p className={`${swissMonoClass} text-xs tracking-[0.16em] text-hub-accent`}>
              ĐANG XÁC MINH & CHẤM ĐIỂM
            </p>
            <p className="text-sm text-hub-muted">
              Hệ thống đang chấm bài trên máy chủ và lưu kết quả chính thức. Vui
              lòng không đóng trang.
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
                {submitMessage ||
                  "Không thể kết nối máy chủ để chấm điểm và lưu kết quả. Bài làm của bạn vẫn được giữ nguyên để thử gửi lại."}
              </p>
            </div>
            {submitStatus === "error" && (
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

        {isConfirmed && verifiedResult && (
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
                Điểm xác minh trên máy chủ
              </p>
              <p className="mt-2.5 font-mono text-5xl font-bold tracking-tight text-hub-accent tabular-nums">
                {Math.round(verifiedResult.percentage * 10) / 10}%
              </p>
              <p className="mt-2 font-mono text-base text-hub-text tabular-nums">
                {formatScore(verifiedResult.score)} /{" "}
                {formatScore(verifiedResult.total)} điểm
              </p>
              <p className="mt-3 border border-hub-accent/40 bg-hub-accent/10 px-3 py-1 font-mono text-[11px] text-hub-accent">
                Đã ghi nhận vào Bảng xếp hạng
              </p>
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
                className="border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs leading-relaxed text-emerald-200"
              >
                {submitStatus === "saved-with-sheets"
                  ? "Đã lưu kết quả xác minh vào Studio, cập nhật Bảng xếp hạng và gửi sang Google Sheets."
                  : submitStatus === "sheets-failed"
                    ? "Đã lưu kết quả xác minh vào Studio và cập nhật Bảng xếp hạng (gửi Google Sheets thất bại)."
                    : "Đã lưu kết quả xác minh vào Studio và cập nhật Bảng xếp hạng."}
              </div>

              <p className="font-mono text-[11px] text-hub-muted">
                Mã đề: {verifiedResult.generatedId} · Blueprint{" "}
                {verifiedResult.blueprintId} v{verifiedResult.blueprintVersion}
              </p>
            </div>
          </div>
        )}

        {isConfirmed &&
          verifiedResult?.review &&
          verifiedResult.review.length > 0 && (
            <section className="space-y-6 pt-2">
              <div className="flex items-center justify-between gap-3 border-b border-hub-border pb-3">
                <h2 className="text-lg font-semibold tracking-tight text-hub-text">
                  Xem lại bài làm
                </h2>
                <span className={swissTagMutedClass}>
                  {verifiedResult.review.filter((item) => item.isCorrect).length}/
                  {verifiedResult.review.length} câu đúng
                </span>
              </div>

              {exam.parts.map((part) => {
                const partItems = verifiedResult.review!.filter(
                  (item) => item.partId === part.id,
                );
                if (partItems.length === 0) return null;
                const partCorrect = partItems.filter(
                  (item) => item.isCorrect,
                ).length;

                return (
                  <div key={part.id} className="space-y-3">
                    <div className="flex items-center justify-between gap-3 border-b border-hub-border pb-2">
                      <h3
                        className={`${swissMonoClass} text-xs font-semibold tracking-[0.14em] text-hub-accent`}
                      >
                        {part.title}
                      </h3>
                      <span
                        className={
                          partCorrect === partItems.length
                            ? swissTagAccentClass
                            : swissTagMutedClass
                        }
                      >
                        {partCorrect}/{partItems.length} đúng
                      </span>
                    </div>

                    <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                      {partItems.map((item) => (
                        <li
                          key={item.id}
                          className={`${swissPanelClass} relative overflow-hidden p-4 pl-5 text-sm`}
                        >
                          <span
                            aria-hidden="true"
                            className={`absolute inset-y-0 left-0 w-[2px] ${
                              item.isCorrect ? "bg-emerald-400" : "bg-rose-500"
                            }`}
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
                            <span
                              className={
                                item.isCorrect
                                  ? swissTagSuccessClass
                                  : swissTagDangerClass
                              }
                            >
                              {item.isCorrect ? "Đúng" : "Sai"}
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
                      ))}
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
            Về trang chủ & xem Bảng xếp hạng
          </SlideButton>
        </div>
      </section>
    </div>
  );
}
