"use client";

import { useMemo, useState } from "react";
import { useCategoryNav } from "@/components/shared/CategoryContext";
import CategorySwitch from "@/components/shared/CategorySwitch";
import SchoolNav from "@/components/shared/SchoolNav";
import SlideButton from "@/components/ui/SlideButton";
import {
  swissActiveControlClass,
  swissFocusRing,
  swissInputClass,
  swissSegmentedTrackClass,
} from "@/components/ui/swissStyles";
import {
  formatSchoolScope,
  isSchoolGrade,
  isSchoolSemester,
  schoolBucketKey,
  type CertificateLevelOption,
} from "@/lib/category";
import { pad2 } from "@/lib/hubFormat";
import { localBestKey } from "@/lib/hubLocal";
import type { CatalogItem, CertificateLevelId } from "@/types/exam";
import ExamCard from "./ExamCard";
import HubTopBar from "./HubTopBar";
import LeaderboardPanel from "./LeaderboardPanel";
import LevelTabs from "./LevelTabs";
import RankedTestPanel from "./RankedTestPanel";
import { hubMonoClass, hubPanelClass } from "./hubStyles";
import type { LeaderboardTarget } from "./useLeaderboard";
import { useLocalBest } from "./useLocalBest";

interface HubViewProps {
  levels: readonly CertificateLevelOption[];
  catalogs: Record<CertificateLevelId, CatalogItem[]>;
  schoolCatalog: CatalogItem[];
  defaultLevel?: CertificateLevelId;
}

