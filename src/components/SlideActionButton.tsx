"use client";

import {
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";

/** Width of the draggable thumb in px (h-11 w-11). */
const THUMB_SIZE = 44;
/** Fraction of the track that must be crossed to run the action. */
const COMPLETE_THRESHOLD = 0.8;
/** Arrow-key step as a fraction of the full travel. */
const KEY_STEP = 0.25;

interface SlideActionButtonProps {
  /** Text shown inside the track until the thumb passes halfway. */
  label: string;
  /** Accessible name for the track group. */
  groupLabel: string;
  /** Accessible name for the draggable thumb. */
  thumbLabel: string;
  /** Tooltip shown on the draggable thumb. */
  thumbTitle: string;
  /** Tailwind width class for the track, e.g. `w-32`. */
  widthClass: string;
  /** True while the action is running: blocks input and dims the track. */
  busy?: boolean;
  /** Runs once the thumb is dragged past the completion threshold. */
  onComplete: () => void;
}

/**
 * Tactile "slide to confirm" control. Dragging the thumb past 80% of the track,
 * or pressing Enter / Space / End on it, runs `onComplete`.
 */
export default function SlideActionButton({
  label,
  groupLabel,
  thumbLabel,
  thumbTitle,
  widthClass,
  busy = false,
  onComplete,
}: SlideActionButtonProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ startX: number; maxOffset: number } | null>(null);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);

  /** Full thumb travel in px, measured from the rendered track. */
  function maxTravel(): number {
    const track = trackRef.current;
    if (!track) return 0;
    return Math.max(0, track.getBoundingClientRect().width - THUMB_SIZE);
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

    const next = event.clientX - drag.startX;
    setOffset(Math.min(Math.max(0, next), drag.maxOffset));
  }

  function handlePointerEnd(event: PointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag) return;

    dragRef.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    if (
      event.type !== "pointercancel" &&
      offset >= drag.maxOffset * COMPLETE_THRESHOLD
    ) {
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
    if (event.key === "Home" || event.key === "ArrowLeft") {
      event.preventDefault();
      const travel = maxTravel();
      setOffset(Math.max(0, offset - Math.round(travel * KEY_STEP)));
      return;
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      const travel = maxTravel();
      const next = Math.min(travel, offset + travel * KEY_STEP);
      if (travel > 0 && next >= travel * COMPLETE_THRESHOLD) {
        setOffset(travel);
        onComplete();
        return;
      }
      setOffset(next);
    }
  }

  return (
    <div
      ref={trackRef}
      role="group"
      aria-label={groupLabel}
      aria-busy={busy}
      className={`relative h-11 ${widthClass} shrink-0 overflow-hidden rounded-full border border-zinc-700 bg-zinc-900 shadow-[0_2px_0_0_rgba(0,0,0,0.5)] select-none`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 flex items-center justify-center pr-2 pl-10 text-xs font-semibold tracking-wide text-zinc-400 transition-opacity ${
          offset > THUMB_SIZE / 2 ? "opacity-0" : "opacity-100"
        }`}
      >
        {label}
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
        style={{ transform: `translateX(${offset}px)` }}
        className={`absolute top-0 left-0 flex h-11 w-11 touch-none items-center justify-center rounded-full bg-emerald-600 text-lg font-semibold text-white hover:bg-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-inset focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-70 ${
          dragging
            ? "cursor-grabbing transition-none"
            : "cursor-grab transition-transform duration-200 ease-out"
        }`}
      >
        <span aria-hidden="true">»</span>
      </button>
    </div>
  );
}
