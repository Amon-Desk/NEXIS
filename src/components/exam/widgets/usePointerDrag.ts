"use client";

import {
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";

/** Movement in px before a press counts as a drag instead of a tap. */
const DRAG_SLOP_PX = 8;

/** Client coordinates of the active pointer while a drag is running. */
export interface DragPoint {
  x: number;
  y: number;
}

export interface PointerDragOptions {
  /** Ignores pointer drags and tap selection. */
  disabled?: boolean;
  /** Called with the dragged item id and the drop zone id it landed on. */
  onDrop: (itemId: string, zoneId: string) => void;
}

/** Props spread onto a draggable item element. */
export interface DraggableBinding {
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
  /** `touch-action: none` keeps mobile browsers from scrolling mid-drag. */
  style: CSSProperties;
}

/** Props spread onto a drop zone element. */
export interface DropZoneBinding {
  "data-drop-zone": string;
  onClick: () => void;
}

export interface PointerDragController {
  /** Item id of the drag in progress, or null. */
  draggingId: string | null;
  /** Pointer position in client px while dragging, or null. */
  dragPosition: DragPoint | null;
  /** Item id picked by tap-to-select, waiting for a zone tap. */
  selectedId: string | null;
  /** Drop zone currently under the pointer or hovered by the drag. */
  hoveredZoneId: string | null;
  bindDraggable: (itemId: string) => DraggableBinding;
  bindDropZone: (zoneId: string) => DropZoneBinding;
  /** Forgets the picked item and cancels any drag in progress. */
  clearSelection: () => void;
}

interface ActiveDrag {
  itemId: string;
  pointerId: number;
  startX: number;
  startY: number;
  moved: boolean;
}

/** Id of the `[data-drop-zone]` element under a client point, if any. */
function zoneAtPoint(x: number, y: number): string | null {
  if (typeof document === "undefined") return null;
  for (const element of document.elementsFromPoint(x, y)) {
    const zoneId = element
      .closest("[data-drop-zone]")
      ?.getAttribute("data-drop-zone");
    if (zoneId) return zoneId;
  }
  return null;
}

/**
 * Pointer Events drag-and-drop with zero external libraries: pointer capture
 * drags an item and `elementsFromPoint` hit-tests `[data-drop-zone]` targets.
 * A short tap selects an item and a tap on a zone places it, so small
 * touchscreens that cannot drag reliably keep working.
 */
export function usePointerDrag(
  options: PointerDragOptions,
): PointerDragController {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragPosition, setDragPosition] = useState<DragPoint | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredZoneId, setHoveredZoneId] = useState<string | null>(null);

  const dragRef = useRef<ActiveDrag | null>(null);
  const selectedRef = useRef<string | null>(null);

  function updateSelection(next: string | null) {
    selectedRef.current = next;
    setSelectedId(next);
  }

  function endDrag() {
    dragRef.current = null;
    setDraggingId(null);
    setDragPosition(null);
    setHoveredZoneId(null);
  }

  function drop(itemId: string, zoneId: string) {
    options.onDrop(itemId, zoneId);
    updateSelection(null);
  }

  function releaseCapture(event: ReactPointerEvent<HTMLElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function handlePointerDown(
    event: ReactPointerEvent<HTMLElement>,
    itemId: string,
  ) {
    if (options.disabled) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (dragRef.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      itemId,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
    };
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (!drag.moved) {
      const distance = Math.hypot(
        event.clientX - drag.startX,
        event.clientY - drag.startY,
      );
      if (distance <= DRAG_SLOP_PX) return;
      drag.moved = true;
      setDraggingId(drag.itemId);
    }
    setDragPosition({ x: event.clientX, y: event.clientY });
    setHoveredZoneId(zoneAtPoint(event.clientX, event.clientY));
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    releaseCapture(event);
    const zoneId = zoneAtPoint(event.clientX, event.clientY);
    const wasDrag = drag.moved;
    endDrag();
    if (options.disabled) return;

    if (wasDrag) {
      if (zoneId) drop(drag.itemId, zoneId);
      return;
    }

    const selected = selectedRef.current;
    if (zoneId && selected && selected !== drag.itemId) {
      drop(selected, zoneId);
      return;
    }

    updateSelection(selected === drag.itemId ? null : drag.itemId);
  }

  function handlePointerCancel(event: ReactPointerEvent<HTMLElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    releaseCapture(event);
    endDrag();
  }

  function bindDraggable(itemId: string): DraggableBinding {
    return {
      onPointerDown: (event) => handlePointerDown(event, itemId),
      style: { touchAction: "none" },
    };
  }

  function bindDropZone(zoneId: string): DropZoneBinding {
    return {
      "data-drop-zone": zoneId,
      onClick: () => {
        if (options.disabled) return;
        const selected = selectedRef.current;
        if (!selected) return;
        drop(selected, zoneId);
      },
    };
  }

  function clearSelection() {
    endDrag();
    updateSelection(null);
  }

  return {
    draggingId,
    dragPosition,
    selectedId,
    hoveredZoneId,
    bindDraggable,
    bindDropZone,
    clearSelection,
  };
}
