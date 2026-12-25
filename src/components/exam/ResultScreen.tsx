"use client";

import Link from "next/link";
import { useEffect } from "react";
import {
  cardClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/ui/styles";
import { formatScore, gradeExam, SHOW_CORRECT_ANSWERS } from "@/lib/grading";
import { saveLocalBest } from "@/lib/hubLocal";
import { buildAnswerReview } from "@/lib/review";
import type { SubmitStatus } from "@/lib/submit";
import { formatTime } from "@/lib/time";
import type { ExamData, ExamMode, UserAnswersMap } from "@/types/exam";
import { BookPagePane } from "./BookMedia";
import ResultReturnSlide from "./ResultReturnSlide";
import ReviewAnswerCard from "./ReviewAnswerCard";

interface ResultScreenProps {
  exam: ExamData;
  answers: UserAnswersMap;
  studentName: string;
  className: string;
  teacherName: string;
  durationSec: number;
  mode: ExamMode;
  submitStatus: SubmitStatus;
  /** Message returned by the submission API, e.g. the mismatch explanation. */
  submitMessage: string | null;
  onRetrySubmit: () => void;
  onRestart: () => void;
}

const STATUS_STYLES: Record<SubmitStatus, string> = {
  idle: "border-zinc-800 bg-zinc-900/90 text-zinc-300",
  sending: "border-sky-500/40 bg-sky-500/10 text-sky-200",
  "saved-with-sheets": "border-emerald-500/40 bg-emerald-500/10 text-emerald-200",
  "saved-no-sheets": "border-emerald-500/40 bg-emerald-500/10 text-emerald-200",
  "sheets-failed": "border-amber-500/40 bg-amber-500/10 text-amber-200",
  "teacher-mismatch": "border-rose-500/40 bg-rose-500/10 text-rose-200",
  error: "border-rose-500/40 bg-rose-500/10 text-rose-200",
};

const STATUS_LABELS: Record<SubmitStatus, string> = {
  idle: "Chưa gửi kết quả",
  sending: "Đang gửi kết quả...",
  "saved-with-sheets": "Đã lưu vào Studio và gửi sang Google Sheets.",
  "saved-no-sheets": "Đã lưu vào Studio. Giáo viên chưa liên kết Google Sheets.",
  "sheets-failed":
    "Đã lưu vào Studio nhưng gửi sang Google Sheets thất bại. Điểm vẫn có trong Studio của giáo viên.",
  "teacher-mismatch": "Không thể nộp bài cho giáo viên này.",
  error: "Gửi kết quả thất bại. Vui lòng kiểm tra kết nối và thử lại.",
};

/** Result screen: score, submission status, answer review and next actions. */
export default function ResultScreen({
  exam,
  answers,
  studentName,
  className,
  teacherName,
  durationSec,
  mode,
  submitStatus,
  submitMessage,
  onRetrySubmit,
  onRestart,
}: ResultScreenProps) {
  const grade = gradeExam(exam, answers);
  const review = SHOW_CORRECT_ANSWERS ? buildAnswerReview(exam, answers) : [];

  // Mirrors the graded score into this device's Hub best-score record; it has
  // no effect on the result screen itself.
  useEffect(() => {
    if (grade.total <= 0) return;
    saveLocalBest(exam.level, exam.id, {
      score: grade.score,
      total: grade.total,
      at: Date.now(),
    });
  }, [exam.id, exam.level, grade.score, grade.total]);

  const infoItems = [
    { label: "Học sinh", value: studentName },
    { label: "Lớp", value: className || "—" },
    { label: "Giáo viên", value: teacherName || "—" },
    { label: "Thời gian làm bài", value: formatTime(durationSec) },
  ];

  return (
    <section className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-8 sm:px-6 sm:py-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-semibold tracking-[0.2em] text-emerald-400 uppercase">
            Hoàn thành
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
            Kết quả bài làm
          </h1>
          <p className="text-sm text-zinc-400">{exam.title}</p>
        </div>
        <ResultReturnSlide />
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        <div
          className={`${cardClass} flex flex-col items-center justify-center p-6 text-center`}
        >
          <p className="text-xs font-semibold tracking-[0.2em] text-zinc-400 uppercase">
            Điểm số
          </p>
          <p className="mt-2 text-5xl font-bold tracking-tight text-emerald-400">
            {formatScore(grade.score)}
            <span className="text-2xl font-semibold text-zinc-500">
              {" / "}
              {formatScore(grade.total)}
            </span>
          </p>
          <p
            className={`mt-3 text-sm ${
              grade.wrongQuestions
                ? "text-zinc-400"
                : "font-medium text-emerald-300"
            }`}
          >
            {grade.wrongQuestions
              ? `Các câu làm sai: ${grade.wrongQuestions}`
              : "Xuất sắc! Bạn làm đúng tất cả các câu."}
          </p>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <dl
            className={`${cardClass} grid flex-1 grid-cols-2 gap-x-4 gap-y-3 p-4 text-sm`}
          >
            {infoItems.map((item) => (
              <div key={item.label} className="min-w-0">
                <dt className="text-xs text-zinc-400">{item.label}</dt>
                <dd
                  title={item.value}
                  className="truncate font-medium text-zinc-100"
                >
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>

          {mode === "mock" ? (
            <div
              role="status"
              className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm font-medium text-amber-200"
            >
              Chế độ luyện tập: kết quả chỉ được chấm trên máy này và không gửi
              cho giáo viên.
            </div>
          ) : (
            <div
              role="status"
              className={`flex flex-col gap-3 rounded-xl border px-4 py-3 text-sm font-medium sm:flex-row sm:items-center sm:justify-between ${STATUS_STYLES[submitStatus]}`}
            >
              <span>
                {submitStatus === "teacher-mismatch" && submitMessage
                  ? submitMessage
                  : STATUS_LABELS[submitStatus]}
              </span>
              {submitStatus === "error" && (
                <button
                  type="button"
                  onClick={onRetrySubmit}
                  className={`${secondaryButtonClass} w-full sm:w-auto`}
                >
                  Thử gửi lại
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {SHOW_CORRECT_ANSWERS && (
        <section className="space-y-6">
          <h2 className="text-lg font-semibold text-zinc-100">
            Xem lại đáp án
          </h2>
          {exam.parts.map((part) => {
            const partItems = review.filter((item) => item.partId === part.id);
            if (partItems.length === 0) return null;
            const partImages = part.imagePath
              ? [part.imagePath]
              : Array.from(
                  new Set(
                    part.questions
                      .map((q) => q.imagePath)
                      .filter((p): p is string => Boolean(p)),
                  ),
                );
            return (
              <div key={part.id} className="space-y-3">
                <div className="flex items-center gap-3 border-b border-hub-border pb-2">
                  <h3 className="font-mono text-xs font-semibold tracking-wider text-hub-accent uppercase">
                    {part.title}
                  </h3>
                  <span className="font-mono text-xs text-zinc-500">
                    {partItems.filter((item) => item.isCorrect).length}/
                    {partItems.length} đúng
                  </span>
                </div>
                {partImages.length > 0 ? (
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:items-start">
                    <div className="space-y-3 lg:sticky lg:top-4">
                      {partImages.map((path, imgIndex) => (
                        <BookPagePane
                          key={path}
                          path={path}
                          alt={`Trang đề ${part.title}${partImages.length > 1 ? ` (${imgIndex + 1})` : ""}`}
                          size={part.imageSize}
                          zoomable={part.zoomable ?? true}
                        />
                      ))}
                    </div>
                    <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {partItems.map((item) => (
                        <ReviewAnswerCard key={item.id} item={item} />
                      ))}
                    </ul>
                  </div>
                ) : (
                  <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {partItems.map((item) => (
                      <ReviewAnswerCard key={item.id} item={item} />
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </section>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={onRestart}
          className={`${primaryButtonClass} w-full sm:w-auto`}
        >
          Làm lại đề này
        </button>
        <Link href="/" className={`${secondaryButtonClass} w-full sm:w-auto`}>
          Về trang chủ
        </Link>
      </div>
    </section>
  );
}
