"use client";

import { Suspense, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useHubTheme, type HubThemeId } from "./HubThemeContext";

/**
 * Full-viewport non-repeating atmospheric corner scenes (zero tiling!).
 * Rendered once inside RootLayout so Hub, Exam, Review, and Studio all share
 * the active mascot's bespoke landscape behind clean readable cards.
 */
export default function ThemeBackdrop() {
  const { theme } = useHubTheme();

  return (
    <Suspense fallback={<ThemeBackdropView theme={theme} animate={false} />}>
      <ThemeBackdropRouteAware theme={theme} />
    </Suspense>
  );
}

function ThemeBackdropRouteAware({ theme }: { theme: HubThemeId }) {
  const pathname = usePathname();
  // Ambient background animations run ONLY on the Hub so exam/review/studio stay distraction-free.
  return <ThemeBackdropView theme={theme} animate={pathname === "/"} />;
}

function ThemeBackdropView({
  theme,
  animate,
}: {
  theme: HubThemeId;
  animate: boolean;
}) {

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {animate && (
        <style>{`
          @keyframes nexisFloatSlow {
            0%, 100% { transform: translateY(0) translateX(0); }
            50% { transform: translateY(-14px) translateX(8px); }
          }
          @keyframes nexisDriftRight {
            0%, 100% { transform: translateX(0); }
            50% { transform: translateX(22px); }
          }
          @keyframes nexisTwinkle {
            0%, 100% { opacity: 0.22; transform: scale(0.88); }
            50% { opacity: 0.78; transform: scale(1.16); }
          }
          @keyframes nexisAuroraShift {
            0%, 100% { transform: translateX(-18px) skewX(-2deg); opacity: 0.82; }
            50% { transform: translateX(22px) skewX(2deg); opacity: 1; }
          }
          @keyframes nexisSakuraFall {
            0% { transform: translate(0, -16px) rotate(0deg); opacity: 0; }
            12% { opacity: 0.65; }
            85% { opacity: 0.55; }
            100% { transform: translate(110px, 920px) rotate(220deg); opacity: 0; }
          }
          @keyframes nexisFireflyRise {
            0% { transform: translateY(0) translateX(0); opacity: 0; }
            20% { opacity: 0.72; }
            80% { opacity: 0.55; }
            100% { transform: translateY(-160px) translateX(26px); opacity: 0; }
          }
          @keyframes nexisSunPulse {
            0%, 100% { opacity: 0.86; }
            50% { opacity: 1; }
          }
          @media (prefers-reduced-motion: reduce) {
            .nexis-bg-anim {
              animation: none !important;
            }
          }
        `}</style>
      )}
      {theme === "nordic" && <NordicForestScene animate={animate} />}
      {theme === "vice" && <ViceCityScene animate={animate} />}
      {theme === "matrix" && <MatrixLegacyScene animate={animate} />}
      {theme === "cloud9" && <CloudySkyScene animate={animate} />}
      {theme === "kitsune" && <KitsuneShrineScene animate={animate} />}
    </div>
  );
}

