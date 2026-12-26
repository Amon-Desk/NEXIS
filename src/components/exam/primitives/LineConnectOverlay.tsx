"use client";

import { useEffect, useMemo, useState, type RefObject } from "react";

/**
 * Line Connect Overlay
 *
 * Draws crisp SVG lines between paired DOM elements marked with
 * `data-connect-from="<id>"` and `data-connect-to="<id>"` inside a shared
 * container. Anchors are re-measured on container resize (`ResizeObserver`),
 * window resize and container scroll, so a drag-to-connect matching task only
 * has to render the labels and pass the pairs in.
 *
 * The container must be positioned (the overlay switches a `static` container
 * to `relative` while it is mounted) and hold both anchor sets as descendants.
 */

/** One drawn line: a `data-connect-from` id paired with a `data-connect-to` id. */
export interface LineConnection {
  from: string;
  to: string;
  /** Stroke classes of this line; replaces the default emerald stroke. */
  className?: string;
}

/** Live preview line while the student drags away from an anchor. */
export interface ActiveConnectDrag {
  fromId: string;
  /** Pointer position in client px. */
  clientX: number;
  clientY: number;
}

export interface LineConnectOverlayProps {
  /** Container that holds both anchor sets; the overlay covers it. */
  containerRef: RefObject<HTMLElement | null>;
  /** Lines to draw; pairs whose anchors are missing are skipped. */
  connections: LineConnection[];
  /** Preview line following the pointer while a drag is running. */
  activeDrag?: ActiveConnectDrag | null;
  /** Stroke classes of the preview line. */
  dragClassName?: string;
  /** Change it (e.g. the active part id) to force a fresh measurement. */
  refreshKey?: string | number;
  /** Extra classes for the SVG element itself. */
  className?: string;
}

interface Point {
  x: number;
  y: number;
}

interface MeasuredLine {
  key: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  className?: string;
}

interface Measurement {
  width: number;
  height: number;
  /** Content origin in client px, used to place the pointer preview line. */
  originX: number;
  originY: number;
  /** Anchor centers keyed by `from:<id>` / `to:<id>`. */
  anchors: Record<string, Point>;
  lines: MeasuredLine[];
}

const EMPTY_MEASUREMENT: Measurement = {
  width: 0,
  height: 0,
  originX: 0,
  originY: 0,
  anchors: {},
  lines: [],
};

const DEFAULT_LINE_CLASS = "stroke-hub-accent";
const DEFAULT_DRAG_CLASS = "stroke-hub-accent/80";
const LINE_WIDTH = 2.5;

/** First element of each anchor id, so duplicates never hide a pair. */
function anchorMap(
  container: HTMLElement,
  attribute: string,
): Map<string, Element> {
  const anchors = new Map<string, Element>();
  for (const node of container.querySelectorAll(`[${attribute}]`)) {
    const id = node.getAttribute(attribute);
    if (id && !anchors.has(id)) anchors.set(id, node);
  }
  return anchors;
}

/**
 * Anchor centers in container content px, so the absolute SVG (which scrolls
 * with the content) lines up with the elements it connects.
 */
function measure(
  container: HTMLElement,
  pairs: [string, string, string][],
): Measurement {
  const box = container.getBoundingClientRect();
  const originX = box.left + container.clientLeft - container.scrollLeft;
  const originY = box.top + container.clientTop - container.scrollTop;
  const fromNodes = anchorMap(container, "data-connect-from");
  const toNodes = anchorMap(container, "data-connect-to");

  function centerOf(node: Element | undefined): Point | null {
    if (!node) return null;
    const rect = node.getBoundingClientRect();
    return {
      x: rect.left + rect.width / 2 - originX,
      y: rect.top + rect.height / 2 - originY,
    };
  }

  const anchors: Record<string, Point> = {};
  const lines: MeasuredLine[] = [];

  for (const [from, to, className] of pairs) {
    const start = centerOf(fromNodes.get(from));
    const end = centerOf(toNodes.get(to));
    if (start) anchors[`from:${from}`] = start;
    if (end) anchors[`to:${to}`] = end;
    if (!start || !end) continue;
    lines.push({
      key: `${from}->${to}`,
      x1: start.x,
      y1: start.y,
      x2: end.x,
      y2: end.y,
      className: className || undefined,
    });
  }

  return {
    width: container.scrollWidth,
    height: container.scrollHeight,
    originX,
    originY,
    anchors,
    lines,
  };
}

export default function LineConnectOverlay({
  containerRef,
  connections,
  activeDrag,
  dragClassName,
  refreshKey,
  className,
}: LineConnectOverlayProps) {
  // The signature keeps inline `connections` arrays from re-measuring on every
  // render, and gives the effect a stable list to parse back into pairs.
  const signature = useMemo(
    () =>
      JSON.stringify(
        connections.map((line) => [line.from, line.to, line.className ?? ""]),
      ),
    [connections],
  );
  const [measured, setMeasured] = useState<Measurement>(EMPTY_MEASUREMENT);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const pairs = JSON.parse(signature) as [string, string, string][];
    // The overlay is absolutely positioned, so the container must anchor it.
    const previousPosition = container.style.position;
    if (window.getComputedStyle(container).position === "static") {
      container.style.position = "relative";
    }

    const update = () => setMeasured(measure(container, pairs));
    update();

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => update())
        : null;
    observer?.observe(container);
    window.addEventListener("resize", update);
    container.addEventListener("scroll", update, { passive: true });

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", update);
      container.removeEventListener("scroll", update);
      container.style.position = previousPosition;
    };
  }, [containerRef, signature, refreshKey]);

  const preview = useMemo(() => {
    if (!activeDrag) return null;
    const anchor = measured.anchors[`from:${activeDrag.fromId}`];
    if (!anchor) return null;
    return {
      x1: anchor.x,
      y1: anchor.y,
      x2: activeDrag.clientX - measured.originX,
      y2: activeDrag.clientY - measured.originY,
    };
  }, [activeDrag, measured]);

  if (measured.width === 0 && measured.height === 0) return null;

  return (
    <svg
      aria-hidden="true"
      width={measured.width}
      height={measured.height}
      viewBox={`0 0 ${measured.width} ${measured.height}`}
      className={`pointer-events-none absolute top-0 left-0 overflow-visible ${
        className ?? ""
      }`.trim()}
    >
      {measured.lines.map((line) => (
        <line
          key={line.key}
          x1={line.x1}
          y1={line.y1}
          x2={line.x2}
          y2={line.y2}
          strokeWidth={LINE_WIDTH}
          strokeLinecap="round"
          className={line.className ?? DEFAULT_LINE_CLASS}
        />
      ))}
      {preview && (
        <line
          x1={preview.x1}
          y1={preview.y1}
          x2={preview.x2}
          y2={preview.y2}
          strokeWidth={LINE_WIDTH}
          strokeLinecap="round"
          strokeDasharray="6 6"
          className={dragClassName ?? DEFAULT_DRAG_CLASS}
        />
      )}
    </svg>
  );
}
