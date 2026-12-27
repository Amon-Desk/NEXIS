"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/components/shared/LocaleContext";
import SlideButton from "@/components/ui/SlideButton";
import SlidingTabs from "@/components/ui/SlidingTabs";
import {
  swissActiveControlClass,
  swissInsetFocusRing,
  swissSegmentedTrackClass,
} from "@/components/ui/swissStyles";
import { examCode, formatClock, pad2 } from "@/lib/hubFormat";
import { formatLocaleShortDay } from "@/lib/i18n";
import {
  formatCycleCountdown,
  getWeeklyLeaderboardCycle,
} from "@/lib/leaderboardCycle";
import { CERTIFICATE_SKILL_SCOPES } from "@/lib/modular/skillScopes";
import type { SkillScope } from "@/lib/modular/types";
import type { LeaderboardEntry, LeaderboardRange } from "@/lib/types/hub";
import { hubMonoClass, hubPanelClass } from "./hubStyles";
import { useLeaderboard, type LeaderboardTarget } from "./useLeaderboard";

const SKELETON_ROWS = 5;

interface LeaderboardPanelProps {
  target: LeaderboardTarget;
  scopeLabel: string;
  skillScope?: SkillScope;
  onSkillScopeChange?: (scope: SkillScope) => void;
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
  const { locale } = useLocale();
  const top = entry.rank === 1;
  const meta = [
    examCode(entry.examId),
    formatClock(entry.durationSeconds),
    formatLocaleShortDay(entry.submittedAt, locale),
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

/** Live top-10 scores of the active category + skill scope, read from `exam_results`. */
export default function LeaderboardPanel({
  target,
  scopeLabel,
  skillScope,
  onSkillScopeChange,
}: LeaderboardPanelProps) {
  const { locale, t } = useLocale();
  const [range, setRange] = useState<LeaderboardRange>("week");
  const targetKey =
    target.category === "school"
      ? `school:${target.grade}:${target.semester}`
      : `certificate:${target.level}`;
  const [localSkillChoice, setLocalSkillChoice] = useState<{
    targetKey: string;
    scope: SkillScope;
  }>({ targetKey, scope: "full" });

  const supportedSkillScopes: readonly SkillScope[] =
    target.category === "certificate"
      ? (CERTIFICATE_SKILL_SCOPES[target.level] ?? ["full"])
      : ["full"];

  const rawSelectedSkillScope: SkillScope =
    target.category === "school"
      ? "full"
      : skillScope !== undefined
        ? skillScope
        : localSkillChoice.targetKey === targetKey
          ? localSkillChoice.scope
          : "full";

  const activeSkillScope: SkillScope = supportedSkillScopes.includes(
    rawSelectedSkillScope,
  )
    ? rawSelectedSkillScope
    : "full";

  function handleSkillScopeSelect(nextScope: SkillScope) {
    if (onSkillScopeChange) {
      onSkillScopeChange(nextScope);
      return;
    }
    setLocalSkillChoice({ targetKey, scope: nextScope });
  }

  const { status, entries, cycle, reload } = useLeaderboard(
    target,
    range,
    activeSkillScope,
  );
  const [nowMs, setNowMs] = useState<number | null>(null);

  // Update the weekly cycle reset countdown every minute and reload automatically
  // if the active 7-day cycle rolls over while viewing "This Week".
  useEffect(() => {
    const tick = () => {
      const nextNow = Date.now();
      setNowMs(nextNow);
      if (range === "week" && cycle?.endsAt) {
        const endsAtMs = Date.parse(cycle.endsAt);
        if (Number.isFinite(endsAtMs) && nextNow >= endsAtMs) {
          reload();
        }
      }
    };
    const initTimer = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 60_000);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(timer);
    };
  }, [range, cycle?.endsAt, reload]);

  const countdownText = (() => {
    if (nowMs === null) return "--";
    const activeCycle = getWeeklyLeaderboardCycle(nowMs);
    const cycleEndsAtMs = cycle?.endsAt ? Date.parse(cycle.endsAt) : Number.NaN;
    const remainingMs = Number.isFinite(cycleEndsAtMs)
      ? Math.max(0, cycleEndsAtMs - nowMs)
      : activeCycle.remainingMs;
    return formatCycleCountdown(remainingMs, locale);
  })();