/** Dino — Lush Emerald Nordic Forest: sweeping green aurora, misty peaks & corner pines. */
function NordicForestScene({ animate }: { animate: boolean }) {
  return (
    <svg
      viewBox="0 0 1440 900"
      preserveAspectRatio="xMidYMax slice"
      className="h-full w-full"
      fill="none"
    >
      <defs>
        <linearGradient id="nf-aurora-1" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#10B981" stopOpacity="0" />
          <stop offset="28%" stopColor="#22C55E" stopOpacity="0.22" />
          <stop offset="60%" stopColor="#34D399" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="nf-aurora-2" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0" />
          <stop offset="42%" stopColor="#34D399" stopOpacity="0.15" />
          <stop offset="76%" stopColor="#10B981" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#A78BFA" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="nf-mtn-far" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#155E4B" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#07130F" stopOpacity="0.1" />
        </linearGradient>
        <linearGradient id="nf-mtn-near" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0F4A38" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#07130F" stopOpacity="0.28" />
        </linearGradient>
      </defs>

      {/* Soft sweeping aurora ribbons across the upper sky */}
      <g
        className="nexis-bg-anim"
        style={
          animate
            ? { animation: "nexisAuroraShift 16s ease-in-out infinite", transformOrigin: "720px 120px" }
            : undefined
        }
      >
        <path
          d="M-80 180 Q240 40 560 150 T1180 90 T1540 160 L1540 0 L-80 0 Z"
          fill="url(#nf-aurora-1)"
        />
        <path
          d="M-60 260 Q320 110 680 210 T1320 120 T1560 220 L1560 40 L-60 40 Z"
          fill="url(#nf-aurora-2)"
        />
      </g>

      {/* Quiet moon & sparse northern stars (non-repeating) */}
      <path
        d="M1248 112a22 22 0 1 0 26 29 17 17 0 0 1-26-29z"
        fill="#A7F3D0"
        fillOpacity="0.2"
      />
      <circle cx="195" cy="118" r="2.2" fill="#A7F3D0" fillOpacity="0.45" />
      <circle cx="342" cy="76" r="1.6" fill="#6EE7B7" fillOpacity="0.35" />
      <circle cx="518" cy="142" r="1.8" fill="#ECFDF5" fillOpacity="0.3" />
      <circle cx="884" cy="88" r="2" fill="#6EE7B7" fillOpacity="0.38" />
      <circle cx="1062" cy="144" r="1.6" fill="#ECFDF5" fillOpacity="0.28" />
      <circle cx="1156" cy="72" r="2.2" fill="#7DD3FC" fillOpacity="0.34" />
      <circle cx="1340" cy="196" r="1.7" fill="#A7F3D0" fillOpacity="0.3" />
      <circle cx="112" cy="246" r="1.8" fill="#6EE7B7" fillOpacity="0.28" />
      <path
        d="M428 110l3 9 9 3-9 3-3 9-3-9-9-3 9-3z"
        fill="#6EE7B7"
        fillOpacity="0.28"
      />
      <path
        d="M994 118l2.2 6.8 6.8 2.2-6.8 2.2-2.2 6.8-2.2-6.8-6.8-2.2 6.8-2.2z"
        fill="#A7F3D0"
        fillOpacity="0.24"
      />

      {/* Misty distant mountain ridge */}
      <path
        d="M-40 900 L-40 720 L140 600 L310 695 L490 565 L690 710 L900 620 L1110 715 L1285 575 L1480 690 L1480 900 Z"
        fill="url(#nf-mtn-far)"
      />
      {/* Closer rolling forest hills */}
      <path
        d="M-40 900 L-40 780 Q210 695 450 805 T960 810 T1480 735 L1480 900 Z"
        fill="url(#nf-mtn-near)"
      />

      {/* Left corner evergreen pine cluster */}
      <g fill="#0A3B2C" fillOpacity="0.72">
        <path d="M58 638 L16 742 H40 L4 838 H112 L76 742 H100 Z" />
        <path d="M142 688 L108 770 H128 L98 852 H186 L156 770 H176 Z" />
        <path d="M214 736 L188 800 H204 L180 868 H248 L224 800 H240 Z" />
      </g>
      <g fill="#16A34A" fillOpacity="0.22">
        <path d="M58 638 L38 690 H58 Z" />
        <path d="M142 688 L124 730 H142 Z" />
      </g>

      {/* Right corner evergreen pine cluster */}
      <g fill="#0A3B2C" fillOpacity="0.72">
        <path d="M1376 620 L1328 738 H1354 L1314 848 H1438 L1398 738 H1424 Z" />
        <path d="M1284 684 L1248 772 H1270 L1238 858 H1330 L1298 772 H1320 Z" />
        <path d="M1206 742 L1182 802 H1196 L1174 868 H1238 L1216 802 H1230 Z" />
      </g>
      <g fill="#22C55E" fillOpacity="0.22">
        <path d="M1376 620 L1398 674 H1376 Z" />
        <path d="M1284 684 L1302 726 H1284 Z" />
      </g>

      {/* Tiny warm cabin silhouette peeking in bottom-left */}
      <g transform="translate(262 798)">
        <path d="M0 32 L18 4 L36 32 Z" fill="#0B2F24" />
        <rect x="6" y="32" width="24" height="18" fill="#0B2F24" />
        <rect
          x="14"
          y="37"
          width="8"
          height="8"
          rx="1.5"
          fill="#FDE68A"
          fillOpacity="0.65"
          className="nexis-bg-anim"
          style={animate ? { animation: "nexisSunPulse 4.5s ease-in-out infinite" } : undefined}
        />
      </g>

      {/* Subtle Hub-only emerald fireflies near forest corners */}
      {animate && (
        <g>
          {[
            { cx: 92, cy: 610, r: 3, dur: "9s", delay: "0s", fill: "#6EE7B7" },
            { cx: 186, cy: 690, r: 2.5, dur: "11s", delay: "-3s", fill: "#A7F3D0" },
            { cx: 292, cy: 760, r: 2.2, dur: "10s", delay: "-6s", fill: "#FDE68A" },
            { cx: 1215, cy: 720, r: 2.6, dur: "12s", delay: "-2s", fill: "#6EE7B7" },
            { cx: 1320, cy: 650, r: 3, dur: "9.5s", delay: "-5s", fill: "#38BDF8" },
            { cx: 1388, cy: 580, r: 2.2, dur: "13s", delay: "-8s", fill: "#A7F3D0" },
          ].map((f, i) => (
            <circle
              key={i}
              cx={f.cx}
              cy={f.cy}
              r={f.r}
              fill={f.fill}
              className="nexis-bg-anim"
              style={{
                animation: `nexisFireflyRise ${f.dur} ease-in-out ${f.delay} infinite`,
              }}
            />
          ))}
        </g>
      )}
    </svg>
  );
}

