"use client";

import { useMemo } from "react";
import { useCategoryNav } from "@/components/shared/CategoryContext";
import CategorySwitch from "@/components/shared/CategorySwitch";
import SchoolNav from "@/components/shared/SchoolNav";
import SlideButton from "@/components/ui/SlideButton";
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
            <div className="flex items-end justify-between gap-3">
              <h2
                className={`${hubMonoClass} text-[11px] tracking-[0.16em] text-hub-muted`}
              >
                Đề thi · {scopeLabel}
              </h2>
              <p
                className={`${hubMonoClass} text-[11px] tracking-[0.12em] text-hub-muted`}
              >
                {pad2(exams.length)} đề
              </p>
            </div>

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

            {exams.length > 0 ? (
              <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {exams.map((exam) => (
                  <li key={exam.id} className="relative">
                    <ExamCard
                      exam={exam}
                      best={localBest[localBestKey(exam.level, exam.id)] ?? null}
                    />
                  </li>
                ))}
              </ul>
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

          <div className="min-w-0 lg:col-span-4">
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
