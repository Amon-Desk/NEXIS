"use client";

import { useEffect, useRef, useState } from "react";
import type { HubThemeId } from "@/components/shared/HubThemeContext";

export type RigMood =
  | "happy"
  | "annoyed"
  | "furious"
  | "rage"
  | "dizzy"
  | "yawning"
  | "sleeping"
  | "petting"
  | "star"
  | "love";

export interface RigMotionRef {
  vx: number;
  vy: number;
  rot: number;
  grounded: boolean;
  lookX: number; // -1..1
  lookY: number; // -1..1
  tapPulse: number; // 0..1 decays fast
  shockPulse: number; // 0..1 for bonk / startled / fast throw!
  curious: number; // 0..1 when cursor hovers nearby
}

interface RiggedMascotCanvasProps {
  theme: HubThemeId;
  mood: RigMood;
  waddling: boolean;
  dragging: boolean;
  flipX: boolean;
  fallbackSrc: string;
  alt: string;
  glowFilter: string;
  motionRef: React.MutableRefObject<RigMotionRef>;
  className?: string;
}

type ImageMap = Record<string, HTMLImageElement>;

const RIG_PARTS: Record<HubThemeId, readonly string[]> = {
  vice: [
    "head",
    "ear_l",
    "ear_r",
    "arm_l",
    "arm_r",
    "torso",
    "tail",
    "leg_l",
    "leg_r",
    "eye_l",
    "eye_r",
    "brow_l",
    "brow_r",
    "mouth",
  ],
  kitsune: [
    "head",
    "ear_l",
    "ear_r",
    "torso",
    "bell",
    "tail_l",
    "tail_r",
    "eye_l",
    "eye_r",
    "brow_l",
    "brow_r",
    "mouth",
  ],
  nordic: ["__dino_full"],
  matrix: ["__gecko"],
  cloud9: [
    "head",
    "ear_l",
    "ear_r",
    "torso",
    "tail",
    "paws_flowers",
    "eye_l",
    "eye_r",
    "brow_l",
    "brow_r",
    "mouth",
  ],
};

const FOLDER_BY_THEME: Record<HubThemeId, string> = {
  vice: "peppy",
  kitsune: "kitsune",
  nordic: "dino",
  matrix: "matrix",
  cloud9: "cloudy",
};

// Module-level image cache so theme swaps are instant
const imageCache = new Map<string, ImageMap>();
const loadPromises = new Map<string, Promise<ImageMap | null>>();

function loadRigImages(theme: HubThemeId): Promise<ImageMap | null> {
  const folder = FOLDER_BY_THEME[theme];
  if (!folder) return Promise.resolve(null);
  const cached = imageCache.get(folder);
  if (cached) return Promise.resolve(cached);

  const existing = loadPromises.get(folder);
  if (existing) return existing;

  const partNames = [...RIG_PARTS[theme], "__spoon"];
  const promise = new Promise<ImageMap | null>((resolve) => {
    const map: ImageMap = {};
    let remaining = partNames.length;
    let failed = false;

    const done = () => {
      remaining -= 1;
      if (remaining === 0) {
        if (failed) {
          resolve(null);
        } else {
          imageCache.set(folder, map);
          resolve(map);
        }
      }
    };

    for (const name of partNames) {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        map[name] = img;
        done();
      };
      img.onerror = () => {
        if (name !== "__spoon") failed = true;
        done();
      };
      img.src =
        name === "__spoon"
          ? "/vfx/spoon.png"
          : name === "__gecko"
            ? "/mascots/gecko.png"
            : name === "__dino_full"
              ? "/mascots/dino.png"
              : `/mascots/rig/${folder}/${name}.png`;
    }
  });

  loadPromises.set(folder, promise);
  return promise;
}

/**
 * Draw an image centered on its pivot (px, py) normalized to [0..1]
 * placed at logical canvas coordinates (x, y) with size (w, h).
 */
function drawPart(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
  px = 0.5,
  py = 0.5,
  rot = 0,
  sx = 1,
  sy = 1,
  alpha = 1,
) {
  if (!img) return;
  ctx.save();
  if (alpha < 1) ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  if (rot !== 0) ctx.rotate(rot);
  if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
  ctx.drawImage(img, -w * px, -h * py, w, h);
  ctx.restore();
}

/**
 * Soft-body mesh-like strip bend!
 * Slices a PNG along its primary axis and bends the tip quadratically (bend * t^2)
 * so tails, ears, and dresses curve like plush fabric instead of rotating stiffly.
 */
function drawBendablePart(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
  px: number,
  py: number,
  rot: number,
  axis: "y-down" | "y-up" | "x-left" | "x-right",
  bendPx: number,
  stretch = 1,
  strips = 10,
) {
  if (!img) return;
  ctx.save();
  ctx.translate(x, y);
  if (rot !== 0) ctx.rotate(rot);

  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const ox = -w * px;
  const oy = -h * py;

  if (axis === "y-down" || axis === "y-up") {
    const sh = ih / strips;
    const dh = (h / strips) * stretch;
    for (let i = 0; i < strips; i++) {
      // t = 0 at anchored base, 1 at free swinging tip
      const t = axis === "y-down" ? i / (strips - 1) : (strips - 1 - i) / (strips - 1);
      const wave = bendPx * t * t;
      ctx.drawImage(
        img,
        0,
        i * sh,
        iw,
        sh + 0.8,
        ox + wave,
        oy + i * dh,
        w,
        dh + 0.8,
      );
    }
  } else {
    const sw = iw / strips;
    const dw = (w / strips) * stretch;
    for (let i = 0; i < strips; i++) {
      const t = axis === "x-right" ? i / (strips - 1) : (strips - 1 - i) / (strips - 1);
      const wave = bendPx * t * t;
      ctx.drawImage(
        img,
        i * sw,
        0,
        sw + 0.8,
        ih,
        ox + i * dw,
        oy + wave,
        dw + 0.8,
        h,
      );
    }
  }
  ctx.restore();
}

function drawClosedEyeArc(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  color: string,
  happyUp: boolean,
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3.6;
  ctx.lineCap = "round";
  ctx.beginPath();
  if (happyUp) {
    ctx.arc(x, y + 2, rx, Math.PI * 1.15, Math.PI * 1.85);
  } else {
    ctx.arc(x, y - 2, rx, Math.PI * 0.15, Math.PI * 0.85);
  }
  ctx.stroke();
  ctx.restore();
}

