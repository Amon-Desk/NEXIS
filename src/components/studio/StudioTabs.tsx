"use client";

import SlidingTabs from "@/components/ui/SlidingTabs";

export type StudioTab =
  | "results"
  | "exams"
  | "vocabulary"
  | "question-bank"
  | "coords"
  | "pipeline"
  | "account";

const TABS: readonly { id: StudioTab; label: string }[] = [
  { id: "results", label: "Kết quả" },
  { id: "exams", label: "Quản lý đề thi" },
  { id: "vocabulary", label: "Từ vựng" },
  { id: "question-bank", label: "Ngân hàng câu hỏi" },
  { id: "coords", label: "Chỉnh tọa độ" },
  { id: "pipeline", label: "Pipeline & Health" },
  { id: "account", label: "Tài khoản" },
];

interface StudioTabsProps {
  active: StudioTab;
  onChange: (tab: StudioTab) => void;
}

/** Tab strip that switches the Studio between results and coordinates. */
export default function StudioTabs({ active, onChange }: StudioTabsProps) {
  return (
    <SlidingTabs
      items={TABS}
      value={active}
      onChange={onChange}
      ariaLabel="Khu vực Teacher Studio"
      role="tabs"
      size="md"
      idBase="studio-tab"
      panelId={(id) => `studio-tabpanel-${id}`}
    />
  );
}
