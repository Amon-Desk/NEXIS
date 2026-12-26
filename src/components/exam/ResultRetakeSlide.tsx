"use client";

import SlideActionButton from "@/components/SlideActionButton";

interface ResultRetakeSlideProps {
  /** Starts a fresh Practice attempt of the exact same fixed exam. */
  onRetake: () => void;
}

/**
 * Practice-only "KÉO ĐỂ LÀM LẠI" (Slide to Retake) control placed beside the
 * "NEXIS // KẾT QUẢ" header on the Practice result screen.
 */
export default function ResultRetakeSlide({
  onRetake,
}: ResultRetakeSlideProps) {
  return (
    <SlideActionButton
      label="KÉO ĐỂ LÀM LẠI"
      groupLabel="Kéo để làm lại / Slide to retake"
      thumbLabel="Kéo sang phải hoặc nhấn Enter để làm lại đề này / Slide to retake"
      thumbTitle="KÉO ĐỂ LÀM LẠI / SLIDE TO RETAKE"
      widthClass="w-44"
      direction="ltr"
      tone="swiss"
      onComplete={onRetake}
    />
  );
}
