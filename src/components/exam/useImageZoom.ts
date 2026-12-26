"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import {
  centerOffset,
  useImageGestures,
  type GestureSpan,
  type ImageGestureBinding,
  type ZoomPoint,
} from "./useImageGestures";

const MIN_SCALE = 1;
const MAX_SCALE = 6;
const BUTTON_STEP = 1.5;
const DOUBLE_TAP_ZOOM = 2.5;
const PADDING_PX = 12;
const SCALE_EPSILON = 0.001;

interface ViewState {
  scale: number;
  x: number;
  y: number;
}

/** Pinch gesture start values, kept until the fingers lift. */
interface PinchAnchor extends GestureSpan, ViewState {}

export interface UseImageZoomOptions {
  /** Called when the empty backdrop (not the picture) is tapped. */
  onBackdropTap?: () => void;
  /**
   * When true, single-pointer pan is disabled at 100% scale so child pins,
   * zones and drag-and-drop targets remain interference-free until zoomed.
   */
  panOnlyWhenZoomed?: boolean;
  /**
   * When true, wheel events zoom only with Ctrl/Cmd (trackpad pinch) so
   * ordinary scrolling is never hijacked on embedded interactive stages.
   */
  wheelRequiresModifier?: boolean;
}

export interface ImageZoomControls {
  viewportRef: RefObject<HTMLDivElement | null>;
  stageRef: RefObject<HTMLDivElement | null>;
  pointerHandlers: ImageGestureBinding;
  /** CSS transform (translate + scale) applied to the stage element. */
  stageTransform: string;
  scalePercent: number;
  canZoomIn: boolean;
  canZoomOut: boolean;
  canReset: boolean;
  zoomIn: () => void;
  zoomOut: () => void;
  reset: () => void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Rescales around `offset` so the point under it stays fixed on screen. */
function zoomAround(view: ViewState, scale: number, offset: ZoomPoint): ViewState {
  const anchorX = (offset.x - view.x) / view.scale;
  const anchorY = (offset.y - view.y) / view.scale;
  return {
    scale,
    x: offset.x - anchorX * scale,
    y: offset.y - anchorY * scale,
  };
}

/**
 * Zoom and pan engine of the image lightbox: wheel and pinch zoom around the
 * pointer, drag to pan, double click/tap toggles the zoom level. The caller
 * owns the DOM sizing; this hook only moves the stage.
 */
export function useImageZoom({
  onBackdropTap,
  panOnlyWhenZoomed = false,
  wheelRequiresModifier = false,
}: UseImageZoomOptions = {}): ImageZoomControls {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const anchorRef = useRef<PinchAnchor | null>(null);
  const viewRef = useRef<ViewState>({ scale: MIN_SCALE, x: 0, y: 0 });
  const [view, setView] = useState<ViewState>({ scale: MIN_SCALE, x: 0, y: 0 });

  /** Keeps the zoomed stage from drifting past the viewport edges. */
  const clampToViewport = useCallback((next: ViewState): ViewState => {
    const stage = stageRef.current;
    const viewport = viewportRef.current;
    if (!stage || !viewport) return next;
    const width = Math.max(0, viewport.clientWidth - PADDING_PX * 2);
    const height = Math.max(0, viewport.clientHeight - PADDING_PX * 2);
    const maxX = Math.max(0, (stage.offsetWidth * next.scale - width) / 2);
    const maxY = Math.max(0, (stage.offsetHeight * next.scale - height) / 2);
    return {
      scale: next.scale,
      x: clamp(next.x, -maxX, maxX),
      y: clamp(next.y, -maxY, maxY),
    };
  }, []);

  const commitView = useCallback(
    (next: ViewState) => {
      const clamped = clampToViewport(next);
      viewRef.current = clamped;
      setView(clamped);
    },
    [clampToViewport],
  );

  function reset() {
    anchorRef.current = null;
    commitView({ scale: MIN_SCALE, x: 0, y: 0 });
  }

  function zoomToPoint(nextScale: number, clientX: number, clientY: number) {
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return;
    const scale = clamp(nextScale, MIN_SCALE, MAX_SCALE);
    commitView(
      zoomAround(viewRef.current, scale, centerOffset(rect, clientX, clientY)),
    );
  }

  function zoomFromCenter(factor: number) {
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return;
    zoomToPoint(
      viewRef.current.scale * factor,
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
    );
  }

  const pointerHandlers = useImageGestures(viewportRef, {
    canPan: () =>
      !panOnlyWhenZoomed || viewRef.current.scale > MIN_SCALE + SCALE_EPSILON,
    onPan: (dx, dy) => {
      const current = viewRef.current;
      commitView({ scale: current.scale, x: current.x + dx, y: current.y + dy });
    },
    onPinch: (span) => {
      const anchor = anchorRef.current;
      if (!anchor) {
        // First frame of the pinch only records the starting distance.
        anchorRef.current = { ...span, ...viewRef.current };
        return;
      }
      const scale = clamp(
        anchor.scale * (span.distance / anchor.distance),
        MIN_SCALE,
        MAX_SCALE,
      );
      commitView(zoomAround(anchor, scale, span.offset));
    },
    onPinchEnd: () => {
      anchorRef.current = null;
    },
    onDoubleTap: (clientX, clientY) => {
      if (viewRef.current.scale > MIN_SCALE + SCALE_EPSILON) reset();
      else zoomToPoint(DOUBLE_TAP_ZOOM, clientX, clientY);
    },
    onTap: (target) => {
      if (target === viewportRef.current) onBackdropTap?.();
    },
  });

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    // React's onWheel is passive, so a native listener is needed to block scrolling.
    const handleWheel = (event: WheelEvent) => {
      if (wheelRequiresModifier && !event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const rect = viewport.getBoundingClientRect();
      const current = viewRef.current;
      // Trackpad pinch arrives as ctrl+wheel with much smaller deltas.
      const sensitivity = event.ctrlKey ? 0.01 : 0.0015;
      const factor = clamp(Math.exp(-event.deltaY * sensitivity), 0.5, 1.5);
      const scale = clamp(current.scale * factor, MIN_SCALE, MAX_SCALE);
      commitView(
        zoomAround(current, scale, centerOffset(rect, event.clientX, event.clientY)),
      );
    };
    viewport.addEventListener("wheel", handleWheel, { passive: false });
    return () => viewport.removeEventListener("wheel", handleWheel);
  }, [commitView, wheelRequiresModifier]);

  useEffect(() => {
    const handleViewportResize = () => {
      anchorRef.current = null;
      commitView(viewRef.current);
    };
    window.addEventListener("resize", handleViewportResize);
    window.addEventListener("orientationchange", handleViewportResize);
    return () => {
      window.removeEventListener("resize", handleViewportResize);
      window.removeEventListener("orientationchange", handleViewportResize);
    };
  }, [commitView]);

  const zoomed = view.scale > MIN_SCALE + SCALE_EPSILON;

  return {
    viewportRef,
    stageRef,
    pointerHandlers,
    stageTransform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
    scalePercent: Math.round(view.scale * 100),
    canZoomIn: view.scale < MAX_SCALE,
    canZoomOut: zoomed,
    canReset: zoomed || view.x !== 0 || view.y !== 0,
    zoomIn: () => zoomFromCenter(BUTTON_STEP),
    zoomOut: () => zoomFromCenter(1 / BUTTON_STEP),
    reset,
  };
}

