"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";

/**
 * Step Container
 *
 * Minimal headless step controller: it owns one index and hands the render
 * callback everything needed to show one question or card at a time, so a
 * custom layout or widget can draw any button design on top. Remount it with a
 * different `key` to restart from another `initialIndex`.
 */

/** Current step plus navigation, passed to the render callback. */
export interface StepState {
  index: number;
  total: number;
  isFirst: boolean;
  isLast: boolean;
  canPrev: boolean;
  canNext: boolean;
  prev: () => void;
  next: () => void;
  goTo: (index: number) => void;
}

export interface StepContainerProps {
  /** Number of steps; 0 keeps the controller on step 0 with all moves off. */
  total: number;
  /** Step shown on mount, clamped to the available steps. */
  initialIndex?: number;
  children: (state: StepState) => ReactNode;
}

/** Rounds and clamps a step to `[0, total - 1]`; always 0 when `total` is 0. */
function clampStep(value: number, total: number): number {
  if (!Number.isFinite(value)) return 0;
  const lastIndex = Math.max(0, total - 1);
  return Math.min(Math.max(0, Math.trunc(value)), lastIndex);
}

export default function StepContainer({
  total,
  initialIndex = 0,
  children,
}: StepContainerProps) {
  const safeTotal = Math.max(0, Math.floor(total));
  const lastIndex = Math.max(0, safeTotal - 1);
  const [rawIndex, setRawIndex] = useState(() =>
    clampStep(initialIndex, safeTotal),
  );
  // Render always uses a valid index, even before the effect below runs.
  const index = Math.min(rawIndex, lastIndex);

  // Keep the stored index valid when the caller shrinks `total`.
  useEffect(() => {
    setRawIndex((previous) => Math.min(previous, lastIndex));
  }, [lastIndex]);

  const goTo = useCallback(
    (next: number) => {
      setRawIndex(clampStep(next, safeTotal));
    },
    [safeTotal],
  );

  const next = useCallback(() => {
    setRawIndex((previous) =>
      clampStep(Math.min(previous, lastIndex) + 1, safeTotal),
    );
  }, [lastIndex, safeTotal]);

  const prev = useCallback(() => {
    setRawIndex((previous) =>
      clampStep(Math.min(previous, lastIndex) - 1, safeTotal),
    );
  }, [lastIndex, safeTotal]);

  return (
    <>
      {children({
        index,
        total: safeTotal,
        isFirst: index === 0,
        isLast: index >= lastIndex,
        canPrev: index > 0,
        canNext: index < lastIndex,
        prev,
        next,
        goTo,
      })}
    </>
  );
}
