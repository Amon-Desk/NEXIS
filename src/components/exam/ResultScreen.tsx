"use client";

import { useEffect } from "react";
import SlideButton from "@/components/ui/SlideButton";
import {
  swissLabelClass,
  swissMonoClass,
  swissPanelClass,
  swissTagAccentClass,
  swissTagMutedClass,
} from "@/components/ui/swissStyles";
import { formatScore, gradeExam, SHOW_CORRECT_ANSWERS } from "@/lib/grading";
import { examCode } from "@/lib/hubFormat";
import { saveLocalBest } from "@/lib/hubLocal";
import { buildAnswerReview } from "@/lib/review";
import { recordWrongAnswersFromExam } from "@/lib/wrongAnswers";
import type { SubmitStatus } from "@/lib/submit";
import { formatTime } from "@/lib/time";
import type { ExamData, ExamMode, UserAnswersMap } from "@/types/exam";
import { BookPagePane } from "./BookMedia";
import ResultRetakeSlide from "./ResultRetakeSlide";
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
  /** Present only for Practice Mode: starts a fresh Practice attempt immediately. */
  onRetakePractice?: () => void;
}

const STATUS_STYLES: Record<SubmitStatus, string> = {
  idle: "border-hub-border bg-hub-surface text-hub-muted",
  sending: "border-sky-400/50 bg-sky-400/10 text-sky-300",
  "saved-with-sheets": "border-emerald-500/50 bg-emerald-500/10 text-emerald-300",
  "saved-no-sheets": "border-emerald-500/50 bg-emerald-500/10 text-emerald-300",
  "sheets-failed": "border-amber-400/50 bg-amber-400/10 text-amber-300",
  "teacher-mismatch": "border-rose-500/50 bg-rose-500/10 text-rose-300",
  error: "border-rose-500/50 bg-rose-500/10 text-rose-300",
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

const CORNER_MARKS = [
  "-top-[6px] -left-[5px]",
  "-top-[6px] -right-[5px]",
  "-bottom-[6px] -left-[5px]",
  "-bottom-[6px] -right-[5px]",
];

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
  onRetakePractice,
}: ResultScreenProps) {
  const isPractice = mode === "mock";
  const grade = gradeExam(exam, answers);
  const review = SHOW_CORRECT_ANSWERS
    ? buildAnswerReview(exam, answers, { isAnonymous: isPractice })
    : [];

  // Mirrors the graded score into this device's Hub best-score record.
  // Wrong Answer Review is strictly Practice-only.
  useEffect(() => {
    if (grade.total <= 0) return;
    saveLocalBest(exam.level, exam.id, {
      score: grade.score,
      total: grade.total,
      at: Date.now(),
    });
    if (mode === "mock") {
      recordWrongAnswersFromExam(exam, answers);
    }
  }, [exam, answers, mode, grade.score, grade.total]);

  const infoItems = [
    {
      label: "Học sinh",
      value: studentName || "Luyện tập / Practice",
      mono: false,
    },
    { label: "Lớp", value: className || "—", mono: false },
    { label: "Giáo viên", value: teacherName || "—", mono: false },
    { label: "Thời gian làm bài", value: formatTime(durationSec), mono: true },
  ];

  return (
    <div className="exam-shell flex flex-1 flex-col">
      <header className="sticky top-0 z-20 border-b border-hub-border bg-hub-bg">
        <div className="mx-auto flex min-h-14 w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2 sm:flex-nowrap sm:px-6 sm:py-0">
          <div className="flex flex-wrap items-center gap-3">
            <p
              className={`${swissMonoClass} text-[12px] tracking-[0.2em] text-hub-text`}
            >
              NEXIS <span className="text-hub-accent">{"//"}</span> KẾT QUẢ
            </p>
            {isPractice && onRetakePractice && (
              <ResultRetakeSlide onRetake={onRetakePractice} />
            )}
          </div>
          <ResultReturnSlide />
        </div>
      </header>

      <section className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hub-border pb-5">
          <div className="min-w-0 space-y-1.5">
            <p
              className={`${swissMonoClass} text-[11px] tracking-[0.18em] text-hub-accent`}
            >
              Hoàn thành · {examCode(exam.id)}
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-hub-text sm:text-3xl">
              Kết quả bài làm
            </h1>
            <p className="text-sm text-hub-muted">{exam.title}</p>
          </div>
          <span
            className={
              mode === "official" ? swissTagAccentClass : swissTagMutedClass
            }
          >
            {mode === "official" ? "Nộp giáo viên" : "Luyện tập"}
          </span>
        </div>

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
              Điểm số
            </p>
            <p className="mt-2.5 font-mono text-5xl font-bold tracking-tight text-hub-accent tabular-nums">
              {formatScore(grade.score)}
              <span className="text-2xl font-medium text-hub-muted">
                {" / "}
                {formatScore(grade.total)}
              </span>
            </p>
            <p
              className={`mt-3 text-xs leading-relaxed ${
                grade.wrongQuestions
                  ? "font-mono text-hub-muted"
                  : "font-medium text-hub-accent"
              }`}
            >
              {grade.wrongQuestions
                ? `Các câu làm sai: ${grade.wrongQuestions}`
                : grade.hasPendingManual
                  ? isPractice
                    ? "Đã hoàn thành phần chấm tự động. Phần tự luận không chấm tự động."
                    : `Đã hoàn thành phần chấm tự động. Còn ${grade.pendingManualCount} bài tự luận chờ giáo viên chấm.`
                  : "Xuất sắc! Bạn làm đúng tất cả các câu."}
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

            {mode === "mock" ? (
              <div
                role="status"
                className="rounded-[2px] border border-amber-400/50 bg-amber-400/10 px-4 py-3 text-xs leading-relaxed font-medium text-amber-300 sm:text-sm"
              >
                Chế độ luyện tập: kết quả chỉ được chấm trên máy này và không
                gửi cho giáo viên.
              </div>
            ) : (
              <div
                role="status"
                className={`flex flex-col gap-3 rounded-[2px] border px-4 py-3 text-xs leading-relaxed font-medium sm:flex-row sm:items-center sm:justify-between sm:text-sm ${STATUS_STYLES[submitStatus]}`}
              >
                <span>
                  {submitStatus === "teacher-mismatch" && submitMessage
                    ? submitMessage
                    : STATUS_LABELS[submitStatus]}
                </span>
                {submitStatus === "error" && (
                  <SlideButton
                    variant="secondary"
                    size="sm"
                    arrow="none"
                    onClick={onRetrySubmit}
                    className="w-full sm:w-auto"
                  >
                    Thử gửi lại
                  </SlideButton>
                )}
              </div>
            )}
          </div>
        </div>

        {SHOW_CORRECT_ANSWERS && (
          <section className="space-y-6 pt-2">
            <div className="flex items-center justify-between gap-3 border-b border-hub-border pb-3">
              <h2 className="text-lg font-semibold tracking-tight text-hub-text">
                Xem lại đáp án
              </h2>
              <span className={swissTagMutedClass}>
                {review.filter((item) => item.isCorrect).length}/{review.length}{" "}
                câu đúng
              </span>
            </div>

            {exam.parts.map((part) => {
              const partItems = review.filter(
                (item) => item.partId === part.id,
              );
              if (partItems.length === 0) return null;
              const partCorrect = partItems.filter(
                (item) => item.isCorrect,
              ).length;
              const partLevelImages =
                part.imagePaths && part.imagePaths.length > 0
                  ? part.imagePaths
                  : part.imagePath
                    ? [part.imagePath]
                    : [];
              const sharedQuestionImages =
                partLevelImages.length > 0
                  ? []
                  : Array.from(
                      part.questions.reduce((counts, q) => {
                        if (q.imagePath) {
                          counts.set(
                            q.imagePath,
                            (counts.get(q.imagePath) ?? 0) + 1,
                          );
                        }
                        return counts;
                      }, new Map<string, number>()),
                    )
                      .filter(([, count]) => count > 1)
                      .map(([path]) => path);
              const partImages =
                partLevelImages.length > 0
                  ? partLevelImages
                  : sharedQuestionImages;
              const partImageSet = new Set(partImages);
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
                  {partImages.length > 0 ? (
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:items-start">
                      <div className="space-y-3 lg:sticky lg:top-20">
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
                      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        {partItems.map((item) => (
                          <ReviewAnswerCard
                            key={item.id}
                            item={item}
                            revealImmediately={isPractice}
                            showExplanation={isPractice}
                            showImage={Boolean(
                              item.imagePath &&
                                !partImageSet.has(item.imagePath),
                            )}
                          />
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                      {partItems.map((item) => (
                        <ReviewAnswerCard
                          key={item.id}
                          item={item}
                          revealImmediately={isPractice}
                          showExplanation={isPractice}
                          showImage={Boolean(item.imagePath)}
                        />
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </section>
        )}

        <div className="flex flex-col gap-3 border-t border-hub-border pt-6 sm:flex-row">
          <SlideButton
            variant="primary"
            onClick={onRestart}
            className="w-full sm:w-auto"
          >
            Làm lại đề này
          </SlideButton>
          <SlideButton
            variant="secondary"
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
