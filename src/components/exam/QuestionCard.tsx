"use client";

import { isAnswerFilled } from "@/lib/answers";
import { getMediaUrl } from "@/lib/media";
import type { Question, UserAnswer } from "@/types/exam";
import {
  FillBlankInput,
  MatchingInput,
  McqInput,
  TrueFalseInput,
} from "./QuestionInputs";

interface QuestionCardProps {
  question: Question;
  value: UserAnswer | undefined;
  onChange: (value: UserAnswer) => void;
}

function isRecord(
  value: UserAnswer | undefined,
): value is Record<string, string> {
  return typeof value === "object" && value !== null;
}

/** Renders one question with the input widget matching its type. */
export default function QuestionCard({
  question,
  value,
  onChange,
}: QuestionCardProps) {
  const imageUrl = getMediaUrl(question.imagePath);
  const stringValue = typeof value === "string" ? value : "";
  const answered = isAnswerFilled(value);

  return (
    <article
      className={`space-y-4 rounded-xl border p-4 transition-colors sm:p-5 ${
        answered
          ? "border-emerald-500/40 bg-zinc-900/90 shadow-[0_0_0_1px_rgba(16,185,129,0.12)]"
          : "border-zinc-800 bg-zinc-900/90"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-semibold tracking-wide text-emerald-400 uppercase">
            Câu {question.number}
          </p>
          <p className="text-zinc-100">{question.prompt}</p>
        </div>

        {answered && (
          <span className="shrink-0 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-300">
            Đã trả lời
          </span>
        )}
      </div>

      {imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageUrl}
          alt={`Hình minh hoạ cho câu ${question.number}`}
          className="max-h-64 w-auto rounded-lg border border-zinc-800"
        />
      )}

      {question.type === "mcq" && (
        <McqInput question={question} value={stringValue} onChange={onChange} />
      )}
      {question.type === "true_false" && (
        <TrueFalseInput
          question={question}
          value={stringValue}
          onChange={onChange}
        />
      )}
      {question.type === "fill_blank" && (
        <FillBlankInput value={stringValue} onChange={onChange} />
      )}
      {question.type === "matching" && (
        <MatchingInput
          question={question}
          value={isRecord(value) ? value : {}}
          onChange={onChange}
        />
      )}
    </article>
  );
}
