import type { NumberedQuestion } from "@/lib/partLayout";
import type { ImageSize } from "@/types/exam";

/** Shared book page drawn once beside every row that reads from it. */
export interface PagePicture {
  path: string;
  /** Natural size of the original page; lets the frame reserve space. */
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
 * `imagePath`. A run without any own `imageCrop` reads the whole page, so the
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
    // Every question with its own crop reads its own region: no page needed.
    if (run.items.every(({ question }) => question.imageCrop)) {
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
