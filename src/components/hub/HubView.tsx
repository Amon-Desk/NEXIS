"use client";

import { useMemo, useState } from "react";
import type { LevelOption } from "@/lib/catalog";
import { pad2 } from "@/lib/hubFormat";
import { localBestKey } from "@/lib/hubLocal";
import type { CatalogItem, LevelId } from "@/types/exam";
import ExamCard from "./ExamCard";
import LeaderboardPanel from "./LeaderboardPanel";
import LevelTabs from "./LevelTabs";
import { hubMonoClass, hubPanelClass } from "./hubStyles";
import SlideButton from "@/components/ui/SlideButton";
import { useLocalBest } from "./useLocalBest";

interface HubViewProps {
  levels: readonly LevelOption[];
  catalogs: Record<LevelId, CatalogItem[]>;
  defaultLevel?: LevelId;
}

/** Hub landing view: level switcher, exam cards and the live leaderboard. */
export default function HubView({
  levels,
  catalogs,
  defaultLevel = "movers",
}: HubViewProps) {
  const [activeLevel, setActiveLevel] = useState<LevelId>(defaultLevel);
  const localBest = useLocalBest();

  const counts = useMemo(() => {
    const result = {} as Record<LevelId, number>;
    for (const level of levels) {
      result[level.id] = catalogs[level.id]?.length ?? 0;
    }
    return result;
  }, [catalogs, levels]);

  const exams = catalogs[activeLevel] ?? [];
  const activeOption = levels.find((level) => level.id === activeLevel);
  const activeLabel = activeOption?.label ?? activeLevel;
  const jumpTarget = levels.find(
    (level) => level.id !== activeLevel && (counts[level.id] ?? 0) > 0,
  );

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
      <section
        aria-label="Danh sách đề thi"
        className="flex min-w-0 flex-col gap-4 lg:col-span-8"
      >
        <div className="flex items-end justify-between gap-3">
          <h2
            className={`${hubMonoClass} text-[11px] tracking-[0.16em] text-hub-muted`}
          >
            Đề thi · {activeLabel}
          </h2>
          <p
            className={`${hubMonoClass} text-[11px] tracking-[0.12em] text-hub-muted`}
          >
            {pad2(exams.length)} đề
          </p>
        </div>

        <LevelTabs
          levels={levels}
          counts={counts}
          activeLevel={activeLevel}
          onSelect={setActiveLevel}
        />

        {exams.length > 0 ? (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {exams.map((exam) => (
              <li key={exam.id} className="relative">
                <ExamCard
                  exam={exam}
                  best={localBest[localBestKey(exam.level, exam.id)] ?? null}
                />
              </li>
            ))}
          </ul>
        ) : (
          <div
            className={`${hubPanelClass} flex flex-col items-start gap-3 border-dashed px-5 py-8`}
          >
            <p
              className={`${hubMonoClass} text-[11px] tracking-[0.16em] text-hub-muted`}
            >
              Chưa có đề
            </p>
            <p className="text-sm text-hub-text">
              Cấp độ {activeLabel} chưa có đề nào.
            </p>
            <p className="text-xs text-hub-muted">
              Đề mới sẽ xuất hiện tại đây khi được thêm vào danh mục.
            </p>

            {jumpTarget && (
              <SlideButton
                variant="secondary"
                size="md"
                onClick={() => setActiveLevel(jumpTarget.id)}
                className="mt-1"
              >
                Xem đề {jumpTarget.label}
              </SlideButton>
            )}
          </div>
        )}
      </section>

      <div className="min-w-0 lg:col-span-4">
        <LeaderboardPanel level={activeLevel} levelLabel={activeLabel} />
      </div>
    </div>
  );
}