function drawSpiralEye(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  phase: number,
  color: string,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(phase);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.6;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let a = 0; a < Math.PI * 3.8; a += 0.28) {
    const r = (a / (Math.PI * 3.8)) * radius;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (a === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.restore();
}

function drawShoutMouth(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  strokeColor: string,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "#8a2335";
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Cute tongue
  ctx.fillStyle = "#ff8598";
  ctx.beginPath();
  ctx.ellipse(0, ry * 0.35, rx * 0.58, ry * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawOMouth(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  strokeColor: string,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "#9b3348";
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#ff9bad";
  ctx.beginPath();
  ctx.ellipse(0, ry * 0.32, rx * 0.55, ry * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawWavyMouth(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  halfW: number,
  amp: number,
  phase: number,
  strokeColor: string,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 2.6;
  ctx.lineCap = "round";
  ctx.beginPath();
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = -halfW + t * halfW * 2;
    const py = Math.sin(t * Math.PI * 2.5 + phase) * amp;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.restore();
}

function drawGrittedMouth(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  strokeColor: string,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 2.4;
  const rx = w / 2;
  const ry = h / 2;
  ctx.beginPath();
  ctx.roundRect(-rx, -ry, w, h, ry * 0.8);
  ctx.fill();
  ctx.stroke();
  // Teeth divider lines
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-rx + 2, 0);
  ctx.lineTo(rx - 2, 0);
  ctx.moveTo(-w * 0.16, -ry + 1);
  ctx.lineTo(-w * 0.16, ry - 1);
  ctx.moveTo(w * 0.16, -ry + 1);
  ctx.lineTo(w * 0.16, ry - 1);
  ctx.stroke();
  ctx.restore();
}

function drawSurprisedEye(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  strokeColor: string,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Pinprick pupil
  ctx.fillStyle = strokeColor;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.34, 0, Math.PI * 2);
  ctx.fill();
  // Crisp highlight dot
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(-radius * 0.28, -radius * 0.28, radius * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHalfLidEye(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
  skinColor: string,
  outlineColor: string,
  lidDrop = 0.42,
) {
  if (!img) return;
  drawPart(ctx, img, x, y, w, h, 0.5, 0.5);
  // Cover upper lid portion with soft skin tone + straight annoyed lid stroke
  const lidY = y - h * 0.5 + h * lidDrop;
  ctx.save();
  ctx.fillStyle = skinColor;
  ctx.fillRect(x - w * 0.56, y - h * 0.56, w * 1.12, h * (lidDrop + 0.06));
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = 2.8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - w * 0.48, lidY);
  ctx.lineTo(x + w * 0.48, lidY);
  ctx.stroke();
  ctx.restore();
}

function drawCheekGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
  alpha: number,
) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSleepBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
) {
  if (radius < 1.5) return;
  ctx.save();
  ctx.fillStyle = "rgba(186, 230, 253, 0.72)";
  ctx.strokeStyle = "rgba(56, 189, 248, 0.85)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
  ctx.beginPath();
  ctx.arc(x - radius * 0.32, y - radius * 0.32, radius * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawAngryEyeGlint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  alpha: number,
) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHeartEye(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  pulse = 1,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = "#ff4d8d";
  ctx.strokeStyle = "#8a1e47";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.45);
  ctx.bezierCurveTo(-size * 0.9, -size * 0.1, -size * 0.85, -size * 0.95, 0, -size * 0.35);
  ctx.bezierCurveTo(size * 0.85, -size * 0.95, size * 0.9, -size * 0.1, 0, size * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.beginPath();
  ctx.arc(-size * 0.28, -size * 0.28, size * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawStarEye(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  rot: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = "#fbbf24";
  ctx.strokeStyle = "#92400e";
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  const spikes = 4;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? radius : radius * 0.38;
    const angle = (i * Math.PI) / spikes;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#fffbeb";
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFoxfire(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  phase: number,
  color: string,
) {
  const bob = Math.sin(phase * 3.1) * 4;
  const scale = 0.88 + Math.sin(phase * 4.7) * 0.16;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.scale(scale, scale);
  // Outer glow
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.45;
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fill();
  // Inner flame teardrop
  ctx.globalAlpha = 0.92;
  ctx.fillStyle = "#fef08a";
  ctx.beginPath();
  ctx.moveTo(0, -11);
  ctx.quadraticCurveTo(8, 0, 0, 9);
  ctx.quadraticCurveTo(-8, 0, 0, -11);
  ctx.fill();
  ctx.restore();
}

function drawPuff(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  t: number,
) {
  if (t <= 0 || t >= 1) return;
  const r = 3 + t * 8;
  ctx.save();
  ctx.globalAlpha = (1 - t) * 0.72;
  ctx.fillStyle = "#e0f2fe";
  ctx.strokeStyle = "#7dd3fc";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(x - t * 18, y - t * 8, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawCloudySleepStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  phase: number,
) {
  const alpha = 0.4 + (Math.sin(phase * 2.2) + 1) * 0.3;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y + Math.sin(phase * 1.4) * 4);
  ctx.fillStyle = "#fde047";
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? 5.5 : 2.1;
    const a = (i * Math.PI) / 4;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSleepyTear(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  phase: number,
) {
  const pulse = 0.92 + Math.sin(phase * 2.4) * 0.14;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = "#bae6fd";
  ctx.strokeStyle = "#0284c7";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -5.5);
  ctx.quadraticCurveTo(5, 2, 0, 6);
  ctx.quadraticCurveTo(-5, 2, 0, -5.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(-1.2, 1.2, 1.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawShockRays(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  phase: number,
) {
  const pulse = 1 + Math.sin(phase * 6) * 0.12;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(pulse, pulse);
  ctx.strokeStyle = "#f59e0b";
  ctx.lineWidth = 2.8;
  ctx.lineCap = "round";
  for (const ang of [-2.25, -1.65, -1.05]) {
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * 10, Math.sin(ang) * 10);
    ctx.lineTo(Math.cos(ang) * 20, Math.sin(ang) * 20);
    ctx.stroke();
  }
  ctx.restore();
}

function drawAngrySteam(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  phase: number,
  intense = false,
) {
  const count = intense ? 2 : 1;
  for (let i = 0; i < count; i++) {
    const t = ((phase * (intense ? 1.55 : 0.9) + i * 0.5) % 1);
    const r = 3.2 + t * (intense ? 7.5 : 5.5);
    ctx.save();
    ctx.globalAlpha = (1 - t) * (intense ? 0.85 : 0.65);
    ctx.fillStyle = intense ? "#fee2e2" : "#f1f5f9";
    ctx.strokeStyle = intense ? "#ef4444" : "#94a3b8";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x - t * (intense ? 26 : 18), y - t * (intense ? 12 : 8), r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Draw `spoon.png` anchored right on its handle grip.
 * In the raw asset: handle tip is TOP-LEFT (~0.04, 0.04),
 * comfortable grip point is (~0.26, 0.26), and the bowl extends to BOTTOM-RIGHT (~0.85, 0.85).
 */
function drawSpoonInHand(
  ctx: CanvasRenderingContext2D,
  spoon: HTMLImageElement | undefined,
  x: number,
  y: number,
  rot: number,
  size = 92,
  flipHorizontal = false,
) {
  if (!spoon) return;
  const aspect = spoon.naturalHeight / Math.max(1, spoon.naturalWidth);
  const w = size;
  const h = size * aspect;
  ctx.save();
  ctx.translate(x, y);
  if (flipHorizontal) ctx.scale(-1, 1);
  ctx.rotate(rot);
  // Anchor handle grip at origin (0, 0) so handle sits inside hand/mouth and bowl extends outward
  ctx.drawImage(spoon, -w * 0.26, -h * 0.26, w, h);
  ctx.restore();
}

// Secondary-motion damped spring state
interface SpringState {
  headTilt: number;
  vHeadTilt: number;
  earL: number;
  vEarL: number;
  earR: number;
  vEarR: number;
  tail: number;
  vTail: number;
  armL: number;
  vArmL: number;
  armR: number;
  vArmR: number;
  bell: number;
  vBell: number;
  lookX: number;
  lookY: number;
  flipScale: number; // smoothly animates +1 <-> -1 (paper-turn flip!)
  blinkTimer: number;
  blinkAmount: number; // 0 open, 1 closed
  phase: number;
}

function stepSpring(
  val: number,
  vel: number,
  target: number,
  stiffness: number,
  damping: number,
  dt: number,
): [number, number] {
  const force = (target - val) * stiffness;
  const nextVel = (vel + force * dt) * Math.exp(-damping * dt);
  return [val + nextVel * dt, nextVel];
}

export default function RiggedMascotCanvas({
  theme,
  mood,
  waddling,
  dragging,
  flipX,
  fallbackSrc,
  alt,
  glowFilter,
  motionRef,
  className = "",
}: RiggedMascotCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [images, setImages] = useState<ImageMap | null>(null);

  const moodRef = useRef(mood);
  moodRef.current = mood;
  const waddlingRef = useRef(waddling);
  waddlingRef.current = waddling;
  const draggingRef = useRef(dragging);
  draggingRef.current = dragging;
  const flipXRef = useRef(flipX);
  flipXRef.current = flipX;
  const themeRef = useRef(theme);
  themeRef.current = theme;

  const springRef = useRef<SpringState>({
    headTilt: 0,
    vHeadTilt: 0,
    earL: 0,
    vEarL: 0,
    earR: 0,
    vEarR: 0,
    tail: 0,
    vTail: 0,
    armL: 0,
    vArmL: 0,
    armR: 0,
    vArmR: 0,
    bell: 0,
    vBell: 0,
    lookX: 0,
    lookY: 0,
    flipScale: flipX ? -1 : 1,
    blinkTimer: 2.8,
    blinkAmount: 0,
    phase: 0,
  });

  useEffect(() => {
    let active = true;
    setImages(imageCache.get(FOLDER_BY_THEME[theme]) ?? null);
    loadRigImages(theme).then((loaded) => {
      if (active && loaded) setImages(loaded);
    });
    return () => {
      active = false;
    };
  }, [theme]);

  useEffect(() => {
    if (!images) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let rafId = 0;
    let lastTime = performance.now();

    function render(now: number) {
      const dt = Math.min(0.033, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;

      const c = canvasRef.current;
      if (!c) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cssW = c.clientWidth || 74;
      const cssH = c.clientHeight || 74;
      const bw = Math.round(cssW * dpr);
      const bh = Math.round(cssH * dpr);
      if (c.width !== bw || c.height !== bh) {
        c.width = bw;
        c.height = bh;
      }

      const context = c.getContext("2d");
      if (!context) return;

      const s = springRef.current;
      const m = motionRef.current;
      const curMood = moodRef.current;
      const curTheme = themeRef.current;
      const isWad = waddlingRef.current;
      const isDrag = draggingRef.current;

      // Advance time phase based on emotional energy
      const energy =
        curMood === "rage"
          ? 3.2
          : curMood === "furious"
            ? 2.1
            : curMood === "petting"
              ? 1.9
              : curMood === "dizzy"
                ? 2.4
                : curMood === "sleeping"
                  ? 0.45
                  : isWad
                    ? 2.2
                    : 1.0;

      if (!reducedMotion) {
        s.phase += dt * energy * 3.1;
      }

      // Smooth gaze tracking
      s.lookX += (m.lookX - s.lookX) * Math.min(1, dt * 8);
      s.lookY += (m.lookY - s.lookY) * Math.min(1, dt * 8);

      // Natural auto-blink
      if (curMood === "happy" || curMood === "annoyed" || curMood === "furious") {
        s.blinkTimer -= dt;
        if (s.blinkTimer <= 0) {
          s.blinkTimer = 3.0 + Math.random() * 2.8;
        }
        const inBlink = s.blinkTimer > 2.86;
        s.blinkAmount = inBlink ? 1 : 0;
      } else {
        s.blinkAmount = 0;
      }

      // Velocity influence for follow-through lag
      const velClampX = Math.max(-1, Math.min(1, m.vx / 600));
      const velClampY = Math.max(-1, Math.min(1, m.vy / 600));
      const tap = m.tapPulse;
      const isShocked = m.shockPulse > 0.12 || (!m.grounded && !isDrag && Math.hypot(m.vx, m.vy) > 420);
      const isWinking = curMood === "happy" && tap > 0.38;
      const sleepBubbleR = curMood === "sleeping" ? 4.2 + (Math.sin(s.phase) + 1) * 2.8 : 0;
      const heartPulse = 1 + Math.sin(s.phase * 2.8) * 0.12;
      const starSpin = Math.sin(s.phase * 1.7) * 0.25;
      const curiousTilt = m.curious * (s.lookX >= 0 ? 0.1 : -0.1);
      // Dino playful idle snort cycle (fires briefly every ~6s when happy)
      const dinoSnortCycle = (s.phase * 0.18) % 1;
      const dinoSnortT = curTheme === "nordic" && curMood === "happy" && dinoSnortCycle < 0.22 ? dinoSnortCycle / 0.22 : 0;
      // Cloudy gentle floating offset
      const cloudyFloat = curTheme === "cloud9" ? Math.sin(s.phase * 0.9) * (curMood === "sleeping" ? 5.5 : 2.8) : 0;

      // Compute organic spring targets
      const idleWave = Math.sin(s.phase);
      const idleWaveLag = Math.sin(s.phase - 0.7);
      const idleFast = Math.sin(s.phase * 1.9);

      const targetHeadTilt =
        curMood === "petting" || curMood === "love"
          ? Math.sin(s.phase * 1.1) * 0.14
          : curMood === "yawning"
            ? -0.1 + Math.sin(s.phase * 0.9) * 0.04
            : curMood === "sleeping"
              ? 0.14 + Math.sin(s.phase) * 0.03
              : curMood === "dizzy"
                ? Math.sin(s.phase * 1.5) * 0.22
                : curMood === "rage"
                  ? Math.sin(s.phase * 3.5) * 0.09
                  : isWad
                    ? idleWave * 0.07
                    : -velClampX * 0.18 + s.lookX * 0.07 + idleWave * 0.025 + curiousTilt;

      const targetEarL =
        (curMood === "sleeping" || curMood === "yawning" ? 0.22 : curMood === "petting" || curMood === "love" ? 0.16 : -m.curious * 0.18) +
        idleWaveLag * (curMood === "rage" ? 0.18 : 0.07) +
        velClampY * 0.26 -
        velClampX * 0.18 -
        tap * 0.22;

      const targetEarR =
        (curMood === "sleeping" || curMood === "yawning" ? -0.22 : curMood === "petting" || curMood === "love" ? -0.16 : m.curious * 0.18) -
        idleWaveLag * (curMood === "rage" ? 0.18 : 0.07) -
        velClampY * 0.26 -
        velClampX * 0.18 +
        tap * 0.22;

      const targetTail =
        (curMood === "petting" || curMood === "love" || curMood === "star"
          ? idleFast * 0.44
          : curMood === "rage"
            ? idleFast * 0.36
            : curMood === "sleeping"
              ? curTheme === "nordic" && Math.sin(s.phase * 0.7) > 0.75
                ? idleFast * 0.24 // Dino dreams of chasing butterflies!
                : idleWave * 0.08
              : idleWaveLag * (isWad ? 0.34 : 0.18)) -
        velClampX * 0.38;

      const targetArmL = isWad
        ? idleWave * 0.32
        : isDrag
          ? 0.45 + idleFast * 0.18
          : curMood === "rage"
            ? -0.25 + idleFast * 0.2
            : idleWaveLag * 0.07 - velClampY * 0.3;

      const targetArmR = isWad
        ? -idleWave * 0.32
        : isDrag
          ? -0.45 - idleFast * 0.18
          : curMood === "rage"
            ? -0.75 + Math.sin(s.phase * 2.4) * 0.62
            : curMood === "happy"
              ? -0.15 + Math.sin(s.phase * 1.15) * 0.16
              : -idleWaveLag * 0.07 + velClampY * 0.3;

      const targetBell =
        idleWaveLag * (isWad ? 0.3 : 0.1) - velClampX * 0.45 + m.rot * 0.012;

      // Step springs (distinct stiffness/damping for natural weight!)
      [s.headTilt, s.vHeadTilt] = stepSpring(s.headTilt, s.vHeadTilt, targetHeadTilt, 85, 8.5, dt);
      [s.earL, s.vEarL] = stepSpring(s.earL, s.vEarL, targetEarL, 110, 6.2, dt);
      [s.earR, s.vEarR] = stepSpring(s.earR, s.vEarR, targetEarR, 110, 6.2, dt);
      [s.tail, s.vTail] = stepSpring(s.tail, s.vTail, targetTail, 95, 5.4, dt);
      [s.armL, s.vArmL] = stepSpring(s.armL, s.vArmL, targetArmL, 130, 8.0, dt);
      [s.armR, s.vArmR] = stepSpring(s.armR, s.vArmR, targetArmR, 145, 7.6, dt);
      [s.bell, s.vBell] = stepSpring(s.bell, s.vBell, targetBell, 120, 4.8, dt);

      // Logical 200x200 coordinate space
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, bw, bh);
      context.scale(bw / 200, bh / 200);

      // Smooth paper-turn flip (+1 <-> -1) instead of instant snap or spinning
      const targetFlip = flipXRef.current ? -1 : 1;
      s.flipScale += (targetFlip - s.flipScale) * Math.min(1, dt * 16);
      if (Math.abs(targetFlip - s.flipScale) < 0.01) s.flipScale = targetFlip;

      if (Math.abs(s.flipScale) > 0.02) {
        context.translate(100, 0);
        context.scale(s.flipScale, 1);
        context.translate(-100, 0);
      } else {
        // Avoid degenerate zero-scale frame
        context.translate(100, 0);
        context.scale(0.02 * (targetFlip >= 0 ? 1 : -1), 1);
        context.translate(-100, 0);
      }

      // Subtle breathing bob (Peppy bounces perkier, Cloudy floats softly!)
      const breathAmp =
        curMood === "sleeping"
          ? 3.0
          : curTheme === "vice"
            ? isWad
              ? 4.4
              : 2.8
            : isWad
              ? 3.6
              : 1.9;
      const bobY = Math.sin(s.phase) * breathAmp - tap * 5.0 + cloudyFloat;
      const breathScaleX = 1 - Math.sin(s.phase) * 0.016 + tap * 0.06;
      const breathScaleY = 1 + Math.sin(s.phase) * 0.018 - tap * 0.06;

      // Ground walk swing
      const legStrideL = isWad ? Math.sin(s.phase) * 0.24 : isDrag ? Math.sin(s.phase * 1.4) * 0.22 : 0;
      const legStrideR = isWad ? -Math.sin(s.phase) * 0.24 : isDrag ? -Math.sin(s.phase * 1.4) * 0.22 : 0;

      // Always read the image map matching the current theme (prevents 1-frame mismatch on theme swap!)
      const img = imageCache.get(FOLDER_BY_THEME[curTheme]);
      if (!img) {
        rafId = window.requestAnimationFrame(render);
        return;
      }
      if (curTheme === "vice") {
        // ---- PEPPY (Pig in coral dress) ----
        // 1. Curly tail (behind torso, spring-bent!)
        drawBendablePart(
          context,
          img.tail,
          144,
          141 + bobY * 0.5,
          36,
          26,
          0.18,
          0.55,
          s.tail * 0.55,
          "x-right",
          s.tail * 10,
          1,
          8,
        );

        // 2. Legs (under dress hem)
        drawPart(context, img.leg_l, 84, 152 + bobY * 0.2, 32, 50, 0.5, 0.16, legStrideL);
        drawPart(context, img.leg_r, 114, 152 + bobY * 0.2, 32, 50, 0.5, 0.16, legStrideR);

        // 3. Left arm (behind dress edge)
        drawPart(context, img.arm_l, 68, 118 + bobY * 0.7, 44, 38, 0.82, 0.26, s.armL - 0.1);

        // 4. Torso coral dress (softly breathing + hem sway)
        drawBendablePart(
          context,
          img.torso,
          100,
          104 + bobY * 0.65,
          96,
          78,
          0.5,
          0.1,
          0,
          "y-down",
          -velClampX * 5 + Math.sin(s.phase - 0.5) * (isWad ? 4 : 1.5),
          breathScaleY,
          10,
        );

        // 5. Right arm (front waving arm + properly gripped spoon in rage!)
        context.save();
        context.translate(128, 116 + bobY * 0.7);
        context.rotate(s.armR - 0.25);
        if (curMood === "rage") {
          // Big comical meme spoon swung boldly from Peppy's hoof!
          drawSpoonInHand(
            context,
            img.__spoon,
            18,
            24,
            -1.08 + Math.sin(s.phase * 2.5) * 0.24,
            100,
            false,
          );
        }
        if (img.arm_r) context.drawImage(img.arm_r, -12, -10, 46, 44);
        context.restore();

        // 6. Head group (tilts smoothly + carries ears + animated face)
        context.save();
        context.translate(100, 100 + bobY);
        context.rotate(s.headTilt);

        // Ears (soft floppy bend behind head!)
        drawBendablePart(
          context,
          img.ear_l,
          -34,
          -58,
          44,
          38,
          0.78,
          0.32,
          s.earL,
          "y-down",
          s.earL * 14,
          1,
          8,
        );
        drawBendablePart(
          context,
          img.ear_r,
          34,
          -58,
          46,
          40,
          0.22,
          0.32,
          s.earR,
          "y-down",
          s.earR * 14,
          1,
          8,
        );

        // Head base
        drawPart(context, img.head, 0, -28, 108, 99, 0.5, 0.5, 0, breathScaleX, breathScaleY);

        // Animated Face
        const gx = s.lookX * 3.0;
        const gy = s.lookY * 2.2;
        if (curMood === "love") {
          drawCheekGlow(context, -34, -14, 12, 7, "#ff4d8d", 0.58);
          drawCheekGlow(context, 34, -14, 12, 7, "#ff4d8d", 0.58);
          drawHeartEye(context, -22, -31, 11.5, heartPulse);
          drawHeartEye(context, 22, -31, 11.5, heartPulse);
        } else if (curMood === "star") {
          drawStarEye(context, -22, -31, 12, starSpin);
          drawStarEye(context, 22, -31, 12, -starSpin);
        } else if (curMood === "petting") {
          drawCheekGlow(context, -34, -14, 11, 6.5, "#ff7aa2", 0.52);
          drawCheekGlow(context, 34, -14, 11, 6.5, "#ff7aa2", 0.52);
          drawClosedEyeArc(context, -22, -30, 9.5, "#5c2a3a", true);
          drawClosedEyeArc(context, 22, -30, 9.5, "#5c2a3a", true);
        } else if (curMood === "yawning") {
          drawClosedEyeArc(context, -22, -31, 9, "#5c2a3a", false);
          drawClosedEyeArc(context, 22, -31, 9, "#5c2a3a", false);
        } else if (curMood === "rage") {
          drawCheekGlow(context, 0, -48, 36, 16, "#ef4444", 0.18 + Math.sin(s.phase * 2.5) * 0.07);
          drawPart(context, img.eye_l, -22 + gx * 0.5, -31 + gy * 0.5, 22, 26, 0.5, 0.5);
          drawPart(context, img.eye_r, 22 + gx * 0.5, -31 + gy * 0.5, 24, 26, 0.5, 0.5);
          drawAngryEyeGlint(context, -22, -31, 4, "#fbbf24", 0.72);
          drawAngryEyeGlint(context, 22, -31, 4, "#fbbf24", 0.72);
        } else if (curMood === "sleeping") {
          drawClosedEyeArc(context, -22, -31, 9, "#5c2a3a", false);
          drawClosedEyeArc(context, 22, -31, 9, "#5c2a3a", false);
          drawSleepBubble(context, 14, -4, sleepBubbleR);
        } else if (curMood === "dizzy") {
          drawSpiralEye(context, -22, -31, 10, s.phase * 2.6, "#5c2a3a");
          drawSpiralEye(context, 22, -31, 10, -s.phase * 2.6, "#5c2a3a");
        } else if (isShocked) {
          drawSurprisedEye(context, -22, -31, 10.5, "#5c2a3a");
          drawSurprisedEye(context, 22, -31, 10.5, "#5c2a3a");
        } else if (curMood === "annoyed") {
          drawHalfLidEye(context, img.eye_l, -22 + gx * 0.4, -31, 22, 26, "#ffd6e0", "#5c2a3a", 0.44);
          drawHalfLidEye(context, img.eye_r, 22 + gx * 0.4, -31, 24, 26, "#ffd6e0", "#5c2a3a", 0.44);
        } else if (isWinking) {
          drawClosedEyeArc(context, -22, -30, 9.5, "#5c2a3a", true);
          drawPart(context, img.eye_r, 22 + gx, -31 + gy, 24, 26, 0.5, 0.5);
        } else {
          const eyeSy = s.blinkAmount > 0.5 ? 0.14 : 1;
          drawPart(context, img.eye_l, -22 + gx, -31 + gy, 22, 26, 0.5, 0.5, 0, 1, eyeSy);
          drawPart(context, img.eye_r, 22 + gx, -31 + gy, 24, 26, 0.5, 0.5, 0, 1, eyeSy);
        }

        // Eyebrows (raise when shocked, furrow dynamically on annoyed/furious/rage)
        const browDrop = isShocked
          ? -5
          : curMood === "rage"
            ? 7
            : curMood === "furious"
              ? 5
              : curMood === "annoyed"
                ? 3
                : 0;
        const browTilt = isShocked
          ? -0.14
          : curMood === "rage"
            ? 0.48
            : curMood === "furious"
              ? 0.34
              : curMood === "annoyed"
                ? 0.2
                : 0;
        drawPart(context, img.brow_l, -23 + gx * 0.4, -49 + browDrop, 14, 8, 0.5, 0.5, browTilt);
        drawPart(context, img.brow_r, 23 + gx * 0.4, -49 + browDrop, 14, 8, 0.5, 0.5, -browTilt);

        // Mouth
        if (curMood === "rage") {
          drawShoutMouth(context, 0, 2, 13, 10, "#5c2a3a");
        } else if (curMood === "yawning") {
          drawOMouth(context, 0, 3, 9.5, 11.5, "#5c2a3a");
        } else if (curMood === "furious") {
          drawGrittedMouth(context, 0, 3, 24, 10, "#5c2a3a");
        } else if (curMood === "annoyed") {
          drawWavyMouth(context, 0, 3, 10, 1.8, 0, "#5c2a3a");
        } else if (curMood === "dizzy") {
          drawWavyMouth(context, 0, 3, 10, 2.8, s.phase * 1.4, "#5c2a3a");
        } else if (isShocked) {
          drawOMouth(context, 0, 3, 8.5, 9.5, "#5c2a3a");
        } else if (curMood !== "sleeping") {
          drawPart(context, img.mouth, 0, 2, 34, 20, 0.5, 0.5);
        }

        context.restore();
      } else if (curTheme === "kitsune") {
        // ---- KITSUNE (Dual-tail shrine fox) ----
        // 1. Two big fluffy tails (opposite-phase soft S-curve bend!)
        drawBendablePart(
          context,
          img.tail_l,
          68,
          154 + bobY * 0.35,
          68,
          84,
          0.78,
          0.86,
          s.tail * 0.32 - 0.08,
          "y-up",
          s.tail * 18 + Math.sin(s.phase - 0.8) * 6,
          1,
          12,
        );
        drawBendablePart(
          context,
          img.tail_r,
          132,
          156 + bobY * 0.35,
          76,
          68,
          0.18,
          0.82,
          -s.tail * 0.32 + 0.08,
          "y-up",
          -s.tail * 18 - Math.sin(s.phase - 0.8) * 6,
          1,
          12,
        );

        // 2. Seated body with red ribbon
        drawPart(context, img.torso, 100, 146 + bobY * 0.35, 88, 86, 0.5, 0.5, 0, breathScaleX, breathScaleY);

        // 3. Golden shrine bell (damped pendulum!)
        drawPart(context, img.bell, 108, 127 + bobY * 0.5, 22, 24, 0.5, 0.14, s.bell);

        // 4. Head group + bendable tall ears + animated face
        context.save();
        context.translate(100, 110 + bobY);
        context.rotate(s.headTilt);

        drawBendablePart(
          context,
          img.ear_l,
          -34,
          -52,
          50,
          68,
          0.62,
          0.88,
          s.earL * 0.6,
          "y-up",
          s.earL * 15,
          1,
          10,
        );
        drawBendablePart(
          context,
          img.ear_r,
          34,
          -52,
          48,
          66,
          0.38,
          0.88,
          s.earR * 0.6,
          "y-up",
          s.earR * 15,
          1,
          10,
        );

        drawPart(context, img.head, 0, -28, 108, 94, 0.5, 0.5, 0, breathScaleX, breathScaleY);

        const gx = s.lookX * 3.0;
        const gy = s.lookY * 2.0;
        if (curMood === "love") {
          drawCheekGlow(context, -31, -8, 11, 6.5, "#ff4d8d", 0.55);
          drawCheekGlow(context, 33, -8, 11, 6.5, "#ff4d8d", 0.55);
          drawHeartEye(context, -21, -24, 11, heartPulse);
          drawHeartEye(context, 22, -24, 11, heartPulse);
        } else if (curMood === "star") {
          drawStarEye(context, -21, -24, 11.5, starSpin);
          drawStarEye(context, 22, -24, 11.5, -starSpin);
        } else if (curMood === "petting") {
          drawCheekGlow(context, -31, -8, 10, 6, "#ff8ca8", 0.48);
          drawCheekGlow(context, 33, -8, 10, 6, "#ff8ca8", 0.48);
          drawClosedEyeArc(context, -22, -23, 9.5, "#3d2f45", true);
          drawClosedEyeArc(context, 22, -23, 9.5, "#3d2f45", true);
        } else if (curMood === "yawning") {
          drawClosedEyeArc(context, -22, -24, 9, "#3d2f45", false);
          drawClosedEyeArc(context, 22, -24, 9, "#3d2f45", false);
        } else if (curMood === "rage") {
          drawCheekGlow(context, 0, -44, 34, 15, "#dc2626", 0.16 + Math.sin(s.phase * 2.5) * 0.06);
          drawPart(context, img.eye_l, -21 + gx * 0.5, -24 + gy * 0.5, 30, 22, 0.5, 0.5);
          drawPart(context, img.eye_r, 22 + gx * 0.5, -24 + gy * 0.5, 24, 24, 0.5, 0.5);
          drawAngryEyeGlint(context, -21, -24, 3.8, "#fbbf24", 0.75);
          drawAngryEyeGlint(context, 22, -24, 3.8, "#fbbf24", 0.75);
        } else if (curMood === "sleeping") {
          drawClosedEyeArc(context, -22, -24, 9, "#3d2f45", false);
          drawClosedEyeArc(context, 22, -24, 9, "#3d2f45", false);
          drawSleepBubble(context, 14, -8, sleepBubbleR);
        } else if (curMood === "dizzy") {
          drawSpiralEye(context, -22, -24, 10, s.phase * 2.6, "#3d2f45");
          drawSpiralEye(context, 22, -24, 10, -s.phase * 2.6, "#3d2f45");
        } else if (isShocked) {
          drawSurprisedEye(context, -21, -24, 10, "#3d2f45");
          drawSurprisedEye(context, 22, -24, 10, "#3d2f45");
        } else if (curMood === "annoyed") {
          drawHalfLidEye(context, img.eye_l, -21 + gx * 0.4, -24, 30, 22, "#f8f9fc", "#3d2f45", 0.44);
          drawHalfLidEye(context, img.eye_r, 22 + gx * 0.4, -24, 24, 24, "#f8f9fc", "#3d2f45", 0.44);
        } else if (isWinking) {
          drawClosedEyeArc(context, -21, -23, 9.5, "#3d2f45", true);
          drawPart(context, img.eye_r, 22 + gx, -24 + gy, 24, 24, 0.5, 0.5);
        } else {
          const eyeSy = s.blinkAmount > 0.5 ? 0.14 : 1;
          drawPart(context, img.eye_l, -21 + gx, -24 + gy, 30, 22, 0.5, 0.5, 0, 1, eyeSy);
          drawPart(context, img.eye_r, 22 + gx, -24 + gy, 24, 24, 0.5, 0.5, 0, 1, eyeSy);
        }

        const browDrop = isShocked
          ? -5
          : curMood === "rage"
            ? 7
            : curMood === "furious"
              ? 5
              : curMood === "annoyed"
                ? 3
                : 0;
        const browTilt = isShocked
          ? -0.14
          : curMood === "rage"
            ? 0.48
            : curMood === "furious"
              ? 0.34
              : curMood === "annoyed"
                ? 0.2
                : 0;
        drawPart(context, img.brow_l, -21 + gx * 0.4, -44 + browDrop, 12, 9, 0.5, 0.5, browTilt);
        drawPart(context, img.brow_r, 21 + gx * 0.4, -44 + browDrop, 10, 9, 0.5, 0.5, -browTilt);

        if (curMood === "rage") {
          // Clenched fiercely in Kitsune's mouth, giant bowl pointing outward & trembling!
          drawSpoonInHand(
            context,
            img.__spoon,
            6,
            -2,
            -0.62 + Math.sin(s.phase * 3.8) * 0.2,
            94,
            false,
          );
          drawShoutMouth(context, 6, -3, 10, 8, "#3d2f45");
        } else if (curMood === "yawning") {
          drawOMouth(context, 6, -2, 8.2, 10.2, "#3d2f45");
        } else if (curMood === "furious") {
          drawGrittedMouth(context, 6, -2, 20, 8.5, "#3d2f45");
        } else if (curMood === "annoyed") {
          drawWavyMouth(context, 6, -2, 8.5, 1.5, 0, "#3d2f45");
        } else if (curMood === "dizzy") {
          drawWavyMouth(context, 6, -2, 9, 2.5, s.phase * 1.4, "#3d2f45");
        } else if (isShocked) {
          drawOMouth(context, 6, -2, 7.2, 8, "#3d2f45");
        } else if (curMood !== "sleeping") {
          drawPart(context, img.mouth, 6, -3, 24, 9, 0.5, 0.5);
        }

        context.restore();

        // Floating kitsunebi foxfire wisps around shoulders in rage!
        if (curMood === "rage") {
          drawFoxfire(context, 30, 82 + bobY * 0.4, s.phase, "#fb923c");
          drawFoxfire(context, 170, 82 + bobY * 0.4, s.phase + 1.8, "#f97316");
        }
      } else if (curTheme === "nordic") {
        // ---- DINO (Original iconic dino.png with soft plush bend + full facial expressions!) ----
        const neckBend = s.headTilt * 24 + (isWad ? Math.sin(s.phase) * 3.5 : 0);

        // Soft y-up strip bend: feet stay firmly planted, upper body/head/neck sway smoothly!
        drawBendablePart(
          context,
          img.__dino_full,
          100,
          188 + bobY * 0.35,
          155 * breathScaleX,
          166 * breathScaleY,
          0.5,
          1.0,
          0,
          "y-up",
          neckBend,
          1,
          18,
        );

        // Exact facial overlay coordinates matched to original dino.png (155x166 at bottom-center 100,188)
        const fOffset = neckBend * 0.68;
        const farX = 49 + fOffset;
        const farY = 48 + bobY * 0.55;
        const mainX = 74 + fOffset;
        const mainY = 52 + bobY * 0.55;
        const gx = s.lookX * 2.0;
        const gy = s.lookY * 1.4;

        // Helper to cover original drawn eyes cleanly when drawing an alternate expression
        const maskEyes = () => {
          context.save();
          context.fillStyle = "#29aa75";
          context.beginPath();
          context.ellipse(farX, farY, 8.5, 10.5, 0.1, 0, Math.PI * 2);
          context.fill();
          context.beginPath();
          context.ellipse(mainX, mainY, 12.2, 13.0, -0.05, 0, Math.PI * 2);
          context.fill();
          context.restore();
        };

        if (curMood === "love") {
          maskEyes();
          drawHeartEye(context, farX, farY, 7.5, heartPulse);
          drawHeartEye(context, mainX, mainY, 11.2, heartPulse);
          drawCheekGlow(context, 84 + fOffset, 65 + bobY * 0.55, 8.5, 4.8, "#ff6b9e", 0.72);
        } else if (curMood === "star") {
          maskEyes();
          drawStarEye(context, farX, farY, 8.2, starSpin);
          drawStarEye(context, mainX, mainY, 11.5, -starSpin);
        } else if (curMood === "petting") {
          maskEyes();
          drawClosedEyeArc(context, farX, farY + 1, 6.2, "#1a4d42", true);
          drawClosedEyeArc(context, mainX, mainY + 1, 9.5, "#1a4d42", true);
          drawCheekGlow(context, 84 + fOffset, 65 + bobY * 0.55, 9, 5, "#ff7aa2", 0.68);
        } else if (curMood === "yawning") {
          maskEyes();
          drawClosedEyeArc(context, farX, farY, 6, "#1a4d42", false);
          drawClosedEyeArc(context, mainX, mainY, 9, "#1a4d42", false);
          drawSleepyTear(context, mainX + 10, mainY + 6, s.phase);
          drawPuff(context, 30 + fOffset, 64 + bobY * 0.55, (s.phase * 0.45) % 1);
        } else if (curMood === "sleeping") {
          maskEyes();
          drawClosedEyeArc(context, farX, farY, 6, "#1a4d42", false);
          drawClosedEyeArc(context, mainX, mainY, 9, "#1a4d42", false);
          drawSleepBubble(context, 34 + fOffset, 66 + bobY * 0.55, sleepBubbleR);
        } else if (curMood === "dizzy") {
          maskEyes();
          drawSpiralEye(context, farX, farY, 7, s.phase * 2.6, "#1a4d42");
          drawSpiralEye(context, mainX, mainY, 10, -s.phase * 2.6, "#1a4d42");
        } else if (isShocked) {
          maskEyes();
          drawSurprisedEye(context, farX, farY, 7.5, "#1a4d42");
          drawSurprisedEye(context, mainX, mainY, 10.5, "#1a4d42");
          drawShockRays(context, 64 + fOffset, 28 + bobY * 0.55, s.phase);
        } else if (curMood === "annoyed") {
          context.save();
          context.fillStyle = "#29aa75";
          context.fillRect(farX - 8, farY - 10, 16, 10);
          context.fillRect(mainX - 11.5, mainY - 12, 23, 12);
          context.strokeStyle = "#1a4d42";
          context.lineWidth = 2.6;
          context.lineCap = "round";
          context.beginPath();
          context.moveTo(farX - 7, farY);
          context.lineTo(farX + 7, farY);
          context.moveTo(mainX - 10.5, mainY);
          context.lineTo(mainX + 10.5, mainY);
          context.stroke();
          context.restore();
        } else if (curMood === "rage") {
          drawCheekGlow(context, 62 + fOffset, 38 + bobY * 0.55, 28, 12, "#ef4444", 0.2 + Math.sin(s.phase * 2.5) * 0.08);
          drawAngryEyeGlint(context, farX + gx * 0.3, farY + gy * 0.3, 3.0, "#fbbf24", 0.85);
          drawAngryEyeGlint(context, mainX + gx * 0.3, mainY + gy * 0.3, 4.2, "#fbbf24", 0.85);
          drawAngrySteam(context, 32 + fOffset, 64 + bobY * 0.55, s.phase, true);
          // Fierce slanted angry brow over main eye
          context.save();
          context.strokeStyle = "#1a4d42";
          context.lineWidth = 3.2;
          context.lineCap = "round";
          context.beginPath();
          context.moveTo(mainX - 11, mainY - 13);
          context.lineTo(mainX + 9, mainY - 7);
          context.stroke();
          context.restore();
        } else if (curMood === "furious") {
          drawAngrySteam(context, 32 + fOffset, 64 + bobY * 0.55, s.phase, false);
          context.save();
          context.strokeStyle = "#1a4d42";
          context.lineWidth = 3;
          context.lineCap = "round";
          context.beginPath();
          context.moveTo(mainX - 10, mainY - 12);
          context.lineTo(mainX + 8, mainY - 8);
          context.stroke();
          context.restore();
        } else if (isWinking) {
          context.save();
          context.fillStyle = "#29aa75";
          context.beginPath();
          context.ellipse(mainX, mainY, 12.2, 13.0, -0.05, 0, Math.PI * 2);
          context.fill();
          context.restore();
          drawClosedEyeArc(context, mainX, mainY + 1, 9.5, "#1a4d42", true);
        } else if (s.blinkAmount > 0.5) {
          maskEyes();
          drawClosedEyeArc(context, farX, farY + 1, 6, "#1a4d42", false);
          drawClosedEyeArc(context, mainX, mainY + 1, 9, "#1a4d42", false);
        }

        // Playful idle nose puff!
        if (dinoSnortT > 0) {
          drawPuff(context, 30 + fOffset, 64 + bobY * 0.55, dinoSnortT);
        }

        // Giant spoon gripped cleanly in Dino's front T-Rex claw in rage!
        if (curMood === "rage") {
          drawSpoonInHand(
            context,
            img.__spoon,
            78 + neckBend * 0.28,
            124 + bobY * 0.45,
            -1.08 + Math.sin(s.phase * 2.5) * 0.24,
            100,
            true,
          );
        }
      } else if (curTheme === "matrix") {
        // ---- GECKO-01 (Matrix Legacy hacker gecko with lively motion & giant spoon) ----
        const geckoImg = img.__gecko;
        if (geckoImg) {
          const isRage = curMood === "rage";
          const isDizzy = curMood === "dizzy";
          const isSleep = curMood === "sleeping" || curMood === "yawning";
          const isLove = curMood === "petting" || curMood === "love";

          // More expressive bounce, sway & bullet-time lean
          const gBob = isSleep
            ? Math.sin(s.phase * 0.9) * 2.4
            : Math.sin(s.phase * 1.15) * (isWad ? 7.5 : isRage ? 4.5 : 4.2) - tap * 8;
          const bulletLean = Math.max(-0.34, Math.min(0.34, m.vx * 0.018)) + Math.sin(s.phase * 0.6) * (isSleep ? 0.03 : 0.06);
          const gxStretch = 1 - Math.sin(s.phase * 1.15) * 0.032 + tap * 0.09 + (isRage ? Math.sin(s.phase * 4.2) * 0.035 : 0);
          const gyStretch = 1 + Math.sin(s.phase * 1.15) * 0.038 - tap * 0.08 + (isRage ? -Math.sin(s.phase * 4.2) * 0.035 : 0);
          const glitchX = isRage
            ? Math.sin(s.phase * 9.5) * 3.8
            : isDizzy
              ? Math.sin(s.phase * 4.5) * 2.4
              : 0;
          const fastGhost = Math.abs(m.vx) > 2.2 || isDrag || tap > 0.15 || isDizzy || isRage;

          // Subtle orbiting phosphor 0/1 bits around Gecko-01
          context.save();
          context.font = "bold 11px ui-monospace, SFMono-Regular, Menlo, monospace";
          context.textAlign = "center";
          context.textBaseline = "middle";
          const bitCount = isSleep ? 3 : 4;
          for (let i = 0; i < bitCount; i += 1) {
            const ang = s.phase * (isSleep ? 0.35 : 0.72) + (i * Math.PI * 2) / bitCount;
            const bx = isSleep ? 64 + i * 22 : 100 + Math.cos(ang) * 74;
            const by = isSleep
              ? 68 - ((s.phase * 14 + i * 18) % 44)
              : 102 + Math.sin(ang * 1.3) * 44;
            const alpha = isSleep ? 0.45 + 0.3 * Math.sin(s.phase + i) : 0.38 + 0.32 * Math.sin(ang);
            context.fillStyle = isRage
              ? `rgba(239, 68, 68, ${alpha})`
              : `rgba(0, 255, 65, ${alpha})`;
            context.fillText(i % 2 === 0 ? "0" : "1", bx, by);
          }
          context.restore();

          // Bullet-time / glitch afterimage ghosts
          if (fastGhost && !reducedMotion) {
            const ghostOffset = isRage ? 7 : isDizzy ? 6 : Math.max(-14, Math.min(14, -m.vx * 0.65));
            for (const gIdx of [1, 2]) {
              context.save();
              context.globalAlpha = gIdx === 1 ? 0.24 : 0.12;
              context.translate(100 + ghostOffset * gIdx + glitchX * 0.6, 114 + gBob);
              context.rotate(bulletLean + (isDizzy ? Math.sin(s.phase * 2) * 0.12 : 0));
              context.scale(gxStretch, gyStretch);
              context.drawImage(geckoImg, -74, -82, 148, 148);
              context.restore();
            }
          }

          // Quick playful lizard tongue flick catching a tiny 0/1 bit!
          const flickCycle = (s.phase * 0.28) % 1;
          if (!isSleep && !isRage && !isDizzy && flickCycle > 0.86 && flickCycle < 0.96) {
            const ext = Math.sin(((flickCycle - 0.86) / 0.1) * Math.PI);
            context.save();
            context.strokeStyle = "#FB7185";
            context.lineWidth = 4;
            context.lineCap = "round";
            context.beginPath();
            context.moveTo(64, 96 + gBob);
            context.lineTo(64 - ext * 26, 94 + gBob + Math.sin(s.phase * 4) * 2);
            context.stroke();
            context.fillStyle = "#00FF41";
            context.font = "bold 10px ui-monospace, monospace";
            context.fillText(Math.sin(s.phase) > 0 ? "1" : "0", 64 - ext * 31, 93 + gBob);
            context.restore();
          }

          // Main Gecko-01 body with squash-stretch + sway
          context.save();
          context.translate(100 + glitchX, 114 + gBob);
          context.rotate(
            bulletLean +
              (isDizzy ? Math.sin(s.phase * 2.6) * 0.18 : 0) +
              (isLove ? Math.sin(s.phase * 2.2) * 0.08 : 0),
          );
          context.scale(gxStretch, gyStretch);
          context.drawImage(geckoImg, -74, -82, 148, 148);

          // Rage: GIANT spoon gripped & swung aggressively in front of Gecko-01!
          if (isRage) {
            drawSpoonInHand(
              context,
              img.__spoon,
              -22,
              14,
              -1.12 + Math.sin(s.phase * 3.1) * 0.28,
              104,
              true,
            );
          }
          context.restore();

          // Petting / love floating sparkle hearts
          if (isLove) {
            context.save();
            context.font = "bold 13px sans-serif";
            context.textAlign = "center";
            context.fillStyle = "#4ADE80";
            context.fillText("♥", 66, 36 + Math.sin(s.phase * 2.5) * 4);
            context.fillStyle = "#00FF41";
            context.fillText("✦", 136, 40 + Math.cos(s.phase * 2.5) * 4);
            context.restore();
          }

          // Dizzy orbiting stars
          if (isDizzy) {
            context.save();
            context.font = "bold 13px sans-serif";
            context.textAlign = "center";
            for (let i = 0; i < 3; i += 1) {
              const a = s.phase * 2.4 + (i * Math.PI * 2) / 3;
              context.fillStyle = i % 2 === 0 ? "#00FF41" : "#FACC15";
              context.fillText("★", 100 + Math.cos(a) * 42, 34 + Math.sin(a) * 10);
            }
            context.restore();
          }
        }
      } else {
        // ---- CLOUDY (Cloud puppy holding tulips) ----
        // 1. Fluffy tail
        drawBendablePart(
          context,
          img.tail,
          144,
          152 + bobY * 0.3,
          44,
          46,
          0.16,
          0.75,
          s.tail * 0.35,
          "y-up",
          s.tail * 14,
          1,
          10,
        );

        // 2. Seated fluffy body
        drawPart(context, img.torso, 102, 148 + bobY * 0.35, 92, 82, 0.5, 0.5, 0, breathScaleX, breathScaleY);

        // 3. Head + floppy ears
        context.save();
        context.translate(100, 104 + bobY);
        context.rotate(s.headTilt);

        drawBendablePart(
          context,
          img.ear_l,
          -44,
          -36,
          42,
          50,
          0.8,
          0.25,
          s.earL * 0.65,
          "y-down",
          s.earL * 14,
          1,
          10,
        );
        drawBendablePart(
          context,
          img.ear_r,
          44,
          -36,
          42,
          50,
          0.2,
          0.25,
          s.earR * 0.65,
          "y-down",
          s.earR * 14,
          1,
          10,
        );

        drawPart(context, img.head, 0, -28, 106, 88, 0.5, 0.5, 0, breathScaleX, breathScaleY);

        const gx = s.lookX * 2.8;
        const gy = s.lookY * 2.0;
        if (curMood === "love") {
          drawCheekGlow(context, -31, -8, 11, 6.5, "#ff7aa2", 0.52);
          drawCheekGlow(context, 31, -8, 11, 6.5, "#ff7aa2", 0.52);
          drawHeartEye(context, -20, -22, 11, heartPulse);
          drawHeartEye(context, 20, -22, 11, heartPulse);
        } else if (curMood === "star") {
          drawStarEye(context, -20, -22, 11.5, starSpin);
          drawStarEye(context, 20, -22, 11.5, -starSpin);
        } else if (curMood === "petting") {
          drawCheekGlow(context, -31, -8, 10, 6, "#7dd3fc", 0.55);
          drawCheekGlow(context, 31, -8, 10, 6, "#7dd3fc", 0.55);
          drawClosedEyeArc(context, -20, -21, 9, "#334d6e", true);
          drawClosedEyeArc(context, 20, -21, 9, "#334d6e", true);
        } else if (curMood === "yawning") {
          drawClosedEyeArc(context, -20, -22, 8.5, "#334d6e", false);
          drawClosedEyeArc(context, 20, -22, 8.5, "#334d6e", false);
        } else if (curMood === "rage") {
          drawCheekGlow(context, 0, -40, 34, 15, "#6366f1", 0.2 + Math.sin(s.phase * 2.5) * 0.08);
          drawPart(context, img.eye_l, -20 + gx * 0.5, -22 + gy * 0.5, 24, 24, 0.5, 0.5);
          drawPart(context, img.eye_r, 20 + gx * 0.5, -22 + gy * 0.5, 24, 24, 0.5, 0.5);
          drawAngryEyeGlint(context, -20, -22, 3.8, "#facc15", 0.85);
          drawAngryEyeGlint(context, 20, -22, 3.8, "#facc15", 0.85);
        } else if (curMood === "sleeping") {
          drawClosedEyeArc(context, -20, -22, 8.5, "#334d6e", false);
          drawClosedEyeArc(context, 20, -22, 8.5, "#334d6e", false);
          drawSleepBubble(context, 10, -8, sleepBubbleR);
        } else if (curMood === "dizzy") {
          drawSpiralEye(context, -20, -22, 9.5, s.phase * 2.6, "#334d6e");
          drawSpiralEye(context, 20, -22, 9.5, -s.phase * 2.6, "#334d6e");
        } else if (isShocked) {
          drawSurprisedEye(context, -20, -22, 10, "#334d6e");
          drawSurprisedEye(context, 20, -22, 10, "#334d6e");
        } else if (curMood === "annoyed") {
          drawHalfLidEye(context, img.eye_l, -20 + gx * 0.4, -22, 24, 24, "#f4f9ff", "#334d6e", 0.44);
          drawHalfLidEye(context, img.eye_r, 20 + gx * 0.4, -22, 24, 24, "#f4f9ff", "#334d6e", 0.44);
        } else if (isWinking) {
          drawClosedEyeArc(context, -20, -21, 9, "#334d6e", true);
          drawPart(context, img.eye_r, 20 + gx, -22 + gy, 24, 24, 0.5, 0.5);
        } else {
          const eyeSy = s.blinkAmount > 0.5 ? 0.14 : 1;
          drawPart(context, img.eye_l, -20 + gx, -22 + gy, 24, 24, 0.5, 0.5, 0, 1, eyeSy);
          drawPart(context, img.eye_r, 20 + gx, -22 + gy, 24, 24, 0.5, 0.5, 0, 1, eyeSy);
        }

        const browDrop = isShocked
          ? -5
          : curMood === "rage"
            ? 6
            : curMood === "furious"
              ? 4
              : curMood === "annoyed"
                ? 2
                : 0;
        const browTilt = isShocked
          ? -0.14
          : curMood === "rage"
            ? 0.45
            : curMood === "furious"
              ? 0.3
              : curMood === "annoyed"
                ? 0.18
                : 0;
        drawPart(context, img.brow_l, -20 + gx * 0.4, -40 + browDrop, 12, 8, 0.5, 0.5, browTilt);
        drawPart(context, img.brow_r, 20 + gx * 0.4, -40 + browDrop, 12, 8, 0.5, 0.5, -browTilt);

        if (curMood === "rage") {
          // Clenched fiercely in Cloudy's mouth (since front paws are hugging tulips!)
          drawSpoonInHand(
            context,
            img.__spoon,
            -2,
            -1,
            -0.58 + Math.sin(s.phase * 3.8) * 0.2,
            92,
            true,
          );
          drawShoutMouth(context, -3, -2, 10, 8, "#334d6e");
        } else if (curMood === "yawning") {
          drawOMouth(context, -3, -1, 8.2, 10.2, "#334d6e");
        } else if (curMood === "furious") {
          drawGrittedMouth(context, -3, -1, 19, 8.5, "#334d6e");
        } else if (curMood === "annoyed") {
          drawWavyMouth(context, -3, -1, 8.5, 1.5, 0, "#334d6e");
        } else if (curMood === "dizzy") {
          drawWavyMouth(context, -3, -1, 9, 2.5, s.phase * 1.4, "#334d6e");
        } else if (isShocked) {
          drawOMouth(context, -3, -1, 7.2, 8, "#334d6e");
        } else if (curMood !== "sleeping") {
          drawPart(context, img.mouth, -3, -2, 22, 12, 0.5, 0.5);
        }

        context.restore();

        // 4. Front paws holding tulips (gentle sway!)
        drawPart(
          context,
          img.paws_flowers,
          76,
          142 + bobY * 0.55,
          68,
          68,
          0.6,
          0.7,
          s.armL * 0.25 + Math.sin(s.phase - 0.5) * 0.04,
        );
        // Sleepy floating stars around Cloudy when dreaming!
        if (curMood === "sleeping") {
          drawCloudySleepStar(context, 34, 48 + bobY * 0.4, s.phase);
          drawCloudySleepStar(context, 166, 62 + bobY * 0.4, s.phase + 1.9);
        }
      }

      // Decay tap & shock pulses smoothly
      m.tapPulse = Math.max(0, m.tapPulse - dt * 3.8);
      m.shockPulse = Math.max(0, m.shockPulse - dt * 1.45);

      rafId = window.requestAnimationFrame(render);
    }

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [images, motionRef]);

  if (!images) {
    // Instant fallback to crisp static PNG while rig parts load
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={fallbackSrc}
        alt={alt}
        draggable={false}
        className={`h-full w-full object-contain ${className}`}
        style={{
          filter: glowFilter,
          transform: flipX ? "scaleX(-1)" : undefined,
        }}
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-label={alt}
      role="img"
      className={`h-full w-full select-none ${className}`}
      style={{ filter: glowFilter }}
    />
  );
}
