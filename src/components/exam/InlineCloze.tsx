"use client";

import type { ClozePlan } from "@/lib/cloze";
import { escapeRegExp } from "@/lib/questionText";
import type { UserAnswer, UserAnswersMap } from "@/types/exam";
import ExamTextInput from "./ExamTextInput";
import { gapInputClass } from "./sheetStyles";

interface InlineClozeProps {
  plan: ClozePlan;
  answers: UserAnswersMap;
  onAnswerChange: (questionId: string, value: UserAnswer) => void;
}

/** Splits a passage into text chunks and gap numbers: [text, "1", text, ...]. */
function splitGaps(body: string): string[] {
  return body.split(/\((\d+)\)(?:\s*_{2,})?/g);
}

/** Word-box entries already printed in the story or typed into a gap. */
function usedWords(plan: ClozePlan, answers: UserAnswersMap): Set<string> {
  const used = new Set<string>();
  for (const word of plan.bank) {
    const trimmed = word.trim().toLowerCase();
    if (!trimmed) continue;
    if (new RegExp(`\\b${escapeRegExp(trimmed)}\\b`, "i").test(plan.body)) {
      used.add(trimmed);
    }
  }
  for (const gap of plan.gaps.values()) {
    const raw = answers[gap.item.question.id];
    if (typeof raw === "string" && raw.trim()) used.add(raw.trim().toLowerCase());
  }
  return used;
}

/** Cloze passage with an optional word box and inline gap boxes. */
export default function InlineCloze({
  plan,
  answers,
  onAnswerChange,
}: InlineClozeProps) {
  const chunks = splitGaps(plan.body);
  const used = usedWords(plan, answers);

  return (
    <div className="space-y-3 border-b border-zinc-800 px-3 py-3 sm:px-4">
      {plan.bank.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold tracking-wide text-zinc-400 uppercase">
            Word box
          </p>
          <ul className="flex flex-wrap gap-1.5">
            {plan.bank.map((word) => {
              const spent = used.has(word.trim().toLowerCase());
              return (
                <li
                  key={word}
                  className={`rounded-md border px-2 py-1 text-sm font-medium ${
                    spent
                      ? "border-zinc-800 bg-zinc-950/40 text-zinc-500 line-through"
                      : "border-zinc-700 bg-zinc-950/70 text-zinc-100"
                  }`}
                >
                  {word}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <p className="font-serif text-[15px] leading-9 whitespace-pre-line text-zinc-100">
        {chunks.map((chunk, index) => {
          if (index % 2 === 0) return <span key={index}>{chunk}</span>;
          const gap = plan.gaps.get(Number(chunk));
          if (!gap) return <span key={index}>({chunk})</span>;
          const raw = answers[gap.item.question.id];
          return (
            <span key={index} className="inline-flex items-baseline gap-1">
              <span className="text-[11px] font-bold text-emerald-300">
                ({gap.number})
              </span>
              <ExamTextInput
                value={typeof raw === "string" ? raw : ""}
                onValueChange={(next) =>
                  onAnswerChange(gap.item.question.id, next)
                }
                aria-label={`Gap ${gap.number}`}
                placeholder="…"
                boxClassName={gapInputClass}
              />
            </span>
          );
        })}
      </p>
    </div>
  );
}
