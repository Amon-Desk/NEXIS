import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import CategoryShell from "@/components/shared/CategoryShell";
import StudioAuthForm from "@/components/studio/StudioAuthForm";
import StudioTopBar from "@/components/studio/StudioTopBar";
import SlideButton from "@/components/ui/SlideButton";
import { swissPanelClass } from "@/components/ui/swissStyles";
import { getSession } from "@/lib/server/auth";

export const metadata: Metadata = {
  title: "Đăng nhập Teacher Studio",
};

/**
 * Resolves the session per request inside <Suspense>; signed-in teachers skip
 * login. `connection()` keeps the cookie check out of the prefetch pass.
 */
async function LoginGate() {
  await connection();

  const session = await getSession();
  if (session) redirect("/studio");

  return <StudioAuthForm />;
}

function LoginLoading() {
  return (
    <p
      className={`${swissPanelClass} px-4 py-10 text-center font-mono text-[11px] tracking-[0.14em] text-hub-muted uppercase`}
    >
      Đang kiểm tra phiên đăng nhập…
    </p>
  );
}

export default function StudioLoginPage() {
  return (
    <CategoryShell className="studio-shell flex min-h-screen flex-1 flex-col">
      <StudioTopBar>
        <SlideButton href="/" variant="secondary" size="sm" arrow="left">
          Về trang chủ
        </SlideButton>
      </StudioTopBar>

      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
        <div className="w-full max-w-md space-y-6">
          <div className="space-y-2 text-center">
            <h1 className="text-xl font-semibold tracking-tight text-hub-text sm:text-2xl">
              Teacher Studio
            </h1>
            <p className="text-sm text-hub-muted">
              Quản lý mã báo cáo, Google Sheets và bài nộp của học viên.
            </p>
          </div>

          <Suspense fallback={<LoginLoading />}>
            <LoginGate />
          </Suspense>
        </div>
      </main>
    </CategoryShell>
  );
}
