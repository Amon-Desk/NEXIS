import Link from "next/link";
import type { ReactNode } from "react";
import { swissActiveGlowClass } from "@/components/ui/swissStyles";

type SlideButtonVariant = "primary" | "secondary" | "danger";
type SlideButtonSize = "sm" | "md";
type SlideButtonArrow = "right" | "left" | "up-right" | "none";

interface SlideButtonProps {
  children: ReactNode;
  /** Renders a Next.js link instead of a button when set. */
  href?: string;
  variant?: SlideButtonVariant;
  size?: SlideButtonSize;
  /** Glyph after the label; it shifts 4px on hover/focus. */
  arrow?: SlideButtonArrow;
  type?: "button" | "submit";
  disabled?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
  title?: string;
  className?: string;
}

const BASE =
  "group relative inline-flex items-center justify-center overflow-hidden rounded-lg border font-sans font-semibold tracking-[0.04em] whitespace-nowrap uppercase transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hub-accent focus-visible:ring-offset-2 focus-visible:ring-offset-hub-bg active:translate-y-[1px] disabled:cursor-not-allowed disabled:opacity-45 disabled:active:translate-y-0 motion-reduce:transition-none motion-reduce:active:translate-y-0";

const SIZES: Record<SlideButtonSize, string> = {
  sm: "min-h-[36px] px-3 text-[11px] leading-none",
  md: "min-h-[44px] px-5 text-xs",
};

/** Shell + wipe fill per variant: flat fill, accent border, high-contrast flip. */
const VARIANTS: Record<SlideButtonVariant, { shell: string; fill: string }> = {
  primary: {
    shell: `border-hub-accent bg-hub-accent hub-accent-grad font-semibold text-hub-accent-fg ${swissActiveGlowClass}`,
    fill: "bg-hub-text",
  },
  secondary: {
    shell:
      "border-hub-border bg-hub-surface text-hub-text hover:border-hub-accent hover:text-hub-accent-fg",
    fill: "bg-hub-accent",
  },
  danger: {
    shell:
      "border-rose-500/60 bg-hub-surface text-rose-300 hover:border-rose-500 hover:text-white",
    fill: "bg-rose-500",
  },
};

const ARROWS: Record<SlideButtonArrow, string> = {
  right: "→",
  left: "←",
  "up-right": "↗",
  none: "",
};

const ARROW_SHIFT: Record<SlideButtonArrow, string> = {
  right: "group-hover:translate-x-1 group-focus-visible:translate-x-1",
  "up-right": "group-hover:translate-x-1 group-focus-visible:translate-x-1",
  left: "group-hover:-translate-x-1 group-focus-visible:-translate-x-1",
  none: "",
};

/**
 * Sharp-cornered action button with a 160ms left-to-right background wipe,
 * a text contrast flip and 1px press feedback. Pure CSS transitions: no
 * animation library, and every motion effect is disabled under
 * `prefers-reduced-motion`.
 */
export default function SlideButton({
  children,
  href,
  variant = "primary",
  size = "md",
  arrow = "right",
  type = "button",
  disabled = false,
  onClick,
  ariaLabel,
  title,
  className = "",
}: SlideButtonProps) {
  const { shell, fill } = VARIANTS[variant];
  const glyph = ARROWS[arrow];
  const classes = `${BASE} ${SIZES[size]} ${shell} ${className}`.trim();

  const content = (
    <>
      {!disabled && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 -translate-x-full transition-transform duration-[160ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] group-hover:translate-x-0 group-focus-visible:translate-x-0 motion-reduce:transition-none motion-reduce:group-hover:translate-x-[-100%] motion-reduce:group-focus-visible:translate-x-[-100%] ${fill}`}
        />
      )}
      <span className="relative z-10 inline-flex items-center gap-2">
        {glyph && arrow === "left" && (
          <span
            aria-hidden="true"
            className={`inline-block transition-transform duration-150 ease-out motion-reduce:transform-none ${ARROW_SHIFT[arrow]}`}
          >
            {glyph}
          </span>
        )}
        <span>{children}</span>
        {glyph && arrow !== "left" && (
          <span
            aria-hidden="true"
            className={`inline-block transition-transform duration-150 ease-out motion-reduce:transform-none ${ARROW_SHIFT[arrow]}`}
          >
            {glyph}
          </span>
        )}
      </span>
    </>
  );

  if (href !== undefined) {
    return (
      <Link
        href={href}
        aria-label={ariaLabel}
        title={title}
        className={classes}
      >
        {content}
      </Link>
    );
  }

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel}
      title={title}
      className={classes}
    >
      {content}
    </button>
  );
}
