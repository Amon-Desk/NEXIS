"use client";

import { useState } from "react";
import { examCode, formatClock, formatDay, pad2 } from "@/lib/hubFormat";
import type { LeaderboardEntry, LeaderboardRange } from "@/lib/types/hub";
import type { LevelId } from "@/types/exam";
import { hubFocusRing, hubMonoClass, hubPanelClass } from "./hubStyles";
import { useLeaderboard } from "./useLeaderboard";

const RANGES: readonly { id: LeaderboardRange; label: string }[] = [
  { id: "week", label: "Tuần này" },
  { id: "all", label: "Tất cả" },
];

const SKELETON_ROWS = 5;

const EMPTY_COPY: Record<LeaderboardRange, string> = {
  week: "Chưa có lượt làm bài nào trong 7 ngày qua.",
  all: "Chưa có lượt làm bài nào được ghi nhận.",
};

interface LeaderboardPanelProps {
  level: LevelId;
  levelLabel: string;
}

/** Rank marker: solid accent square for first place, 1px outline otherwise. */
function RankBadge({ rank }: { rank: number }) {
  const top = rank === 1;

  return (
    <span
      className={`${hubMonoClass} flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] text-[11px] ${
        top
          ? "bg-hub-accent text-hub-accent-fg"
          : "border border-hub-border text-hub-muted"
      }`}
    >
      {pad2(rank)}
    </span>
  );
}

function BoardRow({ entry }: { entry: LeaderboardEntry }) {
  const top = entry.rank === 1;
  const meta = [
    entry.studentClass,
    examCode(entry.examId),
    formatClock(entry.durationSeconds),
    formatDay(entry.submittedAt),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <RankBadge rank={entry.rank} />

      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-hub-text">
          {entry.studentName}
        </span>
        <span className="mt-1 block truncate font-mono text-[11px] leading-none text-hub-muted tabular-nums">
          {meta}
        </span>
      </span>

      <span className="shrink-0 text-right">
        <span
          className={`${hubMonoClass} block text-sm ${
            top ? "text-hub-accent" : "text-hub-text"
          }`}
        >
          {entry.percentage}%
        </span>
        <span className="mt-1 block font-mono text-[11px] leading-none text-hub-muted tabular-nums">
          {entry.score}/{entry.total}
        </span>
      </span>
    </li>
  );
}

function SkeletonRows() {
  return (
    <ul aria-hidden="true" className="divide-y divide-hub-border">
      {Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <li key={index} className="flex animate-pulse items-center gap-3 px-4 py-3">
          <span className="h-7 w-7 shrink-0 rounded-[2px] border border-hub-border" />
          <span className="flex-1 space-y-2">
            <span className="block h-3 w-2/5 rounded-[2px] bg-hub-border" />
            <span className="block h-2 w-3/5 rounded-[2px] bg-hub-border/70" />
          </span>
          <span className="h-3 w-10 shrink-0 rounded-[2px] bg-hub-border" />
        </li>
      ))}
    </ul>
  );
}

/** Live top-10 scores of the active level, read from `exam_results`. */
export default function LeaderboardPanel({
  level,
  levelLabel,
}: LeaderboardPanelProps) {
  // "Tất cả" opens first so the panel shows scores as soon as any exist; the
  // weekly window is one click away.
  const [range, setRange] = useState<LeaderboardRange>("all");
  const { status, entries, reload } = useLeaderboard(level, range);

  return (
    <section
      aria-label="Bảng xếp hạng"
      className={`${hubPanelClass} flex flex-col`}
    >
      <div className="flex items-center justify-between gap-3 border-b border-hub-border px-4 py-3">
        <h2 className={`${hubMonoClass} text-[11px] tracking-[0.16em] text-hub-text`}>
          Bảng xếp hạng
        </h2>

        <div className="flex rounded-[2px] border border-hub-border">
          {RANGES.map((option) => {
            const active = option.id === range;

            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={active}
                onClick={() => setRange(option.id)}
                className={`${hubFocusRing} min-h-[32px] px-2.5 font-mono text-[11px] leading-none tracking-[0.06em] whitespace-nowrap transition-colors duration-150 ${
                  active
                    ? "bg-hub-accent text-hub-accent-fg"
                    : "text-hub-muted hover:bg-hub-surface-hover hover:text-hub-text"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      <p className="border-b border-hub-border px-4 py-2 font-mono text-[11px] leading-none text-hub-muted">
        Top 10 · {levelLabel}
      </p>

      {status === "loading" && <SkeletonRows />}

      {status === "error" && (
        <div className="flex flex-col items-start gap-3 px-4 py-6">
          <p className="text-sm text-hub-muted">
            Không tải được bảng xếp hạng. Vui lòng thử lại.
          </p>
          <button
            type="button"
            onClick={reload}
            className={`${hubFocusRing} inline-flex min-h-[36px] items-center rounded-[2px] border border-hub-border px-3 font-mono text-[11px] leading-none tracking-[0.12em] text-hub-text uppercase transition-colors duration-150 hover:border-hub-accent`}
          >
            Thử lại
          </button>
        </div>
      )}

      {status === "ready" && entries.length === 0 && (
        <div className="px-4 py-6">
          <p className="text-sm text-hub-muted">{EMPTY_COPY[range]}</p>
          <p className="mt-2 text-xs text-hub-muted/70">
            Hoàn thành một đề để ghi tên vào bảng.
          </p>
        </div>
      )}

      {status === "ready" && entries.length > 0 && (
        <ol className="divide-y divide-hub-border">
          {entries.map((entry) => (
            <BoardRow key={`${entry.rank}-${entry.studentName}`} entry={entry} />
          ))}
        </ol>
      )}
    </section>
  );
}
