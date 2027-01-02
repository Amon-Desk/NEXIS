"use client";

import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import MediaImage from "@/components/ui/MediaImage";
import { focusRingClass } from "@/components/ui/styles";
import type { ImageSize } from "@/types/exam";
import ImageZoomModal from "./ImageZoomModal";

const MATTE_CLASS = "bg-[#f3f3ef]";
const MATTE_BRIGHTNESS_CLASS = "brightness-[0.97]";
const MATTE_DIM_CLASS = "brightness-[0.84] sepia-[0.09] contrast-[0.96]";

interface CroppedImageProps {
  /** Storage key, root-relative `public/` path or absolute URL of the picture. */
  path: string;
  alt: string;
  /** Natural size of the picture; lets the zoom lightbox reserve its space. */
  naturalSize?: ImageSize;
  /** Width constraints for the frame (e.g. `max-w-3xl`), never a max height. */
  className?: string;
  /** Overlay content drawn on top of the picture, in percent of its frame. */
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
  /** Softens bright white paper glare (especially helpful in Dark Mode). */
  dimPaper?: boolean;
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
 * Renders one exam picture inside its matte frame. Pictures ship pre-trimmed,
 * so the frame only sizes the image; tapping the picture (or the corner
 * button) opens the zoom lightbox.
 */
export default function CroppedImage({
  path,
  alt,
  naturalSize,
  className,
  children,
  zoomable = true,
  zoomTrigger = "image",
  softMatte = true,
  fit = "width",
  compact = false,
  dimPaper = false,
}: CroppedImageProps) {
  const [open, setOpen] = useState(false);

  const frameClass = `relative mx-auto overflow-hidden rounded-xl border border-hub-border/80 select-none ${
    fit === "height" ? "h-full w-auto max-w-full" : "w-full"
  } ${softMatte ? MATTE_CLASS : "bg-hub-bg"} ${className ?? ""}`.trim();
  const imageClass = `${
    fit === "height"
      ? "block h-full w-auto max-w-none select-none"
      : "block h-auto w-full select-none"
  } transition-[filter] duration-200 ${
    dimPaper
      ? MATTE_DIM_CLASS
      : softMatte
        ? MATTE_BRIGHTNESS_CLASS
        : ""
  }`.trim();

  function openZoom() {
    setOpen(true);
  }

  const image = (
    <MediaImage path={path} alt={alt} draggable={false} className={imageClass} />
  );

  const badge = compact ? (
    <span className="pointer-events-none absolute right-2 bottom-2 inline-flex h-7 w-7 items-center justify-center rounded-lg border border-hub-border bg-hub-bg/90 text-hub-text shadow-xs backdrop-blur-sm transition group-hover:border-hub-accent group-hover:text-hub-accent">
      <ZoomIcon />
    </span>
  ) : (
    <span className="pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1.5 rounded-lg border border-hub-border/80 bg-hub-bg/90 px-3 py-1.5 font-sans text-xs font-semibold text-hub-text shadow-sm backdrop-blur-md transition group-hover:border-hub-accent group-hover:text-hub-accent">
      <ZoomIcon />
      Phóng to
    </span>
  );
  const triggerClass =
    fit === "height" ? "block h-full w-full" : "relative block w-full";

  return (
    <>
      <div className={frameClass}>
        {zoomable && zoomTrigger === "image" ? (
          <button
            type="button"
            aria-label={`Zoom in on the picture: ${alt}`}
            onClick={openZoom}
            className={`group cursor-zoom-in border-0 p-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-hub-accent ${triggerClass}`}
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
            className={`absolute top-2.5 right-2.5 z-10 inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-hub-border/80 bg-hub-bg/90 px-3 font-sans text-xs font-semibold text-hub-text shadow-sm backdrop-blur-md transition hover:border-hub-accent hover:text-hub-accent active:translate-y-px ${focusRingClass}`}
          >
            <ZoomIcon />
            Phóng to
          </button>
        )}
      </div>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <ImageZoomModal
            path={path}
            alt={alt}
            naturalSize={naturalSize}
            onClose={() => setOpen(false)}
          />,
          document.body,
        )}
    </>
  );
}
