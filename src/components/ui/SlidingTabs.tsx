"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  swissActiveControlClass,
  swissActiveGlowClass,
  swissInsetFocusRing,
  swissSegmentedTrackClass,
} from "@/components/ui/swissStyles";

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
 * subpixel-clamped DOM rects (`getBoundingClientRect`). The solid fill stays
 * strictly inside the track borders and 1px dividers while its subtle accent
 * glow extends cleanly beyond the container.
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
    const track = trackRef.current;
    const tab = tabsRef.current.get(value);
    if (!track || !tab) return;

    const trackRect = track.getBoundingClientRect();
    const tabRect = tab.getBoundingClientRect();
    const trackStyle = window.getComputedStyle(track);
    const tabStyle = window.getComputedStyle(tab);

    const trackBorderLeft = parseFloat(trackStyle.borderLeftWidth) || 0;
    const trackBorderRight = parseFloat(trackStyle.borderRightWidth) || 0;
    const tabBorderLeft = parseFloat(tabStyle.borderLeftWidth) || 0;

    const innerOrigin = trackRect.left + trackBorderLeft;
    const innerWidth = Math.max(
      0,
      trackRect.width - trackBorderLeft - trackBorderRight,
    );

    // Exclude the tab's own 1px left divider so the solid fill sits strictly
    // inside its cell bounds and never overflows dividers or outer borders.
    const rawLeft = tabRect.left - innerOrigin + tabBorderLeft;
    const rawRight = tabRect.right - innerOrigin;

    const left = Math.max(0, Math.min(rawLeft, innerWidth));
    const right = Math.max(left, Math.min(rawRight, innerWidth));
    const width = Math.max(0, right - left);

    setBox((previous) =>
      Math.abs(previous.left - left) < 0.05 &&
      Math.abs(previous.width - width) < 0.05
        ? previous
        : { left, width },
    );
  }, [value]);

  useEffect(() => {
    measure();
  }, [measure, items.length]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    let rafId = 0;
    const scheduleMeasure = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(measure);
    };

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(scheduleMeasure)
        : null;
    if (observer) {
      observer.observe(track);
      for (const tab of tabsRef.current.values()) observer.observe(tab);
    }

    window.addEventListener("resize", scheduleMeasure);
    let active = true;
    document.fonts?.ready.then(() => {
      if (active) scheduleMeasure();
    });

    return () => {
      active = false;
      cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener("resize", scheduleMeasure);
    };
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
  const measured = box.width > 0;

  return (
    <div
      className={`${
        bleed
          ? "-mx-4 -my-4 px-4 py-4"
          : "-m-4 max-w-[calc(100%+2rem)] p-4"
      } pointer-events-none overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${className}`.trim()}
    >
      <div
        ref={trackRef}
        role={isTablist ? "tablist" : "group"}
        aria-label={ariaLabel}
        className={`pointer-events-auto ${swissSegmentedTrackClass} ${sizing.track}`}
      >
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-0 bottom-0 left-0 rounded-none bg-hub-accent ${swissActiveGlowClass} ${
            animate
              ? "transition-[transform,width] duration-[180ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none"
              : ""
          }`}
          style={{
            transform: `translate3d(${box.left}px, 0, 0)`,
            width: `${box.width}px`,
            opacity: measured ? 1 : 0,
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
              className={`relative box-border flex items-center justify-center rounded-none bg-clip-padding whitespace-nowrap transition-colors duration-150 motion-reduce:transition-none ${swissInsetFocusRing} ${
                sizing.tab
              } ${index > 0 ? "border-l border-hub-border" : ""} ${
                active
                  ? measured
                    ? "font-semibold text-hub-accent-fg"
                    : swissActiveControlClass
                  : `text-hub-muted hover:text-hub-text ${item.dim ? "opacity-45" : ""}`
              }`}
            >
              <span className="grid place-items-center">
                <span className="col-start-1 row-start-1">{item.label}</span>
                <span
                  aria-hidden="true"
                  className="invisible col-start-1 row-start-1 font-semibold select-none"
                >
                  {item.label}
                </span>
              </span>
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
