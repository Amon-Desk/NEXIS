"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import SlideActionButton from "@/components/SlideActionButton";

/**
 * "Slide to unlock" shortcut to Teacher Studio. Drag the thumb past 80% of the
 * compact track, or press Enter / Space / End on it, to navigate to `/studio`.
 */
export default function StudioSlideButton() {
  const router = useRouter();

  const openStudio = useCallback(() => {
    router.push("/studio");
  }, [router]);

  return (
    <SlideActionButton
      label="Studio"
      groupLabel="Teacher Studio shortcut"
      thumbLabel="Drag right or press Enter to open Teacher Studio"
      thumbTitle="Drag right to open Teacher Studio"
      widthClass="w-20"
      onComplete={openStudio}
    />
  );
}
