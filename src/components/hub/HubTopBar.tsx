import SlideButton from "@/components/ui/SlideButton";
import { hubMonoClass } from "./hubStyles";

/** Full-width hub bar: mono brand mark on the left, Teacher Studio on the right. */
export default function HubTopBar() {
  return (
    <header className="border-b border-hub-border bg-hub-bg">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <p
          className={`${hubMonoClass} text-[12px] tracking-[0.2em] text-hub-text`}
        >
          NEXIS <span className="text-hub-accent">//</span> HUB
        </p>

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
    </header>
  );
}
