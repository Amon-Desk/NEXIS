"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLocale } from "@/components/shared/LocaleContext";
import SlideButton from "@/components/ui/SlideButton";
import {
  swissActiveControlClass,
  swissInsetFocusRing,
  swissSegmentedTrackClass,
} from "@/components/ui/swissStyles";
import type {
  SimulacrumAvailabilityState,
  SkillScope,
} from "@/lib/modular/types";
import { createSimulacrumLaunchNonce } from "@/lib/simulacrumAttempt";
import type { ReadinessBlockingCode } from "@/lib/types/hub";
import { hubMonoClass, hubPanelClass } from "./hubStyles";
import type { LeaderboardTarget } from "./useLeaderboard";
import {
  buildRankedParams,
  useRankedAvailability,
} from "./useRankedAvailability";

interface RankedTestPanelProps {
  target: LeaderboardTarget;
  scopeLabel: string;
  skillScope?: SkillScope;
  onSkillScopeChange?: (scope: SkillScope) => void;
}

const CORNER_MARKS = [
  "-top-[6px] -left-[5px]",
  "-top-[6px] -right-[5px]",
  "-bottom-[6px] -left-[5px]",
  "-bottom-[6px] -right-[5px]",
];

/** Minimal geometric shuffle icon communicating modular exam generation. */
function ShuffleIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="square"
      strokeLinejoin="miter"
      className="h-3.5 w-3.5 shrink-0 text-hub-accent"
    >
      <path d="M2 4.5h3.2l5.6 7H14" />
      <path d="M11.8 9.3L14 11.5l-2.2 2.2" />
      <path d="M2 11.5h3.2l1.8-2.2" />
      <path d="M9.6 6.2L10.8 4.5H14" />
      <path d="M11.8 2.3L14 4.5l-2.2 2.2" />
    </svg>
  );
}

/**
 * Primary SIMULACRUM call-to-action panel on the Hub.
 * - Inherits active Hub domain & academic scope.
 * - In Certificate mode only, exposes blueprint-derived skill scopes (default Full Exam).
 * - Preserves distinct readiness blocking codes in EN / VI.
 */
