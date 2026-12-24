/** Class strings shared by the book-first answer sheet. */

/** Sheet card that holds all rows of one section. */
export const sheetClass =
  "overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/90 shadow-lg shadow-black/30";

/** One compact answer row: badge, stem, then the answer control. */
export const rowClass =
  "flex flex-wrap items-center gap-x-2.5 gap-y-2 px-3 py-2.5 sm:flex-nowrap sm:gap-3 sm:px-4";

/** Book-style question stem next to its number badge. */
export const stemClass =
  "min-w-0 flex-1 font-serif text-[15px] leading-6 whitespace-pre-line text-zinc-100";

/** Round question number badge. */
export const numberClass =
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-zinc-700 bg-zinc-950 text-xs font-bold text-emerald-300 tabular-nums";

/** Idle choice button. */
export const optionIdleClass =
  "border-zinc-700 bg-zinc-950/60 text-zinc-100 hover:border-zinc-500 hover:bg-zinc-800/70";

/** Chosen choice button. */
export const optionSelectedClass =
  "border-emerald-400 bg-emerald-500/20 text-emerald-300";

/** Cloze gap box rendered inline in a passage. */
export const gapInputClass =
  "inline-block w-28 min-h-[40px] rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1 align-baseline text-[15px] text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30 sm:w-32";
