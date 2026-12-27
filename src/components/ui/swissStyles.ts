/**
 * Shared Tailwind class tokens for the dark Swiss-industrial UI used by the
 * Hub and Teacher Studio. The exam room keeps its own `src/components/ui/styles.ts`
 * tokens so these changes never reach the student exam screens.
 */

/** Keyboard focus ring: the hub accent on the charcoal base. */
export const swissFocusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hub-accent focus-visible:ring-offset-2 focus-visible:ring-offset-hub-bg";

/** Inset keyboard focus ring for segmented controls and dense grid selectors. */
export const swissInsetFocusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hub-accent focus-visible:ring-inset";

/** Subtle luminous glow for active interactive controls (Certificate & School). */
export const swissActiveGlowClass = "swiss-active-glow";

/**
 * Shared segmented control track shell: sharp rectangular edges, crisp 1px
 * border, matte surface, box-border. Keeps overflow visible so active control
 * glow can extend beyond the container while solid fills stay strictly inside.
 */
export const swissSegmentedTrackClass =
  "relative box-border flex rounded-none border border-hub-border bg-hub-surface";

/**
 * Shared active control surface: solid accent fill, high-contrast dark ink,
 * and theme-calibrated outer glow.
 */
export const swissActiveControlClass =
  "bg-hub-accent font-semibold text-hub-accent-fg swiss-active-glow";

/**
 * Shared border-collapsed responsive grid shell for academic selectors
 * (Certificate levels and School grades): crisp 1px outer border and 1px
 * internal dividers via `gap-px bg-hub-border`, sharp rectangular edges,
 * zero horizontal overflow.
 */
export const swissSelectorGridClass =
  "box-border grid w-full gap-px rounded-none border border-hub-border bg-hub-border";

/** Shared base cell button inside a `swissSelectorGridClass` grid. */
export const swissSelectorCellBaseClass = `${swissInsetFocusRing} relative box-border flex min-w-0 items-center justify-center rounded-none transition-colors duration-150 focus-visible:z-20 motion-reduce:transition-none`;

/** Active cell state inside a `swissSelectorGridClass` grid (`z-10` lets glow clear 1px dividers). */
export const swissSelectorCellActiveClass = `z-10 ${swissActiveControlClass}`;

/** Inactive cell state inside a `swissSelectorGridClass` grid. */
export const swissSelectorCellInactiveClass =
  "z-0 bg-hub-surface text-hub-muted hover:bg-hub-surface-hover hover:text-hub-text";

/** Flat panel: 1px border on the card surface, sharp 2px corners, no shadow. */
export const swissPanelClass =
  "rounded-[2px] border border-hub-border bg-hub-surface";

/** Flat panel with the standard inner padding, used for Studio cards. */
export const swissCardClass = `${swissPanelClass} p-4 sm:p-5`;

/**
 * Uppercase mono label for codes, counts, durations and timestamps. Size and
 * tracking stay at the call site so utilities never fight each other.
 */
export const swissMonoClass = "font-mono leading-none uppercase tabular-nums";

/** Small uppercase field label above an input or select. */
export const swissLabelClass =
  "block text-[10px] font-medium tracking-[0.14em] text-hub-muted uppercase";

/** Crisp single-line field: charcoal well, 1px border, accent border on focus. */
const swissFieldBase =
  "w-full rounded-[2px] border border-hub-border bg-hub-bg transition-colors duration-150 placeholder:text-hub-muted/60 focus:border-hub-accent focus:outline-none disabled:cursor-not-allowed disabled:opacity-50";

export const swissInputClass = `${swissFieldBase} min-h-[40px] px-3 py-2 text-sm text-hub-text`;

export const swissSelectClass = `${swissInputClass} pr-8`;

/** Dense variant for the coordinate-editor panels and palette rows. */
export const swissCompactInputClass = `${swissFieldBase} min-h-[32px] px-2 py-1 text-xs text-hub-text`;

/** Accordion / list row button: full width, mono meta, accent hover. */
export const swissRowButtonClass =
  "flex min-h-[36px] w-full items-center gap-2 rounded-[2px] px-2 py-1.5 text-left text-sm text-hub-text transition-colors duration-150 hover:bg-hub-surface-hover";

/** Dense sub-panel used inside Studio editor columns. */
export const swissSubPanelClass =
  "rounded-[2px] border border-hub-border bg-hub-bg p-3";

/** High-contrast status tags: 1px border, flat tint, mono uppercase text. */
export const swissTagClass =
  "inline-flex items-center rounded-[2px] border px-1.5 py-0.5 font-mono text-[10px] leading-none tracking-[0.08em] uppercase";

export const swissTagAccentClass = `${swissTagClass} border-hub-accent/60 bg-hub-accent/10 text-hub-accent`;

/** Semantic success / correct-answer tag: stays emerald regardless of category theme. */
export const swissTagSuccessClass = `${swissTagClass} border-emerald-500/60 bg-emerald-500/10 text-emerald-300`;

export const swissTagMutedClass = `${swissTagClass} border-hub-border bg-hub-bg text-hub-muted`;

export const swissTagWarnClass = `${swissTagClass} border-amber-400/60 bg-amber-400/10 text-amber-300`;

export const swissTagDangerClass = `${swissTagClass} border-rose-500/60 bg-rose-500/10 text-rose-300`;

/** Table header cell / body cell with 1px horizontal dividers. */
export const swissThClass =
  "border-b border-hub-border px-3 py-2 text-left font-mono text-[10px] font-medium tracking-[0.14em] text-hub-muted uppercase";

export const swissTdClass =
  "border-b border-hub-border px-3 py-2 align-top text-sm text-hub-text";
