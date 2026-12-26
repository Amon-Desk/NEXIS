"use client";

import { useState } from "react";
import type {
  SimulacrumAvailabilityState,
  SkillScope,
} from "@/lib/modular/types";
import SlideButton from "@/components/ui/SlideButton";
import {
  swissActiveControlClass,
  swissInsetFocusRing,
  swissSegmentedTrackClass,
} from "@/components/ui/swissStyles";
import { pad2 } from "@/lib/hubFormat";
import { hubMonoClass, hubPanelClass } from "./hubStyles";
import type { LeaderboardTarget } from "./useLeaderboard";
import {
  buildRankedParams,
  useRankedAvailability,
} from "./useRankedAvailability";

interface RankedTestPanelProps {
  target: LeaderboardTarget;
  scopeLabel: string;
}

const CORNER_MARKS = [
  "-top-[6px] -left-[5px]",
  "-top-[6px] -right-[5px]",
  "-bottom-[6px] -left-[5px]",
  "-bottom-[6px] -right-[5px]",
];

function unavailableLabel(state?: SimulacrumAvailabilityState): string {
  switch (state) {
    case "INSUFFICIENT_CONTENT":
      return "Chưa đủ nguồn đề";
    case "INVALID_CONFIGURATION":
      return "Tạm bảo trì";
    case "DISABLED":
    default:
      return "Chưa mở thi";
  }
}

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
 * Primary SIMULACRUM ("Thi mô phỏng") call-to-action panel on the Hub.
 * - Inherits the active Hub selection (Certificate level or School grade & semester).
 * - In Certificate mode only, exposes a compact skill scope selector derived
 *   from the active blueprint (defaulting to Full Test).
 * - Hidden in School mode (Full Test only).
 */
export default function RankedTestPanel({
  target,
  scopeLabel,
}: RankedTestPanelProps) {
  const targetKey =
    target.category === "school"
      ? `school:${target.grade}:${target.semester}`
      : `certificate:${target.level}`;
  const [skillChoice, setSkillChoice] = useState<{
    targetKey: string;
    scope: SkillScope;
  }>({ targetKey, scope: "full" });

  const selectedSkillScope: SkillScope =
    target.category === "certificate" && skillChoice.targetKey === targetKey
      ? skillChoice.scope
      : "full";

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
  const statusBadgeText = isError
    ? "Lỗi kết nối"
    : unavailableLabel(readinessState);

  const displayScope =
    target.category === "school" && blueprint?.curriculum
      ? `${blueprint.curriculum} · ${scopeLabel}`
      : scopeLabel;

  const rankedHref = `/ranked?${buildRankedParams(target, selectedSkillScope).toString()}`;

  return (
    <section
      aria-label="Thi mô phỏng"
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
          <h2
            className={`${hubMonoClass} text-[11px] font-semibold tracking-[0.18em] text-hub-accent`}
          >
            THI MÔ PHỎNG
          </h2>
        </div>

        {!isLoading && !isAvailable && (
          <span
            role="status"
            className={`${hubMonoClass} border border-hub-border bg-hub-bg px-2 py-0.5 text-[10px] tracking-[0.12em] text-hub-muted`}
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
              {blueprint.durationMin} phút · {pad2(blueprint.questionCount)} câu
            </p>
          )}
        </div>

        {showSkillSelector && (
          <div
            role="group"
            aria-label="Chọn phạm vi kỹ năng"
            className={`${swissSegmentedTrackClass} flex w-full flex-wrap`}
          >
            {supportedSkillScopes.map((option, idx) => {
              const active = selectedSkillScope === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    setSkillChoice({ targetKey, scope: option.id })
                  }
                  className={`min-h-[28px] flex-1 px-2 font-mono text-[10px] tracking-[0.06em] whitespace-nowrap uppercase transition-colors ${swissInsetFocusRing} ${
                    idx > 0 ? "border-l border-hub-border" : ""
                  } ${
                    active
                      ? swissActiveControlClass
                      : "text-hub-muted hover:text-hub-text"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        )}

        <p className="text-xs leading-relaxed text-hub-muted">
          {isError
            ? "Không thể kiểm tra trạng thái thi mô phỏng lúc này. Vui lòng thử lại."
            : "Đề thi mô phỏng được tổ hợp từ ngân hàng câu hỏi. Hỗ trợ tự luyện ẩn danh hoặc nộp bài cho giáo viên."}
        </p>
      </div>

      <div className="mt-4">
        {isAvailable ? (
          <SlideButton
            href={rankedHref}
            variant="primary"
            size="md"
            arrow="right"
            className="w-full"
          >
            BẮT ĐẦU THI MÔ PHỎNG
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
            Thử lại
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
            {isLoading ? "Đang kiểm tra..." : statusBadgeText}
          </SlideButton>
        )}
      </div>
    </section>
  );
}
