"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import MediaImage from "@/components/ui/MediaImage";
import { swissFocusRing, swissMonoClass } from "@/components/ui/swissStyles";
import type { ExamPart, ImageSize } from "@/types/exam";
import CroppedImage from "./CroppedImage";
import ImageZoomModal, { type SpreadZoomPage } from "./ImageZoomModal";

/**
 * Aspect-ratio window (height / width) that identifies a vertically stitched
 * two-page exam spread (two portrait A4 pages stacked into one JPEG).
 * Single pages sit around 0.5–1.6; three-page stacks sit above 3.6.
 */
const STITCHED_TWO_PAGE_MIN_RATIO = 2.2;
const STITCHED_TWO_PAGE_MAX_RATIO = 3.55;
/** Clips the thin center seam between two stitched pages without losing content. */
const STITCHED_HALF_RATIO = 0.498;

export type SpreadMode = "auto" | "single" | "two-page";

/** Resolves explicit spread preference from `part.ui.spread`. */
export function resolveSpreadMode(
  ui?: Record<string, unknown>,
): SpreadMode {
  if (!ui) return "auto";
  if (ui.spread === true || ui.spread === "two-page") return "two-page";
  if (ui.spread === false || ui.spread === "single") return "single";
  return "auto";
}

/** True when a measured or declared image size matches two stacked pages. */
export function isStitchedTwoPageSize(size?: ImageSize): boolean {
  if (!size || size.width <= 0 || size.height <= 0) return false;
  const ratio = size.height / size.width;
  return (
    ratio >= STITCHED_TWO_PAGE_MIN_RATIO &&
    ratio <= STITCHED_TWO_PAGE_MAX_RATIO
  );
}

/** Static check before image load: explicit 2-image array, ui flag, or size. */
export function hasStaticTwoPageSpread(
  part: Pick<ExamPart, "imagePath" | "imagePaths" | "imageSize" | "ui">,
): boolean {
  const mode = resolveSpreadMode(part.ui);
  if (mode === "single") return false;
  if (part.imagePaths && part.imagePaths.length === 2) return true;
  if (mode === "two-page" && Boolean(part.imagePath)) return true;
  return isStitchedTwoPageSize(part.imageSize);
}

function ZoomIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="h-3.5 w-3.5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
      <path d="M11 8v6M8 11h6" />
    </svg>
  );
}

interface ReferenceSpreadProps {
  /** Single reference image (may be a 1-page scan or a stitched 2-page scan). */
  imagePath?: string;
  /** Optional explicit list of separate page images. */
  imagePaths?: string[];
  /** Natural dimensions of `imagePath` when known up front. */
  imageSize?: ImageSize;
  alt: string;
  zoomable?: boolean;
  spreadMode?: SpreadMode;
  /** Notifies the parent layout when a two-page spread is active. */
  onSpreadChange?: (isTwoPage: boolean) => void;
}

/**
 * Shared reference-image layout component supporting both single-page and
 * two-page exam spreads.
 *
 * - Two separate assets (`imagePaths` of length 2) render left and right.
 * - A vertically stitched 2-page asset (`imagePath` with h/w in [2.2, 3.55])
 *   splits cleanly into two top-aligned side-by-side viewports with CSS,
 *   preserving original resolution and aspect ratio without new assets.
 * - Clicking either page or the zoom button opens a synchronized two-page
 *   lightbox so zoom and pan stay locked across both pages.
 * - Mobile (`< md`) falls back to stacked pages so text stays readable.
 */