/** Peppy — Vice City: iconic segmented sunset sun, horizon glow & framing Miami palms. */
function ViceCityScene({ animate }: { animate: boolean }) {
  return (
    <svg
      viewBox="0 0 1440 900"
      preserveAspectRatio="xMidYMax slice"
      className="h-full w-full"
      fill="none"
    >
      <defs>
        <linearGradient id="vc-sun" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFE066" stopOpacity="0.34" />
          <stop offset="45%" stopColor="#FF8A4C" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#FF4D8D" stopOpacity="0.22" />
        </linearGradient>
        <linearGradient id="vc-horizon" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#22D3EE" stopOpacity="0" />
          <stop offset="35%" stopColor="#FF4D8D" stopOpacity="0.16" />
          <stop offset="68%" stopColor="#FF8A4C" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#22D3EE" stopOpacity="0" />
        </linearGradient>
        <clipPath id="vc-sun-clip">
          <circle cx="1140" cy="490" r="195" />
        </clipPath>
      </defs>

      {/* Subtle sunset glow behind horizon */}
      <ellipse
        cx="1140"
        cy="540"
        rx="460"
        ry="260"
        fill="#FF4D8D"
        fillOpacity="0.09"
        className="nexis-bg-anim"
        style={animate ? { animation: "nexisSunPulse 7s ease-in-out infinite" } : undefined}
      />
      <ellipse
        cx="260"
        cy="720"
        rx="420"
        ry="220"
        fill="#22D3EE"
        fillOpacity="0.07"
        className="nexis-bg-anim"
        style={animate ? { animation: "nexisSunPulse 9s ease-in-out -3s infinite" } : undefined}
      />

      {/* Segmented retro Miami sunset sun */}
      <g
        clipPath="url(#vc-sun-clip)"
        className="nexis-bg-anim"
        style={animate ? { animation: "nexisFloatSlow 14s ease-in-out infinite" } : undefined}
      >
        <rect x="930" y="290" width="420" height="190" fill="url(#vc-sun)" />
        <rect x="930" y="492" width="420" height="22" fill="url(#vc-sun)" />
        <rect x="930" y="528" width="420" height="18" fill="url(#vc-sun)" />
        <rect x="930" y="560" width="420" height="14" fill="url(#vc-sun)" />
        <rect x="930" y="588" width="420" height="10" fill="url(#vc-sun)" />
        <rect x="930" y="612" width="420" height="8" fill="url(#vc-sun)" />
      </g>

      {/* Sparse twilight stars & sparkles */}
      <circle cx="212" cy="128" r="2" fill="#FF7AA8" fillOpacity="0.4" />
      <circle cx="486" cy="92" r="1.6" fill="#22D3EE" fillOpacity="0.38" />
      <circle cx="764" cy="134" r="1.8" fill="#FFC078" fillOpacity="0.32" />
      <circle cx="1012" cy="108" r="1.8" fill="#FF7AA8" fillOpacity="0.35" />
      <circle cx="1294" cy="162" r="2" fill="#22D3EE" fillOpacity="0.38" />
      <path
        d="M362 174l2.8 8.2 8.2 2.8-8.2 2.8-2.8 8.2-2.8-8.2-8.2-2.8 8.2-2.8z"
        fill="#22D3EE"
        fillOpacity="0.28"
      />
      <path
        d="M918 192l2.4 7 7 2.4-7 2.4-2.4 7-2.4-7-7-2.4 7-2.4z"
        fill="#FF8A4C"
        fillOpacity="0.3"
      />

      {/* Soft ocean horizon band */}
      <path d="M0 780 Q360 755 720 785 T1440 765 L1440 900 L0 900 Z" fill="url(#vc-horizon)" />
      <path
        d="M0 822 Q360 806 720 826 T1440 812"
        stroke="#22D3EE"
        strokeOpacity="0.16"
        strokeWidth="1.5"
      />

      {/* Left edge tall Miami palm tree silhouette */}
      <g transform="translate(86 900)" fill="#180A1F" stroke="#FF4D8D" strokeOpacity="0.22" strokeWidth="1.5">
        <path d="M-10 0 Q14 -165 44 -325 Q54 -375 38 -410 L26 -406 Q36 -372 26 -324 Q-4 -165 -26 0 Z" stroke="none" />
        <path d="M34 -408 C-28 -446 -88 -422 -128 -368 C-78 -394 -26 -394 34 -398 Z" />
        <path d="M34 -408 C-6 -472 -58 -496 -110 -476 C-56 -466 -12 -442 34 -398 Z" />
        <path d="M34 -408 C32 -478 86 -512 146 -490 C92 -474 58 -446 34 -398 Z" />
        <path d="M34 -408 C88 -454 152 -432 192 -378 C140 -400 88 -406 34 -398 Z" />
        <path d="M34 -408 C72 -382 114 -336 128 -286 C96 -332 62 -368 34 -398 Z" />
        <path d="M34 -408 C-14 -378 -56 -326 -68 -272 C-34 -324 -4 -364 34 -398 Z" />
      </g>

      {/* Right edge slanted Miami palm tree silhouette */}
      <g transform="translate(1364 900)" fill="#180A1F" stroke="#22D3EE" strokeOpacity="0.2" strokeWidth="1.5">
        <path d="M12 0 Q-18 -155 -52 -300 Q-62 -345 -48 -380 L-36 -376 Q-46 -342 -36 -298 Q-2 -152 28 0 Z" stroke="none" />
        <path d="M-42 -378 C18 -414 78 -392 116 -340 C68 -364 16 -364 -42 -368 Z" />
        <path d="M-42 -378 C-4 -438 48 -460 98 -442 C46 -432 4 -410 -42 -368 Z" />
        <path d="M-42 -378 C-44 -444 -94 -474 -150 -454 C-100 -438 -66 -412 -42 -368 Z" />
        <path d="M-42 -378 C-94 -420 -152 -400 -188 -350 C-138 -370 -92 -376 -42 -368 Z" />
        <path d="M-42 -378 C-78 -352 -114 -310 -126 -264 C-96 -306 -66 -340 -42 -368 Z" />
      </g>
      {/* Subtle Hub-only Miami neon sparkles rising near edges */}
      {animate && (
        <g>
          {[
            { cx: 148, cy: 520, r: 2.6, dur: "10s", delay: "-1s", fill: "#FF4D8D" },
            { cx: 224, cy: 610, r: 2.2, dur: "12s", delay: "-5s", fill: "#22D3EE" },
            { cx: 1210, cy: 620, r: 2.8, dur: "11s", delay: "-3s", fill: "#FF8A4C" },
            { cx: 1295, cy: 500, r: 2.2, dur: "9.5s", delay: "-7s", fill: "#22D3EE" },
            { cx: 1368, cy: 640, r: 2.4, dur: "13s", delay: "-4s", fill: "#FF7AA8" },
          ].map((p, i) => (
            <circle
              key={i}
              cx={p.cx}
              cy={p.cy}
              r={p.r}
              fill={p.fill}
              className="nexis-bg-anim"
              style={{ animation: `nexisFireflyRise ${p.dur} ease-in-out ${p.delay} infinite` }}
            />
          ))}
        </g>
      )}
    </svg>
  );
}

