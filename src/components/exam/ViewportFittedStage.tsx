"use client";

import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type SyntheticEvent,
} from "react";
import MediaImage from "@/components/ui/MediaImage";
import { focusRingClass } from "@/components/ui/styles";
import { computeContainSize } from "@/lib/viewportFit";
import type { ImageSize } from "@/types/exam";
import { useImageZoom } from "./useImageZoom";

interface ViewportFittedStageProps {
  /** Storage key or resolved URL of the picture; resolved by `MediaImage`. */
  imagePath: string;
  alt: string;
  /** Optional known natural pixel dimensions to size the box before image load. */
  naturalSize?: ImageSize;
  /** Interactive overlay (pins, colour zones) positioned in % of the image box. */
  children: ReactNode;
  /** Extra classes on the outer panel wrapper. */
  className?: string;
}

const STAGE_PADDING_PX = 8;

/**
 * Fit-to-Viewport interactive visual stage for YLE tasks (`image_pin_matching`,
 * `image_color_drop`, and compatible single-scene visuals).
 *
 * Measures both the available panel viewport and the image's natural aspect
 * ratio, then sizes the inner stage to the exact `contain` pixel box. The
 * interactive overlay (`children`) lives inside that exact image box so
 * percentage coordinates stay 100% aligned across letterboxing, viewport
 * resizes, orientation changes and intentional zoom/pan.
 */
