"use client";

import { useState } from "react";
import { focusRingClass } from "@/components/ui/styles";
import type { LevelOption } from "@/lib/catalog";
import type { CatalogItem, LevelId } from "@/types/exam";
import ExamCard from "./ExamCard";

interface HubViewProps {
  levels: readonly LevelOption[];
  catalogs: Record<LevelId, CatalogItem[]>;
  defaultLevel?: LevelId;
}

const levelTabClass =
  "inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full border px-4 py-2 text-sm font-medium whitespace-nowrap transition active:translate-y-px";

/** Level selector + exam list. Catalogs are loaded on the server and passed in. */
export default function HubView({
  levels,
  catalogs,
  defaultLevel = "movers",
}: HubViewProps) {
  const [activeLevel, setActiveLevel] = useState<LevelId>(defaultLevel);
  const exams = catalogs[activeLevel] ?? [];
  const activeLabel =
    levels.find((level) => level.id === activeLevel)?.label ?? "";

  return (
    <section aria-label="Danh sách đề thi" className="space-y-5">
      <nav
        aria-label="Chọn cấp độ"
        className="-mx-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:overflow-visible sm:px-0"
      >
        <div className="flex gap-2 sm:flex-wrap">
          {levels.map((level) => {
            const active = level.id === activeLevel;
            return (
              <button
                key={level.id}
                type="button"
                aria-pressed={active}
                onClick={() => setActiveLevel(level.id)}
                className={`${levelTabClass} ${focusRingClass} ${
                  active
                    ? "border-emerald-500 bg-emerald-600 text-white shadow-[0_2px_0_0_#065f46]"
                    : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:text-zinc-100"
                }`}
              >
                {level.label}
              </button>
            );
          })}
        </div>
      </nav>

      <div className="space-y-3">
        <h2 className="flex items-baseline gap-2 text-lg font-semibold text-zinc-100">
          Đề thi {activeLabel}
          <span className="text-sm font-normal text-zinc-400">
            ({exams.length} đề)
          </span>
        </h2>

        {exams.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-800 p-8 text-center text-sm text-zinc-400">
            Chưa có đề nào cho cấp độ này.
          </div>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {exams.map((exam) => (
              <li key={exam.id}>
                <ExamCard exam={exam} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
