"use client";

import { useCallback } from "react";
import { useLocale } from "@/components/shared/LocaleContext";
import SlideActionButton from "@/components/SlideActionButton";

export default function ResultReturnSlide() {
  const { t } = useLocale();

  const goHome = useCallback(() => {
    // Full navigation clears Next.js 16 <Activity> route state so re-opening
    // the same exam from the Hub starts fresh instead of restoring ResultScreen.
    window.location.assign("/");
  }, []);

  return (
    <SlideActionButton
      label={t.examChrome.returnHomeSlideLabel}
      groupLabel={t.examChrome.returnHomeSlideGroup}
      thumbLabel={t.examChrome.returnHomeSlideThumb}
      thumbTitle={t.examChrome.returnHomeSlideThumb}
      widthClass="w-48"
      direction="rtl"
      tone="swiss"
      onComplete={goHome}
    />
  );
}