export default function RankedTestPanel({
  target,
  scopeLabel,
  skillScope,
  onSkillScopeChange,
}: RankedTestPanelProps) {
  const router = useRouter();
  const { t } = useLocale();
  const targetKey =
    target.category === "school"
      ? `school:${target.grade}:${target.semester}`
      : `certificate:${target.level}`;
  const [skillChoice, setSkillChoice] = useState<{
    targetKey: string;
    scope: SkillScope;
  }>({ targetKey, scope: "full" });

  const selectedSkillScope: SkillScope =
    target.category === "school"
      ? "full"
      : skillScope !== undefined
        ? skillScope
        : skillChoice.targetKey === targetKey
          ? skillChoice.scope
          : "full";

  function handleSelectSkillScope(nextScope: SkillScope) {
    if (onSkillScopeChange) {
      onSkillScopeChange(nextScope);
      return;
    }
    setSkillChoice({ targetKey, scope: nextScope });
  }

  const { status, data, retry } = useRankedAvailability(
    target,
    selectedSkillScope,
  );
  const blueprint = data?.blueprint ?? null;
  const supportedSkillScopes =
    target.category === "certificate"
      ? (data?.supportedSkillScopes ?? [])
      : [];
  const showSkillSelector =
    target.category === "certificate" && supportedSkillScopes.length > 1;

  const readinessState: SimulacrumAvailabilityState =
    data?.state ?? (data?.available ? "READY" : "DISABLED");
  const isAvailable = status === "ready" && readinessState === "READY";
  const isLoading = status === "loading";
  const isError = status === "error";

  function resolveUnavailableBadge(
    state: SimulacrumAvailabilityState,
    blockingCode?: ReadinessBlockingCode,
  ): string {
    if (blockingCode && blockingCode in t.simulacrum.readiness) {
      return t.simulacrum.readiness[blockingCode];
    }
    switch (state) {
      case "INSUFFICIENT_CONTENT":
        return t.simulacrum.readiness.INSUFFICIENT_CONTENT;
      case "INVALID_CONFIGURATION":
        return t.simulacrum.readiness.INVALID_CONFIGURATION;
      case "DISABLED":
      default:
        return t.simulacrum.readiness.ADMIN_DISABLED;
    }
  }

  const statusBadgeText = isError
    ? t.simulacrum.statusError
    : resolveUnavailableBadge(readinessState, data?.blockingCode);

  const displayScope =
    target.category === "school" && blueprint?.curriculum
      ? `${blueprint.curriculum} · ${scopeLabel}`
      : scopeLabel;

  function handleLaunchRanked() {
    const params = buildRankedParams(target, selectedSkillScope);
    params.set("launch", createSimulacrumLaunchNonce());
    router.push(`/ranked?${params.toString()}`);
  }

  return (
    <section
      aria-label={t.simulacrum.panelAria}
      className={`${hubPanelClass} relative flex flex-col border-hub-accent/45 p-4 sm:p-5`}
    >
      {CORNER_MARKS.map((position) => (
        <span
          key={position}
          aria-hidden="true"
          className={`pointer-events-none absolute ${position} font-mono text-[10px] leading-none text-hub-accent/60 select-none`}
        >
          +
        </span>
      ))}

      <div className="flex items-center justify-between gap-2 border-b border-hub-border pb-3">
        <div className="flex items-center gap-2">
          <ShuffleIcon />
          <div className="flex flex-col gap-0.5">
            <h2
              className={`${hubMonoClass} text-[11px] font-semibold tracking-[0.18em] text-hub-accent`}
            >
              {t.simulacrum.badgeTitle}
            </h2>
            <span className="font-mono text-[10px] leading-none text-hub-muted">
              {t.simulacrum.subtitle}
            </span>
          </div>
        </div>

        {!isLoading && !isAvailable && (
          <span
            role="status"
            className={`${hubMonoClass} border border-hub-border bg-hub-bg px-2 py-0.5 text-[10px] tracking-[0.08em] text-hub-muted`}
          >
            {statusBadgeText}
          </span>
        )}
      </div>

      <div className="mt-3.5 space-y-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-base font-semibold tracking-tight text-hub-text">
            {displayScope}
          </p>
          {blueprint && (
            <p
              className={`${hubMonoClass} shrink-0 text-[11px] tracking-[0.1em] text-hub-muted`}
            >
              {t.simulacrum.metaDurationQuestions(
                blueprint.durationMin,
                blueprint.questionCount,
              )}
            </p>
          )}
        </div>

        {showSkillSelector && (
          <div
            role="group"
            aria-label={t.simulacrum.skillScopeAria}
            className={`${swissSegmentedTrackClass} flex w-full flex-wrap`}
          >
            {supportedSkillScopes.map((option, idx) => {
              const active = selectedSkillScope === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSelectSkillScope(option.id)}
                  className={`min-h-[30px] flex-1 px-2 font-mono text-[10px] tracking-[0.06em] whitespace-nowrap uppercase transition-colors ${swissInsetFocusRing} ${
                    idx > 0 ? "border-l border-hub-border" : ""
                  } ${
                    active
                      ? swissActiveControlClass
                      : "text-hub-muted hover:text-hub-text"
                  }`}
                >
                  {t.simulacrum.scopes[option.id] ?? option.label}
                </button>
              );
            })}
          </div>
        )}

        <p className="text-xs leading-relaxed text-hub-muted">
          {isError ? t.simulacrum.connectionError : t.simulacrum.description}
        </p>
      </div>

      <div className="mt-4">
        {isAvailable ? (
          <SlideButton
            type="button"
            variant="primary"
            size="md"
            arrow="right"
            onClick={handleLaunchRanked}
            className="w-full"
          >
            {t.simulacrum.startExam}
          </SlideButton>
        ) : isError ? (
          <SlideButton
            type="button"
            variant="secondary"
            size="md"
            arrow="none"
            onClick={retry}
            className="w-full"
          >
            {t.simulacrum.retry}
          </SlideButton>
        ) : (
          <SlideButton
            type="button"
            variant="primary"
            size="md"
            arrow="none"
            disabled
            className="w-full"
          >
            {isLoading ? t.simulacrum.checking : statusBadgeText}
          </SlideButton>
        )}
      </div>
    </section>
  );
}
