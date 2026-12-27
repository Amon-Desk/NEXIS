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
import { swissFocusRing, swissMonoClass } from "@/components/ui/swissStyles";
import type { ImageSize } from "@/types/exam";
import { useOverlayBackHandler } from "./useExamNavigationGuard";
import { useImageZoom } from "./useImageZoom";

const STAGE_PADDING_PX = 16;
/** Half-height fraction used when splitting a vertically stitched 2-page JPEG. */
const STITCHED_HALF_RATIO = 0.498;
/** Small horizontal gutter fraction between two spread pages in the lightbox. */
const SPREAD_GUTTER_FACTOR = 2.02;

export interface SpreadZoomPage {
  path: string;
  alt: string;
  /** Set when displaying one half of a vertically stitched 2-page asset. */
  slice?: "top" | "bottom";
  naturalSize?: ImageSize;
}

interface ImageZoomModalProps {
  /** Storage key, root-relative `public/` path or absolute URL of the picture. */
  path: string;
  alt: string;
  /** Natural size of the picture; measured on load when omitted. */
  naturalSize?: ImageSize;
  /** Optional 2-page spread rendered side-by-side with synchronized zoom. */
  spreadPages?: [SpreadZoomPage, SpreadZoomPage];
  /** Called on Escape, backdrop tap or the close button. */
  onClose: () => void;
}

interface ToolButtonProps {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}

/** Returns the size when both dimensions are positive finite numbers. */
function usableImageSize(size?: ImageSize): ImageSize | undefined {
  if (!size) return undefined;
  if (!Number.isFinite(size.width) || !Number.isFinite(size.height)) {
    return undefined;
  }
  if (size.width <= 0 || size.height <= 0) return undefined;
  return size;
}

