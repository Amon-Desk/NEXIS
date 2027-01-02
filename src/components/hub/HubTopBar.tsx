"use client";

import { useHubTheme } from "@/components/shared/HubThemeContext";
import { useLocale } from "@/components/shared/LocaleContext";
import YlengLogo from "@/components/shared/YlengLogo";
import SlideButton from "@/components/ui/SlideButton";
import { swissFocusRing } from "@/components/ui/swissStyles";
import type {
  CatalogItem,
  CertificateLevelId,
  WorkspaceMode,
} from "@/types/exam";
import HubQuickSearch from "./HubQuickSearch";
import { hubMonoClass } from "./hubStyles";
import LanguageSwitch from "./LanguageSwitch";
import ThemeSwitch from "./ThemeSwitch";
import { useWrongAnswers } from "./useWrongAnswers";

interface HubTopBarProps {
  catalogs?: Record<CertificateLevelId, CatalogItem[]>;
  onSelectLevel?: (level: CertificateLevelId) => void;
  onSelectMode?: (mode: WorkspaceMode) => void;
}

/** Full-width hub bar: mono brand mark left, search + theme + EN|VI + Retry Mistakes + STUDIO right. */
export default function HubTopBar({
  catalogs,
  onSelectLevel,
  onSelectMode,
}: HubTopBarProps) {
  const wrongAnswers = useWrongAnswers();
  const { locale, t } = useLocale();
  const { toggleScenicMode } = useHubTheme();
  const isVi = locale === "vi";

  return (
    <header className="border-b border-hub-border bg-hub-bg">
      <div className="mx-auto flex min-h-14 w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2 sm:h-14 sm:flex-nowrap sm:gap-3 sm:px-6 sm:py-0">
        <p
          className={`${hubMonoClass} inline-flex shrink-0 items-center gap-2 text-[12px] tracking-[0.2em] text-hub-text`}
        >
          <YlengLogo className="h-5 w-5" />
          <span>
            YLENG <span className="text-hub-accent-tertiary">{"//"}</span> HUB
          </span>
        </p>

        <div className="flex flex-wrap items-center justify-end gap-1.5 sm:flex-nowrap sm:gap-2">
          {catalogs && (
            <HubQuickSearch
              catalogs={catalogs}
              onSelectLevel={onSelectLevel}
              onSelectMode={onSelectMode}
              isVietnamese={locale === "vi"}
            />
          )}
          <ThemeSwitch />
          <button
            type="button"
            onClick={toggleScenicMode}
            title={isVi ? "Ngắm cảnh nền" : "Scenic backdrop view"}
            aria-label={isVi ? "Ngắm cảnh nền" : "Scenic backdrop view"}
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-hub-border bg-hub-surface text-hub-muted transition-colors hover:border-hub-accent hover:bg-hub-surface-hover hover:text-hub-accent ${swissFocusRing}`}
          >
            <svg
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-4 w-4"
              aria-hidden="true"
            >
              <path d="M2.5 14.5 7 8.5l3.5 4.2 2.3-2.9 4.7 4.7H2.5Z" />
              <circle cx="13.8" cy="5.8" r="1.7" />
            </svg>
          </button>
          <LanguageSwitch />

          <SlideButton
            href="/review"
            variant="secondary"
            size="sm"
            arrow="right"
            ariaLabel={t.header.retryMistakesAria}
          >
            <span>{t.header.retryMistakes}</span>
            {wrongAnswers.length > 0 && (
              <span className="ml-1 border border-amber-400/50 bg-amber-400/15 px-1.5 py-0.5 font-mono text-[10px] leading-none text-amber-300 tabular-nums">
                {wrongAnswers.length}
              </span>
            )}
          </SlideButton>

          <SlideButton
            href="/studio"
            variant="secondary"
            size="sm"
            arrow="up-right"
            ariaLabel={t.header.studioAria}
          >
            {t.header.studio}
          </SlideButton>
        </div>
      </div>
    </header>
  );
}
