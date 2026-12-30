/**
 * Shared Tailwind class strings for exam controls, tuned for Cambridge YLE,
 * KET, and PET learners with crisp Sans-serif typography and friendly geometry.
 */

export const focusRingClass =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hub-accent focus-visible:ring-offset-2 focus-visible:ring-offset-hub-bg";

export const cardClass =
  "rounded-lg border border-hub-border bg-hub-surface";

export const labelClass =
  "block font-sans text-[11px] font-semibold tracking-[0.06em] text-hub-muted uppercase";

export const inputClass =
  "min-h-[44px] w-full rounded-md border border-hub-border bg-hub-bg px-3.5 py-2 text-base text-hub-text outline-none transition-colors duration-150 placeholder:text-hub-muted/60 focus:border-hub-accent focus:ring-2 focus:ring-hub-accent/25 sm:text-sm";

export const primaryButtonClass = `inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md border border-hub-accent bg-hub-accent px-4 py-2.5 font-sans text-xs font-semibold tracking-[0.04em] text-hub-accent-fg uppercase swiss-active-glow transition-[color,background-color,border-color,transform] duration-150 hover:border-hub-text hover:bg-hub-text active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45 ${focusRingClass}`;

export const secondaryButtonClass = `inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md border border-hub-border bg-hub-surface px-4 py-2.5 font-sans text-xs font-semibold tracking-[0.04em] text-hub-text uppercase transition-colors duration-150 hover:border-hub-accent hover:text-hub-accent active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40 ${focusRingClass}`;

export const dangerButtonClass = `inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md border border-rose-500/60 bg-hub-surface px-4 py-2.5 font-sans text-xs font-semibold tracking-[0.04em] text-rose-300 uppercase transition-colors duration-150 hover:border-rose-400 hover:bg-rose-500/10 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40 ${focusRingClass}`;

export const optionBaseClass =
  "flex min-h-[46px] w-full items-center gap-3 rounded-lg border px-3.5 py-2.5 text-left text-sm transition-colors duration-150 active:translate-y-px";

/** Compact chrome variants used by the running exam's 48px top bar. */
export const compactPrimaryButtonClass = `inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-hub-accent bg-hub-accent px-3 font-sans text-xs font-semibold tracking-[0.03em] whitespace-nowrap text-hub-accent-fg uppercase swiss-active-glow transition-[color,background-color,border-color,transform] duration-150 hover:border-hub-text hover:bg-hub-text active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45 ${focusRingClass}`;

export const compactIconButtonClass = `inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-hub-border bg-hub-surface font-sans text-xs font-semibold text-hub-text transition-colors duration-150 hover:border-hub-accent hover:text-hub-accent active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40 ${focusRingClass}`;

