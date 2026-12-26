"use client";

import { useLocale } from "@/components/shared/LocaleContext";
import SlideActionButton from "@/components/SlideActionButton";

interface ResultRetakeSlideProps {
  onRetake: () => void;
}

export default function ResultRetakeSlide({
  onRetake,
}: ResultRetakeSlideProps) {
  const { t } = useLocale();

  return (
    <SlideActionButton
      label={t.examChrome.retakeSlideLabel}
      groupLabel={t.examChrome.retakeSlideGroup}
      thumbLabel={t.examChrome.retakeSlideThumb}
      thumbTitle={t.examChrome.retakeSlideLabel}
      widthClass="w-44"
      direction="ltr"
      tone="swiss"
      onComplete={onRetake}
    />
  );
}