/** Hub landing view: category switcher, level/grade navigation, exam cards and live leaderboard. */
export default function HubView({
  levels,
  catalogs,
  schoolCatalog,
  defaultLevel = "movers",
}: HubViewProps) {
  const {
    category,
    certificateLevel: storedCertLevel,
    grade,
    semester,
    persisted,
    setCategory,
    setCertificateLevel,
    setGrade,
    setSemester,
  } = useCategoryNav();

  const certificateLevel = persisted ? storedCertLevel : defaultLevel;

  const localBest = useLocalBest();

  const certCounts = useMemo(() => {
    const result = {} as Record<CertificateLevelId, number>;
    for (const level of levels) {
      result[level.id] = catalogs[level.id]?.length ?? 0;
    }
    return result;
  }, [catalogs, levels]);

  const schoolBucketCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of schoolCatalog) {
      if (isSchoolGrade(item.grade) && isSchoolSemester(item.semester)) {
        const key = schoolBucketKey(item.grade, item.semester);
        counts[key] = (counts[key] ?? 0) + 1;
      }
    }
    return counts;
  }, [schoolCatalog]);

  const activeCertOption = levels.find((level) => level.id === certificateLevel);
  const activeCertLabel = activeCertOption?.label ?? certificateLevel;
  const activeSchoolLabel = formatSchoolScope(grade, semester);

  const exams = useMemo(() => {
    if (category === "school") {
      return schoolCatalog.filter(
        (item) => item.grade === grade && item.semester === semester,
      );
    }
    return catalogs[certificateLevel] ?? [];
  }, [category, catalogs, certificateLevel, schoolCatalog, grade, semester]);

  const jumpTarget = levels.find(
    (level) => level.id !== certificateLevel && (certCounts[level.id] ?? 0) > 0,
  );

  const scopeLabel =
    category === "school" ? activeSchoolLabel : activeCertLabel;

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "todo" | "done">("all");
  const [audioOnly, setAudioOnly] = useState(false);
  const [selectedTag, setSelectedTag] = useState("");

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

  const activeTag = availableTags.includes(selectedTag) ? selectedTag : "";

  const completedCount = useMemo(() => {
    let count = 0;
    for (const exam of exams) {
      if (localBest[localBestKey(exam.level, exam.id)] !== undefined) {
        count += 1;
      }
    }
    return count;
  }, [exams, localBest]);

  const progressPct =
    exams.length > 0 ? Math.round((completedCount / exams.length) * 100) : 0;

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

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    statusFilter !== "all" ||
    audioOnly ||
    activeTag !== "";

  const leaderboardTarget: LeaderboardTarget = useMemo(
    () =>
      category === "school"
        ? { category: "school", grade, semester }
        : { category: "certificate", level: certificateLevel },
    [category, grade, semester, certificateLevel],
  );

  return (
    <div
      className="hub-shell flex flex-1 flex-col"
      data-category={category}
    >
      <HubTopBar />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 py-8 sm:px-6 sm:py-10">
        <div className="space-y-4">
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight text-hub-text sm:text-3xl">
              Luyện thi tiếng Anh
            </h1>
            <p className="text-sm text-hub-muted">
              {category === "school"
                ? "Chọn khối lớp, học kỳ và bắt đầu ôn luyện đề thi ở trường."
                : "Chọn cấp độ phù hợp và bắt đầu làm đề thi thử."}
            </p>
          </div>

          <CategorySwitch value={category} onChange={setCategory} />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
          <section
            aria-label="Danh sách đề thi"
            className="flex min-w-0 flex-col gap-4 lg:col-span-8"
          >
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2
                className={`${hubMonoClass} text-[11px] tracking-[0.16em] text-hub-muted`}
              >
                Đề thi · {scopeLabel}
              </h2>
              <p
                className={`${hubMonoClass} text-[11px] tracking-[0.12em] text-hub-muted`}
              >
                {pad2(completedCount)} / {pad2(exams.length)} đề đã làm
              </p>
            </div>

            {exams.length > 0 && (
              <div
                role="progressbar"
                aria-valuenow={completedCount}
                aria-valuemin={0}
                aria-valuemax={exams.length}
                aria-label={`Tiến độ hoàn thành ${scopeLabel}`}
                className="h-1 w-full bg-hub-border"
              >
                <div
                  className="h-full bg-hub-accent transition-[width] duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            )}

            {category === "school" ? (
              <SchoolNav
                grade={grade}
                semester={semester}
                onSelectGrade={setGrade}
                onSelectSemester={setSemester}
                bucketCounts={schoolBucketCounts}
              />
            ) : (
              <LevelTabs
                levels={levels}
                counts={certCounts}
                activeLevel={certificateLevel}
                onSelect={setCertificateLevel}
              />
            )}

            {exams.length > 0 && (
              <div
                aria-label="Tìm kiếm và lọc đề thi"
                className={`${hubPanelClass} flex flex-col gap-2.5 p-2.5 sm:p-3`}
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <div className="relative min-w-0 flex-1">
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(event) => setSearchQuery(event.target.value)}
                      placeholder="Tìm theo tên hoặc mã đề (vd: mv1-01)..."
                      aria-label="Tìm kiếm đề thi theo tên hoặc mã đề"
                      className={`${swissInputClass} !min-h-[34px] !py-1 pr-7 text-xs`}
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        aria-label="Xóa từ khóa tìm kiếm"
                        className={`absolute top-1/2 right-1.5 -translate-y-1/2 px-1 font-mono text-xs text-hub-muted hover:text-hub-text ${swissFocusRing}`}
                      >
                        ×
                      </button>
                    )}
                  </div>

                  <div
                    role="group"
                    aria-label="Lọc theo trạng thái hoàn thành"
                    className={`${swissSegmentedTrackClass} shrink-0`}
                  >
                    {(
                      [
                        { id: "all", label: "Tất cả" },
                        { id: "todo", label: "Chưa làm" },
                        { id: "done", label: "Đã làm" },
                      ] as const
                    ).map((option) => {
                      const active = statusFilter === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setStatusFilter(option.id)}
                          className={`inline-flex h-[32px] flex-1 items-center justify-center rounded-none px-2.5 font-mono text-[11px] whitespace-nowrap transition-colors duration-150 sm:flex-initial ${swissFocusRing} ${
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
                    onClick={() => setAudioOnly((prev) => !prev)}
                    className={`inline-flex h-7 items-center gap-1.5 rounded-none border px-2.5 font-mono text-[11px] transition-colors duration-150 ${swissFocusRing} ${
                      audioOnly
                        ? "border-hub-accent bg-hub-accent/15 font-medium text-hub-accent"
                        : "border-hub-border bg-hub-bg text-hub-muted hover:border-hub-muted/60 hover:text-hub-text"
                    }`}
                  >
                    <span>Có Audio</span>
                  </button>

                  {availableTags.length > 0 && (
                    <select
                      aria-label="Lọc theo chủ đề"
                      value={activeTag}
                      onChange={(event) => setSelectedTag(event.target.value)}
                      className={`h-7 rounded-none border border-hub-border bg-hub-bg px-2 font-mono text-[11px] text-hub-text outline-none focus:border-hub-accent ${swissFocusRing}`}
                    >
                      <option value="">Tất cả tag</option>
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
                      onClick={() => {
                        setSearchQuery("");
                        setStatusFilter("all");
                        setAudioOnly(false);
                        setSelectedTag("");
                      }}
                      className={`ml-auto font-mono text-[11px] text-hub-muted underline-offset-2 hover:text-hub-text hover:underline ${swissFocusRing}`}
                    >
                      Đặt lại bộ lọc ({filteredExams.length}/{exams.length})
                    </button>
                  )}
                </div>
              </div>
            )}

            {filteredExams.length > 0 ? (
              <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {filteredExams.map((exam) => (
                  <li key={exam.id} className="relative">
                    <ExamCard
                      exam={exam}
                      best={localBest[localBestKey(exam.level, exam.id)] ?? null}
                    />
                  </li>
                ))}
              </ul>
            ) : exams.length > 0 ? (
              <div
                className={`${hubPanelClass} flex flex-col items-start gap-2 border-dashed px-5 py-8`}
              >
                <p className="text-sm text-hub-text">
                  Không có đề nào khớp với bộ lọc hiện tại.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setStatusFilter("all");
                    setAudioOnly(false);
                    setSelectedTag("");
                  }}
                  className={`border border-hub-border bg-hub-bg px-3 py-1.5 font-mono text-xs text-hub-accent hover:border-hub-accent ${swissFocusRing}`}
                >
                  Xóa bộ lọc
                </button>
              </div>
            ) : category === "school" ? (
              <div
                className={`${hubPanelClass} flex items-center justify-center border-dashed px-5 py-10`}
              >
                <p className="text-sm text-hub-muted">Chưa có đề thi.</p>
              </div>
            ) : (
              <div
                className={`${hubPanelClass} flex flex-col items-start gap-3 border-dashed px-5 py-8`}
              >
                <p
                  className={`${hubMonoClass} text-[11px] tracking-[0.16em] text-hub-muted`}
                >
                  Chưa có đề
                </p>
                <p className="text-sm text-hub-text">
                  Cấp độ {activeCertLabel} chưa có đề nào.
                </p>
                <p className="text-xs text-hub-muted">
                  Đề mới sẽ xuất hiện tại đây khi được thêm vào danh mục.
                </p>

                {jumpTarget && (
                  <SlideButton
                    variant="secondary"
                    size="md"
                    onClick={() => setCertificateLevel(jumpTarget.id)}
                    className="mt-1"
                  >
                    Xem đề {jumpTarget.label}
                  </SlideButton>
                )}
              </div>
            )}
          </section>

          <div className="flex min-w-0 flex-col gap-6 lg:col-span-4">
            <RankedTestPanel
              target={leaderboardTarget}
              scopeLabel={scopeLabel}
            />
            <LeaderboardPanel
              target={leaderboardTarget}
              scopeLabel={scopeLabel}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
