"use client";

import { useRef, type PointerEvent as ReactPointerEvent } from "react";
import MediaImage from "@/components/ui/MediaImage";
import {
  MIN_ZONE_SIZE,
  clampPercent,
  roundPercent,
  type PercentRect,
} from "@/lib/coords";
import type { ImageQuestion } from "@/lib/examEdit";
import { targetLetter } from "@/lib/imageScoring";

interface CoordinateCanvasProps {
  /** Storage key, root-relative `public/` path or absolute URL of the picture. */
  imagePath: string;
  question: ImageQuestion;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onAddAt: (x: number, y: number) => void;
  onMovePin: (id: string, x: number, y: number) => void;
  onMoveZone: (id: string, rect: PercentRect) => void;
  onResizeZone: (id: string, rect: PercentRect) => void;
}

type DragState =
  | { kind: "pin"; id: string }
  | { kind: "move"; id: string; originX: number; originY: number; rect: PercentRect }
  | { kind: "resize"; id: string; originX: number; originY: number; rect: PercentRect };

/** Converts a pointer position into percent coordinates of the image frame. */
function percentAt(frame: HTMLDivElement, clientX: number, clientY: number) {
  const rect = frame.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
  return {
    x: clampPercent(((clientX - rect.left) / rect.width) * 100),
    y: clampPercent(((clientY - rect.top) / rect.height) * 100),
  };
}

/** Image with a percent-coordinate overlay for editing pins and colour zones. */
export default function CoordinateCanvas({
  imagePath,
  question,
  selectedId,
  onSelect,
  onAddAt,
  onMovePin,
  onMoveZone,
  onResizeZone,
}: CoordinateCanvasProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);

  function startDrag(event: ReactPointerEvent, state: DragState) {
    event.stopPropagation();
    dragRef.current = state;
    frameRef.current?.setPointerCapture(event.pointerId);
  }

  function handleBackgroundDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return;
    const point = percentAt(event.currentTarget, event.clientX, event.clientY);
    onSelect(null);
    onAddAt(point.x, point.y);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || !frameRef.current) return;
    const point = percentAt(frameRef.current, event.clientX, event.clientY);

    if (drag.kind === "pin") {
      onMovePin(drag.id, point.x, point.y);
      return;
    }

    if (drag.kind === "move") {
      onMoveZone(drag.id, {
        ...drag.rect,
        x: roundPercent(drag.rect.x + point.x - drag.originX),
        y: roundPercent(drag.rect.y + point.y - drag.originY),
      });
      return;
    }

    // Resize: clamp to the image edge so the rect never leaves the picture.
    const maxW = Math.max(MIN_ZONE_SIZE, 100 - drag.rect.x);
    const maxH = Math.max(MIN_ZONE_SIZE, 100 - drag.rect.y);
    onResizeZone(drag.id, {
      ...drag.rect,
      w: roundPercent(
        Math.min(maxW, Math.max(MIN_ZONE_SIZE, drag.rect.w + point.x - drag.originX)),
      ),
      h: roundPercent(
        Math.min(maxH, Math.max(MIN_ZONE_SIZE, drag.rect.h + point.y - drag.originY)),
      ),
    });
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (!dragRef.current) return;
    dragRef.current = null;
    frameRef.current?.releasePointerCapture(event.pointerId);
  }

  const isPinMode = question.type === "image_pin_matching";

  return (
    <div className="space-y-2">
      <div className="relative w-full overflow-hidden rounded-[2px] border border-hub-border bg-hub-bg">
        <MediaImage
          path={imagePath}
          alt="Hình của câu hỏi"
          draggable={false}
          className="pointer-events-none block h-auto w-full select-none"
        />

        <div
          ref={frameRef}
          className="absolute inset-0 cursor-crosshair touch-none select-none"
          onPointerDown={handleBackgroundDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          {question.type === "image_pin_matching" &&
            question.targets.map((target, index) => {
              const selected = selectedId === target.id;
              return (
                <button
                  key={target.id}
                  type="button"
                  aria-label={`Điểm ${targetLetter(index)}`}
                  onPointerDown={(event) => {
                    onSelect(target.id);
                    startDrag(event, { kind: "pin", id: target.id });
                  }}
                  className={`absolute flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 cursor-grab items-center justify-center rounded-full border-2 font-mono text-xs font-bold shadow-sm transition-colors duration-150 ${
                    selected
                      ? "border-hub-accent bg-hub-accent text-hub-accent-fg"
                      : "border-hub-border bg-hub-text text-hub-bg hover:border-hub-accent"
                  }`}
                  style={{ left: `${target.x}%`, top: `${target.y}%` }}
                >
                  {targetLetter(index)}
                </button>
              );
            })}

          {question.type === "image_color_drop" &&
            question.zones.map((zone, index) => {
              const selected = selectedId === zone.id;
              const tone = zone.isExample
                ? "border-amber-400 bg-amber-400/15"
                : zone.isDistractor
                  ? "border-rose-400 bg-rose-500/15"
                  : "border-hub-accent bg-hub-accent/15";
              const rect: PercentRect = {
                x: zone.x,
                y: zone.y,
                w: zone.w,
                h: zone.h,
              };
              const badge = zone.isExample
                ? "ví dụ"
                : zone.isDistractor
                  ? "nhiễu"
                  : zone.kind;

              return (
                <div
                  key={zone.id}
                  onPointerDown={(event) => {
                    const frame = frameRef.current;
                    if (!frame) return;
                    const point = percentAt(frame, event.clientX, event.clientY);
                    onSelect(zone.id);
                    startDrag(event, {
                      kind: "move",
                      id: zone.id,
                      originX: point.x,
                      originY: point.y,
                      rect,
                    });
                  }}
                  className={`absolute cursor-move border-2 ${tone} ${
                    selected
                      ? "ring-2 ring-hub-accent ring-offset-1 ring-offset-hub-bg"
                      : ""
                  }`}
                  style={{
                    left: `${zone.x}%`,
                    top: `${zone.y}%`,
                    width: `${zone.w}%`,
                    height: `${zone.h}%`,
                  }}
                >
                  <span className="pointer-events-none absolute top-0.5 left-0.5 rounded-[2px] bg-hub-bg/90 px-1 font-mono text-[10px] leading-none font-semibold text-hub-text">
                    {index + 1} · {badge}
                  </span>
                  <span
                    aria-hidden
                    onPointerDown={(event) => {
                      const frame = frameRef.current;
                      if (!frame) return;
                      const point = percentAt(frame, event.clientX, event.clientY);
                      startDrag(event, {
                        kind: "resize",
                        id: zone.id,
                        originX: point.x,
                        originY: point.y,
                        rect,
                      });
                    }}
                    className="absolute -right-1 -bottom-1 h-3 w-3 cursor-nwse-resize rounded-[2px] border border-hub-bg bg-hub-accent"
                  />
                </div>
              );
            })}
        </div>
      </div>

      <p className="text-xs text-hub-muted">
        Nhấp vào ảnh để thêm {isPinMode ? "điểm" : "vùng màu"}. Kéo để di chuyển;
        kéo nút ở góc để đổi kích thước. Toạ độ tính theo phần trăm ảnh (gốc
        trên-trái, x sang phải, y xuống dưới).
      </p>
    </div>
  );
}
