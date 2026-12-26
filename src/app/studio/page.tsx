import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import StudioDashboard from "@/components/studio/StudioDashboard";
import StudioTopBar from "@/components/studio/StudioTopBar";
import { getAuthenticatedTeacherReadOnly } from "@/lib/server/studioAuth";

export const metadata: Metadata = {
  title: "Teacher Studio",
};

/**
 * Resolves the session per request inside <Suspense>. `connection()` keeps the
 * cookie check out of the prefetch/prerender pass so the static shell renders.
 */
async function StudioGate() {
  await connection();

  const teacher = await getAuthenticatedTeacherReadOnly();
  if (!teacher) redirect("/studio/login");

  return <StudioDashboard />;
}

/** Boot screen: same shell and topbar so the backdrop never flashes. */
function StudioLoading() {
  return (
    <div className="studio-shell flex min-h-screen flex-1 flex-col">
      <StudioTopBar />
      <main className="flex flex-1 items-center justify-center px-4 py-16">
        <p className="font-mono text-[11px] tracking-[0.16em] text-hub-muted uppercase">
          Đang tải Teacher Studio…
        </p>
      </main>
    </div>
  );
}

export default function StudioPage() {
  return (
    <Suspense fallback={<StudioLoading />}>
      <StudioGate />
    </Suspense>
  );
}
