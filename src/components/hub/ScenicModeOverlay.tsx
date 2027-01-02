"use client";

import { useEffect, useState } from "react";
import {
  HUB_MATRIX_UNLOCKED_KEY,
  useHubTheme,
  type HubThemeId,
} from "@/components/shared/HubThemeContext";
import { useLocale } from "@/components/shared/LocaleContext";
import { swissFocusRing } from "@/components/ui/swissStyles";

interface ScenicThemePill {
  id: HubThemeId;
  emoji: string;
  labelVi: string;
  labelEn: string;
  actionVi: string;
  actionEn: string;
}

const SCENIC_THEMES: readonly ScenicThemePill[] = [
  {
    id: "nordic",
    emoji: "🦕",
    labelVi: "Dino",
    labelEn: "Dino",
    actionVi: "Thổi gió",
    actionEn: "Wind gust",
  },
  {
    id: "vice",
    emoji: "🐷",
    labelVi: "Peppy",
    labelEn: "Peppy",
    actionVi: "Tăng tốc",
    actionEn: "Nitro wave",
  },
  {
    id: "cloud9",
    emoji: "☁️",
    labelVi: "Cloudy",
    labelEn: "Cloudy",
    actionVi: "Gọi chim",
    actionEn: "Call bird",
  },
  {
    id: "kitsune",
    emoji: "🦊",
    labelVi: "Kitsune",
    labelEn: "Kitsune",
    actionVi: "Rung hoa",
    actionEn: "Sakura gust",
  },
  {
    id: "matrix",
    emoji: "🦎",
    labelVi: "Gecko",
    labelEn: "Gecko",
    actionVi: "Xung Matrix",
    actionEn: "Matrix surge",
  },
];

function triggerSceneImpulse() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("nexis:bg-impulse"));
  }
}

/**
 * Unobtrusive full-screen Scenic Mode overlay:
 * - Click anywhere on the sky to trigger the active theme's impulse effect.
 * - Press Esc or click Exit to return smoothly to the Hub.
 */
export default function ScenicModeOverlay() {
  const { theme, setTheme, setScenicMode } = useHubTheme();
  const { locale } = useLocale();
  const isVi = locale === "vi";
  const [matrixUnlocked] = useState(() => {
    if (theme === "matrix") return true;
    try {
      return window.localStorage.getItem(HUB_MATRIX_UNLOCKED_KEY) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setScenicMode(false);
      } else if (e.key === " ") {
        e.preventDefault();
        triggerSceneImpulse();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setScenicMode]);

  const visibleThemes = SCENIC_THEMES.filter(
    (item) => item.id !== "matrix" || matrixUnlocked || theme === "matrix",
  );
  const activeMeta =
    SCENIC_THEMES.find((item) => item.id === theme) ?? SCENIC_THEMES[0];

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col items-center justify-end p-5 sm:p-7"
      onClick={triggerSceneImpulse}
      role="region"
      aria-label={isVi ? "Chế độ ngắm cảnh" : "Scenic view mode"}
    >
      {/* Floating minimal dock — stops click propagation so buttons don't double-fire */}
      <div
        className="flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-hub-border/80 bg-hub-surface/75 px-2.5 py-2 shadow-lg backdrop-blur-md transition-opacity duration-300"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-1">
          {visibleThemes.map((item) => {
            const active = item.id === theme;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTheme(item.id)}
                title={isVi ? item.labelVi : item.labelEn}
                className={`inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 font-mono text-[11px] font-medium transition-all ${swissFocusRing} ${
                  active
                    ? "bg-hub-accent text-hub-accent-fg shadow-sm"
                    : "text-hub-muted hover:bg-hub-surface-hover hover:text-hub-text"
                }`}
              >
                <span aria-hidden="true">{item.emoji}</span>
                <span className="hidden sm:inline">
                  {isVi ? item.labelVi : item.labelEn}
                </span>
              </button>
            );
          })}
        </div>

        <span
          aria-hidden="true"
          className="mx-0.5 hidden h-4 w-px bg-hub-border sm:inline-block"
        />

        <button
          type="button"
          onClick={triggerSceneImpulse}
          className={`inline-flex h-8 items-center gap-1.5 rounded-full border border-hub-border bg-hub-bg/60 px-3 font-mono text-[11px] font-medium text-hub-text transition-colors hover:border-hub-accent hover:text-hub-accent ${swissFocusRing}`}
          title={isVi ? "Nhấn bất kỳ đâu trên nền hoặc Space" : "Click sky or press Space"}
        >
          <span aria-hidden="true">✦</span>
          <span>{isVi ? activeMeta.actionVi : activeMeta.actionEn}</span>
        </button>

        <button
          type="button"
          onClick={() => setScenicMode(false)}
          className={`inline-flex h-8 items-center gap-1.5 rounded-full border border-hub-border bg-hub-bg/80 px-3 font-mono text-[11px] font-semibold text-hub-text transition-colors hover:border-hub-accent hover:bg-hub-surface-hover ${swissFocusRing}`}
        >
          <span>{isVi ? "Thoát" : "Exit"}</span>
          <kbd className="rounded border border-hub-border/80 px-1 text-[9px] text-hub-muted">
            ESC
          </kbd>
        </button>
      </div>
    </div>
  );
}
