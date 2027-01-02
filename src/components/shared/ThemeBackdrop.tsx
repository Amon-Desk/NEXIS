"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useHubTheme, type HubThemeId } from "./HubThemeContext";
import WebGLShaderLayer, {
  NORDIC_AURORA_FRAGMENT,
  VICE_OCEAN_FRAGMENT,
} from "./WebGLShaderLayer";

/**
 * Full-viewport non-repeating atmospheric scenes (zero tiling!).
 * - Hub (`/`): Hybrid WebGL GLSL Shaders (Dino Aurora+Moon, Peppy 80s Ocean) +
 *   Sprite-Cached Canvas 2D (zero per-frame shadowBlur, 40fps budget, smart DPR).
 * - Exam routes (`/exam/*`, `/ranked`): flat solid monochrome surface, zero animations.
 * - Studio / Review: static artwork with animations paused.
 */
export default function ThemeBackdrop() {
  const { theme } = useHubTheme();

  return (
    <Suspense
      fallback={
        <ThemeBackdropView
          theme={theme}
          animate={false}
          flatMonochrome={false}
          scenicMode={false}
        />
      }
    >
      <ThemeBackdropRouteAware theme={theme} />
    </Suspense>
  );
}

function ThemeBackdropRouteAware({ theme }: { theme: HubThemeId }) {
  const pathname = usePathname() ?? "/";
  const { scenicMode, setScenicMode } = useHubTheme();
  const isExamRoute =
    pathname.startsWith("/exam") || pathname.startsWith("/ranked");
  const animate = pathname === "/";

  // Leaving Hub automatically exits Scenic Mode.
  useEffect(() => {
    if (!animate && scenicMode) {
      setScenicMode(false);
    }
  }, [animate, scenicMode, setScenicMode]);

  return (
    <ThemeBackdropView
      theme={theme}
      animate={animate}
      flatMonochrome={isExamRoute}
      scenicMode={animate && scenicMode}
    />
  );
}

function ThemeBackdropView({
  theme,
  animate,
  flatMonochrome,
  scenicMode,
}: {
  theme: HubThemeId;
  animate: boolean;
  flatMonochrome: boolean;
  scenicMode: boolean;
}) {
  if (flatMonochrome) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 select-none bg-[var(--hub-bg)]"
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {animate && (
        <style>{`
          @keyframes nexisTwinkle {
            0%, 100% { opacity: 0.24; transform: scale(0.86); }
            50% { opacity: 0.88; transform: scale(1.18); }
          }
          @keyframes nexisAuroraShift {
            0%, 100% { transform: translateX(-22px) skewX(-2.5deg) scaleY(0.96); opacity: 0.78; }
            50% { transform: translateX(26px) skewX(2.5deg) scaleY(1.06); opacity: 1; }
          }
          @keyframes nexisSunPulse {
            0%, 100% { opacity: 0.84; transform: scale(0.985); }
            50% { opacity: 1; transform: scale(1.025); }
          }
          @keyframes nexisPineSwayA {
            0%, 100% { transform: rotate(-1.1deg); }
            35% { transform: rotate(2.6deg); }
            62% { transform: rotate(0.4deg); }
            82% { transform: rotate(3.4deg); }
          }
          @keyframes nexisPineSwayB {
            0%, 100% { transform: rotate(-0.8deg); }
            38% { transform: rotate(2.2deg); }
            65% { transform: rotate(0.2deg); }
            85% { transform: rotate(2.9deg); }
          }
          @keyframes nexisPalmSwayLeft {
            0%, 100% { transform: rotate(-1.6deg); }
            50% { transform: rotate(2.4deg); }
          }
          @keyframes nexisPalmSwayRight {
            0%, 100% { transform: rotate(1.6deg); }
            50% { transform: rotate(-2.4deg); }
          }
          @keyframes nexisBranchSway {
            0%, 100% { transform: rotate(-1.2deg); }
            45% { transform: rotate(2.1deg); }
            75% { transform: rotate(0.3deg); }
          }
          @keyframes nexisRainbowShimmer {
            0%, 100% { opacity: 0.50; }
            50% { opacity: 0.76; }
          }
          @media (prefers-reduced-motion: reduce) {
            .nexis-bg-anim {
              animation: none !important;
            }
          }
        `}</style>
      )}
      {theme === "nordic" && (
        <NordicForestScene animate={animate} scenicMode={scenicMode} />
      )}
      {theme === "vice" && (
        <ViceCityScene animate={animate} scenicMode={scenicMode} />
      )}
      {theme === "matrix" && (
        <MatrixLegacyScene animate={animate} scenicMode={scenicMode} />
      )}
      {theme === "cloud9" && (
        <CloudySkyScene animate={animate} scenicMode={scenicMode} />
      )}
      {theme === "kitsune" && (
        <KitsuneShrineScene animate={animate} scenicMode={scenicMode} />
      )}
    </div>
  );
}

/* ============================================================================
 * SHARED CANVAS ENGINE & OFFSCREEN SPRITE CACHE HELPERS
 * (Zero per-frame shadowBlur, 40fps ambient budget, smart DPR <= 1.5)
 * ========================================================================== */

interface BackdropLoopState {
  dt: number;
  elapsed: number;
  reduced: boolean;
  impulse: number;
  scenic: number;
  mouseX: number;
  mouseY: number;
}

function useBackdropCanvas(
  canvasRef: React.RefObject<HTMLCanvasElement | null>,
  animate: boolean,
  scenicMode: boolean,
  init: (
    width: number,
    height: number,
  ) => {
    draw: (
      ctx: CanvasRenderingContext2D,
      width: number,
      height: number,
      state: BackdropLoopState,
    ) => void;
    onImpulse?: (width: number, height: number) => void;
  },
) {
  const initRef = useRef(init);
  const scenicTargetRef = useRef(scenicMode ? 1 : 0);

  useEffect(() => {
    initRef.current = init;
  }, [init]);

  useEffect(() => {
    scenicTargetRef.current = scenicMode ? 1 : 0;
  }, [scenicMode]);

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
    let lastDraw = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let impulse = 0;
    let scenic = scenicTargetRef.current;
    let mouseTargetX = 0;
    let mouseTargetY = 0;
    let mouseX = 0;
    let mouseY = 0;
    const frameIntervalMs = 1000 / 40;

    let scene = initRef.current(width, height);

    function resize() {
      if (!canvas || !ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      scene = initRef.current(width, height);
    }

    function onPointerMove(e: PointerEvent) {
      if (width <= 0 || height <= 0) return;
      mouseTargetX = (e.clientX / width) * 2 - 1;
      mouseTargetY = (e.clientY / height) * 2 - 1;
    }

    function onImpulseEvent() {
      impulse = 1.0;
      scene.onImpulse?.(width, height);
    }

    resize();

    function frame(now: number) {
      if (!ctx) return;
      if (!prefersReduced && now - lastDraw < frameIntervalMs) {
        rafId = window.requestAnimationFrame(frame);
        return;
      }

      const dt = Math.min(0.06, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      lastDraw = now;

      if (!prefersReduced) {
        elapsed += dt;
      }
      impulse = Math.max(0, impulse - dt * 0.55);
      scenic += (scenicTargetRef.current - scenic) * Math.min(1, dt * 4.5);
      mouseX += (mouseTargetX - mouseX) * Math.min(1, dt * 4.5);
      mouseY += (mouseTargetY - mouseY) * Math.min(1, dt * 4.5);

      scene.draw(ctx, width, height, {
        dt,
        elapsed,
        reduced: prefersReduced,
        impulse,
        scenic,
        mouseX,
        mouseY,
      });

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(frame);
      }
    }

    function onVisibilityChange() {
      if (document.hidden) {
        window.cancelAnimationFrame(rafId);
      } else if (!prefersReduced) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(frame);
      }
    }

    rafId = window.requestAnimationFrame(frame);
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("nexis:bg-impulse", onImpulseEvent);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("nexis:bg-impulse", onImpulseEvent);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [animate, canvasRef]);
}

