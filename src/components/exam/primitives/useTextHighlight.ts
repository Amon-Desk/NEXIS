"use client";

import { useCallback, useRef, useState } from "react";

/**
 * Text Highlight
 *
 * Client-only highlight ranges keyed by passage id. Ranges are ephemeral study
 * marks kept in React state: they are never written to `answers`, never saved
 * in a draft and never submitted. `splitTextSegments` turns plain passage text
 * plus its ranges into ordered, non-overlapping segments ready to render as
 * `<span>` / `<mark>`.
 */

/** One highlighted range of a passage, in character offsets. */
export interface TextHighlight {
  id: string;
  start: number;
  end: number;
  /** Any CSS colour (hex, `rgb()`, `var(--token)`). */
  color: string;
}

/** One ordered piece of passage text, optionally carrying its highlight. */
export interface TextSegment {
  text: string;
  highlight?: TextHighlight;
}

export interface TextHighlightController {
  getHighlights: (passageId: string) => TextHighlight[];
  /** Adds a range and returns its id, or null for an empty/invalid range. */
  addHighlight: (
    passageId: string,
    start: number,
    end: number,
    color?: string,
  ) => string | null;
  removeHighlight: (passageId: string, id: string) => void;
  clearPassage: (passageId: string) => void;
  splitTextSegments: (text: string, ranges: TextHighlight[]) => TextSegment[];
}

/** Soft amber used when the caller does not pick a colour. */
export const DEFAULT_HIGHLIGHT_COLOR = "#fde68a";

function clampOffset(value: number, length: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(0, Math.round(value)), length);
}

/**
 * Splits plain text into ordered, non-overlapping segments. Ranges are clamped
 * to the text, sorted, and any part already claimed by an earlier range is
 * skipped, so oddly nested or overlapping ranges still render in order.
 */
export function splitTextSegments(
  text: string,
  ranges: TextHighlight[],
): TextSegment[] {
  if (text.length === 0) return [];

  const ordered = ranges
    .filter((range) => range.end > range.start)
    .sort((a, b) => a.start - b.start || a.end - b.end);

  const segments: TextSegment[] = [];
  let cursor = 0;

  for (const range of ordered) {
    const start = Math.max(cursor, clampOffset(range.start, text.length));
    const end = Math.max(start, clampOffset(range.end, text.length));
    if (end <= start) continue; // Already covered by an earlier range.
    if (start > cursor) segments.push({ text: text.slice(cursor, start) });
    segments.push({ text: text.slice(start, end), highlight: range });
    cursor = end;
  }

  if (cursor < text.length) segments.push({ text: text.slice(cursor) });
  return segments;
}

export function useTextHighlight(): TextHighlightController {
  const [highlights, setHighlights] = useState<
    Record<string, TextHighlight[]>
  >({});
  const sequenceRef = useRef(0);

  const getHighlights = useCallback(
    (passageId: string): TextHighlight[] => highlights[passageId] ?? [],
    [highlights],
  );

  const addHighlight = useCallback(
    (
      passageId: string,
      start: number,
      end: number,
      color: string = DEFAULT_HIGHLIGHT_COLOR,
    ): string | null => {
      const from = Math.round(Math.min(start, end));
      const to = Math.round(Math.max(start, end));
      if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) {
        return null;
      }
      sequenceRef.current += 1;
      const id = `highlight-${sequenceRef.current}`;
      const highlight: TextHighlight = { id, start: from, end: to, color };
      setHighlights((previous) => ({
        ...previous,
        [passageId]: [...(previous[passageId] ?? []), highlight],
      }));
      return id;
    },
    [],
  );

  const removeHighlight = useCallback((passageId: string, id: string) => {
    setHighlights((previous) => {
      const current = previous[passageId];
      if (!current) return previous;
      const next = current.filter((highlight) => highlight.id !== id);
      if (next.length === current.length) return previous;
      if (next.length > 0) return { ...previous, [passageId]: next };
      const rest = { ...previous };
      delete rest[passageId];
      return rest;
    });
  }, []);

  const clearPassage = useCallback((passageId: string) => {
    setHighlights((previous) => {
      if (!(passageId in previous)) return previous;
      const rest = { ...previous };
      delete rest[passageId];
      return rest;
    });
  }, []);

  return {
    getHighlights,
    addHighlight,
    removeHighlight,
    clearPassage,
    splitTextSegments,
  };
}
