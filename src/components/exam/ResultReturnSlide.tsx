"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { useLocale } from "@/components/shared/LocaleContext";
import SlideActionButton from "@/components/SlideActionButton";

export default function ResultReturnSlide() {
  const router = useRouter();
  const { t } = useLocale();

  const goHome = useCallback(() => {
    router.push("/");
  }, [router]);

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
