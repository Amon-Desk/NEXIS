"use client";

import { useLocale } from "@/components/shared/LocaleContext";
import {
  swissActiveControlClass,
  swissFocusRing,
  swissMonoClass,
} from "@/components/ui/swissStyles";
import { buildPaginationRange } from "@/lib/catalogPagination";

interface CatalogPaginationProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
}

/**
 * Compact Swiss-industrial pagination bar shown below the 6-card exam grid.
 * Automatically hidden when the filtered catalog contains 6 exams or fewer.
 */
export default function CatalogPagination({
  currentPage,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
}: CatalogPaginationProps) {
  const { t } = useLocale();

  if (totalItems <= pageSize || totalPages <= 1) {
    return null;
  }

  const tokens = buildPaginationRange(currentPage, totalPages);
  const isFirst = currentPage <= 1;
  const isLast = currentPage >= totalPages;

  return (
    <nav
      aria-label={t.pagination.navAria}
      className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-hub-border pt-4"
    >
      <p
        className={`${swissMonoClass} text-[11px] tracking-[0.12em] text-hub-muted`}
      >
        {t.pagination.pageIndicator(currentPage, totalPages)}
      </p>

      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          disabled={isFirst}
          onClick={() => onPageChange(currentPage - 1)}
          aria-label={t.pagination.previous}
          title={t.pagination.previous}
          className={`inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-none border border-hub-border bg-hub-surface px-2.5 font-mono text-xs text-hub-text transition-colors duration-150 hover:border-hub-accent hover:text-hub-accent disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-hub-border disabled:hover:text-hub-text ${swissFocusRing}`}
        >
          <span aria-hidden="true">‹</span>
        </button>

        {tokens.map((token, idx) =>
          token === "ellipsis" ? (
            <span
              key={`ellipsis-${idx}`}
              aria-hidden="true"
              className="inline-flex min-h-[38px] min-w-[28px] items-center justify-center font-mono text-xs text-hub-muted select-none"
            >
              …
            </span>
          ) : (
            <button
              key={token}
              type="button"
              aria-current={token === currentPage ? "page" : undefined}
              aria-label={t.pagination.goToPageAria(token)}
              onClick={() => onPageChange(token)}
              className={`inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-none border px-2 font-mono text-xs tabular-nums transition-colors duration-150 ${swissFocusRing} ${
                token === currentPage
                  ? `border-hub-accent ${swissActiveControlClass}`
                  : "border-hub-border bg-hub-surface text-hub-muted hover:border-hub-muted/70 hover:text-hub-text"
              }`}
            >
              {token}
            </button>
          ),
        )}

        <button
          type="button"
          disabled={isLast}
          onClick={() => onPageChange(currentPage + 1)}
          aria-label={t.pagination.next}
          title={t.pagination.next}
          className={`inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-none border border-hub-border bg-hub-surface px-2.5 font-mono text-xs text-hub-text transition-colors duration-150 hover:border-hub-accent hover:text-hub-accent disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-hub-border disabled:hover:text-hub-text ${swissFocusRing}`}
        >
          <span aria-hidden="true">›</span>
        </button>
      </div>
    </nav>
  );
}
