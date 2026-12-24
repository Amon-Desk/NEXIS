"use client";

import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import MediaImage from "@/components/ui/MediaImage";
import { secondaryButtonClass } from "@/components/ui/styles";
import {
  DEFAULT_CROP,
  MIN_CROP_SIZE,
  clampCrop,
  croppedAspectRatio,
  croppedFrameGeometry,
  normalizeCrop,
} from "@/lib/cropCoords";
import type { ImageCrop, ImageSize } from "@/types/exam";
import PercentField from "./PercentField";

type HandleId = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

type DragState =
  | { kind: "draw"; originX: number; originY: number }
  | { kind: "move"; originX: number; originY: number; start: ImageCrop }
  | {
      kind: "resize";
      handle: HandleId;
      originX: number;
      originY: number;
      start: ImageCrop;
    };

const CORNER_HANDLE = "h-6 w-6 rounded-md";
const HORIZONTAL_HANDLE = "h-5 w-10 rounded-full";
const VERTICAL_HANDLE = "h-10 w-5 rounded-full";

/** Resize handles, positioned inside the crop box so they never get clipped. */
const HANDLES: readonly {
  id: HandleId;
  position: string;
  size: string;
  cursor: string;
}[] = [
  { id: "nw", position: "top-0 left-0", size: CORNER_HANDLE, cursor: "cursor-nwse-resize" },
  { id: "ne", position: "top-0 right-0", size: CORNER_HANDLE, cursor: "cursor-nesw-resize" },
  { id: "sw", position: "bottom-0 left-0", size: CORNER_HANDLE, cursor: "cursor-nesw-resize" },
  { id: "se", position: "bottom-0 right-0", size: CORNER_HANDLE, cursor: "cursor-nwse-resize" },
  { id: "n", position: "top-0 left-1/2 -translate-x-1/2", size: HORIZONTAL_HANDLE, cursor: "cursor-ns-resize" },
  { id: "s", position: "bottom-0 left-1/2 -translate-x-1/2", size: HORIZONTAL_HANDLE, cursor: "cursor-ns-resize" },
  { id: "w", position: "top-1/2 left-0 -translate-y-1/2", size: VERTICAL_HANDLE, cursor: "cursor-ew-resize" },
  { id: "e", position: "top-1/2 right-0 -translate-y-1/2", size: VERTICAL_HANDLE, cursor: "cursor-ew-resize" },
];

function clampUnit(value: number): number {
  return Math.min(100, Math.max(0, value));
}

/** Converts a pointer position into percent coordinates of the image frame. */
function percentAt(frame: HTMLElement, clientX: number, clientY: number) {
  const rect = frame.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
  return {
    x: clampUnit(((clientX - rect.left) / rect.width) * 100),
    y: clampUnit(((clientY - rect.top) / rect.height) * 100),
  };
}

/** Rectangle spanned by two corner points, in any drag direction. */
function rectBetween(
  ax: number,
  ay: number,
  bx: number,
  by: number,
): ImageCrop {
  return {
    x: Math.min(ax, bx),
    y: Math.min(ay, by),
    w: Math.abs(bx - ax),
    h: Math.abs(by - ay),
  };
}

/** Moves a crop by a percent delta while keeping it inside the image. */
function movedRect(start: ImageCrop, dx: number, dy: number): ImageCrop {
  return {
    ...start,
    x: Math.min(Math.max(0, start.x + dx), 100 - start.w),
    y: Math.min(Math.max(0, start.y + dy), 100 - start.h),
  };
}

/** Drags one edge or corner of the crop; the opposite edge stays anchored. */
function resizedRect(
  start: ImageCrop,
  handle: HandleId,
  dx: number,
  dy: number,
): ImageCrop {
  let left = start.x;
  let top = start.y;
  let right = start.x + start.w;
  let bottom = start.y + start.h;

  if (handle.includes("w")) {
    left = Math.min(Math.max(0, start.x + dx), right - MIN_CROP_SIZE);
  }
  if (handle.includes("e")) {
    right = Math.max(Math.min(100, start.x + start.w + dx), left + MIN_CROP_SIZE);
  }
  if (handle.includes("n")) {
    top = Math.min(Math.max(0, start.y + dy), bottom - MIN_CROP_SIZE);
  }
  if (handle.includes("s")) {
    bottom = Math.max(Math.min(100, start.y + start.h + dy), top + MIN_CROP_SIZE);
  }

  return { x: left, y: top, w: right - left, h: bottom - top };
}

interface CropOverlayEditorProps {
  /** Storage key, root-relative `public/` path or absolute URL of the picture. */
  imagePath: string;
  /** Crop window in percent of the original image; full image when omitted. */
  crop: ImageCrop;
  onChange: (crop: ImageCrop) => void;
}

/**
 * Teacher Studio crop tool: shows the FULL original picture with a crop box in
 * percent coordinates (0-100, origin top-left). The stored crop only changes
 * the visible window, so pins and colour zones keep pointing at the original
 * picture. Pointer Events plus `touch-none` make the box drag work with a mouse
 * and on a phone touchscreen without scrolling the page.
 */
