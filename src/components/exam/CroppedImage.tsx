"use client";

import {
  useCallback,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import MediaImage from "@/components/ui/MediaImage";
import { focusRingClass } from "@/components/ui/styles";
import {
  croppedAspectRatio,
  croppedFrameGeometry,
  normalizeCrop,
  usableImageSize,
} from "@/lib/cropCoords";
import type { ImageCrop, ImageSize } from "@/types/exam";
import ImageZoomModal from "./ImageZoomModal";

const MATTE_CLASS = "bg-[#f3f3ef]";
const MATTE_BRIGHTNESS_CLASS = "brightness-[0.97]";

interface CroppedImageProps {
  /** Storage key, root-relative `public/` path or absolute URL of the picture. */
  path: string;
  alt: string;
  /** Visible window in percent of the original image; full image when omitted. */
  crop?: ImageCrop;
  /** Natural size of the original image; measured on load when omitted. */
  naturalSize?: ImageSize;
  /** Width constraints for the frame (e.g. `max-w-3xl`), never a max height. */
  className?: string;
  /**
   * Overlay content drawn on top of the picture. Coordinates are percentages
   * of the cropped view, so convert stored points with `originalToCropped*`.
   */
  children?: ReactNode;
  /** Set false to render the picture without the zoom lightbox. */
  zoomable?: boolean;
  /**
   * `image` makes the whole picture clickable (no children yet), `button`
   * adds a corner button so interactive children keep working.
   */
  zoomTrigger?: "image" | "button";
  /** Draws a light neutral matte behind transparent artwork. */
  softMatte?: boolean;
  /**
   * `width` fills the available width (book page column), `height` fills the
   * available height (pinned mobile strip). Defaults to `width`.
   */
  fit?: "width" | "height";
  /** Icon-only zoom badge for small thumbnails. */
  compact?: boolean;
}

function isFullFrame(crop: ImageCrop): boolean {
  return crop.x === 0 && crop.y === 0 && crop.w === 100 && crop.h === 100;
}

function ZoomIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="h-4 w-4 shrink-0"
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

/**
 * Renders the cropped window of an exam picture. The stored crop is always a
 * percentage window of the original image, so the picture keeps its own
 * coordinates and the crop stays non-destructive. Tapping the picture (or the
 * corner button) opens the zoom lightbox.
 */
export default function CroppedImage({
  path,
  alt,
  crop,
  naturalSize,
  className,
  children,
  zoomable = true,
  zoomTrigger = "image",
  softMatte = true,
  fit = "width",
  compact = false,
}: CroppedImageProps) {
  const [measured, setMeasured] = useState<{
    key: string;
    width: number;
    height: number;
  } | null>(null);
  const [open, setOpen] = useState(false);

  const captureImage = useCallback(
    (img: HTMLImageElement | null) => {
      if (!img || !img.complete) return;
      const { naturalWidth: width, naturalHeight: height } = img;
      if (width <= 0 || height <= 0) return;
      setMeasured((current) =>
        current && current.key === path ? current : { key: path, width, height },
      );
    },
    [path],
  );

  const region = normalizeCrop(crop);
  const measuredSize =
    measured && measured.key === path
      ? { width: measured.width, height: measured.height }
      : undefined;
  const size = usableImageSize(naturalSize) ?? measuredSize;
  const aspect = croppedAspectRatio(size, region);
  const cropped = !isFullFrame(region);
  // Without the natural size the crop cannot be proportioned yet, so the frame
  // falls back to the plain, uncropped picture until the load event fires.
  const showCrop = cropped && aspect !== undefined;
  const geometry = croppedFrameGeometry(region);

  const frameStyle: CSSProperties | undefined = showCrop
    ? { aspectRatio: String(aspect) }
    : undefined;
  const geometryStyle: CSSProperties | undefined = showCrop
    ? {
        width: `${geometry.width}%`,
        height: `${geometry.height}%`,
        left: `${geometry.left}%`,
        top: `${geometry.top}%`,
      }
    : undefined;

  const frameClass = `relative mx-auto overflow-hidden rounded-lg border border-zinc-800 select-none ${
    fit === "height" ? "h-full w-auto max-w-full" : "w-full"
  } ${softMatte ? MATTE_CLASS : "bg-zinc-950"} ${className ?? ""}`.trim();
  const imageClass = `${
    showCrop
      ? "pointer-events-none absolute max-w-none select-none"
      : fit === "height"
        ? "block h-full w-auto max-w-none select-none"
        : "block h-auto w-full select-none"
  } ${softMatte ? MATTE_BRIGHTNESS_CLASS : ""}`.trim();

  function openZoom() {
    setOpen(true);
  }

  const image = (
    <MediaImage
      ref={captureImage}
      path={path}
      alt={alt}
      draggable={false}
      onLoad={(event) => captureImage(event.currentTarget)}
      className={imageClass}
      style={geometryStyle}
    />
  );

  const badge = compact ? (
    <span className="pointer-events-none absolute right-1.5 bottom-1.5 inline-flex h-6 w-6 items-center justify-center rounded-md border border-zinc-700 bg-zinc-950/85 text-zinc-100 transition group-hover:border-emerald-500 group-hover:text-emerald-300">
      <ZoomIcon />
    </span>
  ) : (
    <span className="pointer-events-none absolute right-2 bottom-2 inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950/75 px-2.5 py-1.5 text-xs font-semibold text-zinc-100 opacity-90 backdrop-blur-sm transition group-hover:border-emerald-500 group-hover:text-emerald-300">
      <ZoomIcon />
      Zoom in
    </span>
  );
  const triggerClass = showCrop
    ? "absolute inset-0"
    : fit === "height"
      ? "block h-full w-full"
      : "relative block w-full";

  return (
    <>
      <div className={frameClass} style={frameStyle}>
        {zoomable && zoomTrigger === "image" ? (
          <button
            type="button"
            aria-label={`Zoom in on the picture: ${alt}`}
            onClick={openZoom}
            className={`group cursor-zoom-in border-0 p-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-400 ${triggerClass}`}
          >
            {image}
            {badge}
          </button>
        ) : (
          image
        )}

        {children && <div className="absolute inset-0">{children}</div>}

        {zoomable && zoomTrigger === "button" && (
          <button
            type="button"
            aria-label={`Zoom in on the picture: ${alt}`}
            onClick={openZoom}
            className={`absolute top-2 right-2 z-10 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950/80 px-3 text-xs font-semibold text-zinc-100 backdrop-blur-sm transition hover:border-emerald-500 hover:text-emerald-300 active:translate-y-px ${focusRingClass}`}
          >
            <ZoomIcon />
            Zoom in
          </button>
        )}
      </div>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <ImageZoomModal
            path={path}
            alt={alt}
            crop={region}
            naturalSize={size}
            onClose={() => setOpen(false)}
          />,
          document.body,
        )}
    </>
  );
}

