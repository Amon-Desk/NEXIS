"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import LevelTabs from "@/components/hub/LevelTabs";
import { useCategoryNav } from "@/components/shared/CategoryContext";
import CategorySwitch from "@/components/shared/CategorySwitch";
import SchoolNav from "@/components/shared/SchoolNav";
import {
  CheckIcon,
  CopyIcon,
  PencilIcon,
} from "@/components/studio/StudioAccountIcons";
import type { AccountFocusRequest } from "@/components/studio/StudioAccountProfilePanel";
import StudioAccountTab from "@/components/studio/StudioAccountTab";
import StudioCoordinateEditor from "@/components/studio/StudioCoordinateEditor";
import StudioExamsPanel from "@/components/studio/StudioExamsPanel";
import StudioExitSlideButton from "@/components/studio/StudioExitSlideButton";
import StudioPipelinePanel from "@/components/studio/StudioPipelinePanel";
import StudioQuestionBankPanel from "@/components/studio/StudioQuestionBankPanel";
import StudioResultsTable from "@/components/studio/StudioResultsTable";
import StudioTabs, { type StudioTab } from "@/components/studio/StudioTabs";
import StudioTopBar from "@/components/studio/StudioTopBar";
import StudioVocabularyPanel from "@/components/studio/StudioVocabularyPanel";
import SlideButton from "@/components/ui/SlideButton";
import {
  swissFocusRing,
  swissMonoClass,
  swissPanelClass,
} from "@/components/ui/swissStyles";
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
function hardNavigateToLogin(deleted = false) {
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(deleted ? "/studio/login?deleted=1" : "/studio/login");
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
    persisted,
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
  const [accountFocus, setAccountFocus] = useState<AccountFocusRequest | null>(
    null,
  );
  const [headerCopied, setHeaderCopied] = useState(false);
  const appliedPrefsRef = useRef(false);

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

      // Apply teacher's saved default workspace preferences on initial load
      // when the browser hasn't explicitly overridden them yet.
      if (!appliedPrefsRef.current && !persisted) {
        appliedPrefsRef.current = true;
        setCategory(outcome.teacher.pref_default_category);
        setCertificateLevel(outcome.teacher.pref_default_cert_level);
        setGrade(outcome.teacher.pref_default_school_grade);
        setSemester(outcome.teacher.pref_default_school_semester);
      }
    },
    [persisted, router, setCategory, setCertificateLevel, setGrade, setSemester],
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
    setResults([]);
    setExamList([]);
    try {
      window.localStorage.removeItem("nexis:category-nav:v1");
    } catch {
      // Ignore blocked storage.
    }
    hardNavigateToLogin(true);
  }

  function handleQuickEdit(field: "name" | "code") {
    setActiveTab("account");
    setAccountFocus((prev) => ({ field, seq: (prev?.seq ?? 0) + 1 }));
  }

  async function handleCopyHeaderCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setHeaderCopied(true);
      window.setTimeout(() => setHeaderCopied(false), 1800);
    } catch {
      // Clipboard API unavailable.
    }
  }

  function handleResultsDeleted(deletedIds: string[]) {
    setResults((previous) =>
      previous.filter((row) => !deletedIds.includes(row.id)),
    );
  }

  function handleResultUpdated(updated: ExamResultRow) {
    setResults((previous) =>
      previous.map((row) => (row.id === updated.id ? updated : row)),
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
        onOpenAccount={() => setActiveTab("account")}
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
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-hub-text sm:text-2xl">
                {teacher.name}
              </h1>
              <button
                type="button"
                onClick={() => handleQuickEdit("name")}
                aria-label="Chỉnh sửa tên giáo viên"
                title="Chỉnh sửa tên giáo viên"
                className={`inline-flex h-7 w-7 items-center justify-center rounded-[2px] border border-hub-border bg-hub-surface text-hub-muted transition-colors hover:border-hub-accent hover:text-hub-text ${swissFocusRing}`}
              >
                <PencilIcon className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[13px] text-hub-muted">
              <span>{teacher.email}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[11px] tracking-[0.12em] uppercase">
                Mã nộp bài
              </span>
              <span className="font-mono text-[11px] font-semibold tracking-[0.16em] text-hub-accent tabular-nums">
                {teacher.report_code}
              </span>
              <button
                type="button"
                onClick={() => handleQuickEdit("code")}
                aria-label="Chỉnh sửa mã nộp bài"
                title="Chỉnh sửa mã nộp bài"
                className={`inline-flex h-6 w-6 items-center justify-center rounded-[2px] border border-hub-border bg-hub-surface text-hub-muted transition-colors hover:border-hub-accent hover:text-hub-text ${swissFocusRing}`}
              >
                <PencilIcon className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => void handleCopyHeaderCode(teacher.report_code)}
                aria-label="Sao chép mã nộp bài"
                title={headerCopied ? "Đã sao chép" : "Sao chép mã nộp bài"}
                className={`inline-flex h-6 items-center gap-1 rounded-[2px] border border-hub-border bg-hub-surface px-1.5 font-mono text-[10px] tracking-[0.08em] text-hub-muted uppercase transition-colors hover:border-hub-accent hover:text-hub-text ${swissFocusRing}`}
              >
                {headerCopied ? (
                  <>
                    <CheckIcon className="h-3 w-3 text-emerald-400" />
                    <span className="text-emerald-400">Đã chép</span>
                  </>
                ) : (
                  <CopyIcon className="h-3 w-3" />
                )}
              </button>
            </div>
          </div>

          {activeTab !== "account" && (
            <CategorySwitch value={category} onChange={setCategory} />
          )}
        </div>

        {/* Shared mode-dependent navigation mirroring Hub (hidden on Account tab) */}
        {activeTab !== "account" && (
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
        )}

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
            <StudioResultsTable
              results={scopedResults}
              error={resultsError}
              onDeleted={handleResultsDeleted}
              onUpdated={handleResultUpdated}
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
        ) : activeTab === "vocabulary" ? (
          <div
            role="tabpanel"
            id="studio-tabpanel-vocabulary"
            aria-labelledby="studio-tab-vocabulary"
            className="studio-panel-in"
          >
            <StudioVocabularyPanel
              category={category}
              certificateLevel={certificateLevel}
              grade={grade}
              semester={semester}
            />
          </div>
        ) : activeTab === "question-bank" ? (
          <div
            role="tabpanel"
            id="studio-tabpanel-question-bank"
            aria-labelledby="studio-tab-question-bank"
            className="studio-panel-in"
          >
            <StudioQuestionBankPanel
              category={category}
              certificateLevel={certificateLevel}
              grade={grade}
              semester={semester}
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
        ) : activeTab === "account" ? (
          <div
            role="tabpanel"
            id="studio-tabpanel-account"
            aria-labelledby="studio-tab-account"
            className="studio-panel-in"
          >
            <StudioAccountTab
              teacher={teacher}
              results={results}
              focusRequest={accountFocus}
              onUpdated={handleTeacherUpdated}
              onDeleted={handleAccountDeleted}
            />
          </div>
        ) : null}
      </main>
    </div>
  );
}
