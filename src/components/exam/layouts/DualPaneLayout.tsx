"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { swissFocusRing } from "@/components/ui/swissStyles";
import { clampSplitRatio } from "@/lib/partLayout";

const HORIZONTAL_MEDIA_QUERY =
  "(min-width: 1024px), (orientation: landscape) and (min-width: 768px)";

const DEFAULT_HORIZONTAL_RATIO = 50;
const DEFAULT_VERTICAL_RATIO = 46;

const MIN_HORIZONTAL_PX = 260;
const MIN_RIGHT_HORIZONTAL_PX = 280;
const MIN_VERTICAL_TOP_PX = 120;
const MIN_VERTICAL_BOTTOM_PX = 150;

const MIN_PCT = 22;
const MAX_PCT = 78;
const KEYBOARD_STEP_PCT = 4;

function safeReleasePointer(
  target: EventTarget | null,
  pointerId: number,
): void {
  if (!(target instanceof Element)) return;
  try {
    if (target.hasPointerCapture(pointerId)) {
      target.releasePointerCapture(pointerId);
    }
  } catch {
    // Ignore if already released by the browser.
  }
}

export interface DualPaneLayoutProps {
  /** Reference content (reading passage, exam page image, or spread). */
  primary: ReactNode;
  /** Questions and answer sheet controls. */
  secondary: ReactNode;
  /** Optional initial ratio (0–100) for the primary pane on desktop/landscape. */
  initialHorizontalRatio?: number;
  /** Optional initial ratio (0–100) for the primary pane on mobile portrait. */
  initialVerticalRatio?: number;
  /** Accessible label for the primary pane region. */
  primaryLabel?: string;
  /** Accessible label for the secondary pane region. */
  secondaryLabel?: string;
  /** Optional data attribute forwarded for two-page spread styling. */
  isSpread?: boolean;
  /**
   * Overflow policy of the primary pane. Defaults to `"auto"` (scrollable
   * reading passages / book pages); set `"hidden"` for viewport-fitted
   * interactive visual stages so the stage owns 100% of the resized pane.
   */
  primaryOverflow?: "auto" | "hidden";
}

/**
 * Persistent dual-pane exam layout:
 * - Desktop & landscape: left (reference) + right (questions) with vertical divider.
 * - Mobile portrait: upper (reference) + lower (questions) with horizontal divider.
 *
 * Both panes stay visible simultaneously and scroll independently without
 * document-level scroll competition. Resizing never unmounts either pane,
 * preserving scroll positions, answers, and reading state.
 */
