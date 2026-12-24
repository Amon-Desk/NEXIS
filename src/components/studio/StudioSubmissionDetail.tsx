"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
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
          message: `No exam file matches "${row.exam_id}".`,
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
    return (
      <p className="px-5 py-4 text-sm text-zinc-400 sm:px-6">
        Loading answers...
      </p>
    );
  }

  if (state.phase === "error") {
    return (
      <p
        role="alert"
        className="px-5 py-4 text-sm font-medium text-rose-400 sm:px-6"
      >
        {state.message}
      </p>
    );
  }

  if (state.review.length === 0) {
    return (
      <p className="px-5 py-4 text-sm text-zinc-400 sm:px-6">
        This submission has no answers to review.
      </p>
    );
  }

  return (
    <div className="bg-zinc-950/50 px-5 py-4 sm:px-6">
      <ul className="space-y-2 text-sm">
        {state.review.map((item) => (
          <li
            key={item.id}
            className="flex flex-wrap items-baseline gap-x-3 gap-y-1"
          >
            <span className="w-20 shrink-0 text-xs font-semibold text-zinc-400">
              Question {item.number}
            </span>
            <span
              className={`w-16 shrink-0 text-xs font-semibold ${
                item.isCorrect ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              {item.isCorrect ? "Correct" : "Wrong"}
            </span>
            <span className="min-w-0 flex-1 text-zinc-200">
              <span className="text-zinc-500">Answered: </span>
              {item.userAnswer}
            </span>
            <span className="text-xs text-zinc-400">
              <span className="text-zinc-500">Key: </span>
              {item.correctAnswer || "—"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
