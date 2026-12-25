"use client";

import type { ReactNode } from "react";
import type { NumberedQuestion } from "@/lib/partLayout";
import type { ImageSize } from "@/types/exam";
import CroppedImage from "./CroppedImage";

/** Shared book page drawn once beside every row that reads from it. */
export interface PagePicture {
  path: string;
  size?: ImageSize;
  zoomable: boolean;
  alt: string;
}

/** Consecutive rows rendered together; a page group keeps its picture left. */
export interface RowSegment {
  key: string;
  /** Present when the run shares one page picture instead of per-row thumbs. */
  page?: PagePicture;
  items: NumberedQuestion[];
}

interface SegmentOptions {
  /** Pictures the surrounding layout already draws, so they never repeat. */
  pinnedPaths?: string[];
}

/** Alt text of a shared page: `… for question 42` or `… for questions 42-45`. */
function pageAlt(items: NumberedQuestion[]): string {
  const first = items[0]?.ordinal ?? 1;
  const last = items[items.length - 1]?.ordinal ?? first;
  const range = first === last ? `question ${first}` : `questions ${first}-${last}`;
  return `Book page for ${range}`;
}

/**
 * Splits the answer rows into consecutive runs of questions sharing one
 * `imagePath`. A run without any per-row picture reads the whole page, so the
 * page is drawn once beside the run instead of once per row.
 */
export function groupPageRows(
  items: NumberedQuestion[],
  options: SegmentOptions = {},
): RowSegment[] {
  const pinned = new Set(options.pinnedPaths ?? []);
  const runs: { path?: string; items: NumberedQuestion[] }[] = [];

  for (const item of items) {
    const path = item.question.imagePath;
    const shared =
      path !== undefined && path !== "" && !pinned.has(path) ? path : undefined;
    const last = runs[runs.length - 1];
    if (last && last.path === shared) {
      last.items.push(item);
      continue;
    }
    runs.push({ path: shared, items: [item] });
  }

  return runs.map((run, index): RowSegment => {
    const { path } = run;
    if (path === undefined) return { key: `rows-${index}`, items: run.items };
    // Single-question unique picture or cropped region stays inline as a row thumb.
    if (
      run.items.length === 1 ||
      run.items.every(({ question }) => question.imageCrop)
    ) {
      return { key: `crops-${index}`, items: run.items };
    }

    const first = run.items[0].question;
    return {
      key: `page-${index}-${path}`,
      page: {
        path,
        size: first.imageSize,
        zoomable: first.zoomable ?? true,
        alt: pageAlt(run.items),
      },
      items: run.items,
    };
  });
}

export interface BookPictureProps {
  path?: string;
  alt: string;
  size?: ImageSize;
  zoomable?: boolean;
}

/** Desktop book page: full column width, tap the picture to zoom. */
export function BookPagePane({
  path,
  alt,
  size,
  zoomable = true,
}: BookPictureProps) {
  if (!path) return null;
  return (
    <CroppedImage
      path={path}
      alt={alt}
      naturalSize={size}
      zoomable={zoomable}
      zoomTrigger="image"
      className="w-full"
    />
  );
}

/** Mobile book page pinned above the sheet; zoom opens from its corner. */
export function PinnedBookStrip({
  path,
  alt,
  size,
  zoomable = true,
  heightClass = "h-[34dvh]",
}: BookPictureProps & { heightClass?: string }) {
  if (!path) return null;
  return (
    <div className="sticky top-0 z-20 -mx-3 border-b border-zinc-800 bg-zinc-950/95 px-3 py-2 backdrop-blur-sm sm:-mx-6 sm:px-6 lg:hidden">
      <div
        className={`mx-auto flex w-full items-center justify-center overflow-hidden ${heightClass}`}
      >
        <CroppedImage
          path={path}
          alt={alt}
          naturalSize={size}
          zoomable={zoomable}
          zoomTrigger="button"
          fit="height"
          className="max-w-full"
        />
      </div>
    </div>
  );
}

interface BookThumbProps {
  path: string;
  size?: ImageSize;
  ordinal: number;
  zoomable?: boolean;
}

/** Small book picture of one row; tap it to open the zoom lightbox. */
export function BookThumb({
  path,
  size,
  ordinal,
  zoomable = true,
}: BookThumbProps) {
  return (
    <div className="w-24 shrink-0 sm:w-28">
      <CroppedImage
        path={path}
        alt={`Picture for question ${ordinal}`}
        naturalSize={size}
        zoomable={zoomable}
        zoomTrigger="image"
        compact
        className="w-full"
      />
    </div>
  );
}

interface BookSplitGroupProps {
  page: PagePicture;
  /** Rows of the group, already wrapped in their sheet card. */
  children: ReactNode;
}

/**
 * Book-first split of one shared page. From `lg` the page stays in the left
 * column of the shared exam grid while its rows scroll on their own in the
 * right column; below that the page pins above the rows so phones still reach
 * the answers. Columns cap at one screen height instead of forcing it, so
 * consecutive shared pages sit next to each other instead of across a screen of
 * blank space.
 */
export function BookSplitGroup({ page, children }: BookSplitGroupProps) {
  return (
    <div>
      <PinnedBookStrip
        path={page.path}
        alt={page.alt}
        size={page.size}
        zoomable={page.zoomable}
        heightClass="h-[32dvh] max-h-[42dvh]"
      />

      <div className="exam-split-grid">
        <div className="hidden lg:block lg:max-h-[calc(100dvh-96px)] lg:min-h-0 lg:min-w-0 lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
          <BookPagePane
            path={page.path}
            alt={page.alt}
            size={page.size}
            zoomable={page.zoomable}
          />
        </div>

        <div className="min-w-0 lg:max-h-[calc(100dvh-96px)] lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
          {children}
        </div>
      </div>
    </div>
  );
}
