"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import LevelTabs from "@/components/hub/LevelTabs";
import { useCategoryNav } from "@/components/shared/CategoryContext";
import CategorySwitch from "@/components/shared/CategorySwitch";
import SchoolNav from "@/components/shared/SchoolNav";
import StudioCoordinateEditor from "@/components/studio/StudioCoordinateEditor";
import StudioExamsPanel from "@/components/studio/StudioExamsPanel";
import StudioExitSlideButton from "@/components/studio/StudioExitSlideButton";
import StudioPipelinePanel from "@/components/studio/StudioPipelinePanel";
import StudioResultsTable from "@/components/studio/StudioResultsTable";
import StudioSettingsCard from "@/components/studio/StudioSettingsCard";
import StudioTabs, { type StudioTab } from "@/components/studio/StudioTabs";
import StudioTopBar from "@/components/studio/StudioTopBar";
import SlideButton from "@/components/ui/SlideButton";
import { swissMonoClass, swissPanelClass } from "@/components/ui/swissStyles";
import {
  CERTIFICATE_LEVELS,
  formatSchoolScope,
  isSchoolGrade,
  isSchoolSemester,
  resolveExamCategory,
  schoolBucketKey,
} from "@/lib/category";
import { pad2 } from "@/lib/hubFormat";
import { detectExamLevel, detectSchoolScope } from "@/lib/leaderboardLevel";
import {
  loadExamFiles,
  loadStudioData,
  readApiError,
  STUDIO_NETWORK_ERROR,
  type ExamFileSummary,
  type StudioLoadOutcome,
} from "@/lib/studioClient";
import type { ExamResultRow, TeacherProfile } from "@/lib/types/studio";
import type { CertificateLevelId } from "@/types/exam";

const LOGOUT_FALLBACK_ERROR = "Không đăng xuất được. Vui lòng thử lại.";

/**
 * Leaves the dashboard with a full document load. Unlike `router.replace`, this
 * discards the App Router's client cache, so the signed-in payload (and the
 * stacked thumb of the sign-out control) can never be restored afterwards.
 */
function hardNavigateToLogin() {
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/studio/login");
}

type LoadState =
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | { phase: "ready"; teacher: TeacherProfile; resultsError: string };

