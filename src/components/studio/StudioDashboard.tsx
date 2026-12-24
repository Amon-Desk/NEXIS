"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import StudioCoordinateEditor from "@/components/studio/StudioCoordinateEditor";
import StudioCropEditor from "@/components/studio/StudioCropEditor";
import StudioExitSlideButton from "@/components/studio/StudioExitSlideButton";
import StudioResultsTable from "@/components/studio/StudioResultsTable";
import StudioSettingsCard from "@/components/studio/StudioSettingsCard";
import StudioTabs, { type StudioTab } from "@/components/studio/StudioTabs";
import { cardClass, secondaryButtonClass } from "@/components/ui/styles";
import {
  loadStudioData,
  readApiError,
  STUDIO_NETWORK_ERROR,
  type StudioLoadOutcome,
} from "@/lib/studioClient";
import type { ExamResultRow, TeacherProfile } from "@/lib/types/studio";

const LOGOUT_FALLBACK_ERROR = "Could not sign out. Please try again.";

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

/** Signed-in Teacher Studio view: header, settings card and results table. */
export default function StudioDashboard() {
  const router = useRouter();
  const [loadState, setLoadState] = useState<LoadState>({ phase: "loading" });
  const [results, setResults] = useState<ExamResultRow[]>([]);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  // Bumped after a failed sign-out to remount the slide control, which is the
  // only way to drop its internal thumb offset without an extra effect.
  const [slideKey, setSlideKey] = useState(0);
  const [activeTab, setActiveTab] = useState<StudioTab>("results");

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
    return () => {
      cancelled = true;
    };
  }, [applyOutcome]);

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
      <p className="py-10 text-center text-sm text-zinc-400">
        Loading Teacher Studio...
      </p>
    );
  }

  if (loadState.phase === "error") {
    return (
      <div
        className={`${cardClass} mx-auto w-full max-w-md space-y-4 p-6 text-center`}
      >
        <p role="alert" className="text-sm font-medium text-rose-400">
          {loadState.message}
        </p>
        <button
          type="button"
          onClick={handleRetry}
          className={secondaryButtonClass}
        >
          Try again
        </button>
      </div>
    );
  }

  const { teacher, resultsError } = loadState;

  return (
    <div className="space-y-6">
      <header
        className={`${cardClass} flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6`}
      >
        <div className="space-y-1">
          <p className="text-xs font-semibold tracking-[0.2em] text-emerald-400 uppercase">
            Teacher Studio
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
            {teacher.name}
          </h1>
          <p className="text-sm text-zinc-400">
            {teacher.email} Â· Report code:{" "}
            <span className="font-mono font-semibold tracking-[0.2em] text-emerald-300">
              {teacher.report_code}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 sm:shrink-0">
          <StudioExitSlideButton
            key={slideKey}
            busy={loggingOut}
            onComplete={handleLogout}
          />
          {logoutError && (
            <p role="alert" className="text-xs font-medium text-rose-400">
              {logoutError}
            </p>
          )}
        </div>
      </header>

      <StudioTabs active={activeTab} onChange={setActiveTab} />

      {activeTab === "results" ? (
        <div
          role="tabpanel"
          id="studio-tabpanel-results"
          aria-labelledby="studio-tab-results"
          className="space-y-6"
        >
          <StudioSettingsCard
            teacher={teacher}
            onUpdated={handleTeacherUpdated}
            onDeleted={handleAccountDeleted}
          />

          <StudioResultsTable
            results={results}
            error={resultsError}
            onDeleted={handleResultsDeleted}
          />
        </div>
      ) : activeTab === "coords" ? (
        <div
          role="tabpanel"
          id="studio-tabpanel-coords"
          aria-labelledby="studio-tab-coords"
        >
          <StudioCoordinateEditor />
        </div>
      ) : (
        <div
          role="tabpanel"
          id="studio-tabpanel-crop"
          aria-labelledby="studio-tab-crop"
        >
          <StudioCropEditor />
        </div>
      )}
    </div>
  );
}