/** Pre-renders a soft radial glow dot sprite once (replaces expensive shadowBlur). */
function createGlowDotSprite(color: string, size = 32): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d");
  if (!g) return c;
  const half = size / 2;
  const grad = g.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, "#FFFFFF");
  grad.addColorStop(0.22, color);
  grad.addColorStop(0.55, color + "55");
  grad.addColorStop(1, color + "00");
  g.fillStyle = grad;
  g.beginPath();
  g.arc(half, half, half, 0, Math.PI * 2);
  g.fill();
  return c;
}

/** Pre-renders a notched sakura petal sprite once for fast drawImage blitting. */
function createSakuraPetalSprite(color: string, size = 28): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d");
  if (!g) return c;
  const half = size / 2;
  const s = size * 0.42;
  g.translate(half, half);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(0, s * 0.78);
  g.bezierCurveTo(s * 0.74, s * 0.36, s * 0.7, -s * 0.56, s * 0.22, -s * 0.8);
  g.lineTo(0, -s * 0.46);
  g.lineTo(-s * 0.22, -s * 0.8);
  g.bezierCurveTo(-s * 0.7, -s * 0.56, -s * 0.74, s * 0.36, 0, s * 0.78);
  g.closePath();
  g.fill();
  return c;
}

/** Pre-renders a fluffy pastel cloud sprite once. */
function createCloudSprite(fill: string, stroke: string): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 220;
  c.height = 110;
  const g = c.getContext("2d");
  if (!g) return c;
  g.translate(110, 62);
  g.beginPath();
  g.moveTo(-66, 22);
  g.arc(-44, 6, 24, Math.PI * 0.5, Math.PI * 1.45);
  g.arc(-14, -10, 32, Math.PI * 1.05, Math.PI * 1.9);
  g.arc(24, -4, 27, Math.PI * 1.15, Math.PI * 1.95);
  g.arc(50, 10, 18, Math.PI * 1.35, Math.PI * 0.5);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  g.strokeStyle = stroke;
  g.lineWidth = 2;
  g.stroke();
  return c;
}

/* ============================================================================
 * 1. DINO — NORDIC FOREST
 * WebGL Volumetric Aurora + Hero Full Moon + Swaying Pines + Sprite-Cached Wind
 * ========================================================================== */

interface ForestLeaf {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  angle: number;
  spin: number;
  opacity: number;
  color: string;
}

interface ForestFirefly {
  x: number;
  y: number;
  baseX: number;
  size: number;
  phase: number;
  speedY: number;
  swayAmp: number;
  spriteIdx: number;
}

interface WindStreak {
  x: number;
  y: number;
  length: number;
  speed: number;
  amp: number;
  freq: number;
  phase: number;
  alpha: number;
  width: number;
}

interface SmokePuff {
  x: number;
  y: number;
  r: number;
  age: number;
  maxAge: number;
  drift: number;
}

