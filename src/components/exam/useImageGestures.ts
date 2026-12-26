"use client";

import {
  useEffect,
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
  /**
   * When false, single-pointer panning and mouse pointer capture are skipped
   * so clicks and HTML5 drag-and-drop on child interactive controls stay
   * interference-free at 100% fit scale. Defaults to true.
   */
  canPan?: () => boolean;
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
  onLostPointerCapture: (event: ReactPointerEvent<HTMLDivElement>) => void;
}

/** Pointer position in px relative to the center of `rect`. */
export function centerOffset(
  rect: DOMRect,
  clientX: number,
  clientY: number,
): ZoomPoint {
  return {
    x: clientX - rect.left - rect.width / 2,
    y: clientY - rect.top - rect.height / 2,
  };
}

function pointerSpan(
  pointers: Map<number, ZoomPoint>,
  rect: DOMRect,
): GestureSpan | null {
  const [first, second] = Array.from(pointers.values());
  if (!first || !second) return null;
  return {
    distance: Math.hypot(second.x - first.x, second.y - first.y) || 1,
    offset: centerOffset(
      rect,
      (first.x + second.x) / 2,
      (first.y + second.y) / 2,
    ),
  };
}

function safeReleaseCapture(
  target: EventTarget | null,
  pointerId: number,
): void {
  if (!(target instanceof Element)) return;
  try {
    if (target.hasPointerCapture(pointerId)) {
      target.releasePointerCapture(pointerId);
    }
  } catch {
    // Ignore: browser already released or invalidated the pointer.
  }
}

/**
 * Multi-pointer recognizer isolated to the image viewport: one pointer pans,
 * two pointers pinch, short taps and double taps are reported separately.
 *
 * Touch pointers deliberately avoid `setPointerCapture` so multi-touch pinches
 * on iOS Safari and Android Chrome can never trap sibling controls or leak
 * capture state when the OS cancels a gesture.
 */
