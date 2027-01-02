"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  HUB_MATRIX_UNLOCKED_KEY,
  useHubTheme,
  type HubThemeId,
} from "@/components/shared/HubThemeContext";
import { swissFocusRing } from "@/components/ui/swissStyles";
import { examCode } from "@/lib/hubFormat";
import type { CatalogItem, CertificateLevelId, WorkspaceMode } from "@/types/exam";

interface HubQuickSearchProps {
  catalogs: Record<CertificateLevelId, CatalogItem[]>;
  onSelectLevel?: (level: CertificateLevelId) => void;
  onSelectMode?: (mode: WorkspaceMode) => void;
  isVietnamese?: boolean;
}

interface SearchEntry {
  id: string;
  group: string;
  title: string;
  subtitle: string;
  badge?: string;
  keywords: string;
  action: () => void;
}

const LEVEL_LABELS: Record<CertificateLevelId, string> = {
  starters: "Starters",
  movers: "Movers",
  flyers: "Flyers",
  ket: "KET",
  pet: "PET",
};

const THEME_ITEMS: readonly { id: HubThemeId; label: string; emoji: string }[] = [
  { id: "nordic", label: "Dino Forest", emoji: "🦕" },
  { id: "vice", label: "Peppy Vice", emoji: "🐷" },
  { id: "matrix", label: "Matrix Legacy", emoji: "🦎" },
  { id: "cloud9", label: "Cloudy Sky", emoji: "☁️" },
  { id: "kitsune", label: "Kitsune Shrine", emoji: "🦊" },
];

