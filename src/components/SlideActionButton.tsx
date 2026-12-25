"use client";

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";

/** Width of the draggable thumb in px (h-8 w-8). */
const THUMB_SIZE = 32;
/** Fraction of the track that must be crossed to run the action. */
const COMPLETE_THRESHOLD = 0.8;
/** Arrow-key step as a fraction of the full travel. */
const KEY_STEP = 0.25;

/** Drag direction: `ltr` parks the thumb on the left, `rtl` on the right. */
export type SlideDirection = "ltr" | "rtl";

/**
 * Visual tone of the control: `room` is the exam-room pill (unchanged), while
 * `swiss` matches the flat Hub / Teacher Studio palette.
 */
export type SlideActionTone = "room" | "swiss";

const TONES: Record<
  SlideActionTone,
  { track: string; label: string; thumb: string }
> = {
  room: {
    track: "rounded-full border-zinc-700 bg-zinc-900 shadow-[0_2px_0_0_rgba(0,0,0,0.5)]",
    label: "text-[11px] font-semibold tracking-tight text-zinc-400",
    thumb:
      "rounded-full bg-emerald-600 text-white hover:bg-emerald-500 focus-visible:ring-emerald-300",
  },
  swiss: {
    track: "rounded-[2px] border-hub-border bg-hub-bg",
    label: "font-mono text-[10px] tracking-[0.12em] text-hub-muted uppercase",
    thumb:
      "rounded-[2px] bg-hub-accent text-hub-accent-fg focus-visible:ring-hub-accent",
  },
};

/**
 * Track insets that keep the label in the free space beside the thumb, keyed by
 * the side the thumb currently rests on.
 */
const LABEL_INSET: Record<SlideDirection, { start: string; end: string }> = {
  ltr: { start: "left-9 right-1.5", end: "left-1.5 right-9" },
  rtl: { start: "left-1.5 right-9", end: "left-9 right-1.5" },
};

interface SlideActionButtonProps {
  /** Text shown inside the track until the thumb passes halfway. */
  label: string;
  /** Accessible name for the track group. */
  groupLabel: string;
  /** Accessible name for the draggable thumb. */
  thumbLabel: string;
  /** Tooltip shown on the draggable thumb. */
  thumbTitle: string;
  /** Tailwind width class for the track, e.g. `w-20`. */
  widthClass: string;
  /**
   * Drag direction; defaults to `ltr` (thumb starts left, dragged rightwards).
   * `rtl` starts the thumb on the right so it is dragged leftwards.
   */
  direction?: SlideDirection;
  /** Palette: `room` (default) for exam screens, `swiss` for Hub / Studio. */
  tone?: SlideActionTone;
  /** True while the action is running: blocks input and shows `label`. */
  busy?: boolean;
  /** Runs once the thumb is dragged past the completion threshold. */
  onComplete: () => void;
}

/**
 * Compact tactile "slide to confirm" control. Dragging the thumb past 80% of
 * the track, or pressing Enter / Space / End on it, runs `onComplete`. While
 * the action runs (`busy`) the thumb parks at the end and the label moves into
 * the free space beside it, so "Signing out..." stays readable.
 */
