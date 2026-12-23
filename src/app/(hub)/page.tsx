import type { Metadata } from "next";
import StudioSlideButton from "@/components/StudioSlideButton";
import HubView from "@/components/hub/HubView";
import { LEVELS, getAllCatalogs } from "@/lib/catalog";

export const metadata: Metadata = {
  title: { absolute: "Luyện thi tiếng Anh" },
  description:
    "Chọn cấp độ Starters, Movers, Flyers, KET, PET, IELTS và làm đề thi thử.",
};

export default async function HubPage() {
  const catalogs = await getAllCatalogs();

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 py-8 sm:px-6 sm:py-12">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <p className="text-xs font-semibold tracking-[0.2em] text-emerald-400 uppercase">
            Luyện thi
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-100 sm:text-4xl">
            Luyện thi tiếng Anh
          </h1>
          <p className="text-zinc-400">
            Chọn cấp độ phù hợp và bắt đầu làm đề thi thử.
          </p>
        </div>
        <div className="self-end sm:self-start">
          <StudioSlideButton />
        </div>
      </header>

      <HubView levels={LEVELS} catalogs={catalogs} defaultLevel="movers" />
    </main>
  );
}
