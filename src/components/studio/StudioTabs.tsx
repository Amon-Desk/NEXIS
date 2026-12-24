"use client";

import { focusRingClass } from "@/components/ui/styles";

export type StudioTab = "results" | "coords" | "crop";

const TABS: readonly { id: StudioTab; label: string }[] = [
  { id: "results", label: "Kết quả" },
  { id: "coords", label: "Chỉnh toạ độ" },
  { id: "crop", label: "Cắt ảnh" },
];

interface StudioTabsProps {
  active: StudioTab;
  onChange: (tab: StudioTab) => void;
}

/** Tab strip that switches the Studio between results, coordinates and crops. */
export default function StudioTabs({ active, onChange }: StudioTabsProps) {
  return (
    <div
      role="tablist"
      aria-label="Khu vực Teacher Studio"
      className="flex flex-wrap gap-2 border-b border-zinc-800 pb-3"
    >
      {TABS.map((tab) => {
        const selected = active === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`studio-tab-${tab.id}`}
            aria-selected={selected}
            aria-controls={`studio-tabpanel-${tab.id}`}
            onClick={() => onChange(tab.id)}
            className={`min-h-[44px] rounded-lg border px-4 py-2 text-sm font-medium transition ${focusRingClass} ${
              selected
                ? "border-emerald-400 bg-emerald-600/20 text-emerald-200"
                : "border-zinc-700 text-zinc-300 hover:border-zinc-500"
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
