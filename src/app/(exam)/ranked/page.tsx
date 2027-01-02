import type { Metadata } from "next";
import { Suspense } from "react";
import RankedExamShell from "@/components/exam/RankedExamShell";
import SlideButton from "@/components/ui/SlideButton";
import { swissMonoClass, swissPanelClass } from "@/components/ui/swissStyles";
import { isCertificateLevelId } from "@/lib/category";
import { parseSkillScope } from "@/lib/modular/skillScopes";
import { buildSimulacrumScopeKey } from "@/lib/simulacrumAttempt";
import {
  evaluateRankedAvailability,
  type RankedScopeInput,
} from "@/lib/server/modularRuntime";

export const metadata: Metadata = {
  title: "SIMULACRUM",
  description:
    "Yleng SIMULACRUM — randomized exam simulation compiled from verified question banks.",
};

type SearchParamsRecord = Record<string, string | string[] | undefined>;

function readParam(
  params: SearchParamsRecord,
  key: string,
): string | null {
  const raw = params[key];
  if (typeof raw === "string") return raw;
  if (Array.isArray(raw) && typeof raw[0] === "string") return raw[0];
  return null;
}

function parseRankedScope(params: SearchParamsRecord): RankedScopeInput | null {
  const level = readParam(params, "level");
  if (!isCertificateLevelId(level)) return null;
  return { level };
}

async function RankedRoom({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  const resolved = await searchParams;
  const scope = parseRankedScope(resolved);

  if (!scope) {
    return (
      <RankedUnavailable
        title="Invalid SIMULACRUM scope"
        reason="Please select a certificate level from Yleng Hub before starting."
      />
    );
  }

  const skillScope = parseSkillScope(readParam(resolved, "skillScope"));
  const availability = await evaluateRankedAvailability(scope, skillScope);
  if (!availability.available) {
    return (
      <RankedUnavailable
        title="Not available"
        scopeLabel={availability.scopeLabel}
        reason={
          availability.reason ??
          "SIMULACRUM is not currently open for this scope. You can still practice with the fixed exam catalog."
        }
      />
    );
  }

  const attemptIdParam = readParam(resolved, "attempt");
  const launchParam = readParam(resolved, "launch");
  const scopeKey = buildSimulacrumScopeKey(scope, skillScope);

  return (
    <RankedExamShell
      key={`${scopeKey}:${attemptIdParam ?? launchParam ?? "lobby"}`}
      scope={scope}
      skillScope={skillScope}
      availability={availability}
      initialAttemptId={attemptIdParam}
    />
  );
}

function RankedUnavailable({
  title,
  scopeLabel,
  reason,
}: {
  title: string;
  scopeLabel?: string;
  reason: string;
}) {
  return (
    <div
      className="exam-shell flex min-h-screen flex-1 flex-col justify-center px-4 py-10 sm:px-6"
      data-mode="exam"
    >
      <section
        className={`${swissPanelClass} mx-auto flex w-full max-w-lg flex-col items-start gap-4 p-6`}
      >
        <p
          className={`${swissMonoClass} text-[11px] font-semibold tracking-[0.18em] text-hub-accent`}
        >
          SIMULACRUM {scopeLabel ? `· ${scopeLabel}` : ""}
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-hub-text">
          {title}
        </h1>
        <p className="text-sm leading-relaxed text-hub-muted">{reason}</p>
        <SlideButton href="/" variant="secondary" size="md" arrow="left">
          Back to HUB
        </SlideButton>
      </section>
    </div>
  );
}

function RankedLoading() {
  return (
    <p className="mx-auto w-full max-w-lg px-4 py-10 text-sm text-zinc-400 sm:px-6">
      Loading SIMULACRUM room...
    </p>
  );
}

export default function RankedPage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  return (
    <main className="flex w-full flex-1 flex-col">
      <Suspense fallback={<RankedLoading />}>
        <RankedRoom searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
