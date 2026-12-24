"use client";

import { cardClass } from "@/components/ui/styles";
import { isImageQuestion } from "@/lib/imageScoring";
import { getMediaUrl } from "@/lib/media";
import type { ExamPart, UserAnswer, UserAnswersMap } from "@/types/exam";
import QuestionCard from "./QuestionCard";

interface PartContentProps {
  part: ExamPart;
  answers: UserAnswersMap;
  onAnswerChange: (questionId: string, value: UserAnswer) => void;
}

/** Active part: instruction, passage, image and one question card per question. */
export default function PartContent({
  part,
  answers,
  onAnswerChange,
}: PartContentProps) {
  const imageUrl = getMediaUrl(part.imagePath);
  // Image questions render their own overlay canvas, so hide the plain banner.
  const hasImageQuestion = part.questions.some(isImageQuestion);

  return (
    <section className="space-y-4">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold text-zinc-100">{part.title}</h2>
        <p className="text-zinc-300">{part.instruction}</p>
      </div>

      {part.passage && (
        <div className={`${cardClass} p-4 whitespace-pre-line text-zinc-200`}>
          {part.passage}
        </div>
      )}

      {imageUrl && !hasImageQuestion && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageUrl}
          alt={`Hình minh hoạ cho ${part.title}`}
          className="max-h-80 w-auto rounded-lg border border-zinc-800"
        />
      )}

      <ul className="space-y-4">
        {part.questions.map((question) => (
          <li key={question.id}>
            <QuestionCard
              question={question}
              value={answers[question.id]}
              onChange={(value) => onAnswerChange(question.id, value)}
              fallbackImagePath={part.imagePath}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