/** Cinnamoroll / Cloudy Sky: pastel rainbow halo, lilac-sky washes & layered fluffy clouds. */
function CloudySkyScene({ animate }: { animate: boolean }) {
  return (
    <svg
      viewBox="0 0 1440 900"
      preserveAspectRatio="xMidYMax slice"
      className="h-full w-full"
      fill="none"
    >
      <defs>
        <linearGradient id="c9-rainbow" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#FBCFE8" stopOpacity="0.45" />
          <stop offset="32%" stopColor="#FDE68A" stopOpacity="0.45" />
          <stop offset="65%" stopColor="#BAE6FD" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#DDD6FE" stopOpacity="0.45" />
        </linearGradient>
        <linearGradient id="c9-cloud-left" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#E0E7FF" stopOpacity="0.82" />
        </linearGradient>
        <linearGradient id="c9-cloud-right" x1="1" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#FCE7F3" stopOpacity="0.78" />
        </linearGradient>
      </defs>

      {/* Dreamy multi-pastel ambient glows */}
      <ellipse cx="220" cy="140" rx="460" ry="260" fill="#BAE6FD" fillOpacity="0.34" />
      <ellipse cx="1220" cy="160" rx="440" ry="260" fill="#DDD6FE" fillOpacity="0.34" />
      <ellipse cx="760" cy="80" rx="380" ry="200" fill="#FDE68A" fillOpacity="0.22" />
      <ellipse cx="1060" cy="780" rx="440" ry="220" fill="#FBCFE8" fillOpacity="0.26" />

      {/* Delicate pastel rainbow arc peeking behind upper right */}
      <path
        d="M880 390 A310 310 0 0 1 1500 390"
        stroke="url(#c9-rainbow)"
        strokeWidth="26"
        strokeLinecap="round"
        opacity="0.55"
      />
      <path
        d="M915 390 A275 275 0 0 1 1465 390"
        stroke="#FFFFFF"
        strokeWidth="8"
        strokeLinecap="round"
        opacity="0.45"
      />

      {/* Sparse golden & lilac sparkles */}
      <path
        d="M174 224l4 11 11 4-11 4-4 11-4-11-11-4 11-4z"
        fill="#FBBF24"
        fillOpacity="0.55"
        className="nexis-bg-anim"
        style={
          animate
            ? { animation: "nexisTwinkle 4.5s ease-in-out infinite", transformOrigin: "174px 239px" }
            : undefined
        }
      />
      <path
        d="M1196 206l3.2 9 9 3.2-9 3.2-3.2 9-3.2-9-9-3.2 9-3.2z"
        fill="#C084FC"
        fillOpacity="0.45"
        className="nexis-bg-anim"
        style={
          animate
            ? { animation: "nexisTwinkle 5.8s ease-in-out -1.5s infinite", transformOrigin: "1196px 218px" }
            : undefined
        }
      />
      <path
        d="M668 124l2.5 7 7 2.5-7 2.5-2.5 7-2.5-7-7-2.5 7-2.5z"
        fill="#38BDF8"
        fillOpacity="0.45"
        className="nexis-bg-anim"
        style={
          animate
            ? { animation: "nexisTwinkle 5.2s ease-in-out -3s infinite", transformOrigin: "668px 134px" }
            : undefined
        }
      />
      <circle cx="312" cy="148" r="5" fill="#F472B6" fillOpacity="0.28" />
      <circle cx="964" cy="112" r="4.5" fill="#34D399" fillOpacity="0.28" />
      <circle cx="1312" cy="318" r="5" fill="#FBBF24" fillOpacity="0.32" />
      <circle cx="98" cy="404" r="4" fill="#A855F7" fillOpacity="0.26" />

      {/* Fluffy layered cloud banks at bottom corners */}
      <path
        d="M-60 900 L-60 725 A72 72 0 0 1 68 692 A96 96 0 0 1 246 720 A76 76 0 0 1 392 768 A68 68 0 0 1 510 850 L510 900 Z"
        fill="url(#c9-cloud-left)"
        stroke="#C7D2FE"
        strokeOpacity="0.48"
        strokeWidth="2"
        className="nexis-bg-anim"
        style={animate ? { animation: "nexisDriftRight 18s ease-in-out infinite" } : undefined}
      />
      <path
        d="M930 900 L930 856 A70 70 0 0 1 1048 770 A88 88 0 0 1 1204 712 A104 104 0 0 1 1396 680 A78 78 0 0 1 1500 728 L1500 900 Z"
        fill="url(#c9-cloud-right)"
        stroke="#FBCFE8"
        strokeOpacity="0.62"
        strokeWidth="2"
        className="nexis-bg-anim"
        style={animate ? { animation: "nexisDriftRight 22s ease-in-out -7s infinite" } : undefined}
      />

      {/* One dainty floating cloud high left */}
      <path
        d="M68 290 H178 A24 24 0 0 0 182 242 A34 34 0 0 0 118 232 A26 26 0 0 0 68 290 Z"
        fill="#FFFFFF"
        fillOpacity="0.72"
        stroke="#BAE6FD"
        strokeOpacity="0.55"
        strokeWidth="1.8"
        className="nexis-bg-anim"
        style={animate ? { animation: "nexisFloatSlow 12s ease-in-out infinite" } : undefined}
      />
    </svg>
  );
}