export default function ViewportFittedStage({
  imagePath,
  alt,
  naturalSize,
  children,
  className = "",
}: ViewportFittedStageProps) {
  const {
    viewportRef,
    stageRef,
    pointerHandlers,
    stageTransform,
    scalePercent,
    canZoomIn,
    canZoomOut,
    canReset,
    zoomIn,
    zoomOut,
    reset,
  } = useImageZoom({
    panOnlyWhenZoomed: true,
    wheelRequiresModifier: true,
  });

  const imgRef = useRef<HTMLImageElement | null>(null);
  const [container, setContainer] = useState<{ width: number; height: number }>(
    { width: 0, height: 0 },
  );
  const [measuredNatural, setMeasuredNatural] = useState<{
    path: string;
    width: number;
    height: number;
  } | null>(null);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const readSize = () => {
      const width = Math.max(0, el.clientWidth - STAGE_PADDING_PX * 2);
      const height = Math.max(0, el.clientHeight - STAGE_PADDING_PX * 2);
      setContainer((prev) =>
        prev.width === width && prev.height === height
          ? prev
          : { width, height },
      );
    };

    const frame = window.requestAnimationFrame(readSize);

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", readSize);
      window.addEventListener("orientationchange", readSize);
      return () => {
        window.cancelAnimationFrame(frame);
        window.removeEventListener("resize", readSize);
        window.removeEventListener("orientationchange", readSize);
      };
    }

    const observer = new ResizeObserver(readSize);
    observer.observe(el);
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [viewportRef]);

  // Capture natural dimensions if the image was already cached before onLoad.
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      const frame = window.requestAnimationFrame(() => {
        setMeasuredNatural((prev) =>
          prev && prev.path === imagePath && prev.width === w && prev.height === h
            ? prev
            : { path: imagePath, width: w, height: h },
        );
      });
      return () => window.cancelAnimationFrame(frame);
    }
  }, [imagePath]);

  function handleImageLoad(event: SyntheticEvent<HTMLImageElement>) {
    const img = event.currentTarget;
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      setMeasuredNatural({
        path: imagePath,
        width: img.naturalWidth,
        height: img.naturalHeight,
      });
    }
    const el = viewportRef.current;
    if (el) {
      const width = Math.max(0, el.clientWidth - STAGE_PADDING_PX * 2);
      const height = Math.max(0, el.clientHeight - STAGE_PADDING_PX * 2);
      setContainer((prev) =>
        prev.width === width && prev.height === height
          ? prev
          : { width, height },
      );
    }
  }

  const effectiveNatural =
    measuredNatural && measuredNatural.path === imagePath
      ? { width: measuredNatural.width, height: measuredNatural.height }
      : naturalSize && naturalSize.width > 0 && naturalSize.height > 0
        ? naturalSize
        : null;

  const fitted = effectiveNatural
    ? computeContainSize(
        container.width,
        container.height,
        effectiveNatural.width,
        effectiveNatural.height,
      )
    : null;

  const zoomed = canZoomOut;

  return (
    <div
      className={`flex min-h-0 flex-col border border-hub-border bg-hub-bg ${className}`.trim()}
    >
      {/* Compact zoom & reset toolbar outside the gesture surface so pinch/pan
          never blocks exam controls. */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-hub-border bg-hub-surface px-2.5 py-1.5">
        <span className="font-mono text-[10px] tracking-[0.12em] text-hub-muted uppercase">
          {zoomed ? "Drag to pan · Pinch or use controls" : "Fit to viewport"}
        </span>

        <div
          role="group"
          aria-label="Image zoom controls"
          className="flex items-center gap-1"
        >
          <button
            type="button"
            aria-label="Zoom out"
            disabled={!canZoomOut}
            onClick={zoomOut}
            className={`inline-flex h-8 w-8 items-center justify-center border border-hub-border bg-hub-bg font-mono text-xs text-hub-text transition hover:border-hub-accent hover:text-hub-accent disabled:cursor-not-allowed disabled:opacity-40 sm:h-7 sm:w-7 ${focusRingClass}`}
          >
            −
          </button>
          <span
            aria-live="polite"
            className="min-w-[40px] text-center font-mono text-[11px] text-hub-muted tabular-nums"
          >
            {scalePercent}%
          </span>
          <button
            type="button"
            aria-label="Zoom in"
            disabled={!canZoomIn}
            onClick={zoomIn}
            className={`inline-flex h-8 w-8 items-center justify-center border border-hub-border bg-hub-bg font-mono text-xs text-hub-text transition hover:border-hub-accent hover:text-hub-accent disabled:cursor-not-allowed disabled:opacity-40 sm:h-7 sm:w-7 ${focusRingClass}`}
          >
            +
          </button>
          <button
            type="button"
            aria-label="Reset zoom to fit"
            disabled={!canReset}
            onClick={reset}
            className={`inline-flex h-8 items-center justify-center border border-hub-border bg-hub-bg px-2.5 font-mono text-[10px] tracking-[0.08em] text-hub-text uppercase transition hover:border-hub-accent hover:text-hub-accent disabled:cursor-not-allowed disabled:opacity-40 sm:h-7 sm:px-2 ${focusRingClass}`}
          >
            Fit
          </button>
        </div>
      </div>

      {/* Centered contain viewport: letterbox space sits outside `stageRef`,
          while `stageRef` matches the exact rendered image bounds. */}
      <div
        ref={viewportRef}
        {...pointerHandlers}
        data-fitted-viewport=""
        className={`relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-2 select-none ${
          zoomed
            ? "cursor-grab touch-none active:cursor-grabbing"
            : "touch-manipulation"
        }`}
      >
        <div
          ref={stageRef}
          data-fitted-stage=""
          className="relative shrink-0 origin-center will-change-transform"
          style={{
            width: fitted ? `${fitted.width}px` : undefined,
            height: fitted ? `${fitted.height}px` : undefined,
            maxWidth: fitted ? undefined : "100%",
            maxHeight: fitted ? undefined : "100%",
            transform: stageTransform,
          }}
        >
          <MediaImage
            ref={imgRef}
            path={imagePath}
            alt={alt}
            draggable={false}
            onLoad={handleImageLoad}
            className={
              fitted
                ? "block h-full w-full select-none"
                : "block max-h-full max-w-full object-contain select-none"
            }
          />

          {/* Overlay shares the exact pixel bounds of the rendered image. */}
          <div className="absolute inset-0">{children}</div>
        </div>
      </div>
    </div>
  );
}
