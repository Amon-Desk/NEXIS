"use client";

import SlideActionButton from "@/components/SlideActionButton";

interface StudioExitSlideButtonProps {
  /** True while the sign-out request is in flight. */
  busy?: boolean;
  /** Runs once the thumb passes the completion threshold. */
  onComplete: () => void;
}

/**
 * Compact "slide to sign out" control for the Studio header. It is the only
 * sign-out control in the dashboard: the dashboard owns the request and
 * remounts this control (via `key`) when signing out fails, so the thumb
 * always returns to the start.
 */
export default function StudioExitSlideButton({
  busy = false,
  onComplete,
}: StudioExitSlideButtonProps) {
  return (
    <SlideActionButton
      label={busy ? "Đang đăng xuất…" : "Kéo để đăng xuất"}
      groupLabel="Đăng xuất khỏi Teacher Studio"
      thumbLabel="Kéo sang phải hoặc nhấn Enter để đăng xuất"
      thumbTitle="Kéo sang phải để đăng xuất"
      widthClass="w-44"
      tone="swiss"
      busy={busy}
      onComplete={onComplete}
    />
  );
}
