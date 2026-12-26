export const CATALOG_PAGE_SIZE = 6;

export interface CatalogPaginationResult<T> {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  pageItems: T[];
  showPagination: boolean;
  startIndex: number;
  endIndex: number;
}

/**
 * Paginates an already-filtered examination catalog with stable ordering and
 * strict clamping so removed items or narrowing filters never leave an empty
 * or out-of-range page when valid content exists.
 */
export function paginateCatalog<T extends { id: string }>(
  items: readonly T[],
  requestedPage: number,
  pageSize: number = CATALOG_PAGE_SIZE,
): CatalogPaginationResult<T> {
  const safePageSize = Math.max(1, Math.trunc(pageSize));
  const sorted = [...items].sort((a, b) => a.id.localeCompare(b.id));
  const totalItems = sorted.length;
  const totalPages = totalItems === 0 ? 1 : Math.ceil(totalItems / safePageSize);
  const parsedRequested = Number.isFinite(requestedPage)
    ? Math.trunc(requestedPage)
    : 1;
  const currentPage = Math.min(Math.max(1, parsedRequested), totalPages);
  const offset = (currentPage - 1) * safePageSize;
  const pageItems = sorted.slice(offset, offset + safePageSize);

  return {
    currentPage,
    totalPages,
    totalItems,
    pageSize: safePageSize,
    pageItems,
    showPagination: totalItems > safePageSize,
    startIndex: totalItems === 0 ? 0 : offset + 1,
    endIndex: offset + pageItems.length,
  };
}

export type PaginationToken = number | "ellipsis";

/**
 * Produces compact page buttons for pagination bars. Uses ellipses for large
 * catalogs (`totalPages > 7`) so mobile and desktop rows stay clean.
 */
export function buildPaginationRange(
  currentPage: number,
  totalPages: number,
): PaginationToken[] {
  const safeTotal = Math.max(1, Math.trunc(totalPages));
  const safeCurrent = Math.min(Math.max(1, Math.trunc(currentPage)), safeTotal);

  if (safeTotal <= 7) {
    return Array.from({ length: safeTotal }, (_, idx) => idx + 1);
  }

  const tokens: PaginationToken[] = [1];
  const windowStart = Math.max(2, safeCurrent - 1);
  const windowEnd = Math.min(safeTotal - 1, safeCurrent + 1);

  if (windowStart > 2) {
    tokens.push("ellipsis");
  }
  for (let p = windowStart; p <= windowEnd; p += 1) {
    tokens.push(p);
  }
  if (windowEnd < safeTotal - 1) {
    tokens.push("ellipsis");
  }
  tokens.push(safeTotal);

  return tokens;
}
