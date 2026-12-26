"use client";

import { useLocale } from "@/components/shared/LocaleContext";
import {
  swissActiveControlClass,
  swissInsetFocusRing,
  swissSegmentedTrackClass,
} from "@/components/ui/swissStyles";
import type { HubLocale } from "@/lib/i18n";

const OPTIONS: readonly { id: HubLocale; label: string }[] = [
  { id: "en", label: "EN" },
  { id: "vi", label: "VI" },
];

/**
 * Compact segmented language switch (`EN | VI`) matching NEXIS Swiss controls.
 * Updates interface language immediately without reload or state reset.
 */
export default function LanguageSwitch() {
  const { locale, setLocale, t } = useLocale();

  return (
    <div
      role="group"
      aria-label={t.header.languageGroupAria}
      className={`${swissSegmentedTrackClass} shrink-0`}
    >
      {OPTIONS.map((opt, index) => {
        const active = locale === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={active}
            aria-label={
              opt.id === "en"
                ? t.header.englishOptionAria
                : t.header.vietnameseOptionAria
            }
            onClick={() => setLocale(opt.id)}
            className={`inline-flex h-[34px] min-w-[36px] items-center justify-center rounded-none px-2 font-mono text-[11px] leading-none tracking-[0.08em] uppercase transition-colors duration-150 motion-reduce:transition-none ${swissInsetFocusRing} ${
              index > 0 ? "border-l border-hub-border" : ""
            } ${
              active
                ? swissActiveControlClass
                : "text-hub-muted hover:bg-hub-surface-hover hover:text-hub-text"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
