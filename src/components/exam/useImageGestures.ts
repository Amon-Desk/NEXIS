"use client";

import {
  useRef,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";

const DOUBLE_TAP_MS = 400;
const TAP_MAX_MS = 350;
const TAP_SLOP_PX = 12;
const DOUBLE_TAP_SLOP_PX = 24;

/** Position in px relative to the center of the gesture surface. */
export interface ZoomPoint {
  x: number;
  y: number;
}

/** Distance and midpoint of the two pinching pointers. */
export interface GestureSpan {
  distance: number;
  offset: ZoomPoint;
}

export interface ImageGestureHandlers {
  /** One pointer drags the picture; `dx`/`dy` are px since the last move. */
  onPan?: (dx: number, dy: number) => void;
  /** Two pointers are down; fires on every move while pinching. */
  onPinch?: (span: GestureSpan) => void;
  /** Fewer than two pointers remain, so the pinch ended. */
  onPinchEnd?: () => void;
  /** A short tap finished on `target`. */
  onTap?: (target: EventTarget | null) => void;
  /** Two quick taps in the same spot. */
  onDoubleTap?: (clientX: number, clientY: number) => void;
}

interface TapStart {
  target: EventTarget | null;
  x: number;
  y: number;
  time: number;
  moved: boolean;
}

export interface ImageGestureBinding {
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerUp: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerCancel: (event: ReactPointerEvent<HTMLDivElement>) => void;
}

/** Pointer position in px relative to the center of `rect`. */
export function centerOffset(rect: DOMRect, clientX: number, clientY: number): ZoomPoint {
  return {
    x: clientX - rect.left - rect.width / 2,
    y: clientY - rect.top - rect.height / 2,
  };
}

function pointerSpan(pointers: Map<number, ZoomPoint>, rect: DOMRect): GestureSpan | null {
  const [first, second] = Array.from(pointers.values());
  if (!first || !second) return null;
  return {
    distance: Math.hypot(second.x - first.x, second.y - first.y) || 1,
    offset: centerOffset(rect, (first.x + second.x) / 2, (first.y + second.y) / 2),
  };
}

/**
 * Multi-pointer recognizer for the zoom surface: one pointer pans, two
 * pointers pinch, short taps and double taps are reported separately.
 */
export function useImageGestures(
  surfaceRef: RefObject<HTMLDivElement | null>,
  handlers: ImageGestureHandlers,
): ImageGestureBinding {
  const pointersRef = useRef(new Map<number, ZoomPoint>());
  const tapRef = useRef<TapStart | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);

  function emitPinch() {
    const rect = surfaceRef.current?.getBoundingClientRect();
    const span = rect ? pointerSpan(pointersRef.current, rect) : null;
    if (span) handlers.onPinch?.(span);
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const pointers = pointersRef.current;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    event.currentTarget.setPointerCapture(event.pointerId);

    if (pointers.size === 1) {
      tapRef.current = {
        target: event.target,
        x: event.clientX,
        y: event.clientY,
        time: Date.now(),
        moved: false,
      };
      return;
    }

    if (pointers.size === 2) {
      if (tapRef.current) tapRef.current.moved = true;
      emitPinch();
    }
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const pointers = pointersRef.current;
    const previous = pointers.get(event.pointerId);
    if (!previous) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    const tap = tapRef.current;
    if (tap && !tap.moved && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > TAP_SLOP_PX) {
      tap.moved = true;
    }

    if (pointers.size >= 2) {
      emitPinch();
      return;
    }
    if (!tap?.moved) return;
    handlers.onPan?.(event.clientX - previous.x, event.clientY - previous.y);
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    const pointers = pointersRef.current;
    if (!pointers.delete(event.pointerId)) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (pointers.size < 2) handlers.onPinchEnd?.();
    if (pointers.size > 0) return;

    const tap = tapRef.current;
    tapRef.current = null;
    const now = Date.now();
    if (!tap || tap.moved || now - tap.time > TAP_MAX_MS) {
      lastTapRef.current = null;
      return;
    }

    const last = lastTapRef.current;
    if (
      last &&
      now - last.time <= DOUBLE_TAP_MS &&
      Math.hypot(event.clientX - last.x, event.clientY - last.y) <= DOUBLE_TAP_SLOP_PX
    ) {
      lastTapRef.current = null;
      handlers.onDoubleTap?.(event.clientX, event.clientY);
      return;
    }

    lastTapRef.current = { time: now, x: event.clientX, y: event.clientY };
    handlers.onTap?.(tap.target);
  }

  function handlePointerCancel(event: ReactPointerEvent<HTMLDivElement>) {
    if (!pointersRef.current.delete(event.pointerId)) return;
    if (pointersRef.current.size < 2) handlers.onPinchEnd?.();
    if (pointersRef.current.size === 0) {
      tapRef.current = null;
      lastTapRef.current = null;
    }
  }

  return {
    onPointerDown: handlePointerDown,
    onPointerMove: handlePointerMove,
    onPointerUp: handlePointerUp,
    onPointerCancel: handlePointerCancel,
  };
}