export function useImageGestures(
  surfaceRef: RefObject<HTMLDivElement | null>,
  handlers: ImageGestureHandlers,
): ImageGestureBinding {
  const handlersRef = useRef(handlers);
  useEffect(() => {
    handlersRef.current = handlers;
  });

  const pointersRef = useRef(new Map<number, ZoomPoint>());
  const tapRef = useRef<TapStart | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(
    null,
  );
  const cleanupRafRef = useRef<number | null>(null);

  useEffect(() => {
    const surface = surfaceRef.current;
    if (!surface) return;

    const resetAllGestures = () => {
      if (cleanupRafRef.current !== null) {
        window.cancelAnimationFrame(cleanupRafRef.current);
        cleanupRafRef.current = null;
      }
      if (pointersRef.current.size > 0) {
        pointersRef.current.clear();
      }
      tapRef.current = null;
      lastTapRef.current = null;
      handlersRef.current.onPinchEnd?.();
    };

    const handleTouchMove = (event: TouchEvent) => {
      // Keep pinch and pan gestures isolated to the image viewport so mobile
      // browsers do not hijack them into page-level visual-viewport zoom.
      // When single-pointer pan is inactive (e.g. fit-to-viewport at 100%),
      // let single-finger touch scroll pass through normally.
      const panEnabled = handlersRef.current.canPan?.() ?? true;
      if (
        event.touches.length >= 2 ||
        (panEnabled && pointersRef.current.size > 0)
      ) {
        if (event.cancelable) event.preventDefault();
      }
    };

    const handleTouchEnd = (event: TouchEvent) => {
      if (event.touches.length > 0) return;
      // If the browser dropped a `pointerup` after a multi-touch pinch, purge
      // any orphaned pointer entries on the next frame without racing valid taps.
      if (cleanupRafRef.current !== null) {
        window.cancelAnimationFrame(cleanupRafRef.current);
      }
      cleanupRafRef.current = window.requestAnimationFrame(() => {
        cleanupRafRef.current = null;
        if (pointersRef.current.size > 0) {
          pointersRef.current.clear();
          tapRef.current = null;
          handlersRef.current.onPinchEnd?.();
        }
      });
    };

    const handleTouchCancel = () => {
      resetAllGestures();
    };

    // Safari proprietary pinch events: block only inside the image viewport.
    const handleSafariGesture = (event: Event) => {
      if (event.cancelable) event.preventDefault();
    };

    const handleSafariGestureEnd = (event: Event) => {
      if (event.cancelable) event.preventDefault();
      handlersRef.current.onPinchEnd?.();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) resetAllGestures();
    };

    surface.addEventListener("touchmove", handleTouchMove, { passive: false });
    surface.addEventListener("touchend", handleTouchEnd, { passive: true });
    surface.addEventListener("touchcancel", handleTouchCancel, {
      passive: true,
    });
    surface.addEventListener("gesturestart", handleSafariGesture, {
      passive: false,
    });
    surface.addEventListener("gesturechange", handleSafariGesture, {
      passive: false,
    });
    surface.addEventListener("gestureend", handleSafariGestureEnd, {
      passive: false,
    });

    window.addEventListener("blur", resetAllGestures);
    window.addEventListener("orientationchange", resetAllGestures);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      resetAllGestures();
      surface.removeEventListener("touchmove", handleTouchMove);
      surface.removeEventListener("touchend", handleTouchEnd);
      surface.removeEventListener("touchcancel", handleTouchCancel);
      surface.removeEventListener("gesturestart", handleSafariGesture);
      surface.removeEventListener("gesturechange", handleSafariGesture);
      surface.removeEventListener("gestureend", handleSafariGestureEnd);
      window.removeEventListener("blur", resetAllGestures);
      window.removeEventListener("orientationchange", resetAllGestures);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [surfaceRef]);

  function emitPinch() {
    const rect = surfaceRef.current?.getBoundingClientRect();
    const span = rect ? pointerSpan(pointersRef.current, rect) : null;
    if (span) handlersRef.current.onPinch?.(span);
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const panEnabled = handlersRef.current.canPan?.() ?? true;
    const targetEl = event.target instanceof Element ? event.target : null;
    const isInteractiveChild = Boolean(
      targetEl?.closest("button, [role='button'], [draggable='true'], input, a"),
    );

    // At 100% fit scale, never intercept mouse clicks or HTML5 drags on pins/zones.
    if (event.pointerType === "mouse" && !panEnabled && isInteractiveChild) {
      return;
    }

    const pointers = pointersRef.current;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    // Only capture mouse pointers when panning is active (and not dragging a child).
    if (event.pointerType === "mouse" && panEnabled && !isInteractiveChild) {
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Ignore if pointer cannot be captured.
      }
    }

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

    if (pointers.size >= 2) {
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
    if (
      tap &&
      !tap.moved &&
      Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > TAP_SLOP_PX
    ) {
      tap.moved = true;
    }

    if (pointers.size >= 2) {
      emitPinch();
      return;
    }
    if (!tap?.moved) return;
    if (!(handlersRef.current.canPan?.() ?? true)) return;
    handlersRef.current.onPan?.(
      event.clientX - previous.x,
      event.clientY - previous.y,
    );
  }

  function cancelPointer(event: ReactPointerEvent<HTMLDivElement>) {
    safeReleaseCapture(event.currentTarget, event.pointerId);
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size < 2) {
      handlersRef.current.onPinchEnd?.();
    }
    if (pointersRef.current.size === 0) {
      tapRef.current = null;
      lastTapRef.current = null;
    }
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    safeReleaseCapture(event.currentTarget, event.pointerId);
    const pointers = pointersRef.current;
    if (!pointers.delete(event.pointerId)) return;
    if (pointers.size < 2) handlersRef.current.onPinchEnd?.();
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
      Math.hypot(event.clientX - last.x, event.clientY - last.y) <=
        DOUBLE_TAP_SLOP_PX
    ) {
      lastTapRef.current = null;
      handlersRef.current.onDoubleTap?.(event.clientX, event.clientY);
      return;
    }

    lastTapRef.current = { time: now, x: event.clientX, y: event.clientY };
    handlersRef.current.onTap?.(tap.target);
  }

  return {
    onPointerDown: handlePointerDown,
    onPointerMove: handlePointerMove,
    onPointerUp: handlePointerUp,
    onPointerCancel: cancelPointer,
    onLostPointerCapture: cancelPointer,
  };
}