/** Kitsune — Warm Japanese Shrine & Sakura: vermilion Torii gate, blossoms & rising sun. */
function KitsuneShrineScene({ animate }: { animate: boolean }) {
  return (
    <svg
      viewBox="0 0 1440 900"
      preserveAspectRatio="xMidYMax slice"
      className="h-full w-full"
      fill="none"
    >
      <defs>
        <radialGradient id="kt-sun" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FDBA74" stopOpacity="0.46" />
          <stop offset="55%" stopColor="#FDE68A" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#FFF7EC" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="kt-hills" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F6D5B8" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#FFF7EC" stopOpacity="0.2" />
        </linearGradient>
      </defs>

      {/* Warm golden sunrise glow top-right */}
      <circle
        cx="1180"
        cy="240"
        r="260"
        fill="url(#kt-sun)"
        className="nexis-bg-anim"
        style={animate ? { animation: "nexisSunPulse 8s ease-in-out infinite" } : undefined}
      />
      <circle cx="1180" cy="240" r="108" fill="#FB923C" fillOpacity="0.22" />

      {/* Warm misty distant Kyoto hills */}
      <path
        d="M-40 900 L-40 770 Q280 685 590 775 T1220 735 T1480 760 L1480 900 Z"
        fill="url(#kt-hills)"
      />

      {/* Minimalist vermilion Torii gate nestled bottom-right */}
      <g transform="translate(1160 660)" opacity="0.28">
        {/* Top curved kasagi beam */}
        <path
          d="M-12 0 Q100 14 212 0 L206 20 Q100 32 -6 20 Z"
          fill="#DC2626"
        />
        {/* Second nuki beam */}
        <rect x="8" y="42" width="184" height="16" rx="3" fill="#B91C1C" />
        {/* Center plaque */}
        <rect x="88" y="18" width="24" height="32" rx="3" fill="#7F1D1D" />
        <rect x="94" y="25" width="12" height="18" rx="1.5" fill="#FCD34D" fillOpacity="0.65" />
        {/* Pillars */}
        <rect x="30" y="20" width="22" height="225" fill="#DC2626" />
        <rect x="148" y="20" width="22" height="225" fill="#DC2626" />
      </g>

      {/* Top-left curved sakura branch & blossoms */}
      <g>
        <path
          d="M-20 110 Q95 92 182 146 Q256 192 318 164"
          stroke="#6B3E44"
          strokeOpacity="0.34"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <path
          d="M112 108 Q154 64 212 68"
          stroke="#6B3E44"
          strokeOpacity="0.28"
          strokeWidth="4"
          strokeLinecap="round"
        />
        {[
          { x: 64, y: 92, r: 16, o: 0.55 },
          { x: 138, y: 122, r: 19, o: 0.48 },
          { x: 196, y: 74, r: 14, o: 0.52 },
          { x: 238, y: 162, r: 17, o: 0.5 },
          { x: 306, y: 164, r: 13, o: 0.44 },
          { x: 96, y: 146, r: 12, o: 0.4 },
        ].map((f, i) => (
          <g key={i} transform={`translate(${f.x} ${f.y})`}>
            <circle cx={0} cy={-f.r * 0.55} r={f.r * 0.52} fill="#F9A8D4" fillOpacity={f.o} />
            <circle cx={f.r * 0.52} cy={-f.r * 0.16} r={f.r * 0.52} fill="#FBCFE8" fillOpacity={f.o} />
            <circle cx={f.r * 0.34} cy={f.r * 0.48} r={f.r * 0.52} fill="#F9A8D4" fillOpacity={f.o} />
            <circle cx={-f.r * 0.34} cy={f.r * 0.48} r={f.r * 0.52} fill="#FBCFE8" fillOpacity={f.o} />
            <circle cx={-f.r * 0.52} cy={-f.r * 0.16} r={f.r * 0.52} fill="#F9A8D4" fillOpacity={f.o} />
            <circle cx={0} cy={0} r={f.r * 0.24} fill="#F59E0B" fillOpacity={0.62} />
          </g>
        ))}
      </g>

      {/* Top-right delicate sakura twig */}
      <g>
        <path
          d="M1460 156 Q1374 134 1296 178"
          stroke="#6B3E44"
          strokeOpacity="0.28"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        {[
          { x: 1368, y: 146, r: 15, o: 0.46 },
          { x: 1308, y: 176, r: 13, o: 0.44 },
          { x: 1412, y: 172, r: 14, o: 0.42 },
        ].map((f, i) => (
          <g key={i} transform={`translate(${f.x} ${f.y})`}>
            <circle cx={0} cy={-f.r * 0.55} r={f.r * 0.52} fill="#F9A8D4" fillOpacity={f.o} />
            <circle cx={f.r * 0.52} cy={-f.r * 0.16} r={f.r * 0.52} fill="#FBCFE8" fillOpacity={f.o} />
            <circle cx={f.r * 0.34} cy={f.r * 0.48} r={f.r * 0.52} fill="#F9A8D4" fillOpacity={f.o} />
            <circle cx={-f.r * 0.34} cy={f.r * 0.48} r={f.r * 0.52} fill="#FBCFE8" fillOpacity={f.o} />
            <circle cx={-f.r * 0.52} cy={-f.r * 0.16} r={f.r * 0.52} fill="#F9A8D4" fillOpacity={f.o} />
            <circle cx={0} cy={0} r={f.r * 0.24} fill="#F59E0B" fillOpacity={0.58} />
          </g>
        ))}
      </g>

      {/* Sparse gently drifting sakura petals (animated on Hub only) */}
      {[
        { x: 142, y: 120, rx: 7, ry: 4, fill: "#F472B6", dur: "14s", delay: "-2s" },
        { x: 284, y: 60, rx: 6, ry: 3.5, fill: "#F9A8D4", dur: "17s", delay: "-7s" },
        { x: 64, y: 240, rx: 7.5, ry: 4.2, fill: "#FBCFE8", dur: "15.5s", delay: "-10s" },
        { x: 1220, y: 80, rx: 6.5, ry: 3.8, fill: "#F472B6", dur: "16s", delay: "-4s" },
        { x: 1096, y: 140, rx: 6, ry: 3.4, fill: "#F9A8D4", dur: "18.5s", delay: "-9s" },
        { x: 1326, y: 210, rx: 7, ry: 4, fill: "#FBCFE8", dur: "14.5s", delay: "-6s" },
      ].map((p, i) => (
        <ellipse
          key={i}
          cx={p.x}
          cy={p.y}
          rx={p.rx}
          ry={p.ry}
          fill={p.fill}
          fillOpacity="0.45"
          className="nexis-bg-anim"
          style={
            animate
              ? { animation: `nexisSakuraFall ${p.dur} linear ${p.delay} infinite` }
              : undefined
          }
        />
      ))}
    </svg>
  );
}

