"use client";

import { useId, useState } from "react";
import { focusRingClass } from "@/components/ui/styles";
import { studentText } from "@/lib/questionText";
import type { ExamPart } from "@/types/exam";

interface PartInstructionBarProps {
  part: Pick<ExamPart, "title" | "instruction">;
  className?: string;
}

/** Prompts longer than this start collapsed to keep questions on screen. */
const COLLAPSE_CHARS = 110;

/** One-line instruction bar with a More/Less toggle for long prompts. */
export default function PartInstructionBar({
  part,
  className,
}: PartInstructionBarProps) {
  const [expanded, setExpanded] = useState(false);
  const instructionId = useId();
  const instruction = studentText(part.instruction);
  const collapsible = instruction.length > COLLAPSE_CHARS;

  return (
    <div
      className={`rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 py-2 ${
        className ?? ""
      }`.trim()}
    >
      <h2 className="flex items-baseline gap-2 text-xs leading-5 text-zinc-300">
        <span className="shrink-0 font-semibold text-zinc-100">
          {part.title}
        </span>
        <span
          id={instructionId}
          className={`min-w-0 flex-1 ${expanded ? "" : "line-clamp-1"}`}
        >
          {instruction}
        </span>
        {collapsible && (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={instructionId}
            onClick={() => setExpanded((previous) => !previous)}
            className={`shrink-0 rounded text-[11px] font-semibold text-emerald-400 hover:text-emerald-300 ${focusRingClass}`}
          >
            {expanded ? "Less" : "More"}
          </button>
        )}
      </h2>
    </div>
  );
}
