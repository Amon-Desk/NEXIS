import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import StudioAuthForm from "@/components/studio/StudioAuthForm";
import { focusRingClass } from "@/components/ui/styles";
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
    <p className="py-6 text-center text-sm text-zinc-400">
      Đang kiểm tra phiên đăng nhập...
    </p>
  );
}

export default function StudioLoginPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-8 sm:px-6 sm:py-12">
      <header className="space-y-2 text-center">
        <p className="text-xs font-semibold tracking-[0.2em] text-emerald-400 uppercase">
          Teacher Studio
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-100 sm:text-3xl">
          Khu vực giáo viên
        </h1>
        <p className="text-sm text-zinc-400">
          Đăng nhập để quản lý mã báo bài, cài đặt Google Sheets và xem bài nộp
          của học sinh.
        </p>
      </header>

      <Suspense fallback={<LoginLoading />}>
        <LoginGate />
      </Suspense>

      <div className="text-center">
        <Link
          href="/"
          className={`rounded text-sm text-zinc-400 underline-offset-4 hover:text-zinc-200 hover:underline ${focusRingClass}`}
        >
          ← Quay lại trang chủ
        </Link>
      </div>
    </main>
  );
}