export default function ReferenceSpread({
  imagePath,
  imagePaths,
  imageSize,
  alt,
  zoomable = true,
  spreadMode = "auto",
  onSpreadChange,
}: ReferenceSpreadProps) {
  const [zoomOpen, setZoomOpen] = useState(false);
  const [measured, setMeasured] = useState<{
    path: string;
    size: ImageSize;
  } | null>(null);

  const explicitTwoPages =
    spreadMode !== "single" && imagePaths && imagePaths.length === 2
      ? ([imagePaths[0], imagePaths[1]] as const)
      : null;

  const activeSize =
    imageSize && imageSize.width > 0 && imageSize.height > 0
      ? imageSize
      : measured && measured.path === imagePath
        ? measured.size
        : undefined;

  const isStitchedSpread =
    !explicitTwoPages &&
    Boolean(imagePath) &&
    spreadMode !== "single" &&
    (spreadMode === "two-page" || isStitchedTwoPageSize(activeSize));

  const isTwoPage = Boolean(explicitTwoPages) || isStitchedSpread;

  useEffect(() => {
    onSpreadChange?.(isTwoPage);
  }, [isTwoPage, onSpreadChange]);

  const handleProbeLoad = useCallback(
    (img: HTMLImageElement | null) => {
      if (!img || !img.complete || !imagePath) return;
      const { naturalWidth: width, naturalHeight: height } = img;
      if (width <= 0 || height <= 0) return;
      setMeasured((prev) =>
        prev && prev.path === imagePath ? prev : { path: imagePath, size: { width, height } },
      );
    },
    [imagePath],
  );

  if (!explicitTwoPages && !imagePath) return null;

  if (!isTwoPage && imagePath) {
    return (
      <div className="relative w-full">
        {/* Lightweight invisible measurement hook so auto-detection triggers
            even when `imageSize` is omitted from exam JSON. */}
        {spreadMode === "auto" && !activeSize && (
          <MediaImage
            ref={handleProbeLoad}
            path={imagePath}
            alt=""
            aria-hidden="true"
            onLoad={(event) => handleProbeLoad(event.currentTarget)}
            className="pointer-events-none absolute h-0 w-0 opacity-0"
          />
        )}
        <CroppedImage
          path={imagePath}
          alt={alt}
          naturalSize={activeSize}
          zoomable={zoomable}
          zoomTrigger="image"
          className="w-full"
        />
      </div>
    );
  }

  const spreadPages: [SpreadZoomPage, SpreadZoomPage] = explicitTwoPages
    ? [
        { path: explicitTwoPages[0], alt: `${alt} — Page 1` },
        { path: explicitTwoPages[1], alt: `${alt} — Page 2` },
      ]
    : [
        {
          path: imagePath!,
          alt: `${alt} — Page 1`,
          slice: "top",
          naturalSize: activeSize,
        },
        {
          path: imagePath!,
          alt: `${alt} — Page 2`,
          slice: "bottom",
          naturalSize: activeSize,
        },
      ];

  const halfAspectRatio = activeSize
    ? `${activeSize.width} / ${activeSize.height * STITCHED_HALF_RATIO}`
    : "1 / 1.42";

  return (
    <>
      <div className="space-y-2">
        <div className="grid grid-cols-1 items-start gap-2.5 md:grid-cols-2">
          {spreadPages.map((page, index) => {
            const pageLabel = `Page ${index + 1}`;
            const frame = page.slice ? (
              <div
                className="relative w-full overflow-hidden bg-[#f3f3ef]"
                style={{ aspectRatio: halfAspectRatio }}
              >
                <MediaImage
                  ref={index === 0 ? handleProbeLoad : undefined}
                  path={page.path}
                  alt={page.alt}
                  draggable={false}
                  onLoad={
                    index === 0
                      ? (event) => handleProbeLoad(event.currentTarget)
                      : undefined
                  }
                  className={`absolute left-0 block h-auto w-full max-w-none brightness-[0.97] select-none ${
                    page.slice === "top" ? "top-0" : "bottom-0"
                  }`}
                />
              </div>
            ) : (
              <div className="relative w-full overflow-hidden bg-[#f3f3ef]">
                <MediaImage
                  path={page.path}
                  alt={page.alt}
                  draggable={false}
                  className="block h-auto w-full brightness-[0.97] select-none"
                />
              </div>
            );

            return (
              <div
                key={`${page.path}-${page.slice ?? index}`}
                className="relative overflow-hidden rounded-[2px] border border-hub-border bg-[#f3f3ef] select-none"
              >
                {zoomable ? (
                  <button
                    type="button"
                    aria-label={`Zoom in on ${page.alt}`}
                    onClick={() => setZoomOpen(true)}
                    className={`group relative block w-full cursor-zoom-in border-0 p-0 text-left ${swissFocusRing}`}
                  >
                    {frame}
                    <span
                      className={`${swissMonoClass} pointer-events-none absolute top-2 left-2 rounded-[2px] border border-hub-border bg-hub-bg/85 px-1.5 py-1 text-[10px] tracking-[0.1em] text-hub-muted backdrop-blur-sm`}
                    >
                      {pageLabel}
                    </span>
                    {index === 1 && (
                      <span
                        className={`${swissMonoClass} pointer-events-none absolute right-2 bottom-2 inline-flex items-center gap-1.5 rounded-[2px] border border-hub-border bg-hub-bg/85 px-2.5 py-1.5 text-[10px] font-medium tracking-[0.08em] text-hub-text backdrop-blur-sm transition group-hover:border-hub-accent group-hover:text-hub-accent`}
                      >
                        <ZoomIcon />
                        Zoom spread
                      </span>
                    )}
                  </button>
                ) : (
                  frame
                )}
              </div>
            );
          })}
        </div>
      </div>

      {zoomOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <ImageZoomModal
            path={spreadPages[0].path}
            alt={alt}
            spreadPages={spreadPages}
            onClose={() => setZoomOpen(false)}
          />,
          document.body,
        )}
    </>
  );
}
