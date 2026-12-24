/**
 * Shared sizing for the running exam shell. The chrome is two fixed rows
 * (48px top bar + 36px part bar = 84px); everything else belongs to the test.
 */

/** Row 1 height class: title, mini audio player, progress, timer, submit. */
export const examTopRowClass = "h-12";

/** Row 2 height class: compact part tabs (36px). */
export const examPartRowClass = "h-9";

/**
 * Root of the running exam. Locking the document height here is what keeps the
 * page from growing a second scrollbar next to the exam body.
 */
export const examShellClass = "flex h-dvh w-full flex-col overflow-hidden";

/**
 * Single scroll container for the exam body. `min-h-0` lets it shrink inside the
 * flex column and `overscroll-contain` stops scroll chaining on Android.
 */
export const examBodyClass =
  "min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]";