const MATRIX_GLYPHS = "01ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ";

interface RainDrop {
  x: number;
  y: number;
  speed: number;
  length: number;
  opacity: number;
  chars: string[];
  flipTimer: number;
}

function randomGlyph(): string {
  return MATRIX_GLYPHS[Math.floor(Math.random() * MATRIX_GLYPHS.length)];
}

/** Gecko-01 — Legacy The Matrix: lightweight edge-biased Canvas 2D phosphor rain (animated on Hub only). */
function MatrixLegacyScene({ animate }: { animate: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!animate) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let rafId = 0;
    let lastTime = performance.now();
    let drops: RainDrop[] = [];
    const fontSize = 14;

    function buildDrops() {
      const lanes: number[] = [];
      const colStep = 28;
      // Bias streams heavily to left/right margins so the center hub card stays crystal clean.
      for (let x = 14; x < width - 10; x += colStep) {
        const ratio = x / width;
        if (ratio < 0.18 || ratio > 0.82) {
          lanes.push(x);
        } else if (ratio < 0.27 || ratio > 0.73) {
          if (Math.random() < 0.45) lanes.push(x);
        }
      }
      drops = lanes.map((x) => {
        const ratio = x / width;
        const edgeFactor =
          ratio < 0.5 ? 1 - ratio / 0.28 : (ratio - 0.72) / 0.28;
        const clampedEdge = Math.max(0.18, Math.min(1, edgeFactor));
        const length = 9 + Math.floor(Math.random() * 11);
        return {
          x,
          y: Math.random() * (height + 360) - 260,
          speed: 38 + Math.random() * 44,
          length,
          opacity: clampedEdge * 0.62,
          chars: Array.from({ length }, () => randomGlyph()),
          flipTimer: Math.random() * 0.3,
        };
      });
    }

    function resize() {
      if (!canvas || !ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildDrops();
    }

    resize();

    function drawFrame(now: number) {
      if (!ctx) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      ctx.clearRect(0, 0, width, height);
      ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      for (const drop of drops) {
        if (!prefersReduced) {
          drop.y += drop.speed * dt;
          drop.flipTimer -= dt;
          if (drop.flipTimer <= 0) {
            drop.flipTimer = 0.12 + Math.random() * 0.14;
            const mutateIdx = Math.floor(Math.random() * drop.chars.length);
            drop.chars[mutateIdx] = randomGlyph();
          }
          if (drop.y - drop.length * (fontSize + 4) > height + 40) {
            drop.y = -Math.random() * 180;
            drop.speed = 38 + Math.random() * 44;
          }
        }

        const stepY = fontSize + 5;
        for (let i = 0; i < drop.length; i += 1) {
          const cy = drop.y - i * stepY;
          if (cy < -stepY || cy > height + stepY) continue;
          const fade = Math.max(0, 1 - i / drop.length);
          if (i === 0) {
            ctx.fillStyle = `rgba(209, 250, 229, ${Math.min(0.9, drop.opacity * 1.45)})`;
            ctx.shadowColor = "rgba(0, 255, 65, 0.75)";
            ctx.shadowBlur = 8;
          } else {
            ctx.fillStyle = `rgba(0, 255, 65, ${drop.opacity * fade * fade})`;
            ctx.shadowBlur = 0;
          }
          ctx.fillText(drop.chars[i], drop.x, cy);
        }
      }
      ctx.shadowBlur = 0;

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    }

    rafId = window.requestAnimationFrame(drawFrame);
    window.addEventListener("resize", resize);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [animate]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#040905]">
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 70% 55% at 50% 42%, rgba(0,255,65,0.06) 0%, rgba(4,9,5,0) 70%), radial-gradient(ellipse 40% 60% at 6% 20%, rgba(0,255,65,0.11) 0%, transparent 72%), radial-gradient(ellipse 40% 60% at 94% 25%, rgba(16,185,129,0.1) 0%, transparent 72%)",
        }}
      />
      {animate && (
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      )}
      <div
        className="absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            "repeating-linear-gradient(to bottom, rgba(0,255,65,0.22) 0px, rgba(0,255,65,0.22) 1px, transparent 1px, transparent 4px)",
        }}
      />
    </div>
  );
}