export default function SlideActionButton({
  label,
  groupLabel,
  thumbLabel,
  thumbTitle,
  widthClass,
  direction = "ltr",
  tone = "room",
  busy = false,
  onComplete,
}: SlideActionButtonProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ startX: number; maxOffset: number } | null>(null);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const rtl = direction === "rtl";

  // The thumb position lives in React state, so a bfcache restore would hand
  // back a parked thumb: snap it to the start whenever the page returns.
  useEffect(() => {
    function resetThumb() {
      dragRef.current = null;
      setDragging(false);
      setOffset(0);
    }

    window.addEventListener("pageshow", resetThumb);
    return () => window.removeEventListener("pageshow", resetThumb);
  }, []);

  /** Full thumb travel in px, measured from the rendered track. */
  function maxTravel(): number {
    const track = trackRef.current;
    if (!track) return 0;
    return Math.max(0, track.getBoundingClientRect().width - THUMB_SIZE);
  }

  /** Keeps a pointer position inside the track. */
  function clampOffset(value: number, limit: number): number {
    return Math.min(Math.max(0, value), limit);
  }

  /** Turns two pointer positions into a clamped travel offset for this direction. */
  function travelFrom(startX: number, clientX: number, limit: number): number {
    const raw = rtl ? startX - clientX : clientX - startX;
    return clampOffset(raw, limit);
  }

  function handlePointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (busy) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;

    const maxOffset = maxTravel();
    if (maxOffset <= 0) return;

    dragRef.current = { startX: event.clientX, maxOffset };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  }

  function handlePointerMove(event: PointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag) return;

    setOffset(travelFrom(drag.startX, event.clientX, drag.maxOffset));
  }

  function handlePointerEnd(event: PointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag) return;

    dragRef.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    // Read the release point from the pointer: a fast flick can end without a
    // final move event, and a stale offset must never complete the action.
    const released =
      event.type === "pointercancel"
        ? 0
        : travelFrom(drag.startX, event.clientX, drag.maxOffset);

    if (released >= drag.maxOffset * COMPLETE_THRESHOLD) {
      setOffset(drag.maxOffset);
      onComplete();
      return;
    }
    // Released too early: snap the thumb back to the start.
    setOffset(0);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (busy) return;

    if (event.key === "Enter" || event.key === " " || event.key === "End") {
      event.preventDefault();
      setOffset(maxTravel());
      onComplete();
      return;
    }
    // The forward arrow follows the drag direction, so it always advances.
    const forwardKey = rtl ? "ArrowLeft" : "ArrowRight";
    const backwardKey = rtl ? "ArrowRight" : "ArrowLeft";

    if (event.key === forwardKey) {
      event.preventDefault();
      const travel = maxTravel();
      const next = Math.min(travel, offset + travel * KEY_STEP);
      if (travel > 0 && next >= travel * COMPLETE_THRESHOLD) {
        setOffset(travel);
        onComplete();
        return;
      }
      setOffset(next);
      return;
    }
    if (event.key === "Home" || event.key === backwardKey) {
      event.preventDefault();
      const travel = maxTravel();
      setOffset(Math.max(0, offset - Math.round(travel * KEY_STEP)));
    }
  }

  const thumbAtEnd = offset > THUMB_SIZE / 2;
  const labelHidden = !busy && thumbAtEnd;
  const labelInset = LABEL_INSET[direction][busy && thumbAtEnd ? "end" : "start"];
  const palette = TONES[tone];

  return (
    <div
      ref={trackRef}
      role="group"
      aria-label={groupLabel}
      aria-busy={busy}
      className={`relative h-8 ${widthClass} shrink-0 overflow-hidden border select-none ${palette.track}`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 flex items-center justify-center overflow-hidden transition-opacity ${palette.label} ${labelInset} ${
          labelHidden ? "opacity-0" : "opacity-100"
        }`}
      >
        <span className="min-w-0 truncate">{label}</span>
      </span>

      <button
        type="button"
        aria-label={thumbLabel}
        title={thumbTitle}
        disabled={busy}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onKeyDown={handleKeyDown}
        style={{ transform: `translateX(${rtl ? -offset : offset}px)` }}
        className={`absolute top-0 ${rtl ? "right-0" : "left-0"} flex h-8 w-8 touch-none items-center justify-center text-sm font-semibold focus-visible:ring-2 focus-visible:ring-inset focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-70 ${palette.thumb} ${
          dragging
            ? "cursor-grabbing transition-none"
            : "cursor-grab transition-transform duration-200 ease-out"
        }`}
      >
        <span aria-hidden="true">{rtl ? "«" : "»"}</span>
      </button>
    </div>
  );
}
