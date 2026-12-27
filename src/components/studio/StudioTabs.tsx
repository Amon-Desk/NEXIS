"use client";

import SlidingTabs from "@/components/ui/SlidingTabs";
import type { WorkspaceMode } from "@/types/exam";

export type StudioTab =
  | "results"
  | "exams"
  | "vocabulary"
  | "question-bank"
  | "coords"
  | "pipeline"
  | "account";

const EXAM_MODE_TABS: readonly { id: StudioTab; label: string }[] = [
  { id: "results", label: "Kết quả" },
  { id: "exams", label: "Quản lý đề thi" },
  { id: "question-bank", label: "Ngân hàng câu hỏi" },
  { id: "coords", label: "Chỉnh tọa độ" },
  { id: "pipeline", label: "Pipeline & Health" },
  { id: "account", label: "Tài khoản" },
];

const VOCABULARY_MODE_TABS: readonly { id: StudioTab; label: string }[] = [
  { id: "vocabulary", label: "Quản lý từ vựng" },
  { id: "account", label: "Tài khoản" },
];

interface StudioTabsProps {
  mode: WorkspaceMode;
  active: StudioTab;
  onChange: (tab: StudioTab) => void;
}

/** Tab strip that aligns Studio tabs with the active Assessment or Vocabulary mode. */
export default function StudioTabs({ mode, active, onChange }: StudioTabsProps) {
  const items = mode === "vocabulary" ? VOCABULARY_MODE_TABS : EXAM_MODE_TABS;
  return (
    <SlidingTabs
      items={items}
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
