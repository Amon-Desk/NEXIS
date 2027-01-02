interface YlengLogoProps {
  className?: string;
}

/**
 * Geometric 45° Swiss-modular "y" sprout mark for Yleng (G2 + C1 Mirror's Edge palette).
 * Keeps fixed brand blue (#0077D9) and Runner red (#E61E25) leaves while the stem uses
 * `--hub-text` so it stays razor sharp on both light and dark themes.
 */
export default function YlengLogo({ className = "h-5 w-5" }: YlengLogoProps) {
  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <g transform="translate(60 60) scale(1.32) translate(-62 -64)">
        <path
          d="M 60 62 A 30 30 0 0 1 30 32 A 30 30 0 0 1 60 62 Z"
          fill="#0077D9"
        />
        <path
          d="M 60 62 A 36 36 0 0 1 94 28 A 36 36 0 0 1 60 62 Z"
          fill="#E61E25"
        />
        <path
          d="M 54 62 L 60 62 L 60 72 A 28 28 0 0 1 32 100 L 32 94 A 22 22 0 0 0 54 72 Z"
          fill="var(--hub-text, #181C24)"
        />
      </g>
    </svg>
  );
}
