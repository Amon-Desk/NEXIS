"use client";

import SlideActionButton from "@/components/SlideActionButton";

interface StudioExitSlideButtonProps {
  /** True while the sign-out request is in flight. */
  busy?: boolean;
  /** Runs once the thumb passes the completion threshold. */
  onComplete: () => void;
}

/**
 * "Slide to exit" control for the Studio header. It mirrors the hub's
 * {@link StudioSlideButton} and hands the actual sign-out to the dashboard so
 * both logout paths stay identical.
 */
export default function StudioExitSlideButton({
  busy = false,
  onComplete,
}: StudioExitSlideButtonProps) {
  return (
    <SlideActionButton
      label={busy ? "Signing out..." : "Slide to exit"}
      groupLabel="Exit Teacher Studio"
      thumbLabel="Drag right or press Enter to sign out of Teacher Studio"
      thumbTitle="Drag right to sign out"
      widthClass="w-40"
      busy={busy}
      onComplete={onComplete}
    />
  );
}