function NordicForestScene({
  animate,
  scenicMode,
}: {
  animate: boolean;
  scenicMode: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [shaderOk, setShaderOk] = useState(true);
  const handleFallback = useCallback(() => setShaderOk(false), []);

  useBackdropCanvas(canvasRef, animate, scenicMode, (width, height) => {
    const leafColors = ["#34D399", "#6EE7B7", "#10B981", "#A7F3D0"];
    const fireflySprites = ["#6EE7B7", "#A7F3D0", "#FDE68A", "#38BDF8"].map(
      (hex) => createGlowDotSprite(hex, 28),
    );

    const leaves: ForestLeaf[] = Array.from({ length: 26 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: 38 + Math.random() * 54,
      vy: 14 + Math.random() * 22,
      len: 5 + Math.random() * 5.5,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 3.2,
      opacity: 0.28 + Math.random() * 0.45,
      color: leafColors[Math.floor(Math.random() * leafColors.length)],
    }));

    const fireflies: ForestFirefly[] = Array.from({ length: 24 }, (_, i) => {
      const leftSide = i % 2 === 0;
      const baseX = leftSide
        ? Math.random() * width * 0.3
        : width * 0.7 + Math.random() * width * 0.3;
      return {
        x: baseX,
        y: height * (0.36 + Math.random() * 0.58),
        baseX,
        size: 14 + Math.random() * 14,
        phase: Math.random() * Math.PI * 2,
        speedY: 8 + Math.random() * 14,
        swayAmp: 12 + Math.random() * 22,
        spriteIdx: i % fireflySprites.length,
      };
    });

    const streaks: WindStreak[] = Array.from({ length: 7 }, (_, i) => ({
      x: (i / 7) * width - 200,
      y: height * (0.18 + Math.random() * 0.62),
      length: 145 + Math.random() * 180,
      speed: 140 + Math.random() * 110,
      amp: 8 + Math.random() * 14,
      freq: 0.015 + Math.random() * 0.01,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.07 + Math.random() * 0.09,
      width: 1.2 + Math.random() * 1.1,
    }));

    const smoke: SmokePuff[] = [];
    let smokeTimer = 0;

    return {
      draw(ctx, w, h, { dt, elapsed, reduced, impulse, scenic }) {
        ctx.clearRect(0, 0, w, h);

        // Ambient wind + periodic gust + interactive mascot/click impulse
        const gustWave =
          0.55 +
          0.45 * Math.sin(elapsed * 0.65) +
          0.65 * Math.pow(Math.max(0, Math.sin(elapsed * 0.38 - 0.8)), 4) +
          impulse * 1.75;

        // 1. Translucent wind ribbons (solid alpha stroke — zero per-frame gradients!)
        ctx.lineCap = "round";
        for (const s of streaks) {
          if (!reduced) {
            s.x += s.speed * (0.65 + gustWave * 0.72) * dt;
            s.phase += dt * 2.1;
            if (s.x - s.length > w + 80) {
              s.x = -s.length - Math.random() * 240;
              s.y = h * (0.16 + Math.random() * 0.66);
            }
          }
          const dynamicAlpha =
            s.alpha * Math.min(2.1, 0.5 + gustWave * 0.7) * (0.85 + scenic * 0.35);
          ctx.strokeStyle = `rgba(110, 231, 183, ${dynamicAlpha})`;
          ctx.lineWidth = s.width;
          ctx.beginPath();
          const steps = 14;
          for (let j = 0; j <= steps; j++) {
            const t = j / steps;
            const px = s.x - s.length * (1 - t);
            const py =
              s.y +
              Math.sin(px * s.freq + s.phase) * s.amp * Math.sin(t * Math.PI);
            if (j === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }

        // 2. Cabin chimney smoke (bottom-left cabin)
        const cabinX = w * 0.193;
        const cabinY = h * 0.895;
        if (!reduced) {
          smokeTimer -= dt;
          if (smokeTimer <= 0) {
            smokeTimer = 0.52 + Math.random() * 0.34;
            smoke.push({
              x: cabinX,
              y: cabinY,
              r: 4 + Math.random() * 3,
              age: 0,
              maxAge: 4.5 + Math.random() * 2,
              drift: 16 + Math.random() * 14,
            });
          }
        }
        for (let i = smoke.length - 1; i >= 0; i--) {
          const p = smoke[i];
          if (!reduced) {
            p.age += dt;
            p.y -= 18 * dt;
            p.x += (p.drift * gustWave + Math.sin(elapsed * 2 + i) * 6) * dt;
            p.r += 4.5 * dt;
          }
          if (p.age >= p.maxAge) {
            smoke.splice(i, 1);
            continue;
          }
          const life = p.age / p.maxAge;
          const alpha = Math.sin(life * Math.PI) * 0.14;
          ctx.fillStyle = `rgba(209, 250, 229, ${alpha})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }

        // 3. Pine needles & forest leaves blown diagonally by gusts
        for (const leaf of leaves) {
          if (!reduced) {
            leaf.x += leaf.vx * (0.55 + gustWave * 0.95) * dt;
            leaf.y +=
              (leaf.vy + Math.sin(elapsed * 2.4 + leaf.angle) * 14) * dt;
            leaf.angle += leaf.spin * (0.6 + gustWave * 0.6) * dt;
            if (leaf.x > w + 24 || leaf.y > h + 24) {
              if (Math.random() < 0.65) {
                leaf.x = -20 - Math.random() * 60;
                leaf.y = Math.random() * h * 0.85;
              } else {
                leaf.x = Math.random() * w * 0.7;
                leaf.y = -20;
              }
            }
          }
          const ratio = leaf.x / w;
          const centerFade =
            ratio > 0.25 && ratio < 0.75 ? 0.35 + scenic * 0.65 : 1;

          ctx.save();
          ctx.translate(leaf.x, leaf.y);
          ctx.rotate(leaf.angle);
          ctx.globalAlpha = leaf.opacity * centerFade;
          ctx.fillStyle = leaf.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, leaf.len, leaf.len * 0.32, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // 4. Pre-rendered glowing firefly sprites (zero shadowBlur!)
        for (const f of fireflies) {
          if (!reduced) {
            f.y -= f.speedY * dt;
            f.x =
              f.baseX +
              Math.sin(elapsed * 1.1 + f.phase) * f.swayAmp +
              (gustWave - 0.8) * 14;
            if (f.y < h * 0.24) {
              f.y = h * (0.86 + Math.random() * 0.14);
            }
          }
          const pulse =
            0.28 + 0.72 * (0.5 + 0.5 * Math.sin(elapsed * 2.6 + f.phase));
          ctx.globalAlpha = pulse * 0.85;
          const half = f.size * 0.5;
          ctx.drawImage(
            fireflySprites[f.spriteIdx],
            f.x - half,
            f.y - half,
            f.size,
            f.size,
          );
        }
        ctx.globalAlpha = 1;
      },
    };
  });

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* GPU Volumetric Aurora + Hero Full Moon Shader */}
      {shaderOk && (
        <WebGLShaderLayer
          fragmentShader={NORDIC_AURORA_FRAGMENT}
          animate={animate}
          scenicMode={scenicMode}
          onUnavailable={handleFallback}
        />
      )}

      {/* Foreground Silhouette Art: Mountains, Swaying Nordic Pines, Moonlight Rim & Cabin */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMax slice"
        className="absolute inset-0 h-full w-full"
        fill="none"
      >
        <defs>
          <linearGradient id="nf-aurora-fb" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0" />
            <stop offset="35%" stopColor="#22C55E" stopOpacity="0.24" />
            <stop offset="68%" stopColor="#38BDF8" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#A78BFA" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="nf-moon-fb" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#F0FDF9" stopOpacity="0.95" />
            <stop offset="36%" stopColor="#A7F3D0" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="nf-mtn-far" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#114A3B" stopOpacity="0.52" />
            <stop offset="100%" stopColor="#05100C" stopOpacity="0.82" />
          </linearGradient>
          <linearGradient id="nf-mtn-near" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0A3427" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#040D0A" stopOpacity="0.92" />
          </linearGradient>
        </defs>

        {/* Fallback SVG Aurora + Full Moon only if WebGL is unavailable */}
        {!shaderOk && (
          <>
            <g
              className="nexis-bg-anim"
              style={
                animate
                  ? {
                      animation: "nexisAuroraShift 14s ease-in-out infinite",
                      transformOrigin: "720px 120px",
                    }
                  : undefined
              }
            >
              <path
                d="M-80 190 Q240 40 560 155 T1180 90 T1540 165 L1540 0 L-80 0 Z"
                fill="url(#nf-aurora-fb)"
              />
            </g>
            <circle cx="1160" cy="215" r="118" fill="url(#nf-moon-fb)" />
            <circle cx="1160" cy="215" r="46" fill="#ECFDF5" fillOpacity="0.92" />
          </>
        )}

        {/* Distant jagged Nordic mountain ridge */}
        <path
          d="M-40 900 L-40 735 L135 618 L295 702 L485 588 L685 718 L905 632 L1115 722 L1290 595 L1480 705 L1480 900 Z"
          fill="url(#nf-mtn-far)"
        />
        {/* Closer rolling forest hills */}
        <path
          d="M-40 900 L-40 792 Q210 712 450 816 T960 820 T1480 748 L1480 900 Z"
          fill="url(#nf-mtn-near)"
        />

        {/* Left corner swaying evergreen pines with icy moonlight rim highlights */}
        <g
          className="nexis-bg-anim"
          style={
            animate
              ? {
                  animation: "nexisPineSwayA 7.4s ease-in-out infinite",
                  transformOrigin: "58px 865px",
                }
              : undefined
          }
        >
          <path
            d="M58 630 L14 740 H39 L2 844 H114 L77 740 H102 Z"
            fill="#06231A"
            fillOpacity="0.92"
          />
          <path d="M58 630 L78 688 H58 Z" fill="#6EE7B7" fillOpacity="0.18" />
        </g>
        <g
          className="nexis-bg-anim"
          style={
            animate
              ? {
                  animation: "nexisPineSwayB 8.2s ease-in-out -0.5s infinite",
                  transformOrigin: "142px 868px",
                }
              : undefined
          }
        >
          <path
            d="M142 684 L106 770 H127 L96 856 H188 L157 770 H178 Z"
            fill="#072B20"
            fillOpacity="0.9"
          />
          <path d="M142 684 L158 728 H142 Z" fill="#A7F3D0" fillOpacity="0.16" />
        </g>
        <g
          className="nexis-bg-anim"
          style={
            animate
              ? {
                  animation: "nexisPineSwayA 6.9s ease-in-out -1.1s infinite",
                  transformOrigin: "214px 874px",
                }
              : undefined
          }
        >
          <path
            d="M214 734 L188 800 H204 L180 870 H248 L224 800 H240 Z"
            fill="#072D22"
            fillOpacity="0.88"
          />
        </g>

        {/* Right corner swaying evergreen pines catching moonlight on their upper edges */}
        <g
          className="nexis-bg-anim"
          style={
            animate
              ? {
                  animation: "nexisPineSwayA 7.6s ease-in-out -0.9s infinite",
                  transformOrigin: "1376px 868px",
                }
              : undefined
          }
        >
          <path
            d="M1376 614 L1326 736 H1353 L1312 852 H1440 L1399 736 H1426 Z"
            fill="#06231A"
            fillOpacity="0.92"
          />
          <path d="M1376 614 L1352 674 H1376 Z" fill="#A7F3D0" fillOpacity="0.22" />
        </g>
        <g
          className="nexis-bg-anim"
          style={
            animate
              ? {
                  animation: "nexisPineSwayB 8.5s ease-in-out -1.4s infinite",
                  transformOrigin: "1284px 868px",
                }
              : undefined
          }
        >
          <path
            d="M1284 680 L1246 772 H1269 L1236 862 H1332 L1299 772 H1322 Z"
            fill="#072B20"
            fillOpacity="0.9"
          />
          <path d="M1284 680 L1266 726 H1284 Z" fill="#6EE7B7" fillOpacity="0.2" />
        </g>
        <g
          className="nexis-bg-anim"
          style={
            animate
              ? {
                  animation: "nexisPineSwayA 7.1s ease-in-out -1.8s infinite",
                  transformOrigin: "1206px 874px",
                }
              : undefined
          }
        >
          <path
            d="M1206 740 L1182 802 H1196 L1174 870 H1238 L1216 802 H1230 Z"
            fill="#072D22"
            fillOpacity="0.88"
          />
        </g>

        {/* Warm Nordic cabin silhouette bottom-left */}
        <g transform="translate(262 798)">
          <rect x="24" y="6" width="5" height="14" fill="#051D16" />
          <path d="M0 32 L18 4 L36 32 Z" fill="#051D16" />
          <rect x="6" y="32" width="24" height="18" fill="#051D16" />
          <rect
            x="14"
            y="37"
            width="8"
            height="8"
            rx="1.5"
            fill="#FDE68A"
            fillOpacity="0.78"
            className="nexis-bg-anim"
            style={
              animate
                ? { animation: "nexisSunPulse 4.5s ease-in-out infinite" }
                : undefined
            }
          />
        </g>
      </svg>

      {animate && (
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      )}
    </div>
  );
}

/* ============================================================================
 * 2. PEPPY — VICE CITY
 * WebGL 80s Outrun Sun & Rippling Reflective Ocean + Foreground Swaying Palms
 * ========================================================================== */

function ViceCityScene({
  animate,
  scenicMode,
}: {
  animate: boolean;
  scenicMode: boolean;
}) {
  const [shaderOk, setShaderOk] = useState(true);
  const handleFallback = useCallback(() => setShaderOk(false), []);

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* GPU 80s Outrun Sun + Perspective Rippling Ocean Shader */}
      {shaderOk && (
        <WebGLShaderLayer
          fragmentShader={VICE_OCEAN_FRAGMENT}
          animate={animate}
          scenicMode={scenicMode}
          onUnavailable={handleFallback}
        />
      )}

      {/* Fallback static SVG sunset if WebGL is unavailable */}
      {!shaderOk && (
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMax slice"
          className="absolute inset-0 h-full w-full"
          fill="none"
        >
          <defs>
            <linearGradient id="vc-sun-fb" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFE066" stopOpacity="0.55" />
              <stop offset="50%" stopColor="#FF8A4C" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#FF4D8D" stopOpacity="0.35" />
            </linearGradient>
          </defs>
          <circle cx="1100" cy="460" r="185" fill="url(#vc-sun-fb)" />
          <rect x="0" y="585" width="1440" height="315" fill="#12091B" fillOpacity="0.88" />
        </svg>
      )}

      {/* Foreground stark Miami palm tree silhouettes framing both bottom corners */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMax slice"
        className="absolute inset-0 h-full w-full"
        fill="none"
      >
        <g transform="translate(86 900)">
          <g
            className="nexis-bg-anim"
            fill="#12061A"
            stroke="#FF4D8D"
            strokeOpacity="0.32"
            strokeWidth="1.5"
            style={
              animate
                ? {
                    animation: "nexisPalmSwayLeft 7.5s ease-in-out infinite",
                    transformOrigin: "-6px 0px",
                  }
                : undefined
            }
          >
            <path
              d="M-10 0 Q14 -165 44 -325 Q54 -375 38 -410 L26 -406 Q36 -372 26 -324 Q-4 -165 -26 0 Z"
              stroke="none"
            />
            <path d="M34 -408 C-28 -446 -88 -422 -128 -368 C-78 -394 -26 -394 34 -398 Z" />
            <path d="M34 -408 C-6 -472 -58 -496 -110 -476 C-56 -466 -12 -442 34 -398 Z" />
            <path d="M34 -408 C32 -478 86 -512 146 -490 C92 -474 58 -446 34 -398 Z" />
            <path d="M34 -408 C88 -454 152 -432 192 -378 C140 -400 88 -406 34 -398 Z" />
            <path d="M34 -408 C72 -382 114 -336 128 -286 C96 -332 62 -368 34 -398 Z" />
            <path d="M34 -408 C-14 -378 -56 -326 -68 -272 C-34 -324 -4 -364 34 -398 Z" />
          </g>
        </g>

        <g transform="translate(1364 900)">
          <g
            className="nexis-bg-anim"
            fill="#12061A"
            stroke="#22D3EE"
            strokeOpacity="0.28"
            strokeWidth="1.5"
            style={
              animate
                ? {
                    animation: "nexisPalmSwayRight 8.3s ease-in-out -2.1s infinite",
                    transformOrigin: "6px 0px",
                  }
                : undefined
            }
          >
            <path
              d="M12 0 Q-18 -155 -52 -300 Q-62 -345 -48 -380 L-36 -376 Q-46 -342 -36 -298 Q-2 -152 28 0 Z"
              stroke="none"
            />
            <path d="M-42 -378 C18 -414 78 -392 116 -340 C68 -364 16 -364 -42 -368 Z" />
            <path d="M-42 -378 C-4 -438 48 -460 98 -442 C46 -432 4 -410 -42 -368 Z" />
            <path d="M-42 -378 C-44 -444 -94 -474 -150 -454 C-100 -438 -66 -412 -42 -368 Z" />
            <path d="M-42 -378 C-94 -420 -152 -400 -188 -350 C-138 -370 -92 -376 -42 -368 Z" />
            <path d="M-42 -378 C-78 -352 -114 -310 -126 -264 C-96 -306 -66 -340 -42 -368 Z" />
          </g>
        </g>
      </svg>
    </div>
  );
}

/* ============================================================================
 * 3. CINNAMOROLL — CLOUDY SKY
 * Sprite-Cached 3-Layer Parallax Clouds + Occasional Bird / Paper Plane Visitor
 * ========================================================================== */

interface SkyCloud {
  x: number;
  y: number;
  scale: number;
  speed: number;
  layer: 0 | 1 | 2;
  spriteIdx: number;
  opacity: number;
}

interface SkyVisitor {
  kind: "bird" | "plane";
  x: number;
  y: number;
  baseY: number;
  dir: 1 | -1;
  speed: number;
  scale: number;
  flapPhase: number;
  bobPhase: number;
  companionOffset?: { dx: number; dy: number; scale: number; phase: number };
  trail: { x: number; y: number; alpha: number }[];
}

function drawMinimalBird(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  dir: 1 | -1,
  flapPhase: number,
) {
  const wingLift = Math.sin(flapPhase) * 8;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * dir, scale);

  ctx.strokeStyle = "#64748B";
  ctx.fillStyle = "#FFFFFF";
  ctx.lineWidth = 2.1;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  ctx.beginPath();
  ctx.moveTo(-2, -1);
  ctx.quadraticCurveTo(-8, -11 - wingLift * 0.8, -16, -5 - wingLift);
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(0, 0, 10, 5.5, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-9, 0);
  ctx.lineTo(-16, -3);
  ctx.lineTo(-14, 2);
  ctx.closePath();
  ctx.fillStyle = "#BAE6FD";
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(1, 0);
  ctx.quadraticCurveTo(-5, -13 - wingLift, -14, -4 - wingLift * 0.9);
  ctx.stroke();

  ctx.fillStyle = "#F59E0B";
  ctx.beginPath();
  ctx.moveTo(9.5, -1.5);
  ctx.lineTo(14.5, 0);
  ctx.lineTo(9.5, 1.8);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#334155";
  ctx.beginPath();
  ctx.arc(5.5, -1.2, 1.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPaperPlane(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  dir: 1 | -1,
  pitch: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * dir, scale);
  ctx.rotate(pitch);

  ctx.fillStyle = "#FFFFFF";
  ctx.strokeStyle = "#38BDF8";
  ctx.lineWidth = 1.6;
  ctx.lineJoin = "round";

  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(-14, -9);
  ctx.lineTo(-8, 0);
  ctx.lineTo(-14, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#E0F2FE";
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(-8, 0);
  ctx.lineTo(-10, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function CloudySkyScene({
  animate,
  scenicMode,
}: {
  animate: boolean;
  scenicMode: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useBackdropCanvas(canvasRef, animate, scenicMode, (width, height) => {
    const cloudSprites = [
      createCloudSprite("#FFFFFF", "#E0E7FF"),
      createCloudSprite("#FFFFFF", "#BAE6FD"),
      createCloudSprite("#FFFFFF", "#FBCFE8"),
      createCloudSprite("#FFFFFF", "#DDD6FE"),
    ];

    const clouds: SkyCloud[] = [
      { x: width * 0.12, y: height * 0.14, scale: 0.72, speed: 6, layer: 0, spriteIdx: 0, opacity: 0.52 },
      { x: width * 0.58, y: height * 0.1, scale: 0.64, speed: 5, layer: 0, spriteIdx: 1, opacity: 0.45 },
      { x: width * 0.88, y: height * 0.2, scale: 0.78, speed: 6.5, layer: 0, spriteIdx: 2, opacity: 0.5 },
      { x: width * 0.08, y: height * 0.34, scale: 1.05, speed: 12, layer: 1, spriteIdx: 1, opacity: 0.76 },
      { x: width * 0.86, y: height * 0.42, scale: 1.12, speed: 11, layer: 1, spriteIdx: 2, opacity: 0.74 },
      { x: width * 0.42, y: height * 0.22, scale: 0.86, speed: 9.5, layer: 1, spriteIdx: 3, opacity: 0.58 },
      { x: width * 0.16, y: height * 0.84, scale: 1.75, speed: 17, layer: 2, spriteIdx: 0, opacity: 0.88 },
      { x: width * 0.84, y: height * 0.86, scale: 1.85, speed: 15, layer: 2, spriteIdx: 2, opacity: 0.88 },
    ];

    let visitor: SkyVisitor | null = null;
    let nextVisitorIn = 3.0;

    function spawnVisitor(w: number, h: number): SkyVisitor {
      const dir: 1 | -1 = Math.random() < 0.55 ? 1 : -1;
      const isPlane = Math.random() < 0.28;
      const baseY = h * (0.14 + Math.random() * 0.26);
      const hasCompanion = !isPlane && Math.random() < 0.5;
      return {
        kind: isPlane ? "plane" : "bird",
        x: dir === 1 ? -48 : w + 48,
        y: baseY,
        baseY,
        dir,
        speed: isPlane ? 104 + Math.random() * 34 : 72 + Math.random() * 28,
        scale: isPlane ? 0.98 : 0.86 + Math.random() * 0.3,
        flapPhase: 0,
        bobPhase: Math.random() * Math.PI * 2,
        companionOffset: hasCompanion
          ? {
              dx: -dir * (28 + Math.random() * 14),
              dy: (Math.random() - 0.5) * 26,
              scale: 0.72,
              phase: 1.3,
            }
          : undefined,
        trail: [],
      };
    }

    return {
      onImpulse(w, h) {
        // Poking Cloudy or clicking in Scenic Mode immediately summons a bird or paper plane!
        if (!visitor) {
          visitor = spawnVisitor(w, h);
        }
      },
      draw(ctx, w, h, { dt, elapsed, reduced, mouseX, mouseY }) {
        ctx.clearRect(0, 0, w, h);

        // Far + mid clouds (blitted from offscreen sprite cache)
        for (const c of clouds) {
          if (c.layer === 2) continue;
          if (!reduced) {
            c.x += c.speed * dt;
            if (c.x - 120 * c.scale > w + 40) {
              c.x = -125 * c.scale;
            }
          }
          const pFactor = c.layer === 0 ? 5 : 10;
          const bob = reduced ? 0 : Math.sin(elapsed * 0.5 + c.y) * 4;
          const sp = cloudSprites[c.spriteIdx];
          const dw = sp.width * c.scale;
          const dh = sp.height * c.scale;
          ctx.globalAlpha = c.opacity;
          ctx.drawImage(
            sp,
            c.x - mouseX * pFactor - dw * 0.5,
            c.y + bob - mouseY * (pFactor * 0.4) - dh * 0.5,
            dw,
            dh,
          );
        }
        ctx.globalAlpha = 1;

        // Occasional bird or paper plane gliding across the sky
        if (!reduced) {
          if (!visitor) {
            nextVisitorIn -= dt;
            if (nextVisitorIn <= 0) {
              visitor = spawnVisitor(w, h);
            }
          } else {
            visitor.x += visitor.dir * visitor.speed * dt;
            visitor.flapPhase += dt * 7.8;
            visitor.bobPhase += dt * 1.9;
            const prevY = visitor.y;
            visitor.y = visitor.baseY + Math.sin(visitor.bobPhase) * 16;

            if (visitor.kind === "plane") {
              if (Math.random() < 0.45) {
                visitor.trail.push({ x: visitor.x, y: visitor.y, alpha: 0.58 });
              }
              for (let i = visitor.trail.length - 1; i >= 0; i--) {
                visitor.trail[i].alpha -= dt * 0.34;
                if (visitor.trail[i].alpha <= 0) visitor.trail.splice(i, 1);
              }
              for (const pt of visitor.trail) {
                ctx.fillStyle = `rgba(186, 230, 253, ${pt.alpha})`;
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, 2.2, 0, Math.PI * 2);
                ctx.fill();
              }
              const dy = visitor.y - prevY;
              const pitch = Math.max(-0.22, Math.min(0.22, dy * 0.14));
              drawPaperPlane(
                ctx,
                visitor.x,
                visitor.y,
                visitor.scale,
                visitor.dir,
                pitch,
              );
            } else {
              drawMinimalBird(
                ctx,
                visitor.x,
                visitor.y,
                visitor.scale,
                visitor.dir,
                visitor.flapPhase,
              );
              if (visitor.companionOffset) {
                const co = visitor.companionOffset;
                drawMinimalBird(
                  ctx,
                  visitor.x + co.dx,
                  visitor.y + co.dy + Math.sin(visitor.bobPhase + co.phase) * 6,
                  visitor.scale * co.scale,
                  visitor.dir,
                  visitor.flapPhase + co.phase,
                );
              }
            }

            const outOfBounds =
              (visitor.dir === 1 && visitor.x > w + 90) ||
              (visitor.dir === -1 && visitor.x < -90);
            if (outOfBounds) {
              visitor = null;
              nextVisitorIn = 10 + Math.random() * 10;
            }
          }
        }

        // Near plush clouds in front
        for (const c of clouds) {
          if (c.layer !== 2) continue;
          if (!reduced) {
            c.x += c.speed * dt;
            if (c.x - 140 * c.scale > w + 60) {
              c.x = -145 * c.scale;
            }
          }
          const bob = reduced ? 0 : Math.sin(elapsed * 0.4 + c.x * 0.01) * 5;
          const sp = cloudSprites[c.spriteIdx];
          const dw = sp.width * c.scale;
          const dh = sp.height * c.scale;
          ctx.globalAlpha = c.opacity;
          ctx.drawImage(
            sp,
            c.x - mouseX * 16 - dw * 0.5,
            c.y + bob - mouseY * 6 - dh * 0.5,
            dw,
            dh,
          );
        }
        ctx.globalAlpha = 1;
      },
    };
  });

  return (
    <div className="relative h-full w-full overflow-hidden">
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMax slice"
        className="h-full w-full"
        fill="none"
      >
        <defs>
          <linearGradient id="c9-rainbow" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FBCFE8" stopOpacity="0.55" />
            <stop offset="32%" stopColor="#FDE68A" stopOpacity="0.55" />
            <stop offset="65%" stopColor="#BAE6FD" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#DDD6FE" stopOpacity="0.55" />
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

        <ellipse cx="220" cy="140" rx="460" ry="260" fill="#BAE6FD" fillOpacity="0.36" />
        <ellipse cx="1220" cy="160" rx="440" ry="260" fill="#DDD6FE" fillOpacity="0.36" />
        <ellipse cx="760" cy="80" rx="380" ry="200" fill="#FDE68A" fillOpacity="0.24" />
        <ellipse cx="1060" cy="780" rx="440" ry="220" fill="#FBCFE8" fillOpacity="0.28" />

        <g
          className="nexis-bg-anim"
          style={
            animate
              ? { animation: "nexisRainbowShimmer 7s ease-in-out infinite" }
              : undefined
          }
        >
          <path
            d="M880 390 A310 310 0 0 1 1500 390"
            stroke="url(#c9-rainbow)"
            strokeWidth="26"
            strokeLinecap="round"
            opacity="0.62"
          />
          <path
            d="M915 390 A275 275 0 0 1 1465 390"
            stroke="#FFFFFF"
            strokeWidth="8"
            strokeLinecap="round"
            opacity="0.48"
          />
        </g>

        <path
          d="M174 224l4 11 11 4-11 4-4 11-4-11-11-4 11-4z"
          fill="#FBBF24"
          fillOpacity="0.58"
          className="nexis-bg-anim"
          style={
            animate
              ? {
                  animation: "nexisTwinkle 4.5s ease-in-out infinite",
                  transformOrigin: "174px 239px",
                }
              : undefined
          }
        />
        <path
          d="M1196 206l3.2 9 9 3.2-9 3.2-3.2 9-3.2-9-9-3.2 9-3.2z"
          fill="#C084FC"
          fillOpacity="0.48"
          className="nexis-bg-anim"
          style={
            animate
              ? {
                  animation: "nexisTwinkle 5.8s ease-in-out -1.5s infinite",
                  transformOrigin: "1196px 218px",
                }
              : undefined
          }
        />
        <path
          d="M668 124l2.5 7 7 2.5-7 2.5-2.5 7-2.5-7-7-2.5 7-2.5z"
          fill="#38BDF8"
          fillOpacity="0.48"
          className="nexis-bg-anim"
          style={
            animate
              ? {
                  animation: "nexisTwinkle 5.2s ease-in-out -3s infinite",
                  transformOrigin: "668px 134px",
                }
              : undefined
          }
        />
        <circle cx="312" cy="148" r="5" fill="#F472B6" fillOpacity="0.28" />
        <circle cx="964" cy="112" r="4.5" fill="#34D399" fillOpacity="0.28" />
        <circle cx="1312" cy="318" r="5" fill="#FBBF24" fillOpacity="0.32" />
        <circle cx="98" cy="404" r="4" fill="#A855F7" fillOpacity="0.26" />

        {!animate && (
          <>
            <path
              d="M-60 900 L-60 725 A72 72 0 0 1 68 692 A96 96 0 0 1 246 720 A76 76 0 0 1 392 768 A68 68 0 0 1 510 850 L510 900 Z"
              fill="url(#c9-cloud-left)"
              stroke="#C7D2FE"
              strokeOpacity="0.48"
              strokeWidth="2"
            />
            <path
              d="M930 900 L930 856 A70 70 0 0 1 1048 770 A88 88 0 0 1 1204 712 A104 104 0 0 1 1396 680 A78 78 0 0 1 1500 728 L1500 900 Z"
              fill="url(#c9-cloud-right)"
              stroke="#FBCFE8"
              strokeOpacity="0.62"
              strokeWidth="2"
            />
          </>
        )}
      </svg>

      {animate && (
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      )}
    </div>
  );
}

/* ============================================================================
 * 4. KITSUNE — SHRINE & SAKURA
 * Sprite-Cached 3D Tumbling Sakura Petals + Branch-Shedding Burst + Sun Motes
 * ========================================================================== */

interface SakuraPetal {
  x: number;
  y: number;
  size: number;
  depth: number;
  vy: number;
  vx: number;
  swayAmp: number;
  swayFreq: number;
  swayPhase: number;
  rot: number;
  rotSpeed: number;
  flipPhase: number;
  flipSpeed: number;
  spriteIdx: number;
  opacity: number;
}

interface SunMote {
  x: number;
  y: number;
  size: number;
  phase: number;
  speedY: number;
}

function KitsuneShrineScene({
  animate,
  scenicMode,
}: {
  animate: boolean;
  scenicMode: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useBackdropCanvas(canvasRef, animate, scenicMode, (width, height) => {
    const petalSprites = ["#F9A8D4", "#FBCFE8", "#F472B6", "#FCE7F3"].map(
      (hex) => createSakuraPetalSprite(hex, 28),
    );
    const moteSprite = createGlowDotSprite("#F59E0B", 24);

    function createPetal(w: number, h: number, fromBranch = false): SakuraPetal {
      const depth = 0.45 + Math.random() * 0.75;
      let x: number;
      let y: number;
      if (fromBranch) {
        const leftBranch = Math.random() < 0.65;
        x = leftBranch
          ? w * (0.03 + Math.random() * 0.19)
          : w * (0.88 + Math.random() * 0.1);
        y = h * (0.08 + Math.random() * 0.12);
      } else {
        x = Math.random() * w;
        y = Math.random() * h;
      }
      return {
        x,
        y,
        size: (13 + Math.random() * 10) * depth,
        depth,
        vy: (26 + Math.random() * 24) * depth,
        vx: (16 + Math.random() * 22) * depth,
        swayAmp: 16 + Math.random() * 24,
        swayFreq: 1.1 + Math.random() * 1.1,
        swayPhase: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 1.9,
        flipPhase: Math.random() * Math.PI * 2,
        flipSpeed: 1.8 + Math.random() * 2.2,
        spriteIdx: Math.floor(Math.random() * petalSprites.length),
        opacity: 0.42 + depth * 0.44,
      };
    }

    const petals: SakuraPetal[] = Array.from({ length: 42 }, () =>
      createPetal(width, height, false),
    );

    const motes: SunMote[] = Array.from({ length: 18 }, () => ({
      x: width * (0.68 + Math.random() * 0.28),
      y: height * (0.1 + Math.random() * 0.55),
      size: 12 + Math.random() * 12,
      phase: Math.random() * Math.PI * 2,
      speedY: 5 + Math.random() * 8,
    }));

    return {
      onImpulse(w, h) {
        // Shake 8 fresh petals directly off the sakura branches!
        for (let k = 0; k < 8; k++) {
          const idx = Math.floor(Math.random() * petals.length);
          const p = createPetal(w, h, true);
          p.vx *= 1.8;
          petals[idx] = p;
        }
      },
      draw(ctx, w, h, { dt, elapsed, reduced, impulse, scenic, mouseX }) {
        ctx.clearRect(0, 0, w, h);

        const gust =
          0.5 +
          0.4 * Math.sin(elapsed * 0.55) +
          0.85 * Math.pow(Math.max(0, Math.sin(elapsed * 0.34 - 0.5)), 5) +
          impulse * 1.9;

        // 1. Pre-rendered golden sun motes (zero shadowBlur!)
        for (const m of motes) {
          if (!reduced) {
            m.y -= m.speedY * dt;
            m.x += Math.sin(elapsed * 0.8 + m.phase) * 8 * dt;
            if (m.y < h * 0.06) {
              m.y = h * (0.55 + Math.random() * 0.2);
            }
          }
          const glow =
            0.25 + 0.55 * (0.5 + 0.5 * Math.sin(elapsed * 2 + m.phase));
          ctx.globalAlpha = glow;
          const half = m.size * 0.5;
          ctx.drawImage(moteSprite, m.x - half, m.y - half, m.size, m.size);
        }
        ctx.globalAlpha = 1;

        // 2. Pre-rendered 3D-tumbling sakura petals
        for (let i = 0; i < petals.length; i++) {
          const p = petals[i];
          if (!reduced) {
            p.swayPhase += p.swayFreq * dt;
            p.flipPhase += p.flipSpeed * dt;
            p.rot += p.rotSpeed * (0.7 + gust * 0.5) * dt;
            p.x +=
              (p.vx * (0.55 + gust * 0.9) +
                Math.cos(p.swayPhase) * p.swayAmp +
                mouseX * 14 * p.depth) *
              dt;
            p.y += p.vy * (0.85 + Math.sin(p.swayPhase) * 0.2) * dt;

            if (p.y > h + 24 || p.x > w + 32 || p.x < -32) {
              const fromBranch = Math.random() < 0.44;
              const fresh = createPetal(w, h, fromBranch);
              if (!fromBranch) {
                fresh.x = Math.random() * w * 0.95 - w * 0.08;
                fresh.y = -18;
              }
              petals[i] = fresh;
            }
          }

          const rx = p.x / w;
          const centerFade =
            rx > 0.24 && rx < 0.76 ? 0.48 + scenic * 0.52 : 1;
          const flipScale = 0.28 + 0.72 * Math.abs(Math.cos(p.flipPhase));

          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.scale(1, flipScale);
          ctx.globalAlpha = p.opacity * centerFade;
          const half = p.size * 0.5;
          ctx.drawImage(
            petalSprites[p.spriteIdx],
            -half,
            -half,
            p.size,
            p.size,
          );
          ctx.restore();
        }
      },
    };
  });

  return (
    <div className="relative h-full w-full overflow-hidden">
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMax slice"
        className="h-full w-full"
        fill="none"
      >
        <defs>
          <radialGradient id="kt-sun" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FDBA74" stopOpacity="0.52" />
            <stop offset="55%" stopColor="#FDE68A" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#FFF7EC" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="kt-hills" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F6D5B8" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#FFF7EC" stopOpacity="0.2" />
          </linearGradient>
        </defs>

        <circle
          cx="1180"
          cy="240"
          r="260"
          fill="url(#kt-sun)"
          className="nexis-bg-anim"
          style={
            animate
              ? {
                  animation: "nexisSunPulse 8s ease-in-out infinite",
                  transformOrigin: "1180px 240px",
                }
              : undefined
          }
        />
        <circle cx="1180" cy="240" r="108" fill="#FB923C" fillOpacity="0.24" />

        <path
          d="M-40 900 L-40 770 Q280 685 590 775 T1220 735 T1480 760 L1480 900 Z"
          fill="url(#kt-hills)"
        />

        <g transform="translate(1160 660)" opacity="0.3">
          <path d="M-12 0 Q100 14 212 0 L206 20 Q100 32 -6 20 Z" fill="#DC2626" />
          <rect x="8" y="42" width="184" height="16" rx="3" fill="#B91C1C" />
          <rect x="88" y="18" width="24" height="32" rx="3" fill="#7F1D1D" />
          <rect
            x="94"
            y="25"
            width="12"
            height="18"
            rx="1.5"
            fill="#FCD34D"
            fillOpacity="0.65"
          />
          <rect x="30" y="20" width="22" height="225" fill="#DC2626" />
          <rect x="148" y="20" width="22" height="225" fill="#DC2626" />
        </g>

        <g
          className="nexis-bg-anim"
          style={
            animate
              ? {
                  animation: "nexisBranchSway 7.8s ease-in-out infinite",
                  transformOrigin: "0px 110px",
                }
              : undefined
          }
        >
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
            { x: 64, y: 92, r: 16, o: 0.56 },
            { x: 138, y: 122, r: 19, o: 0.5 },
            { x: 196, y: 74, r: 14, o: 0.54 },
            { x: 238, y: 162, r: 17, o: 0.52 },
            { x: 306, y: 164, r: 13, o: 0.46 },
            { x: 96, y: 146, r: 12, o: 0.42 },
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

        <g
          className="nexis-bg-anim"
          style={
            animate
              ? {
                  animation: "nexisBranchSway 8.6s ease-in-out -2.2s infinite",
                  transformOrigin: "1440px 156px",
                }
              : undefined
          }
        >
          <path
            d="M1460 156 Q1374 134 1296 178"
            stroke="#6B3E44"
            strokeOpacity="0.28"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          {[
            { x: 1368, y: 146, r: 15, o: 0.48 },
            { x: 1308, y: 176, r: 13, o: 0.46 },
            { x: 1412, y: 172, r: 14, o: 0.44 },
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
      </svg>

      {animate && (
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      )}
    </div>
  );
}

/* ============================================================================
 * 5. GECKO-01 — LEGACY THE MATRIX
 * Sprite-Cached Head Glow + Impulse Surge + Scenic Full-Width Expansion
 * ========================================================================== */

const MATRIX_GLYPHS = "01ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ";

interface RainDrop {
  x: number;
  y: number;
  speed: number;
  length: number;
  baseOpacity: number;
  isCenter: boolean;
  chars: string[];
  flipTimer: number;
}

function randomGlyph(): string {
  return MATRIX_GLYPHS[Math.floor(Math.random() * MATRIX_GLYPHS.length)];
}

function MatrixLegacyScene({
  animate,
  scenicMode,
}: {
  animate: boolean;
  scenicMode: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useBackdropCanvas(canvasRef, animate, scenicMode, (width, height) => {
    const fontSize = 14;
    const headHalo = createGlowDotSprite("#00FF41", 26);

    const drops: RainDrop[] = [];
    const colStep = 28;
    for (let x = 14; x < width - 10; x += colStep) {
      const ratio = x / width;
      const isEdge = ratio < 0.24 || ratio > 0.76;
      if (!isEdge && Math.random() > 0.55) continue;
      const edgeFactor =
        ratio < 0.5 ? 1 - ratio / 0.28 : (ratio - 0.72) / 0.28;
      const clampedEdge = Math.max(0.22, Math.min(1, edgeFactor));
      const length = 9 + Math.floor(Math.random() * 11);
      drops.push({
        x,
        y: Math.random() * (height + 360) - 260,
        speed: 38 + Math.random() * 44,
        length,
        baseOpacity: clampedEdge * 0.65,
        isCenter: !isEdge,
        chars: Array.from({ length }, () => randomGlyph()),
        flipTimer: Math.random() * 0.3,
      });
    }

    return {
      draw(ctx, w, h, { dt, reduced, impulse, scenic }) {
        ctx.clearRect(0, 0, w, h);
        ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        const speedMult = 1 + impulse * 2.2;

        for (const drop of drops) {
          const visibility = drop.isCenter ? scenic * 0.75 : 1;
          if (visibility < 0.04) continue;

          if (!reduced) {
            drop.y += drop.speed * speedMult * dt;
            drop.flipTimer -= dt * speedMult;
            if (drop.flipTimer <= 0) {
              drop.flipTimer = 0.12 + Math.random() * 0.14;
              const mutateIdx = Math.floor(Math.random() * drop.chars.length);
              drop.chars[mutateIdx] = randomGlyph();
            }
            if (drop.y - drop.length * (fontSize + 4) > h + 40) {
              drop.y = -Math.random() * 180;
              drop.speed = 38 + Math.random() * 44;
            }
          }

          const stepY = fontSize + 5;
          const op = drop.baseOpacity * visibility;
          for (let i = 0; i < drop.length; i += 1) {
            const cy = drop.y - i * stepY;
            if (cy < -stepY || cy > h + stepY) continue;
            const fade = Math.max(0, 1 - i / drop.length);
            if (i === 0) {
              // Fast sprite halo instead of expensive shadowBlur
              ctx.globalAlpha = Math.min(0.85, op * 1.1);
              ctx.drawImage(headHalo, drop.x - 13, cy - 13, 26, 26);
              ctx.globalAlpha = 1;
              ctx.fillStyle = `rgba(209, 250, 229, ${Math.min(0.95, op * 1.5)})`;
            } else {
              ctx.fillStyle = `rgba(0, 255, 65, ${op * fade * fade})`;
            }
            ctx.fillText(drop.chars[i], drop.x, cy);
          }
        }
      },
    };
  });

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
