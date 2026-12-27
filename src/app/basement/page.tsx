import type { Metadata } from "next";
import BasementView from "@/components/basement/BasementView";

export const metadata: Metadata = {
  title: "The Basement",
  robots: { index: false, follow: false, noarchive: true },
};

export default function BasementPage() {
  return <BasementView />;
}
