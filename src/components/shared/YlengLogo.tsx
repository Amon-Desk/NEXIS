interface YlengLogoProps {
  className?: string;
}

/**
 * Stylized 6-petal Ylang-Ylang (Cananga odorata) blossom mark for Yleng.
 * Inherits the active theme's accent colors (`--hub-accent` & `--hub-accent-secondary`)
 * so the flower blooms naturally across Dino, Peppy, Cloudy, and Kitsune themes.
 */
export default function YlengLogo({ className = "h-5 w-5" }: YlengLogoProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {/* 3 outer gracefully curved Ylang-Ylang petals (0°, 120°, 240°) */}
      <g fill="var(--hub-accent)">
        <path d="M16 14.2C14.1 10.6 14.6 5.4 17.5 2.4C18.5 5.9 18.2 10.8 16 14.2Z" />
        <path
          d="M16 14.2C14.1 10.6 14.6 5.4 17.5 2.4C18.5 5.9 18.2 10.8 16 14.2Z"
          transform="rotate(120 16 16)"
        />
        <path
          d="M16 14.2C14.1 10.6 14.6 5.4 17.5 2.4C18.5 5.9 18.2 10.8 16 14.2Z"
          transform="rotate(240 16 16)"
        />
      </g>

      {/* 3 alternating inner curved petals (60°, 180°, 300°) */}
      <g fill="var(--hub-accent-secondary)" fillOpacity="0.88">
        <path
          d="M16 14.5C14.4 11.4 14.8 6.9 17.2 4.3C18.1 7.3 17.9 11.5 16 14.5Z"
          transform="rotate(60 16 16)"
        />
        <path
          d="M16 14.5C14.4 11.4 14.8 6.9 17.2 4.3C18.1 7.3 17.9 11.5 16 14.5Z"
          transform="rotate(180 16 16)"
        />
        <path
          d="M16 14.5C14.4 11.4 14.8 6.9 17.2 4.3C18.1 7.3 17.9 11.5 16 14.5Z"
          transform="rotate(300 16 16)"
        />
      </g>

      {/* Warm glowing stamen core */}
      <circle cx="16" cy="16" r="2.3" fill="var(--hub-text)" />
      <circle cx="16" cy="16" r="1.2" fill="var(--hub-accent)" />
    </svg>
  );
}
