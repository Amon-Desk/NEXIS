"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import MediaImage from "@/components/ui/MediaImage";
import { focusRingClass } from "@/components/ui/styles";
import {
  croppedAspectRatio,
  croppedFrameGeometry,
  usableImageSize,
} from "@/lib/cropCoords";
import type { ImageCrop, ImageSize } from "@/types/exam";
import { useImageZoom } from "./useImageZoom";

const STAGE_PADDING_PX = 12;

interface ImageZoomModalProps {
  /** Storage key, root-relative `public/` path or absolute URL of the picture. */
  path: string;
  alt: string;
  /** Visible window in percent of the original image; full image when omitted. */
  crop?: ImageCrop;
  /** Natural size of the original image; measured on load when omitted. */
  naturalSize?: ImageSize;
  /** Called on Escape, backdrop tap or the close button. */
  onClose: () => void;
}

interface ToolButtonProps {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}

function ToolButton({ label, disabled, onClick, children }: ToolButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-zinc-700 bg-zinc-900/90 px-3 text-sm font-semibold text-zinc-100 transition hover:border-zinc-500 hover:bg-zinc-800 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40 ${focusRingClass}`}
    >
      {children}
    </button>
  );
}

/**
 * Full-viewport lightbox for one exam picture. Only the cropped window is
 * shown; wheel, pinch, drag and double tap are handled by `useImageZoom`.
 */
export default function ImageZoomModal({
  path,
  alt,
  crop,
  naturalSize,
  onClose,
}: ImageZoomModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const zoom = useImageZoom({ onBackdropTap: onClose });
  const { viewportRef, stageRef, pointerHandlers } = zoom;

  const [viewportBox, setViewportBox] = useState({ width: 0, height: 0 });
  const [measured, setMeasured] = useState<{
    key: string;
    width: number;
    height: number;
  } | null>(null);

  const measuredSize =
    measured && measured.key === path
      ? { width: measured.width, height: measured.height }
      : undefined;
  const aspect = croppedAspectRatio(
    usableImageSize(naturalSize) ?? measuredSize,
    crop,
  );
  const geometry = croppedFrameGeometry(crop);

  const freeWidth = Math.max(0, viewportBox.width - STAGE_PADDING_PX * 2);
  const freeHeight = Math.max(0, viewportBox.height - STAGE_PADDING_PX * 2);
  const fitted =
    aspect && freeWidth > 0 && freeHeight > 0
      ? {
          width: Math.min(freeWidth, freeHeight * aspect),
          height: Math.min(freeHeight, freeWidth / aspect),
        }
      : { width: 0, height: 0 };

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

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, []);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      setViewportBox((current) =>
        current.width === width && current.height === height
          ? current
          : { width, height },
      );
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [viewportRef]);

  const stageStyle: CSSProperties = {
    width: `${fitted.width}px`,
    height: `${fitted.height}px`,
    left: `${(viewportBox.width - fitted.width) / 2}px`,
    top: `${(viewportBox.height - fitted.height) / 2}px`,
    transform: zoom.stageTransform,
    transformOrigin: "center center",
  };

  const imageStyle: CSSProperties | undefined = aspect
    ? {
        width: `${geometry.width}%`,
        height: `${geometry.height}%`,
        left: `${geometry.left}%`,
        top: `${geometry.top}%`,
      }
    : undefined;

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={alt ? `Xem ảnh phóng to: ${alt}` : "Xem ảnh phóng to"}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex flex-col bg-zinc-950/95 outline-none backdrop-blur-sm"
    >
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-950/85 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-semibold text-emerald-300">
            {zoom.scalePercent}%
          </span>
          <span className="hidden truncate text-xs text-zinc-400 sm:inline">
            Cuộn hoặc chụm hai ngón để phóng to · Kéo để di chuyển
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <ToolButton
            label="Thu nhỏ"
            disabled={!zoom.canZoomOut}
            onClick={zoom.zoomOut}
          >
            −
          </ToolButton>
          <ToolButton
            label="Phóng to"
            disabled={!zoom.canZoomIn}
            onClick={zoom.zoomIn}
          >
            +
          </ToolButton>
          <ToolButton
            label="Đặt lại tỉ lệ"
            disabled={!zoom.canReset}
            onClick={zoom.reset}
          >
            Đặt lại
          </ToolButton>
          <ToolButton label="Đóng ảnh phóng to" onClick={onClose}>
            Đóng
          </ToolButton>
        </div>
      </div>

      <div
        ref={viewportRef}
        className="relative min-h-0 flex-1 touch-none overflow-hidden select-none"
        {...pointerHandlers}
      >
        <div
          ref={stageRef}
          className="absolute overflow-hidden rounded-lg bg-[#f3f3ef] shadow-2xl shadow-black/60"
          style={stageStyle}
        >
          <MediaImage
            ref={captureImage}
            path={path}
            alt={alt}
            draggable={false}
            onLoad={(event) => captureImage(event.currentTarget)}
            className={
              imageStyle
                ? "pointer-events-none absolute max-w-none select-none"
                : "pointer-events-none block h-auto w-full select-none"
            }
            style={imageStyle}
          />
        </div>
      </div>
    </div>
  );
}

