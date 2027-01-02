"use client";

import { useMemo, useRef, useState } from "react";
import { useCategoryNav } from "@/components/shared/CategoryContext";
import CategorySwitch from "@/components/shared/CategorySwitch";
import { useHubTheme } from "@/components/shared/HubThemeContext";
import { useLocale } from "@/components/shared/LocaleContext";
import SlideButton from "@/components/ui/SlideButton";
import {
  swissActiveControlClass,
  swissFocusRing,
  swissInputClass,
  swissSegmentedTrackClass,
} from "@/components/ui/swissStyles";
import type { CertificateLevelOption } from "@/lib/category";
import { CATALOG_PAGE_SIZE, paginateCatalog } from "@/lib/catalogPagination";
import { localBestKey } from "@/lib/hubLocal";
import type { SkillScope } from "@/lib/modular/types";
import type { CatalogItem, CertificateLevelId } from "@/types/exam";
import CatalogPagination from "./CatalogPagination";
import ExamCard from "./ExamCard";
import HubTopBar from "./HubTopBar";
import LeaderboardPanel from "./LeaderboardPanel";
import LevelTabs from "./LevelTabs";
import MascotFidget from "./MascotFidget";
import RankedTestPanel from "./RankedTestPanel";
import ScenicModeOverlay from "./ScenicModeOverlay";
import { hubMonoClass, hubPanelClass } from "./hubStyles";
import HubVocabularyView from "./vocab/HubVocabularyView";
import { useHubNavigationState } from "./useHubNavigationState";
import type { LeaderboardTarget } from "./useLeaderboard";
import { useLocalBest } from "./useLocalBest";

interface HubViewProps {
  levels: readonly CertificateLevelOption[];
  catalogs: Record<CertificateLevelId, CatalogItem[]>;
  defaultLevel?: CertificateLevelId;
}

/**
 * NEXIS HUB landing view:
 * - Two complementary modes within the certificate ecosystem:
 *   `exam` (Thi thử — Jade) and `vocabulary` (Học từ vựng — Copper Orange).
 * - Certificate selector remains visible, consistent, and persistent across modes.
 * - Exam mode: 6-exam paginated Catalog + SIMULACRUM & Leaderboard panels.
 * - Vocabulary mode: Certificate-filtered vocabulary lesson catalog without exam controls.
 */
