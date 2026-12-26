"use client";

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";

/** Handle box in px (`h-11 w-11`). */
const HANDLE_SIZE = 44;
/** Inner padding of the track in px (`p-1`). */
const TRACK_PADDING = 4;
/** Fraction of the full travel that must be crossed to confirm (~88%). */
const COMPLETE_THRESHOLD = 0.88;
/** Arrow-key step as a fraction of the full travel. */
const KEY_STEP = 0.25;

/** Phases of the action the slider confirms. */
export type SlideToConfirmState = "idle" | "saving" | "success" | "error";

/**
 * Track colours. The neutral track reads the shared room tokens so it follows
 * `data-theme` / `data-level`; the success and error tracks use the emerald and
 * rose accents the rest of the Studio already ships.
 */
const TRACK_STYLES: Record<SlideToConfirmState, string> = {
  idle: "border-hub-border bg-hub-bg",
  saving: "border-hub-border bg-hub-bg",
  success: "border-emerald-500/70 bg-emerald-500/15",
  error: "border-rose-500/70 bg-rose-500/15",
};

/** Status text colours. */
const LABEL_STYLES: Record<SlideToConfirmState, string> = {
  idle: "text-hub-muted",
  saving: "text-hub-text",
  success: "text-emerald-300",
  error: "text-rose-300",
};

/** Handle colours for the standard accent tone. */
const HANDLE_STYLES: Record<SlideToConfirmState, string> = {
  idle: "bg-hub-accent text-hub-accent-fg hover:brightness-110 focus-visible:ring-hub-accent",
  saving: "bg-hub-accent text-hub-accent-fg",
  success: "bg-emerald-500 text-white",
  error: "bg-rose-600 text-white",
};

/** Handle colours for destructive actions (account deletion). */
const DANGER_HANDLE_STYLES: Record<SlideToConfirmState, string> = {
  idle: "bg-rose-600 text-white hover:bg-rose-500 focus-visible:ring-rose-400",
  saving: "bg-rose-600 text-white",
  success: "bg-emerald-500 text-white",
  error: "bg-rose-600 text-white",
};

interface SlideToConfirmProps {
  /** Phase of the action; the handle parks at the end while not `idle`. */
  state?: SlideToConfirmState;
  /** Idle track text. */
  label?: string;
  /** Track text while the action runs. */
  savingLabel?: string;
  /** Track text once the action succeeded. */
  successLabel?: string;
  /** Track text after the action failed (invites a retry). */
  errorLabel?: string;
  /** Accessible name of the control group. */
  groupLabel?: string;
  /** Accessible name of the draggable handle. */
  handleLabel?: string;
  /** Blocks dragging while true (e.g. unresolved validation issues). */
  disabled?: boolean;
  /** Handle tone: the shared accent or the destructive rose. */
  tone?: "accent" | "danger";
  /** Extra classes for the root wrapper, e.g. a narrower width. */
  className?: string;
  /** Runs once the handle is dragged past the completion threshold. */
  onConfirm: () => void;
}

/**
 * Reusable "slide to confirm" control with four states. Dragging the handle past
 * ~88% of the track (or pressing Enter / Space / End on it) runs `onConfirm`
 * once; the parent then drives `state`:
 *
 * - `idle`: handle rests on the left, the label invites the drag.
 * - `saving`: handle is locked at the end and a spinner replaces the label.
 * - `success`: track turns emerald with a check icon.
 * - `error`: track turns red briefly, then snapping back to `idle` re-arms it.
 *
 * Pointer events cover mouse, touch and pen drags; `touch-none` on the handle
 * stops the page from scrolling mid-drag.
 */
