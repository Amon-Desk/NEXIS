"use client";

import { useMemo, useState } from "react";
import {
  swissCardClass,
  swissFocusRing,
  swissMonoClass,
  swissRowButtonClass,
} from "@/components/ui/swissStyles";
import { CERTIFICATE_LEVELS } from "@/lib/category";
import type { ExamFileSummary } from "@/lib/studioClient";
import type { LevelId } from "@/types/exam";

/** Known level display order; any extra level returned by the API is appended dynamically. */
const KNOWN_LEVEL_ORDER: readonly string[] = [
  ...CERTIFICATE_LEVELS.map((item) => item.id),
  "school",
];

interface TreeTest {
  key: string;
  level: LevelId;
  id: string;
  label: string;
  order: number;
}

interface TreeBook {
  key: string;
  label: string;
  tests: TreeTest[];
}

interface TreeFolder {
  key: string;
  level: LevelId;
  books: TreeBook[];
  loose: TreeTest[];
}

/**
 * Reads the book and test numbers from an exam title. Matches:
 * - "Cambridge Pre A1 Starters 1 - Test 1"
 * - "Movers 1 - Test 1: ..."
 * - "KET 1 (2020) - Test 1"
 */
function parseBookTest(title: string): { book: number; test: number } | null {
  const match =
    /\bbook\s*(\d+)\D{0,12}\btest\s*(\d+)\b/i.exec(title) ??
    /(\d+)\s*(?:\(\d{4}\))?\s*[-–—:]?\s*\btest\s*(\d+)\b/i.exec(title);
  if (!match) return null;
  return { book: Number(match[1]), test: Number(match[2]) };
}

/** Groups the flat exam list into level -> book -> test folders dynamically. */
function buildTree(files: ExamFileSummary[]): TreeFolder[] {
  const presentLevels = new Set<string>(files.map((file) => file.level));
  const orderedLevels: LevelId[] = [
    ...(KNOWN_LEVEL_ORDER.filter((lvl) => presentLevels.has(lvl)) as LevelId[]),
    ...([...presentLevels]
      .filter((lvl) => !KNOWN_LEVEL_ORDER.includes(lvl))
      .sort() as LevelId[]),
  ];

  return orderedLevels.map((level) => {
    const books = new Map<number, TreeTest[]>();
    const loose: TreeTest[] = [];

    for (const file of files) {
      if (file.level !== level) continue;
      const key = `${file.level}:${file.id}`;
      const parsed = parseBookTest(file.title);
      if (!parsed) {
        // Unknown title shape: keep the exam directly under its level folder.
        loose.push({ key, level, id: file.id, label: file.id, order: 0 });
        continue;
      }
      const tests = books.get(parsed.book) ?? [];
      tests.push({
        key,
        level,
        id: file.id,
        label: `Đề ${parsed.test}`,
        order: parsed.test,
      });
      books.set(parsed.book, tests);
    }

    const bookNodes: TreeBook[] = [...books.entries()]
      .sort(([left], [right]) => left - right)
      .map(([book, tests]) => ({
        key: `book:${level}:${book}`,
        label: `Sách ${book}`,
        tests: [...tests].sort((left, right) => left.order - right.order),
      }));
    loose.sort((left, right) => left.id.localeCompare(right.id));

    return { key: `level:${level}`, level, books: bookNodes, loose };
  });
}

interface ExamFileTreeProps {
  files: ExamFileSummary[];
  /** Selected exam as `level:id`, matching the editor's `selectedFile`. */
  selectedFile: string;
  onSelect: (level: LevelId, id: string) => void;
}

/** Collapsible exam tree built purely from the `/api/studio/exams` response. */
export default function ExamFileTree({
  files,
  selectedFile,
  onSelect,
}: ExamFileTreeProps) {
  const folders = useMemo(() => buildTree(files), [files]);
  // Folders stay open by default so the selected test is always visible.
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());

  function toggle(key: string) {
    setCollapsed((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  return (
    <nav aria-label="Thư mục đề thi" className={`${swissCardClass} space-y-3`}>
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-hub-text">Thư mục đề thi</h3>
        <p className="text-xs text-hub-muted">
          Mở thư mục và chọn một đề để chỉnh toạ độ.
        </p>
      </div>

      {folders.length === 0 ? (
        <p className="py-2 text-xs text-hub-muted">Chưa có đề thi.</p>
      ) : (
        <ul className="space-y-1">
          {folders.map((folder) => {
            const open = !collapsed.has(folder.key);
            const total =
              folder.loose.length +
              folder.books.reduce((sum, book) => sum + book.tests.length, 0);
            return (
              <li key={folder.key}>
                <FolderButton
                  label={folder.level}
                  count={total}
                  open={open}
                  onClick={() => toggle(folder.key)}
                />
                {open && (
                  <ul className="mt-1 space-y-1 border-l border-hub-border pl-3">
                    {total === 0 && (
                      <li className="px-2 py-1 text-xs text-hub-muted">
                        Chưa có đề
                      </li>
                    )}
                    {folder.books.map((book) => {
                      const bookOpen = !collapsed.has(book.key);
                      return (
                        <li key={book.key}>
                          <FolderButton
                            label={book.label}
                            count={book.tests.length}
                            open={bookOpen}
                            onClick={() => toggle(book.key)}
                          />
                          {bookOpen && (
                            <ul className="mt-1 space-y-1 border-l border-hub-border pl-3">
                              {book.tests.map((test) => (
                                <TestButton
                                  key={test.key}
                                  test={test}
                                  selected={test.key === selectedFile}
                                  onSelect={onSelect}
                                />
                              ))}
                            </ul>
                          )}
                        </li>
                      );
                    })}
                    {folder.loose.map((test) => (
                      <TestButton
                        key={test.key}
                        test={test}
                        selected={test.key === selectedFile}
                        onSelect={onSelect}
                      />
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </nav>
  );
}

interface FolderButtonProps {
  label: string;
  count: number;
  open: boolean;
  onClick: () => void;
}

function FolderButton({ label, count, open, onClick }: FolderButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      className={`${swissRowButtonClass} font-medium ${swissFocusRing}`}
    >
      <span aria-hidden="true" className="w-3 shrink-0 text-xs text-hub-muted">
        {open ? "▾" : "▸"}
      </span>
      <span className="truncate">{label}</span>
      <span className={`ml-auto shrink-0 text-[10px] text-hub-muted ${swissMonoClass}`}>
        {count}
      </span>
    </button>
  );
}

interface TestButtonProps {
  test: TreeTest;
  selected: boolean;
  onSelect: (level: LevelId, id: string) => void;
}

function TestButton({ test, selected, onSelect }: TestButtonProps) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(test.level, test.id)}
        aria-current={selected ? "true" : undefined}
        title={`${test.level}/${test.id}`}
        className={`flex min-h-[36px] w-full items-center rounded-[2px] border px-2 py-1.5 text-left text-sm transition-colors duration-150 ${swissFocusRing} ${
          selected
            ? "border-hub-accent bg-hub-accent/10 text-hub-text"
            : "border-transparent text-hub-muted hover:border-hub-border hover:bg-hub-surface-hover hover:text-hub-text"
        }`}
      >
        <span className="truncate">{test.label}</span>
      </button>
    </li>
  );
}