export default function CropOverlayEditor({
  imagePath,
  crop,
  onChange,
}: CropOverlayEditorProps) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const [measured, setMeasured] = useState<{
    key: string;
    width: number;
    height: number;
  } | null>(null);

  const region = normalizeCrop(crop);

  function startDrag(event: ReactPointerEvent, state: DragState) {
    event.stopPropagation();
    dragRef.current = state;
    overlayRef.current?.setPointerCapture(event.pointerId);
  }

  function handleOverlayDown(event: ReactPointerEvent<HTMLDivElement>) {
    // Only a press on the bare picture starts a new box.
    if (event.target !== event.currentTarget) return;
    const point = percentAt(event.currentTarget, event.clientX, event.clientY);
    startDrag(event, { kind: "draw", originX: point.x, originY: point.y });
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || !overlayRef.current) return;
    const point = percentAt(overlayRef.current, event.clientX, event.clientY);
    const dx = point.x - drag.originX;
    const dy = point.y - drag.originY;

    if (drag.kind === "draw") {
      const rect = rectBetween(drag.originX, drag.originY, point.x, point.y);
      // A plain tap must not wipe the existing crop.
      if (rect.w < MIN_CROP_SIZE && rect.h < MIN_CROP_SIZE) return;
      onChange(clampCrop(rect));
      return;
    }

    if (drag.kind === "move") {
      onChange(clampCrop(movedRect(drag.start, dx, dy)));
      return;
    }

    onChange(clampCrop(resizedRect(drag.start, drag.handle, dx, dy)));
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (!dragRef.current) return;
    dragRef.current = null;
    overlayRef.current?.releasePointerCapture(event.pointerId);
  }

  const measuredSize: ImageSize | undefined =
    measured && measured.key === imagePath
      ? { width: measured.width, height: measured.height }
      : undefined;
  const aspect = croppedAspectRatio(measuredSize, region);
  const geometry = croppedFrameGeometry(region);

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="relative w-full overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950">
        <MediaImage
          path={imagePath}
          alt="Ảnh gốc của đề"
          draggable={false}
          onLoad={(event) => {
            const image = event.currentTarget;
            if (image.naturalWidth <= 0 || image.naturalHeight <= 0) return;
            setMeasured({
              key: imagePath,
              width: image.naturalWidth,
              height: image.naturalHeight,
            });
          }}
          className="pointer-events-none block h-auto w-full select-none"
        />

        <div
          ref={overlayRef}
          className="absolute inset-0 cursor-crosshair touch-none select-none"
          onPointerDown={handleOverlayDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          <div
            onPointerDown={(event) => {
              const frame = overlayRef.current;
              if (!frame) return;
              const point = percentAt(frame, event.clientX, event.clientY);
              startDrag(event, {
                kind: "move",
                originX: point.x,
                originY: point.y,
                start: region,
              });
            }}
            className="absolute cursor-move touch-none border-2 border-emerald-400 bg-emerald-400/10"
            style={{
              left: `${region.x}%`,
              top: `${region.y}%`,
              width: `${region.w}%`,
              height: `${region.h}%`,
              // One huge shadow dims everything outside the crop box.
              boxShadow: "0 0 0 9999px rgba(0, 0, 0, 0.55)",
            }}
          >
            {HANDLES.map((handle) => (
              <span
                key={handle.id}
                aria-hidden="true"
                onPointerDown={(event) => {
                  const frame = overlayRef.current;
                  if (!frame) return;
                  const point = percentAt(frame, event.clientX, event.clientY);
                  startDrag(event, {
                    kind: "resize",
                    handle: handle.id,
                    originX: point.x,
                    originY: point.y,
                    start: region,
                  });
                }}
                className={`absolute touch-none border border-zinc-950 bg-emerald-400 ${handle.position} ${handle.size} ${handle.cursor}`}
              />
            ))}
          </div>
        </div>
      </div>

      <p className="text-xs text-zinc-500">
        Kéo trên ảnh để vẽ vùng cắt mới. Kéo giữa vùng cắt để di chuyển, kéo
        cạnh hoặc góc để thay đổi kích thước. Toạ độ tính theo phần trăm ảnh gốc
        (góc trên bên trái).
      </p>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <PercentField
          label="X %"
          value={region.x}
          onChange={(x) => onChange(clampCrop({ ...region, x }))}
        />
        <PercentField
          label="Y %"
          value={region.y}
          onChange={(y) => onChange(clampCrop({ ...region, y }))}
        />
        <PercentField
          label="Rộng %"
          value={region.w}
          onChange={(w) => onChange(clampCrop({ ...region, w }))}
        />
        <PercentField
          label="Cao %"
          value={region.h}
          onChange={(h) => onChange(clampCrop({ ...region, h }))}
        />
      </div>

      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start">
        <div className="min-w-0 space-y-1 sm:max-w-[220px] sm:flex-1">
          <p className="text-xs font-medium text-zinc-400">Xem trước</p>
          {aspect === undefined ? (
            <p className="rounded-lg border border-dashed border-zinc-700 p-3 text-center text-xs text-zinc-500">
              Đang tải ảnh xem trước...
            </p>
          ) : (
            <div
              className="relative w-full overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950"
              style={{ aspectRatio: String(aspect) }}
            >
              <MediaImage
                path={imagePath}
                alt=""
                aria-hidden="true"
                draggable={false}
                className="pointer-events-none absolute max-w-none select-none"
                style={{
                  width: `${geometry.width}%`,
                  height: `${geometry.height}%`,
                  left: `${geometry.left}%`,
                  top: `${geometry.top}%`,
                }}
              />
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => onChange({ ...DEFAULT_CROP })}
          className={`${secondaryButtonClass} w-full sm:mt-5 sm:w-auto`}
        >
          Đặt lại vùng cắt
        </button>
      </div>
    </div>
  );
}
