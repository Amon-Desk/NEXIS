"use client";

import type { ReactNode } from "react";
import { BookPagePane, PinnedBookStrip } from "./BookPage";
import type { PagePicture } from "./pageSegments";

interface BookSplitGroupProps {
  page: PagePicture;
  /** Rows of the group, already wrapped in their sheet card. */
  children: ReactNode;
}

/**
 * Book-first split of one shared page. From `lg` the page stays in the left
 * column (55%) while its rows scroll on their own in the right column (45%);
 * below that the page pins above the rows so phones still reach the answers.
 * Columns cap at one screen height instead of forcing it, so consecutive
 * shared pages sit next to each other instead of across a screen of blank
 * space, and the answer column never drops below 280px.
 */
export default function BookSplitGroup({ page, children }: BookSplitGroupProps) {
  return (
    <div>
      <PinnedBookStrip
        path={page.path}
        alt={page.alt}
        size={page.size}
        zoomable={page.zoomable}
        heightClass="h-[32dvh] max-h-[42dvh]"
      />

      <div className="lg:grid lg:grid-cols-[minmax(0,55fr)_minmax(280px,45fr)] lg:items-start lg:gap-4">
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
