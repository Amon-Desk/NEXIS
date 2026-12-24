"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import StudioExitSlideButton from "@/components/studio/StudioExitSlideButton";
import StudioResultsTable from "@/components/studio/StudioResultsTable";
import StudioSettingsCard from "@/components/studio/StudioSettingsCard";
import { cardClass, secondaryButtonClass } from "@/components/ui/styles";
import { loadStudioData, type StudioLoadOutcome } from "@/lib/studioClient";
import type { ExamResultRow, TeacherProfile } from "@/lib/types/studio";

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

  async function handleRetry() {
    setLoadState({ phase: "loading" });
    applyOutcome(await loadStudioData());
  }

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await fetch("/api/studio/logout", { method: "POST" });
    } catch {
      // Network failure: still send the teacher back to the login screen.
    }
    router.replace("/studio/login");
    router.refresh();
  }

  function handleTeacherUpdated(teacher: TeacherProfile) {
    setLoadState((previous) =>
      previous.phase === "ready" ? { ...previous, teacher } : previous,
    );
  }

  function handleAccountDeleted() {
    router.replace("/studio/login");
    router.refresh();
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
            {teacher.email} · Report code:{" "}
            <span className="font-mono font-semibold tracking-[0.2em] text-emerald-300">
              {teacher.report_code}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 sm:shrink-0">
          <StudioExitSlideButton busy={loggingOut} onComplete={handleLogout} />
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className={secondaryButtonClass}
          >
            {loggingOut ? "Signing out..." : "Sign out"}
          </button>
        </div>
      </header>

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
  );
}
