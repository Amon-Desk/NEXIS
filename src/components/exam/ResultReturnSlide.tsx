"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import SlideActionButton from "@/components/SlideActionButton";

/**
 * "Quay lại trang chủ" control for the top of the result screen. The thumb
 * starts on the right edge and is dragged leftwards past 80% of the track (or
 * activated with Enter / Space / End) to navigate to the home page.
 */
export default function ResultReturnSlide() {
  const router = useRouter();

  const goHome = useCallback(() => {
    router.push("/");
  }, [router]);

  return (
    <SlideActionButton
      label="Quay lại trang chủ"
      groupLabel="Quay lại trang chủ"
      thumbLabel="Kéo sang trái hoặc nhấn Enter để quay lại trang chủ"
      thumbTitle="Kéo sang trái để quay lại trang chủ"
      widthClass="w-48"
      direction="rtl"
      tone="swiss"
      onComplete={goHome}
    />
  );
}