/** Signed-in Teacher Studio view: global mode switch, shared nav, settings, results and exam tools. */
export default function StudioDashboard() {
  const router = useRouter();
  const {
    category,
    certificateLevel,
    grade,
    semester,
    setCategory,
    setCertificateLevel,
    setGrade,
    setSemester,
  } = useCategoryNav();

  const [loadState, setLoadState] = useState<LoadState>({ phase: "loading" });
  const [results, setResults] = useState<ExamResultRow[]>([]);
  const [examList, setExamList] = useState<ExamFileSummary[]>([]);
  const [examsLoading, setExamsLoading] = useState(true);
  const [examsError, setExamsError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  // Bumped after a failed sign-out to remount the slide control, which is the
  // only way to drop its internal thumb offset without an extra effect.
  const [slideKey, setSlideKey] = useState(0);
  const [activeTab, setActiveTab] = useState<StudioTab>("results");

  const refreshExams = useCallback(async () => {
    setExamsLoading(true);
    const outcome = await loadExamFiles();
    if (outcome.unauthorized) {
      router.replace("/studio/login");
      return;
    }
    setExamsLoading(false);
    setExamsError(outcome.error);
    setExamList(outcome.exams);
  }, [router]);

  const applyOutcome = useCallback(
    (outcome: StudioLoadOutcome) => {
      if (outcome.kind === "unauthorized") {
        router.replace("/studio/login");
        return;
      }
      if (outcome.kind === "error") {
        setLoadState({ phase: "error", message: outcome.message });
        return;
      }
      setResults(outcome.results);
      setLoadState({
        phase: "ready",
        teacher: outcome.teacher,
        resultsError: outcome.resultsError,
      });
    },
    [router],
  );

  useEffect(() => {
    let cancelled = false;
    void loadStudioData().then((outcome) => {
      if (!cancelled) applyOutcome(outcome);
    });
    void loadExamFiles().then((outcome) => {
      if (cancelled) return;
      if (outcome.unauthorized) {
        router.replace("/studio/login");
        return;
      }
      setExamsLoading(false);
      setExamsError(outcome.error);
      setExamList(outcome.exams);
    });
    return () => {
      cancelled = true;
    };
  }, [applyOutcome, router]);

  const certCounts = useMemo(() => {
    const counts = {} as Record<CertificateLevelId, number>;
    for (const lvl of CERTIFICATE_LEVELS) counts[lvl.id] = 0;
    for (const item of examList) {
      if (resolveExamCategory(item) === "certificate" && item.level in counts) {
        counts[item.level as CertificateLevelId] += 1;
      }
    }
    return counts;
  }, [examList]);

  const schoolBucketCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of examList) {
      if (
        resolveExamCategory(item) === "school" &&
        isSchoolGrade(item.grade) &&
        isSchoolSemester(item.semester)
      ) {
        const key = schoolBucketKey(item.grade, item.semester);
        counts[key] = (counts[key] ?? 0) + 1;
      }
    }
    return counts;
  }, [examList]);

  const scopedExams = useMemo(() => {
    if (category === "school") {
      return examList.filter(
        (item) =>
          resolveExamCategory(item) === "school" &&
          item.grade === grade &&
          item.semester === semester,
      );
    }
    return examList.filter(
      (item) =>
        resolveExamCategory(item) === "certificate" &&
        item.level === certificateLevel,
    );
  }, [examList, category, certificateLevel, grade, semester]);

  const examById = useMemo(
    () => new Map(examList.map((item) => [item.id.toLowerCase(), item])),
    [examList],
  );

  const scopedResults = useMemo(() => {
    return results.filter((row) => {
      const known = examById.get(row.exam_id.toLowerCase());
      if (known) {
        const cat = resolveExamCategory(known);
        if (cat !== category) return false;
        if (category === "school") {
          return known.grade === grade && known.semester === semester;
        }
        return known.level === certificateLevel;
      }

      const school = detectSchoolScope(row.exam_id, row.exam_title);
      if (category === "school") {
        return (
          school !== null &&
          school.grade === grade &&
          school.semester === semester
        );
      }
      if (school) return false;
      const lvl = detectExamLevel(row.exam_id, row.exam_title);
      return lvl === certificateLevel;
    });
  }, [results, examById, category, certificateLevel, grade, semester]);

  const activeScopeLabel =
    category === "school"
      ? formatSchoolScope(grade, semester)
      : (CERTIFICATE_LEVELS.find((l) => l.id === certificateLevel)?.label ??
        certificateLevel);

  // Sign-out state must never outlive the view: a bfcache restore would bring
  // back the busy flag and the parked thumb, so clear both when the page
  // returns (the fresh initial state already covers the first mount).
  useEffect(() => {
    function resetSignOut() {
      setLoggingOut(false);
      setLogoutError("");
      setSlideKey((key) => key + 1);
    }

    window.addEventListener("pageshow", resetSignOut);
    return () => window.removeEventListener("pageshow", resetSignOut);
  }, []);

  async function handleRetry() {
    setLoadState({ phase: "loading" });
    applyOutcome(await loadStudioData());
  }

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    setLogoutError("");

    let signedOut = false;
    try {
      const response = await fetch("/api/studio/logout", { method: "POST" });
      signedOut = response.ok;
      if (!signedOut) {
        setLogoutError(await readApiError(response, LOGOUT_FALLBACK_ERROR));
      }
    } catch {
      setLogoutError(STUDIO_NETWORK_ERROR);
    } finally {
      if (signedOut) {
        hardNavigateToLogin();
      } else {
        // Failed sign-out: release the control so the teacher can slide again.
        setLoggingOut(false);
        setSlideKey((key) => key + 1);
      }
    }
  }

  function handleTeacherUpdated(teacher: TeacherProfile) {
    setLoadState((previous) =>
      previous.phase === "ready" ? { ...previous, teacher } : previous,
    );
  }

  function handleAccountDeleted() {
    // Same hard navigation as signing out: the session cookie is already gone.
    hardNavigateToLogin();
  }

  function handleResultsDeleted(deletedIds: string[]) {
    setResults((previous) =>
      previous.filter((row) => !deletedIds.includes(row.id)),
    );
  }

  if (loadState.phase === "loading") {
    return (
      <div
        className="studio-shell flex min-h-screen flex-1 flex-col"
        data-category={category}
      >
        <StudioTopBar />
        <main className="flex flex-1 items-center justify-center px-4 py-16">
          <p className="font-mono text-[11px] tracking-[0.16em] text-hub-muted uppercase">
            Đang tải Teacher Studio…
          </p>
        </main>
      </div>
    );
  }

  if (loadState.phase === "error") {
    return (
      <div
        className="studio-shell flex min-h-screen flex-1 flex-col"
        data-category={category}
      >
        <StudioTopBar />
        <main className="flex flex-1 items-center justify-center px-4 py-16 sm:px-6">
          <div
            className={`${swissPanelClass} w-full max-w-md space-y-4 p-6 text-center`}
          >
            <p role="alert" className="text-sm leading-relaxed text-rose-300">
              {loadState.message}
            </p>
            <SlideButton
              variant="primary"
              size="md"
              arrow="none"
              onClick={handleRetry}
              className="w-full"
            >
              Thử lại
            </SlideButton>
          </div>
        </main>
      </div>
    );
  }

  const { teacher, resultsError } = loadState;

  return (
    <div
      className="studio-shell flex min-h-screen flex-1 flex-col"
      data-category={category}
    >
      <StudioTopBar
        teacher={{ name: teacher.name, reportCode: teacher.report_code }}
      >
        <StudioExitSlideButton
          key={slideKey}
          busy={loggingOut}
          onComplete={handleLogout}
        />
      </StudioTopBar>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div className="space-y-4">
          <div className="space-y-1.5">
            <h1 className="text-xl font-semibold tracking-tight text-hub-text sm:text-2xl">
              {teacher.name}
            </h1>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-hub-muted">
              <span>{teacher.email}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[11px] tracking-[0.12em] uppercase">
                Mã báo cáo
              </span>
              <span className="font-mono text-[11px] tracking-[0.14em] text-hub-accent tabular-nums">
                {teacher.report_code}
              </span>
            </p>
          </div>

          <CategorySwitch value={category} onChange={setCategory} />
        </div>

        {/* Shared mode-dependent navigation mirroring Hub */}
        <div className="space-y-3">
          <div className="flex items-end justify-between gap-3">
            <p
              className={`${swissMonoClass} text-[11px] tracking-[0.16em] text-hub-muted`}
            >
              Không gian làm việc · {activeScopeLabel}
            </p>
            <p
              className={`${swissMonoClass} text-[11px] tracking-[0.12em] text-hub-muted`}
            >
              {pad2(scopedExams.length)} đề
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
              levels={CERTIFICATE_LEVELS}
              counts={certCounts}
              activeLevel={certificateLevel}
              onSelect={setCertificateLevel}
            />
          )}
        </div>

        {logoutError && (
          <p
            role="alert"
            className="border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[13px] text-rose-300"
          >
            {logoutError}
          </p>
        )}

        <StudioTabs active={activeTab} onChange={setActiveTab} />

        {activeTab === "results" ? (
          <div
            role="tabpanel"
            id="studio-tabpanel-results"
            aria-labelledby="studio-tab-results"
            className="studio-panel-in space-y-5"
          >
            <StudioSettingsCard
              teacher={teacher}
              onUpdated={handleTeacherUpdated}
              onDeleted={handleAccountDeleted}
            />

            <StudioResultsTable
              results={scopedResults}
              error={resultsError}
              onDeleted={handleResultsDeleted}
            />
          </div>
        ) : activeTab === "exams" ? (
          <div
            role="tabpanel"
            id="studio-tabpanel-exams"
            aria-labelledby="studio-tab-exams"
            className="studio-panel-in"
          >
            <StudioExamsPanel
              exams={examList}
              loading={examsLoading}
              error={examsError}
              activeCategory={category}
              activeCertificateLevel={certificateLevel}
              activeGrade={grade}
              activeSemester={semester}
              onRefresh={() => void refreshExams()}
            />
          </div>
        ) : activeTab === "coords" ? (
          <div
            role="tabpanel"
            id="studio-tabpanel-coords"
            aria-labelledby="studio-tab-coords"
            className="studio-panel-in"
          >
            <StudioCoordinateEditor scopedExams={scopedExams} />
          </div>
        ) : activeTab === "pipeline" ? (
          <div
            role="tabpanel"
            id="studio-tabpanel-pipeline"
            aria-labelledby="studio-tab-pipeline"
            className="studio-panel-in"
          >
            <StudioPipelinePanel scopedExams={scopedExams} />
          </div>
        ) : null}
      </main>
    </div>
  );
}