  const ranges: readonly { id: LeaderboardRange; label: string }[] = [
    { id: "week", label: t.leaderboard.thisWeek },
    { id: "all", label: t.leaderboard.allTime },
  ];

  const displayScopeLabel =
    target.category === "certificate" && supportedSkillScopes.length > 1
      ? `${scopeLabel} · ${t.simulacrum.scopes[activeSkillScope]}`
      : scopeLabel;

  return (
    <section
      aria-label={t.leaderboard.title}
      className={`${hubPanelClass} flex flex-col`}
    >
      <div className="flex items-center justify-between gap-3 border-b border-hub-border px-4 py-3">
        <h2
          className={`${hubMonoClass} text-[11px] tracking-[0.16em] text-hub-text`}
        >
          {t.leaderboard.title}
        </h2>

        <SlidingTabs
          items={ranges}
          value={range}
          onChange={setRange}
          ariaLabel={t.leaderboard.rangeAria}
          role="toggle"
          size="sm"
          bleed={false}
        />
      </div>

      {target.category === "certificate" && supportedSkillScopes.length > 1 && (
        <div className="border-b border-hub-border px-4 py-2">
          <div
            role="group"
            aria-label={t.simulacrum.skillScopeAria}
            className={`${swissSegmentedTrackClass} flex w-full flex-wrap`}
          >
            {supportedSkillScopes.map((scopeOption, idx) => {
              const active = activeSkillScope === scopeOption;
              return (
                <button
                  key={scopeOption}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSkillScopeSelect(scopeOption)}
                  className={`min-h-[28px] flex-1 px-2 font-mono text-[10px] tracking-[0.06em] whitespace-nowrap uppercase transition-colors ${swissInsetFocusRing} ${
                    idx > 0 ? "border-l border-hub-border" : ""
                  } ${
                    active
                      ? swissActiveControlClass
                      : "text-hub-muted hover:text-hub-text"
                  }`}
                >
                  {t.simulacrum.scopes[scopeOption]}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <p className="border-b border-hub-border px-4 py-2 font-mono text-[11px] leading-none text-hub-muted">
        {t.leaderboard.subhead(displayScopeLabel)}
      </p>

      <div className="space-y-1 border-b border-hub-border bg-hub-bg/60 px-4 py-2">
        {range === "week" ? (
          <>
            <p className="font-mono text-[10px] tracking-[0.06em] text-hub-accent uppercase tabular-nums">
              {t.leaderboard.weeklyResetIn(countdownText)}
            </p>
            <p className="text-[11px] leading-snug text-hub-muted">
              {t.leaderboard.immediateEligibilityNote}
            </p>
          </>
        ) : (
          <p className="text-[11px] leading-snug text-hub-muted">
            {t.leaderboard.allTimeArchiveNote}
          </p>
        )}
      </div>

      {status === "loading" && <SkeletonRows />}

      {status === "error" && (
        <div className="flex flex-col items-start gap-3 px-4 py-6">
          <p className="text-sm text-hub-muted">{t.leaderboard.loadError}</p>
          <SlideButton
            variant="secondary"
            size="sm"
            arrow="none"
            onClick={reload}
          >
            {t.leaderboard.retry}
          </SlideButton>
        </div>
      )}

      {status === "ready" && entries.length === 0 && (
        <div className="px-4 py-6">
          <p className="text-sm text-hub-muted">
            {range === "week"
              ? t.leaderboard.emptyWeek
              : t.leaderboard.emptyAll}
          </p>
          <p className="mt-2 text-xs text-hub-muted/70">
            {t.leaderboard.emptyHint}
          </p>
        </div>
      )}

      {status === "ready" && entries.length > 0 && (
        <ol className="divide-y divide-hub-border">
          {entries.map((entry) => (
            <BoardRow
              key={`${entry.rank}-${entry.examId}-${entry.submittedAt}`}
              entry={entry}
            />
          ))}
        </ol>
      )}
    </section>
  );
}