export default function SlideToConfirm({
  state = "idle",
  label = "Kéo để lưu thay đổi",
  savingLabel = "Đang lưu...",
  successLabel = "Đã lưu thành công",
  errorLabel = "Lưu thất bại, kéo để thử lại",
  groupLabel = "Xác nhận lưu thay đổi",
  handleLabel = "Kéo sang phải hoặc nhấn Enter để xác nhận",
  disabled = false,
  tone = "accent",
  className = "",
  onConfirm,
}: SlideToConfirmProps) {
  const handleStyles =
    tone === "danger" ? DANGER_HANDLE_STYLES : HANDLE_STYLES;
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ startX: number; maxOffset: number } | null>(null);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [prevState, setPrevState] = useState(state);
  const locked = state !== "idle" || disabled;
  const parked = state !== "idle";

  // Adjust handle state synchronously during render when `state` changes so
  // parked handles snap back cleanly without cascading effects.
  if (prevState !== state) {
    setPrevState(state);
    setDragging(false);
    if (state === "idle") {
      setOffset(0);
    }
  }

  // Clear any active pointer drag ref when the phase locks/changes.
  useEffect(() => {
    dragRef.current = null;
  }, [state]);

  // The handle offset lives in React state, so a bfcache restore would hand
  // back a parked handle: re-arm it whenever the page returns while idle.
  useEffect(() => {
    function resetHandle() {
      if (state !== "idle") return;
      dragRef.current = null;
      setDragging(false);
      setOffset(0);
    }

    window.addEventListener("pageshow", resetHandle);
    return () => window.removeEventListener("pageshow", resetHandle);
  }, [state]);

  /** Full handle travel in px, measured from the rendered track. */
  function maxTravel(): number {
    const track = trackRef.current;
    if (!track) return 0;
    return Math.max(
      0,
      track.getBoundingClientRect().width - HANDLE_SIZE - TRACK_PADDING * 2,
    );
  }

  /** Keeps a pointer position inside the track. */
  function clampOffset(value: number, limit: number): number {
    return Math.min(Math.max(0, value), limit);
  }

  function handlePointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (locked) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;

    const limit = maxTravel();
    if (limit <= 0) return;

    dragRef.current = { startX: event.clientX, maxOffset: limit };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  }

  function handlePointerMove(event: PointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag) return;

    setOffset(clampOffset(event.clientX - drag.startX, drag.maxOffset));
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
    // final move event, and a stale offset must never confirm the action.
    const released =
      event.type === "pointercancel"
        ? 0
        : clampOffset(event.clientX - drag.startX, drag.maxOffset);

    if (released >= drag.maxOffset * COMPLETE_THRESHOLD) {
      setOffset(drag.maxOffset);
      onConfirm();
      return;
    }
    // Released too early: snap the handle back to the start.
    setOffset(0);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (locked) return;

    if (event.key === "Enter" || event.key === " " || event.key === "End") {
      event.preventDefault();
      setOffset(maxTravel());
      onConfirm();
      return;
    }

    const travel = maxTravel();
    if (event.key === "ArrowRight") {
      event.preventDefault();
      const next = Math.min(travel, offset + travel * KEY_STEP);
      if (travel > 0 && next >= travel * COMPLETE_THRESHOLD) {
        setOffset(travel);
        onConfirm();
        return;
      }
      setOffset(next);
      return;
    }
    if (event.key === "ArrowLeft" || event.key === "Home") {
      event.preventDefault();
      setOffset(Math.max(0, offset - Math.round(travel * KEY_STEP)));
    }
  }

  const statusText =
    state === "saving"
      ? savingLabel
      : state === "success"
        ? successLabel
        : state === "error"
          ? errorLabel
          : label;

  return (
    <div
      ref={trackRef}
      role="group"
      aria-label={groupLabel}
      aria-busy={state === "saving"}
      className={`relative h-13 w-full overflow-hidden rounded-[2px] border transition-colors duration-150 select-none ${TRACK_STYLES[state]} ${className}`}
    >
      <span
        aria-live="polite"
        className={`pointer-events-none absolute inset-y-0 flex items-center justify-center gap-2 overflow-hidden font-mono text-xs font-medium tracking-[0.12em] uppercase transition-colors duration-150 ${
          parked ? "left-1.5 right-12" : "inset-x-3"
        } ${LABEL_STYLES[state]}`}
      >
        {state === "saving" && <SpinnerIcon />}
        {state === "success" && <CheckIcon />}
        <span className="min-w-0 truncate">{statusText}</span>
      </span>

      <button
        type="button"
        aria-label={handleLabel}
        aria-disabled={locked}
        disabled={locked}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onKeyDown={handleKeyDown}
        style={
          parked
            ? { right: TRACK_PADDING }
            : { left: TRACK_PADDING, transform: `translateX(${offset}px)` }
        }
        className={`absolute top-1 flex h-11 w-11 touch-none items-center justify-center rounded-[2px] text-base font-semibold focus-visible:ring-2 focus-visible:ring-inset focus-visible:outline-none ${
          handleStyles[state]
        } ${
          dragging
            ? "cursor-grabbing transition-none"
            : "cursor-grab transition-transform duration-200 ease-out"
        } ${locked ? "disabled:cursor-not-allowed" : ""}`}
      >
        {state === "saving" ? (
          <SpinnerIcon />
        ) : state === "success" ? (
          <CheckIcon />
        ) : (
          <span aria-hidden="true">»</span>
        )}
      </button>
    </div>
  );
}

/** Spinner shown on the handle and beside the label while the action runs. */
function SpinnerIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="h-5 w-5 shrink-0 animate-spin"
      fill="none"
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeOpacity="0.3"
        strokeWidth="3"
      />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Check mark shown once the action succeeded. */
function CheckIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="h-5 w-5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 13l4 4L19 7" />
    </svg>
  );
}
