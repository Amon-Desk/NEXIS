import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import StudioDashboard from "@/components/studio/StudioDashboard";
import { getSession } from "@/lib/server/auth";

export const metadata: Metadata = {
  title: "Teacher Studio",
};

/**
 * Resolves the session per request inside <Suspense>. `connection()` keeps the
 * cookie check out of the prefetch/prerender pass so the static shell renders.
 */
async function StudioGate() {
  await connection();

  const session = await getSession();
  if (!session) redirect("/studio/login");

  return <StudioDashboard />;
}

function StudioLoading() {
  return (
    <p className="py-10 text-center text-sm text-zinc-400">
      Đang tải Teacher Studio...
    </p>
  );
}

export default function StudioPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 sm:py-12">
      <Suspense fallback={<StudioLoading />}>
        <StudioGate />
      </Suspense>
    </main>
  );
}
