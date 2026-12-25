import Link from "next/link";
import { hubFocusRing, hubMonoClass } from "./hubStyles";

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

        <Link
          href="/studio"
          aria-label="Mở Teacher Studio"
          className={`${hubFocusRing} inline-flex h-9 items-center gap-2 rounded-[2px] border border-hub-border bg-hub-surface px-3 font-mono text-[11px] leading-none tracking-[0.14em] text-hub-muted uppercase transition-colors duration-150 hover:border-hub-accent hover:text-hub-text`}
        >
          Studio
          <span aria-hidden="true" className="text-hub-accent">
            ↗
          </span>
        </Link>
      </div>
    </header>
  );
}
