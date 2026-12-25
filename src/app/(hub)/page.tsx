import type { Metadata } from "next";
import HubTopBar from "@/components/hub/HubTopBar";
import HubView from "@/components/hub/HubView";
import { LEVELS, getAllCatalogs } from "@/lib/catalog";

export const metadata: Metadata = {
  title: { absolute: "Luyện thi tiếng Anh" },
  description:
    "Chọn cấp độ Starters, Movers, Flyers, KET, PET, IELTS và làm đề thi thử.",
};

export default async function HubPage() {
  const catalogs = await getAllCatalogs();

  // Open on the first level that actually has exams, so the first screen of
  // the hub shows real cards instead of an empty state.
  const defaultLevel =
    LEVELS.find((level) => (catalogs[level.id]?.length ?? 0) > 0)?.id ??
    "movers";

  return (
    <div className="hub-shell flex flex-1 flex-col">
      <HubTopBar />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 py-8 sm:px-6 sm:py-10">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight text-hub-text sm:text-3xl">
            Luyện thi tiếng Anh
          </h1>
          <p className="text-sm text-hub-muted">
            Chọn cấp độ phù hợp và bắt đầu làm đề thi thử.
          </p>
        </div>

        <HubView
          levels={LEVELS}
          catalogs={catalogs}
          defaultLevel={defaultLevel}
        />
      </main>
    </div>
  );
}
