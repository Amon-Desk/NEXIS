import type { Metadata } from "next";
import HubView from "@/components/hub/HubView";
import { LEVELS, getAllCatalogs, getSchoolCatalog } from "@/lib/catalog";

export const metadata: Metadata = {
  title: { absolute: "NEXIS HUB — English Practice" },
  description:
    "Practice exams and build your vocabulary across Starters, Movers, Flyers, KET, PET, IELTS, and School grades 1–12.",
};

export default async function HubPage() {
  const [catalogs, schoolCatalog] = await Promise.all([
    getAllCatalogs(),
    getSchoolCatalog(),
  ]);

  // Open on the first certificate level that actually has exams, so the first
  // screen of the hub shows real cards instead of an empty state.
  const defaultLevel =
    LEVELS.find((level) => (catalogs[level.id]?.length ?? 0) > 0)?.id ??
    "movers";

  return (
    <HubView
      levels={LEVELS}
      catalogs={catalogs}
      schoolCatalog={schoolCatalog}
      defaultLevel={defaultLevel}
    />
  );
}
