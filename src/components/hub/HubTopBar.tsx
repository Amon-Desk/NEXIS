"use client";

import SlideButton from "@/components/ui/SlideButton";
import { hubMonoClass } from "./hubStyles";
import { useWrongAnswers } from "./useWrongAnswers";

/** Full-width hub bar: mono brand mark on the left, Review mistakes + Teacher Studio on the right. */
export default function HubTopBar() {
  const wrongAnswers = useWrongAnswers();

  return (
    <header className="border-b border-hub-border bg-hub-bg">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <p
          className={`${hubMonoClass} text-[12px] tracking-[0.2em] text-hub-text`}
        >
          NEXIS <span className="text-hub-accent">//</span> HUB
        </p>

        <div className="flex items-center gap-2">
          <SlideButton
            href="/review"
            variant="secondary"
            size="sm"
            arrow="right"
            ariaLabel="Mở Luyện lại câu sai"
          >
            <span>Luyện lại câu sai</span>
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
            ariaLabel="Mở Teacher Studio"
          >
            Studio
          </SlideButton>
        </div>
      </div>
    </header>
  );
}