export default function HubQuickSearch({
  catalogs,
  onSelectLevel,
  onSelectMode,
  isVietnamese = true,
}: HubQuickSearchProps) {
  const router = useRouter();
  const { theme, setTheme } = useHubTheme();

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((prev) => !prev);
      } else if (event.key === "Escape") {
        setOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActiveIndex(0);
    const id = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  const entries = useMemo<SearchEntry[]>(() => {
    const list: SearchEntry[] = [];

    // 1. All exams across every certificate level
    const examGroup = isVietnamese ? "Đề thi" : "Exams";
    for (const [levelKey, exams] of Object.entries(catalogs) as [
      CertificateLevelId,
      CatalogItem[],
    ][]) {
      const levelLabel = LEVEL_LABELS[levelKey] ?? levelKey;
      for (const exam of exams ?? []) {
        const code = examCode(exam.id);
        const tagsText = (exam.tags ?? []).join(" ");
        list.push({
          id: `exam:${exam.level}:${exam.id}`,
          group: examGroup,
          title: exam.title,
          subtitle: `${levelLabel} · ${code} · ${exam.durationMin}' · ${exam.questionCount}Q`,
          badge: exam.hasAudio ? "Audio" : levelLabel,
          keywords: `${exam.title} ${exam.id} ${code} ${levelLabel} ${tagsText} ${exam.hasAudio ? "audio nghe" : ""}`.toLowerCase(),
          action: () => router.push(`/exam/${exam.level}/${exam.id}`),
        });
      }
    }

    // 2. Quick level jumps
    if (onSelectLevel) {
      const levelGroup = isVietnamese ? "Cấp độ" : "Levels";
      for (const [id, label] of Object.entries(LEVEL_LABELS) as [
        CertificateLevelId,
        string,
      ][]) {
        const count = catalogs[id]?.length ?? 0;
        list.push({
          id: `level:${id}`,
          group: levelGroup,
          title: `${label}`,
          subtitle: isVietnamese ? `Xem ${count} đề thi` : `View ${count} exams`,
          badge: String(count).padStart(2, "0"),
          keywords: `${label} ${id} level cap do`.toLowerCase(),
          action: () => {
            onSelectMode?.("exam");
            onSelectLevel(id);
          },
        });
      }
    }

    // 3. Themes (Dino / Peppy / Cloudy)
    const themeGroup = "Theme";
    for (const item of THEME_ITEMS) {
      list.push({
        id: `theme:${item.id}`,
        group: themeGroup,
        title: `${item.emoji} ${item.label}`,
        subtitle: isVietnamese ? "Đổi giao diện & mascot" : "Switch theme & mascot",
        keywords: `${item.label} ${item.id} theme mau mascot`.toLowerCase(),
        action: () => setTheme(item.id),
      });
    }
    list.push({
      id: "theme:lock-matrix",
      group: themeGroup,
      title: isVietnamese ? "🔒 Khóa Matrix Legacy" : "🔒 Lock Matrix Legacy",
      subtitle: isVietnamese
        ? "Ẩn lại Easter egg để demo kéo giữ 3s"
        : "Re-hide the 3s pull-to-decrypt Easter egg",
      keywords: "lock matrix legacy reset easter egg khoa".toLowerCase(),
      action: () => {
        try {
          window.localStorage.removeItem(HUB_MATRIX_UNLOCKED_KEY);
          window.dispatchEvent(
            new StorageEvent("storage", {
              key: HUB_MATRIX_UNLOCKED_KEY,
              newValue: null,
            }),
          );
        } catch {
          // Ignore blocked storage.
        }
        if (theme === "matrix") {
          setTheme("nordic");
        }
      },
    });

    // 4. Quick pages
    const pageGroup = isVietnamese ? "Điều hướng" : "Navigation";
    if (onSelectMode) {
      list.push({
        id: "mode:exam",
        group: pageGroup,
        title: isVietnamese ? "Thi thử" : "Mock Exams",
        subtitle: isVietnamese ? "Chuyển sang chế độ luyện đề" : "Switch to exam mode",
        keywords: "thi thu exam mock luyen de".toLowerCase(),
        action: () => onSelectMode("exam"),
      });
      list.push({
        id: "mode:vocab",
        group: pageGroup,
        title: isVietnamese ? "Học từ vựng" : "Vocabulary",
        subtitle: isVietnamese ? "Chuyển sang chế độ từ vựng" : "Switch to vocabulary mode",
        keywords: "tu vung vocabulary vocab hoc".toLowerCase(),
        action: () => onSelectMode("vocabulary"),
      });
    }
    list.push({
      id: "nav:review",
      group: pageGroup,
      title: isVietnamese ? "Ôn câu sai" : "Retry Mistakes",
      subtitle: "/review",
      keywords: "on cau sai review mistakes".toLowerCase(),
      action: () => router.push("/review"),
    });
    list.push({
      id: "nav:studio",
      group: pageGroup,
      title: "Teacher Studio",
      subtitle: "/studio",
      keywords: "studio giao vien teacher admin".toLowerCase(),
      action: () => router.push("/studio"),
    });

    return list;
  }, [catalogs, isVietnamese, onSelectLevel, onSelectMode, router, setTheme]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries.slice(0, 10);
    const terms = q.split(/\s+/).filter(Boolean);
    return entries
      .filter((entry) => terms.every((term) => entry.keywords.includes(term)))
      .slice(0, 14);
  }, [entries, query]);

  const safeIndex = results.length > 0 ? Math.min(activeIndex, results.length - 1) : 0;

  function runEntry(entry: SearchEntry) {
    setOpen(false);
    entry.action();
  }

  function handleInputKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (results.length > 0) setActiveIndex((i) => (i + 1) % results.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (results.length > 0)
        setActiveIndex((i) => (i - 1 + results.length) % results.length);
    } else if (event.key === "Enter" && results[safeIndex]) {
      event.preventDefault();
      runEntry(results[safeIndex]);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={isVietnamese ? "Tìm kiếm nhanh (Ctrl+K)" : "Quick search (Ctrl+K)"}
        title={isVietnamese ? "Tìm kiếm nhanh (Ctrl+K)" : "Quick search (Ctrl+K)"}
        className={`inline-flex h-[40px] items-center gap-2 rounded-xl border border-hub-border bg-hub-surface px-3 text-xs text-hub-muted transition-all duration-150 hover:border-hub-accent/70 hover:text-hub-text ${swissFocusRing}`}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-3.5 w-3.5 shrink-0"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <span className="hidden sm:inline">
          {isVietnamese ? "Tìm đề..." : "Search..."}
        </span>
        <kbd className="hidden rounded-md border border-hub-border bg-hub-bg px-1.5 py-0.5 font-mono text-[10px] leading-none text-hub-muted md:inline">
          Ctrl K
        </kbd>
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isVietnamese ? "Tìm kiếm nhanh" : "Quick search"}
          onClick={() => setOpen(false)}
          className="hub-backdrop-in fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-4 pt-[12vh] backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="hub-modal-pop w-full max-w-lg overflow-hidden rounded-2xl border border-hub-border bg-hub-surface shadow-2xl swiss-active-glow"
          >
            {/* Input row */}
            <div className="flex items-center gap-2.5 border-b border-hub-border px-4 py-3">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-4 w-4 shrink-0 text-hub-accent"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={handleInputKeyDown}
                placeholder={
                  isVietnamese
                    ? "Tìm đề thi (mv1-01, Flyers...), cấp độ, theme..."
                    : "Search exams (mv1-01, Flyers...), levels, themes..."
                }
                className="w-full bg-transparent text-sm text-hub-text placeholder:text-hub-muted/70 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-md border border-hub-border bg-hub-bg px-1.5 py-0.5 font-mono text-[10px] text-hub-muted hover:text-hub-text"
              >
                ESC
              </button>
            </div>

            {/* Results */}
            <div className="max-h-[55vh] overflow-y-auto p-2">
              {results.length === 0 ? (
                <p className="px-3 py-8 text-center text-xs text-hub-muted">
                  {isVietnamese
                    ? "Không tìm thấy kết quả phù hợp."
                    : "No matching results found."}
                </p>
              ) : (
                <ul className="space-y-0.5">
                  {results.map((entry, idx) => {
                    const active = idx === safeIndex;
                    return (
                      <li key={entry.id}>
                        <button
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => runEntry(entry)}
                          className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                            active
                              ? "bg-hub-surface-hover text-hub-text ring-1 ring-hub-accent/45"
                              : "text-hub-muted hover:bg-hub-surface-hover hover:text-hub-text"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-hub-text">
                              {entry.title}
                            </div>
                            <div className="truncate font-mono text-[11px] text-hub-muted">
                              {entry.group} · {entry.subtitle}
                            </div>
                          </div>
                          {entry.badge && (
                            <span className="hub-tertiary-pill shrink-0 rounded-lg border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase">
                              {entry.badge}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Footer hint */}
            <div className="flex items-center justify-between border-t border-hub-border bg-hub-bg/60 px-4 py-2 font-mono text-[10px] text-hub-muted">
              <span>↑ ↓ {isVietnamese ? "di chuyển" : "navigate"} · Enter {isVietnamese ? "chọn" : "open"}</span>
              <span>{entries.length} {isVietnamese ? "mục" : "items"}</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
