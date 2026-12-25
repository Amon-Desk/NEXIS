/** Shared Tailwind class strings for the Hub's industrial dark grid. */

/** Keyboard focus ring: the hub accent on the charcoal base. */
export const hubFocusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hub-accent focus-visible:ring-offset-2 focus-visible:ring-offset-hub-bg";

/** Flat panel: 1px border on the card surface, no shadow. */
export const hubPanelClass =
  "rounded-[2px] border border-hub-border bg-hub-surface";

/**
 * Uppercase mono label for codes, counts, durations and scores. Size and
 * tracking stay at the call site so utilities never fight each other.
 */
export const hubMonoClass = "font-mono leading-none uppercase tabular-nums";
