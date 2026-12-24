/** Shared Tailwind class strings for the dark, tactile UI. */

export const focusRingClass =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950";

export const cardClass =
  "rounded-xl border border-zinc-800 bg-zinc-900/90 shadow-lg shadow-black/30";

export const labelClass = "block text-sm font-medium text-zinc-300";

export const inputClass =
  "min-h-[44px] w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-base text-zinc-100 outline-none transition placeholder:text-zinc-500 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30 sm:text-sm";

export const primaryButtonClass = `inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_2px_0_0_#065f46] transition hover:bg-emerald-500 active:translate-y-px active:shadow-none disabled:cursor-not-allowed disabled:opacity-50 ${focusRingClass}`;

export const secondaryButtonClass = `inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm font-medium text-zinc-200 shadow-[0_2px_0_0_rgba(0,0,0,0.5)] transition hover:border-zinc-600 hover:bg-zinc-800 active:translate-y-px active:shadow-none disabled:cursor-not-allowed disabled:opacity-40 ${focusRingClass}`;

export const dangerButtonClass = `inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-rose-500/60 bg-zinc-900 px-4 py-2.5 text-sm font-medium text-rose-300 shadow-[0_2px_0_0_rgba(0,0,0,0.5)] transition hover:border-rose-400 hover:bg-rose-500/10 active:translate-y-px active:shadow-none disabled:cursor-not-allowed disabled:opacity-40 ${focusRingClass}`;

export const optionBaseClass =
  "flex min-h-[44px] w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition active:translate-y-px";

/** Compact chrome variants used by the running exam's 48px top bar. */
export const compactPrimaryButtonClass = `inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 text-xs font-semibold whitespace-nowrap text-white shadow-[0_2px_0_0_#065f46] transition hover:bg-emerald-500 active:translate-y-px active:shadow-none disabled:cursor-not-allowed disabled:opacity-50 ${focusRingClass}`;

export const compactIconButtonClass = `inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-zinc-700 bg-zinc-900 text-[11px] font-semibold text-zinc-200 transition hover:border-zinc-600 hover:bg-zinc-800 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40 ${focusRingClass}`;

