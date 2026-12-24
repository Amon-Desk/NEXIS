"use client";

import Link from "next/link";
import {
  cardClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/ui/styles";
import { formatScore, gradeExam, SHOW_CORRECT_ANSWERS } from "@/lib/grading";
import { buildAnswerReview } from "@/lib/review";
import type { SubmitStatus } from "@/lib/submit";
import { formatTime } from "@/lib/time";
import type { ExamData, ExamMode, UserAnswersMap } from "@/types/exam";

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
  const infoItems = [
    { label: "Học sinh", value: studentName },
    { label: "Lớp", value: className || "—" },
    { label: "Giáo viên", value: teacherName || "—" },
    { label: "Thời gian làm bài", value: formatTime(durationSec) },
  ];

  return (
    <section className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 px-4 py-8 sm:px-6 sm:py-10">
      <header className="space-y-1">
        <p className="text-xs font-semibold tracking-[0.2em] text-emerald-400 uppercase">
          Hoàn thành
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
          Kết quả bài làm
        </h1>
        <p className="text-sm text-zinc-400">{exam.title}</p>
      </header>

      <div className={`${cardClass} p-6 text-center`}>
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

      <dl
        className={`${cardClass} grid grid-cols-2 gap-x-4 gap-y-3 p-4 text-sm`}
      >
        {infoItems.map((item) => (
          <div key={item.label} className="min-w-0">
            <dt className="text-xs text-zinc-400">{item.label}</dt>
            <dd title={item.value} className="truncate font-medium text-zinc-100">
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
          Chế độ luyện tập: kết quả chỉ được chấm trên máy này và không gửi cho
          giáo viên.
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

      {SHOW_CORRECT_ANSWERS && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-zinc-100">
            Xem lại đáp án
          </h2>
          <ul className="space-y-2">
            {review.map((item) => (
              <li
                key={item.id}
                className="relative overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/90 p-4 pl-5 text-sm"
              >
                <span
                  aria-hidden="true"
                  className={`absolute inset-y-0 left-0 w-1 ${
                    item.isCorrect ? "bg-emerald-500" : "bg-rose-500"
                  }`}
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-zinc-100">
                    Câu {item.number}
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${
                      item.isCorrect
                        ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                        : "border-rose-500/40 bg-rose-500/10 text-rose-300"
                    }`}
                  >
                    {item.isCorrect ? "Đúng" : "Sai"}
                  </span>
                </div>
                <p className="mt-2 text-zinc-400">
                  Trả lời của bạn:{" "}
                  <span className="text-zinc-100">{item.userAnswer}</span>
                </p>
                <p className="text-zinc-400">
                  Đáp án đúng:{" "}
                  <span className="font-medium text-emerald-300">
                    {item.correctAnswer}
                  </span>
                </p>
              </li>
            ))}
          </ul>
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