export default function HubView({
  levels,
  catalogs,
  defaultLevel = "movers",
}: HubViewProps) {
  const { locale, t } = useLocale();
  const { theme, scenicMode } = useHubTheme();
  const {
    mode,
    certificateLevel: storedCertLevel,
    persisted,
    setMode,
    setCertificateLevel,
  } = useCategoryNav();

  const certificateLevel = persisted ? storedCertLevel : defaultLevel;
  const scopeKey = `cert:${certificateLevel}`;

  const {
    scopeState,
    setPage,
    setSearchQuery,
    setStatusFilter,
    setAudioOnly,
    setSelectedTag,
    resetFilters,
  } = useHubNavigationState(scopeKey);

  const [vocabStudyFocused, setVocabStudyFocused] = useState(false);
  const catalogTopRef = useRef<HTMLDivElement | null>(null);
  const localBest = useLocalBest();

  const certCounts = useMemo(() => {
    const result = {} as Record<CertificateLevelId, number>;
    for (const level of levels) {
      result[level.id] = catalogs[level.id]?.length ?? 0;
    }
    return result;
  }, [catalogs, levels]);

  const activeCertOption = levels.find((level) => level.id === certificateLevel);
  const activeCertLabel = activeCertOption?.label ?? certificateLevel;

  const exams = useMemo(
    () => catalogs[certificateLevel] ?? [],
    [catalogs, certificateLevel],
  );

  const jumpTarget = levels.find(
    (level) => level.id !== certificateLevel && (certCounts[level.id] ?? 0) > 0,
  );

  const availableTags = useMemo(() => {
    const tagSet = new Set<string>();
    for (const exam of exams) {
      for (const tag of exam.tags ?? []) {
        const trimmed = tag.trim();
        if (trimmed) tagSet.add(trimmed);
      }
    }
    return [...tagSet].sort((a, b) => a.localeCompare(b));
  }, [exams]);

  const { searchQuery, statusFilter, audioOnly, selectedTag, page } = scopeState;
  const activeTag = availableTags.includes(selectedTag) ? selectedTag : "";

  const filteredExams = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return exams.filter((exam) => {
      if (query) {
        const matchesTitle = exam.title.toLowerCase().includes(query);
        const matchesId = exam.id.toLowerCase().includes(query);
        if (!matchesTitle && !matchesId) return false;
      }

      const isDone = localBest[localBestKey(exam.level, exam.id)] !== undefined;
      if (statusFilter === "done" && !isDone) return false;
      if (statusFilter === "todo" && isDone) return false;

      if (audioOnly && !exam.hasAudio) return false;

      if (activeTag && !(exam.tags ?? []).includes(activeTag)) return false;

      return true;
    });
  }, [exams, searchQuery, statusFilter, audioOnly, activeTag, localBest]);

  // Completion statistics always reflect the entire filtered collection, never
  // just the 6 visible cards on the active page.
  const completedCount = useMemo(() => {
    let count = 0;
    for (const exam of filteredExams) {
      if (localBest[localBestKey(exam.level, exam.id)] !== undefined) {
        count += 1;
      }
    }
    return count;
  }, [filteredExams, localBest]);

  const progressPct =
    filteredExams.length > 0
      ? Math.round((completedCount / filteredExams.length) * 100)
      : 0;

  const pagination = useMemo(
    () => paginateCatalog(filteredExams, page, CATALOG_PAGE_SIZE),
    [filteredExams, page],
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    statusFilter !== "all" ||
    audioOnly ||
    activeTag !== "";

  const leaderboardTarget: LeaderboardTarget = useMemo(
    () => ({ level: certificateLevel }),
    [certificateLevel],
  );

  const simulacrumTargetKey = `certificate:${certificateLevel}`;

  const [skillChoice, setSkillChoice] = useState<{
    targetKey: string;
    scope: SkillScope;
  }>({ targetKey: simulacrumTargetKey, scope: "full" });

  const selectedSkillScope: SkillScope =
    skillChoice.targetKey === simulacrumTargetKey ? skillChoice.scope : "full";

  function handleSkillScopeChange(nextScope: SkillScope) {
    setSkillChoice({ targetKey: simulacrumTargetKey, scope: nextScope });
  }

  const isFocusedStudy = mode === "vocabulary" && vocabStudyFocused;

  function handleModeChange(nextMode: "exam" | "vocabulary") {
    setVocabStudyFocused(false);
    setMode(nextMode);
  }

  function handlePageChange(nextPage: number) {
    setPage(nextPage);
    if (catalogTopRef.current) {
      catalogTopRef.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }

  return (
    <div
      className="hub-shell flex flex-1 flex-col"
      data-mode={mode}
      data-hub-theme={theme}
    >
      <div
        aria-hidden={scenicMode || undefined}
        className={`flex flex-1 flex-col transition-all duration-500 ease-out ${
          scenicMode
            ? "pointer-events-none scale-[0.985] opacity-0"
            : "scale-100 opacity-100"
        }`}
      >
      <HubTopBar
        catalogs={catalogs}
        onSelectLevel={setCertificateLevel}
        onSelectMode={handleModeChange}
      />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-7 sm:gap-8 sm:px-6 sm:py-10">
        {!isFocusedStudy && (
          <div className="hub-enter space-y-4">
            <div className="space-y-2">
              <h1 className="font-sans text-[28px] leading-[1.2] font-bold tracking-[-0.02em] text-hub-text uppercase sm:text-[36px] lg:text-[42px]">
                {t.hero.heading}
              </h1>
              <p className="text-sm leading-relaxed text-hub-muted">
                {t.hero.subtitle}
              </p>
            </div>

            <CategorySwitch
              value={mode}
              onChange={handleModeChange}
              locale={locale}
            />
          </div>
        )}

        {mode === "exam" ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
            <div className="hub-enter hub-enter-d1 flex min-w-0 flex-col gap-5 lg:col-span-8">
              <LevelTabs
                levels={levels}
                counts={certCounts}
                activeLevel={certificateLevel}
                onSelect={setCertificateLevel}
                locale={locale}
              />

              <section
                aria-label={t.catalog.sectionAria}
                className="flex min-w-0 flex-col gap-4"
              >
                <div
                  ref={catalogTopRef}
                  id="hub-catalog-top"
                  className="flex scroll-mt-4 flex-wrap items-end justify-between gap-3"
                >
                  <h2
                    className={`${hubMonoClass} text-[11px] tracking-[0.16em] text-hub-muted`}
                  >
                    {t.catalog.headingPrefix} · {activeCertLabel}
                  </h2>
                  <p
                    className={`${hubMonoClass} text-[11px] tracking-[0.12em] text-hub-muted`}
                  >
                    {t.catalog.examsCompleted(
                      completedCount,
                      filteredExams.length,
                    )}
                  </p>
                </div>

                {filteredExams.length > 0 && (
                  <div
                    role="progressbar"
                    aria-valuenow={completedCount}
                    aria-valuemin={0}
                    aria-valuemax={filteredExams.length}
                    aria-label={t.catalog.progressAria(activeCertLabel)}
                    className="h-1.5 w-full overflow-hidden rounded-full bg-hub-border"
                  >
                    <div
                      className="h-full rounded-full bg-hub-accent hub-accent-grad swiss-active-glow transition-[width] duration-200"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                )}

                {exams.length > 0 && (
                  <div
                    aria-label={t.catalog.searchAndFilterAria}
                    className={`${hubPanelClass} flex flex-col gap-2.5 p-2.5 sm:p-3`}
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <div className="relative min-w-0 flex-1">
                        <input
                          type="search"
                          value={searchQuery}
                          onChange={(event) =>
                            setSearchQuery(event.target.value)
                          }
                          placeholder={t.catalog.searchPlaceholder}
                          aria-label={t.catalog.searchAria}
                          className={`${swissInputClass} !min-h-[34px] !py-1 pr-7 text-xs`}
                        />
                        {searchQuery && (
                          <button
                            type="button"
                            onClick={() => setSearchQuery("")}
                            aria-label={t.catalog.clearSearchAria}
                            className={`absolute top-1/2 right-1.5 -translate-y-1/2 px-1 font-mono text-xs text-hub-muted hover:text-hub-text ${swissFocusRing}`}
                          >
                            ×
                          </button>
                        )}
                      </div>

                      <div
                        role="group"
                        aria-label={t.catalog.statusFilterAria}
                        className={`${swissSegmentedTrackClass} shrink-0`}
                      >
                        {(
                          [
                            { id: "all", label: t.catalog.filterAll },
                            { id: "todo", label: t.catalog.filterTodo },
                            { id: "done", label: t.catalog.filterDone },
                          ] as const
                        ).map((option) => {
                          const active = statusFilter === option.id;
                          return (
                            <button
                              key={option.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() => setStatusFilter(option.id)}
                              className={`inline-flex h-[32px] flex-1 items-center justify-center rounded-lg px-2.5 font-mono text-[11px] whitespace-nowrap transition-colors duration-150 sm:flex-initial ${swissFocusRing} ${
                                active
                                  ? swissActiveControlClass
                                  : "text-hub-muted hover:bg-hub-surface-hover hover:text-hub-text"
                              }`}
                            >
                              {option.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        aria-pressed={audioOnly}
                        onClick={() => setAudioOnly(!audioOnly)}
                        className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 font-mono text-[11px] transition-colors duration-150 ${swissFocusRing} ${
                          audioOnly
                            ? "hub-tertiary-pill font-medium"
                            : "border-hub-border bg-hub-bg text-hub-muted hover:border-hub-accent-tertiary/60 hover:text-hub-accent-tertiary"
                        }`}
                      >
                        <span>{t.catalog.hasAudio}</span>
                      </button>

                      {availableTags.length > 0 && (
                        <select
                          aria-label={t.catalog.topicFilterAria}
                          value={activeTag}
                          onChange={(event) =>
                            setSelectedTag(event.target.value)
                          }
                          className={`h-7 rounded-lg border border-hub-border bg-hub-bg px-2 font-mono text-[11px] text-hub-text outline-none focus:border-hub-accent ${swissFocusRing}`}
                        >
                          <option value="">{t.catalog.allTags}</option>
                          {availableTags.map((tag) => (
                            <option key={tag} value={tag}>
                              {tag}
                            </option>
                          ))}
                        </select>
                      )}

                      {hasActiveFilters && (
                        <button
                          type="button"
                          onClick={resetFilters}
                          className={`ml-auto font-mono text-[11px] text-hub-muted underline-offset-2 hover:text-hub-text hover:underline ${swissFocusRing}`}
                        >
                          {t.catalog.resetFilters(
                            filteredExams.length,
                            exams.length,
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {pagination.pageItems.length > 0 ? (
                  <>
                    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {pagination.pageItems.map((exam) => (
                        <li key={exam.id} className="relative">
                          <ExamCard
                            exam={exam}
                            best={
                              localBest[localBestKey(exam.level, exam.id)] ??
                              null
                            }
                          />
                        </li>
                      ))}
                    </ul>

                    <CatalogPagination
                      currentPage={pagination.currentPage}
                      totalPages={pagination.totalPages}
                      totalItems={pagination.totalItems}
                      pageSize={pagination.pageSize}
                      onPageChange={handlePageChange}
                    />
                  </>
                ) : exams.length > 0 ? (
                  <div
                    className={`${hubPanelClass} flex flex-col items-start gap-2 border-dashed px-5 py-8`}
                  >
                    <p className="text-sm text-hub-text">
                      {t.catalog.noFilterMatches}
                    </p>
                    <button
                      type="button"
                      onClick={resetFilters}
                      className={`border border-hub-border bg-hub-bg px-3 py-1.5 font-mono text-xs text-hub-accent hover:border-hub-accent ${swissFocusRing}`}
                    >
                      {t.catalog.clearFilters}
                    </button>
                  </div>
                ) : (
                  <div
                    className={`${hubPanelClass} flex flex-col items-start gap-3 border-dashed px-5 py-8`}
                  >
                    <p
                      className={`${hubMonoClass} text-[11px] tracking-[0.16em] text-hub-muted`}
                    >
                      {t.catalog.emptyCertHeading}
                    </p>
                    <p className="text-sm text-hub-text">
                      {t.catalog.emptyCertTitle(activeCertLabel)}
                    </p>
                    <p className="text-xs text-hub-muted">
                      {t.catalog.emptyCertBody}
                    </p>

                    {jumpTarget && (
                      <SlideButton
                        variant="secondary"
                        size="md"
                        onClick={() => setCertificateLevel(jumpTarget.id)}
                        className="mt-1"
                      >
                        {t.catalog.viewOtherLevel(jumpTarget.label)}
                      </SlideButton>
                    )}
                  </div>
                )}
              </section>
            </div>

            <div className="flex min-w-0 flex-col gap-6 lg:col-span-4">
              <RankedTestPanel
                target={leaderboardTarget}
                scopeLabel={activeCertLabel}
                skillScope={selectedSkillScope}
                onSkillScopeChange={handleSkillScopeChange}
              />
              <LeaderboardPanel
                target={leaderboardTarget}
                scopeLabel={activeCertLabel}
                skillScope={selectedSkillScope}
                onSkillScopeChange={handleSkillScopeChange}
              />
            </div>
          </div>
        ) : (
          <div className="flex min-w-0 flex-col gap-5">
            {!isFocusedStudy && (
              <LevelTabs
                levels={levels}
                activeLevel={certificateLevel}
                onSelect={setCertificateLevel}
                locale={locale}
              />
            )}

            <HubVocabularyView
              certificateLevel={certificateLevel}
              scopeLabel={activeCertLabel}
              onFocusedActivityChange={setVocabStudyFocused}
            />
          </div>
        )}
      </main>
      </div>
      {!isFocusedStudy && !scenicMode && <MascotFidget />}
      {scenicMode && <ScenicModeOverlay />}
    </div>
  );
}
