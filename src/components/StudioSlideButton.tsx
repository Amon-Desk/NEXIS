"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import SlideActionButton from "@/components/SlideActionButton";

/**
 * "Slide to unlock" shortcut to Teacher Studio. Drag the thumb past 80% of the
 * compact track, or press Enter / Space / End on it, to navigate to `/studio`.
 * Uses the flat Hub tone so it matches the Studio palette.
 */
export default function StudioSlideButton() {
  const router = useRouter();

  const openStudio = useCallback(() => {
    router.push("/studio");
  }, [router]);

  return (
    <SlideActionButton
      label="Mở Studio"
      groupLabel="Lối tắt vào Teacher Studio"
      thumbLabel="Kéo sang phải hoặc nhấn Enter để mở Teacher Studio"
      thumbTitle="Kéo sang phải để mở Teacher Studio"
      widthClass="w-24"
      tone="swiss"
      onComplete={openStudio}
    />
  );
}
