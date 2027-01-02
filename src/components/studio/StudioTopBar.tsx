import type { ReactNode } from "react";
import YlengLogo from "@/components/shared/YlengLogo";
import SlideButton from "@/components/ui/SlideButton";
import {
  swissFocusRing,
  swissMonoClass,
  swissPanelClass,
} from "@/components/ui/swissStyles";

interface StudioTopBarProps {
  /** Teacher name and submission code once the session is loaded. */
  teacher?: { name: string; reportCode: string } | null;
  /** Opens the Account tab when the top-bar identity badge is clicked. */
  onOpenAccount?: () => void;
  /** Right-hand actions, e.g. the sign-out slide control. */
  children?: ReactNode;
}

/** Full-width Studio bar: mono brand mark left, Hub link + teacher badge + actions right. */
export default function StudioTopBar({
  teacher,
  onOpenAccount,
  children,
}: StudioTopBarProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-hub-border bg-hub-bg">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <p
            className={`${swissMonoClass} inline-flex items-center gap-2 text-[12px] tracking-[0.2em] text-hub-text`}
          >
            <YlengLogo className="h-5 w-5" />
            <span>
              YLENG <span className="text-hub-accent">{"//"}</span> STUDIO
            </span>
          </p>
          <SlideButton
            href="/"
            variant="secondary"
            size="sm"
            arrow="left"
            ariaLabel="Quay lại Yleng Hub"
          >
            Hub
          </SlideButton>
        </div>

        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          {teacher &&
            (onOpenAccount ? (
              <button
                type="button"
                onClick={onOpenAccount}
                aria-label="Mở tab Tài khoản"
                title="Mở cài đặt tài khoản"
                className={`${swissPanelClass} hidden min-h-[36px] items-center gap-2 px-2.5 font-mono text-[11px] leading-none transition-colors hover:border-hub-accent sm:inline-flex ${swissFocusRing}`}
              >
                <span className="max-w-[160px] truncate text-hub-text">
                  {teacher.name}
                </span>
                <span aria-hidden="true" className="h-3 w-px bg-hub-border" />
                <span className="tracking-[0.1em] text-hub-accent tabular-nums">
                  {teacher.reportCode}
                </span>
              </button>
            ) : (
              <span
                className={`${swissPanelClass} hidden min-h-[36px] items-center gap-2 px-2.5 font-mono text-[11px] leading-none sm:inline-flex`}
              >
                <span className="max-w-[160px] truncate text-hub-text">
                  {teacher.name}
                </span>
                <span aria-hidden="true" className="h-3 w-px bg-hub-border" />
                <span className="tracking-[0.1em] text-hub-accent tabular-nums">
                  {teacher.reportCode}
                </span>
              </span>
            ))}
          {children}
        </div>
      </div>
    </header>
  );
}
