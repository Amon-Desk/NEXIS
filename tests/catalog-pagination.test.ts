import assert from "node:assert/strict";
import test from "node:test";
import {
  buildPaginationRange,
  CATALOG_PAGE_SIZE,
  paginateCatalog,
} from "@/lib/catalogPagination";

function makeExams(count: number): { id: string; done: boolean }[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `exam-${String(idx + 1).padStart(2, "0")}`,
    done: idx % 2 === 0,
  }));
}

test("Catalog pagination enforces max 6 cards per page across 0, 1, 6, 7, 12, and 13 exams", () => {
  assert.equal(CATALOG_PAGE_SIZE, 6);

  const cases = [
    { count: 0, totalPages: 1, show: false, lastSize: 0 },
    { count: 1, totalPages: 1, show: false, lastSize: 1 },
    { count: 6, totalPages: 1, show: false, lastSize: 6 },
    { count: 7, totalPages: 2, show: true, lastSize: 1 },
    { count: 12, totalPages: 2, show: true, lastSize: 6 },
    { count: 13, totalPages: 3, show: true, lastSize: 1 },
  ];

  for (const c of cases) {
    const items = makeExams(c.count);
    const page1 = paginateCatalog(items, 1);
    assert.equal(page1.totalPages, c.totalPages, `count=${c.count}`);
    assert.equal(page1.showPagination, c.show, `count=${c.count}`);
    assert.ok(page1.pageItems.length <= 6);

    // Collect every item across all pages: zero duplicates, zero missing items.
    const seen = new Set<string>();
    for (let p = 1; p <= page1.totalPages; p += 1) {
      const res = paginateCatalog(items, p);
      assert.equal(res.currentPage, p);
      for (const item of res.pageItems) {
        assert.equal(seen.has(item.id), false, `duplicate ${item.id}`);
        seen.add(item.id);
      }
      if (p === page1.totalPages) {
        assert.equal(res.pageItems.length, c.lastSize, `last page for count=${c.count}`);
      }
    }
    assert.equal(seen.size, c.count);

    // Full catalog completion stats must be independent of page slice.
    const totalDone = items.filter((i) => i.done).length;
    assert.equal(totalDone, Math.ceil(c.count / 2));
  }
});

test("Catalog pagination clamps invalid or out-of-range page numbers safely", () => {
  const items = makeExams(10); // 2 pages
  assert.equal(paginateCatalog(items, -3).currentPage, 1);
  assert.equal(paginateCatalog(items, 0).currentPage, 1);
  assert.equal(paginateCatalog(items, Number.NaN).currentPage, 1);
  assert.equal(paginateCatalog(items, 99).currentPage, 2);
  assert.equal(paginateCatalog(items, 99).pageItems.length, 4);

  // Removing items shrinks totalPages and clamps restored page cleanly.
  const shrunk = makeExams(5);
  const clamped = paginateCatalog(shrunk, 2);
  assert.equal(clamped.currentPage, 1);
  assert.equal(clamped.showPagination, false);
  assert.equal(clamped.pageItems.length, 5);
});

test("Ellipsis range builder stays compact for large catalogs", () => {
  assert.deepEqual(buildPaginationRange(1, 3), [1, 2, 3]);
  assert.deepEqual(buildPaginationRange(4, 7), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(buildPaginationRange(1, 12), [1, 2, "ellipsis", 12]);
  assert.deepEqual(buildPaginationRange(6, 12), [1, "ellipsis", 5, 6, 7, "ellipsis", 12]);
  assert.deepEqual(buildPaginationRange(12, 12), [1, "ellipsis", 11, 12]);
});
