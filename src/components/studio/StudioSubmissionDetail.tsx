"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  swissMonoClass,
  swissTagAccentClass,
  swissTagDangerClass,
} from "@/components/ui/swissStyles";
import { buildAnswerReview, type QuestionReview } from "@/lib/review";
import {
  loadExamFile,
  loadExamFiles,
  type ExamFileSummary,
} from "@/lib/studioClient";
import type { ExamResultRow } from "@/lib/types/studio";
import type { UserAnswersMap } from "@/types/exam";

type DetailState =
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | { phase: "ready"; review: QuestionReview[] };

function asAnswersMap(value: unknown): UserAnswersMap {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return {};
  }
  return value as UserAnswersMap;
}

function findExamFile(
  files: ExamFileSummary[],
  examId: string,
): ExamFileSummary | undefined {
  return (
    files.find((file) => file.id === examId) ??
    files.find((file) => examId.endsWith(`/${file.id}`))
  );
}

/** Expanded per-question review of one submission in the Studio results table. */
export default function StudioSubmissionDetail({
  row,
}: {
  row: ExamResultRow;
}) {
  const router = useRouter();
  const [state, setState] = useState<DetailState>({ phase: "loading" });
  const answersJson = row.answers_json;

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const list = await loadExamFiles();
      if (cancelled) return;
      if (list.unauthorized) {
        router.replace("/studio/login");
        return;
      }
      if (list.error) {
        setState({ phase: "error", message: list.error });
        return;
      }
      const entry = findExamFile(list.exams, row.exam_id);
      if (!entry) {
        setState({
          phase: "error",
          message: `Không có tệp đề nào khớp với "${row.exam_id}".`,
        });
        return;
      }
      const outcome = await loadExamFile(entry.level, entry.id);
      if (cancelled) return;
      if (outcome.kind === "unauthorized") {
        router.replace("/studio/login");
        return;
      }
      if (outcome.kind === "error") {
        setState({ phase: "error", message: outcome.message });
        return;
      }
      setState({
        phase: "ready",
        review: buildAnswerReview(outcome.exam, asAnswersMap(answersJson), {
          showZoneNotes: true,
        }),
      });
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [answersJson, row.exam_id, router]);

  if (state.phase === "loading") {
    return <p className="px-4 py-4 text-sm text-hub-muted">Đang tải đáp án…</p>;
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
    <div className="bg-hub-bg px-4 py-4">
      <ul className="space-y-2 text-sm">
        {state.review.map((item) => (
          <li
            key={item.id}
            className="flex flex-wrap items-baseline gap-x-3 gap-y-1"
          >
            <span
              className={`w-24 shrink-0 text-[10px] text-hub-muted ${swissMonoClass}`}
            >
              Câu {item.number}
            </span>
            <span
              className={
                item.isCorrect ? swissTagAccentClass : swissTagDangerClass
              }
            >
              {item.isCorrect ? "Đúng" : "Sai"}
            </span>
            <span className="min-w-0 flex-1 text-hub-text">
              <span className="text-hub-muted">Đã trả lời: </span>
              {item.userAnswer.includes("\n") ? (
                <div className="mt-1.5 border border-hub-border bg-hub-surface p-2.5 text-sm leading-6 whitespace-pre-wrap break-words text-hub-text">
                  {item.userAnswer}
                </div>
              ) : (
                <span className="whitespace-pre-wrap break-words">
                  {item.userAnswer}
                </span>
              )}
            </span>
            <span className="text-xs text-hub-muted">
              <span className="text-hub-muted/70">Đáp án: </span>
              {item.correctAnswer || "—"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
