"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";

export interface SlidingTabItem<T extends string> {
  id: T;
  label: string;
  /** Mono meta rendered after the label (counts, codes). */
  meta?: string;
  /** Dims the tab, e.g. a level that has no exams yet. */
  dim?: boolean;
}

type SlidingTabsRole = "tabs" | "toggle";
type SlidingTabsSize = "sm" | "md";

interface SlidingTabsProps<T extends string> {
  items: readonly SlidingTabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  /** Accessible name of the whole bar. */
  ariaLabel: string;
  /**
   * `tabs` renders a roving `tablist` (pair it with `idBase` and `panelId`);
   * `toggle` renders a group of `aria-pressed` buttons.
   */
  role?: SlidingTabsRole;
  /** `md` stretches tabs across the track, `sm` hugs its own content. */
  size?: SlidingTabsSize;
  /** Element id base for tab / panel wiring, e.g. `studio-tab`. */
  idBase?: string;
  /** Panel element id for a tab, used as `aria-controls` (role="tabs" only). */
  panelId?: (id: T) => string;
  /** Adds the -mx-4 / px-4 bleed so the bar scrolls edge to edge on mobile. */
  bleed?: boolean;
  className?: string;
}

const SIZES: Record<SlidingTabsSize, { track: string; tab: string }> = {
  md: {
    track: "w-max min-w-full",
    tab: "min-h-[44px] flex-1 gap-2 px-3 text-sm sm:px-4",
  },
  sm: {
    track: "w-max",
    tab: "min-h-[32px] gap-1.5 px-3 font-mono text-[11px] leading-none tracking-[0.06em]",
  },
};

/**
 * Segmented bar with a solid accent highlight that slides between tabs using
 * measured DOM rects (`offsetLeft` / `offsetWidth`). The track scrolls
 * horizontally on narrow screens and the highlight moves with the content.
 */
export default function SlidingTabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  role = "tabs",
  size = "md",
  idBase,
  panelId,
  bleed = true,
  className = "",
}: SlidingTabsProps<T>) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const tabsRef = useRef(new Map<T, HTMLButtonElement>());
  const [box, setBox] = useState<{ left: number; width: number }>({
    left: 0,
    width: 0,
  });
  // Turns on one frame after the first measurement so the mount never slides
  // the highlight in from the left edge.
  const [animate, setAnimate] = useState(false);

  const measure = useCallback(() => {
    const tab = tabsRef.current.get(value);
    if (!tab) return;
    const next = { left: tab.offsetLeft, width: tab.offsetWidth };
    setBox((previous) =>
      previous.left === next.left && previous.width === next.width
        ? previous
        : next,
    );
  }, [value]);

  useEffect(() => {
    measure();
  }, [measure, items.length]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    for (const tab of tabsRef.current.values()) observer.observe(tab);
    return () => observer.disconnect();
  }, [measure, items.length]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setAnimate(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  function handleKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const step = event.key === "ArrowRight" ? 1 : -1;
    const next = items[(index + step + items.length) % items.length];
    if (!next) return;
    onChange(next.id);
    tabsRef.current.get(next.id)?.focus();
  }

  const sizing = SIZES[size];
  const isTablist = role === "tabs";

  return (
    <div
      className={`${bleed ? "-mx-4 px-4 sm:mx-0 sm:px-0" : ""} overflow-x-auto ${className}`.trim()}
    >
      <div
        ref={trackRef}
        role={isTablist ? "tablist" : "group"}
        aria-label={ariaLabel}
        className={`relative flex rounded-[2px] border border-hub-border bg-hub-surface ${sizing.track}`}
      >
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-0 bottom-0 left-0 bg-hub-accent ${
            animate
              ? "transition-[transform,width] duration-[180ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none"
              : ""
          }`}
          style={{
            transform: `translateX(${box.left}px)`,
            width: box.width,
            opacity: box.width > 0 ? 1 : 0,
          }}
        />

        {items.map((item, index) => {
          const active = item.id === value;
          const tabId = idBase ? `${idBase}-${item.id}` : undefined;

          return (
            <button
              key={item.id}
              ref={(node) => {
                if (node) tabsRef.current.set(item.id, node);
                else tabsRef.current.delete(item.id);
              }}
              type="button"
              role={isTablist ? "tab" : undefined}
              id={tabId}
              aria-selected={isTablist ? active : undefined}
              aria-pressed={isTablist ? undefined : active}
              aria-controls={
                isTablist && panelId ? panelId(item.id) : undefined
              }
              tabIndex={isTablist && !active ? -1 : 0}
              onClick={() => onChange(item.id)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              className={`relative flex items-center justify-center whitespace-nowrap transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-hub-accent focus-visible:ring-inset focus-visible:outline-none motion-reduce:transition-none ${
                sizing.tab
              } ${index > 0 ? "border-l border-hub-border" : ""} ${
                active
                  ? "font-semibold text-hub-accent-fg"
                  : `text-hub-muted hover:text-hub-text ${item.dim ? "opacity-45" : ""}`
              }`}
            >
              <span>{item.label}</span>
              {item.meta && (
                <span className="font-mono text-[11px] leading-none tabular-nums">
                  {item.meta}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