function ToolButton({ label, disabled, onClick, children }: ToolButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[2px] border border-hub-border bg-hub-surface px-3 font-mono text-xs font-medium tracking-[0.08em] text-hub-text uppercase transition hover:border-hub-accent hover:text-hub-accent active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[38px] sm:min-w-[38px] ${swissFocusRing}`}
    >
      {children}
    </button>
  );
}

/**
 * Full-viewport lightbox for one exam picture or a synchronized two-page
 * spread; wheel, pinch, drag and double tap are handled by `useImageZoom`.
 */
export default function ImageZoomModal({
  path,
  alt,
  naturalSize,
  spreadPages,
  onClose,
}: ImageZoomModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const zoom = useImageZoom({ onBackdropTap: onClose });
  const { viewportRef, stageRef, pointerHandlers } = zoom;

  useOverlayBackHandler(true, onClose);

  const [viewportBox, setViewportBox] = useState({ width: 0, height: 0 });
  const [measuredByPath, setMeasuredByPath] = useState<
    Record<string, ImageSize>
  >({});

  const captureForPath = useCallback(
    (targetPath: string, img: HTMLImageElement | null) => {
      if (!img || !img.complete) return;
      const { naturalWidth: width, naturalHeight: height } = img;
      if (width <= 0 || height <= 0) return;
      setMeasuredByPath((current) =>
        current[targetPath]
          ? current
          : { ...current, [targetPath]: { width, height } },
      );
    },
    [],
  );

  const singleSize = usableImageSize(naturalSize) ?? measuredByPath[path];

  let aspect: number | undefined;
  if (spreadPages) {
    const [left, right] = spreadPages;
    const leftSize =
      usableImageSize(left.naturalSize) ?? measuredByPath[left.path];
    const rightSize =
      usableImageSize(right.naturalSize) ?? measuredByPath[right.path];
    const leftRatio = leftSize
      ? (left.slice ? leftSize.height * STITCHED_HALF_RATIO : leftSize.height) /
        leftSize.width
      : 1.42;
    const rightRatio = rightSize
      ? (right.slice
          ? rightSize.height * STITCHED_HALF_RATIO
          : rightSize.height) / rightSize.width
      : leftRatio;
    aspect = SPREAD_GUTTER_FACTOR / Math.max(leftRatio, rightRatio);
  } else if (singleSize) {
    aspect = singleSize.width / singleSize.height;
  }

  const freeWidth = Math.max(0, viewportBox.width - STAGE_PADDING_PX * 2);
  const freeHeight = Math.max(0, viewportBox.height - STAGE_PADDING_PX * 2);
  const fitted =
    aspect && freeWidth > 0 && freeHeight > 0
      ? {
          width: Math.min(freeWidth, freeHeight * aspect),
          height: Math.min(freeHeight, freeWidth / aspect),
        }
      : { width: 0, height: 0 };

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
    dialogRef.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus({ preventScroll: true });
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

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={alt ? `Ảnh phóng to: ${alt}` : "Ảnh phóng to"}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex h-dvh w-full flex-col overflow-hidden bg-hub-bg/95 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] outline-none backdrop-blur-sm"
    >
      <div
        onPointerDown={(event) => event.stopPropagation()}
        className="relative z-20 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-hub-border bg-hub-bg px-3 py-2 sm:px-4"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`${swissMonoClass} rounded-[2px] border border-hub-accent/60 bg-hub-accent/10 px-2 py-1 text-xs font-semibold text-hub-accent`}
          >
            {zoom.scalePercent}%
          </span>
          {spreadPages && (
            <span
              className={`${swissMonoClass} hidden rounded-[2px] border border-hub-border bg-hub-surface px-2 py-1 text-[10px] tracking-[0.12em] text-hub-muted sm:inline-flex`}
            >
              Hai trang · thu phóng đồng bộ
            </span>
          )}
          <span className="hidden truncate text-xs text-hub-muted md:inline">
            Cuộn hoặc chụm ngón để thu phóng · Kéo để di chuyển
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
            label="Đặt lại thu phóng"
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
        className="relative z-10 min-h-0 flex-1 touch-none overflow-hidden overscroll-contain select-none"
        {...pointerHandlers}
      >
        <div
          ref={stageRef}
          className={`absolute overflow-hidden rounded-[2px] ${
            spreadPages ? "bg-transparent" : "border border-hub-border bg-[#f3f3ef]"
          }`}
          style={stageStyle}
        >
          {spreadPages ? (
            <div className="grid h-full w-full grid-cols-2 items-start gap-2">
              {spreadPages.map((page, index) => {
                const pageSize =
                  usableImageSize(page.naturalSize) ??
                  measuredByPath[page.path];
                return page.slice ? (
                  <div
                    key={`${page.path}-${page.slice}-${index}`}
                    className="relative w-full overflow-hidden rounded-[2px] border border-hub-border bg-[#f3f3ef]"
                    style={{
                      aspectRatio: pageSize
                        ? `${pageSize.width} / ${pageSize.height * STITCHED_HALF_RATIO}`
                        : "1 / 1.42",
                    }}
                  >
                    <MediaImage
                      ref={(el) => captureForPath(page.path, el)}
                      path={page.path}
                      alt={page.alt}
                      draggable={false}
                      onLoad={(event) =>
                        captureForPath(page.path, event.currentTarget)
                      }
                      className={`pointer-events-none absolute left-0 block h-auto w-full max-w-none brightness-[0.97] select-none ${
                        page.slice === "top" ? "top-0" : "bottom-0"
                      }`}
                    />
                  </div>
                ) : (
                  <div
                    key={`${page.path}-${index}`}
                    className="relative w-full overflow-hidden rounded-[2px] border border-hub-border bg-[#f3f3ef]"
                  >
                    <MediaImage
                      ref={(el) => captureForPath(page.path, el)}
                      path={page.path}
                      alt={page.alt}
                      draggable={false}
                      onLoad={(event) =>
                        captureForPath(page.path, event.currentTarget)
                      }
                      className="pointer-events-none block h-auto w-full brightness-[0.97] select-none"
                    />
                  </div>
                );
              })}
            </div>
          ) : (
            <MediaImage
              ref={(el) => captureForPath(path, el)}
              path={path}
              alt={alt}
              draggable={false}
              onLoad={(event) => captureForPath(path, event.currentTarget)}
              className="pointer-events-none block h-auto w-full brightness-[0.97] select-none"
            />
          )}
        </div>
      </div>
    </div>
  );
}