export default function DualPaneLayout({
  primary,
  secondary,
  initialHorizontalRatio = DEFAULT_HORIZONTAL_RATIO,
  initialVerticalRatio = DEFAULT_VERTICAL_RATIO,
  primaryLabel = "Nội dung đề thi",
  secondaryLabel = "Câu hỏi và phiếu trả lời",
  isSpread = false,
  primaryOverflow = "auto",
}: DualPaneLayoutProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingPointerRef = useRef<number | null>(null);
  const focusTimerRef = useRef<number | null>(null);

  const [isHorizontal, setIsHorizontal] = useState(true);
  const [prevInitialHorizontalRatio, setPrevInitialHorizontalRatio] = useState(
    initialHorizontalRatio,
  );
  const [horizontalRatio, setHorizontalRatio] = useState(
    initialHorizontalRatio,
  );
  const [verticalRatio, setVerticalRatio] = useState(initialVerticalRatio);
  const [dragging, setDragging] = useState(false);

  // Sync default horizontal ratio if layout switches between single-page and spread.
  if (prevInitialHorizontalRatio !== initialHorizontalRatio) {
    setPrevInitialHorizontalRatio(initialHorizontalRatio);
    setHorizontalRatio(initialHorizontalRatio);
  }

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const media = window.matchMedia(HORIZONTAL_MEDIA_QUERY);
    const sync = () => setIsHorizontal(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    return () => {
      if (focusTimerRef.current !== null) {
        window.clearTimeout(focusTimerRef.current);
      }
    };
  }, []);

  const activeRatio = isHorizontal ? horizontalRatio : verticalRatio;

  const updateRatioFromClientPos = useCallback(
    (clientX: number, clientY: number) => {
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (isHorizontal) {
        if (rect.width <= 0) return;
        const rawPct = ((clientX - rect.left) / rect.width) * 100;
        const clamped = clampSplitRatio(
          rawPct,
          rect.width,
          MIN_HORIZONTAL_PX,
          MIN_RIGHT_HORIZONTAL_PX,
        );
        setHorizontalRatio(clamped);
      } else {
        if (rect.height <= 0) return;
        const rawPct = ((clientY - rect.top) / rect.height) * 100;
        const clamped = clampSplitRatio(
          rawPct,
          rect.height,
          MIN_VERTICAL_TOP_PX,
          MIN_VERTICAL_BOTTOM_PX,
        );
        setVerticalRatio(clamped);
      }
    },
    [isHorizontal],
  );

  const stopDragging = useCallback(
    (event?: ReactPointerEvent<HTMLDivElement>) => {
      if (event) {
        safeReleasePointer(event.currentTarget, event.pointerId);
      }
      draggingPointerRef.current = null;
      setDragging(false);
    },
    [],
  );

  // Guard against interrupted drags when the browser loses focus or rotates.
  useEffect(() => {
    if (!dragging) return;
    const cancel = () => {
      draggingPointerRef.current = null;
      setDragging(false);
    };
    window.addEventListener("blur", cancel);
    window.addEventListener("orientationchange", cancel);
    return () => {
      window.removeEventListener("blur", cancel);
      window.removeEventListener("orientationchange", cancel);
    };
  }, [dragging]);

  function handleDividerPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    draggingPointerRef.current = event.pointerId;
    setDragging(true);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable.
    }
    updateRatioFromClientPos(event.clientX, event.clientY);
  }

  function handleDividerPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (draggingPointerRef.current !== event.pointerId) return;
    updateRatioFromClientPos(event.clientX, event.clientY);
  }

  function handleDividerPointerEnd(event: ReactPointerEvent<HTMLDivElement>) {
    if (draggingPointerRef.current !== event.pointerId) return;
    stopDragging(event);
  }

  function handleDividerKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const container = containerRef.current;
    const size = container
      ? isHorizontal
        ? container.clientWidth
        : container.clientHeight
      : 0;
    const minPrimary = isHorizontal ? MIN_HORIZONTAL_PX : MIN_VERTICAL_TOP_PX;
    const minSecondary = isHorizontal
      ? MIN_RIGHT_HORIZONTAL_PX
      : MIN_VERTICAL_BOTTOM_PX;

    const decKey = isHorizontal ? "ArrowLeft" : "ArrowUp";
    const incKey = isHorizontal ? "ArrowRight" : "ArrowDown";

    if (event.key === decKey) {
      event.preventDefault();
      const next = clampSplitRatio(
        activeRatio - KEYBOARD_STEP_PCT,
        size,
        minPrimary,
        minSecondary,
      );
      if (isHorizontal) setHorizontalRatio(next);
      else setVerticalRatio(next);
    } else if (event.key === incKey) {
      event.preventDefault();
      const next = clampSplitRatio(
        activeRatio + KEYBOARD_STEP_PCT,
        size,
        minPrimary,
        minSecondary,
      );
      if (isHorizontal) setHorizontalRatio(next);
      else setVerticalRatio(next);
    } else if (event.key === "Enter" || event.key === "Home") {
      event.preventDefault();
      if (isHorizontal) setHorizontalRatio(initialHorizontalRatio);
      else setVerticalRatio(initialVerticalRatio);
    }
  }

  function handleDividerDoubleClick() {
    if (isHorizontal) setHorizontalRatio(initialHorizontalRatio);
    else setVerticalRatio(initialVerticalRatio);
  }

  /** Keep focused text inputs visible above mobile virtual keyboards. */
  function handleSecondaryFocusCapture(
    event: ReactFocusEvent<HTMLDivElement>,
  ) {
    const target = event.target;
    if (
      !(
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement
      )
    ) {
      return;
    }
    if (focusTimerRef.current !== null) {
      window.clearTimeout(focusTimerRef.current);
    }
    focusTimerRef.current = window.setTimeout(() => {
      focusTimerRef.current = null;
      target.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }, 180);
  }

  const primaryStyle = isHorizontal
    ? { width: `${activeRatio}%`, flexBasis: `${activeRatio}%` }
    : { height: `${activeRatio}%`, flexBasis: `${activeRatio}%` };

  return (
    <div
      ref={containerRef}
      data-dual-pane="true"
      data-dual-orientation={isHorizontal ? "horizontal" : "vertical"}
      data-spread={isSpread ? "true" : undefined}
      className={`flex min-h-0 flex-1 overflow-hidden ${
        isHorizontal ? "flex-row" : "flex-col"
      } ${dragging ? "select-none" : ""}`}
    >
      {/* Primary pane: reading passage / reference pages / fitted visual stage */}
      <div
        role="region"
        aria-label={primaryLabel}
        style={primaryStyle}
        className={`min-h-0 min-w-0 shrink-0 ${
          primaryOverflow === "hidden"
            ? "flex flex-col overflow-hidden"
            : "overflow-y-auto overscroll-contain touch-pan-y"
        } ${isHorizontal ? "pr-1.5" : "pb-1"}`}
      >
        {primary}
      </div>

      {/* Minimal geometric draggable divider handle */}
      <div
        role="separator"
        tabIndex={0}
        aria-orientation={isHorizontal ? "vertical" : "horizontal"}
        aria-label="Kéo để điều chỉnh tỷ lệ khung đề và khung trả lời"
        aria-valuenow={Math.round(activeRatio)}
        aria-valuemin={MIN_PCT}
        aria-valuemax={MAX_PCT}
        onPointerDown={handleDividerPointerDown}
        onPointerMove={handleDividerPointerMove}
        onPointerUp={handleDividerPointerEnd}
        onPointerCancel={handleDividerPointerEnd}
        onLostPointerCapture={handleDividerPointerEnd}
        onKeyDown={handleDividerKeyDown}
        onDoubleClick={handleDividerDoubleClick}
        className={`group relative z-10 flex shrink-0 touch-none items-center justify-center select-none ${swissFocusRing} ${
          isHorizontal
            ? "w-4 cursor-col-resize"
            : "h-5 w-full cursor-row-resize"
        }`}
      >
        {/* Crisp hairline rail */}
        <span
          aria-hidden="true"
          className={`pointer-events-none transition-colors ${
            isHorizontal ? "h-full w-px" : "h-px w-full"
          } ${
            dragging
              ? "bg-hub-accent"
              : "bg-hub-border group-hover:bg-hub-accent/70"
          }`}
        />

        {/* Small geometric grip pill consistent with NEXIS sharp-edge language */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute flex items-center justify-center rounded-[2px] border transition-colors ${
            isHorizontal
              ? "h-10 w-2.5 flex-col gap-1"
              : "h-2.5 w-12 flex-row gap-1"
          } ${
            dragging
              ? "border-hub-accent bg-hub-accent/20"
              : "border-hub-border bg-hub-surface group-hover:border-hub-accent/80 group-hover:bg-hub-surface-hover"
          }`}
        >
          <span
            className={`block rounded-[1px] ${
              isHorizontal ? "h-1 w-0.5" : "h-0.5 w-1"
            } ${dragging ? "bg-hub-accent" : "bg-hub-muted group-hover:bg-hub-accent"}`}
          />
          <span
            className={`block rounded-[1px] ${
              isHorizontal ? "h-1 w-0.5" : "h-0.5 w-1"
            } ${dragging ? "bg-hub-accent" : "bg-hub-muted group-hover:bg-hub-accent"}`}
          />
          <span
            className={`block rounded-[1px] ${
              isHorizontal ? "h-1 w-0.5" : "h-0.5 w-1"
            } ${dragging ? "bg-hub-accent" : "bg-hub-muted group-hover:bg-hub-accent"}`}
          />
        </span>
      </div>

      {/* Secondary pane: questions and answer sheet */}
      <div
        role="region"
        aria-label={secondaryLabel}
        onFocusCapture={handleSecondaryFocusCapture}
        className={`min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y ${
          isHorizontal ? "pl-1.5" : "pt-1"
        }`}
      >
        {secondary}
      </div>
    </div>
  );
}
