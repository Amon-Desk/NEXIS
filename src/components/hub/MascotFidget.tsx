"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  useHubTheme,
  type HubThemeId,
} from "@/components/shared/HubThemeContext";
import { useLocale } from "@/components/shared/LocaleContext";

type MascotMood =
  | "happy"
  | "annoyed"
  | "furious"
  | "rage"
  | "dizzy"
  | "sleeping"
  | "petting";

interface LocalizedPhrases {
  vi: readonly string[];
  en: readonly string[];
}

interface MascotConfig {
  src: string;
  name: string;
  emoji: string;
  alt: string;
  defaultFacingLeft: boolean;
  phrases: LocalizedPhrases;
  ragePhrases: LocalizedPhrases;
  rageParticles: readonly string[];
  particles: readonly string[];
  glow: string;
  rageGlow: string;
}

const THEME_ORDER: readonly HubThemeId[] = [
  "nordic",
  "vice",
  "cloud9",
  "kitsune",
];

const MASCOTS: Record<HubThemeId, MascotConfig> = {
  nordic: {
    src: "/mascots/dino.png",
    name: "Dino",
    emoji: "🦕",
    alt: "Dino mascot",
    defaultFacingLeft: true,
    phrases: {
      vi: [
        "Gào! Làm bài đỉnh nha!",
        "Từng bước một, cố lên!",
        "Sức mạnh khủng long!",
        "Hôm nay bạn giỏi lắm!",
        "Đề này dễ ợt luôn!",
      ],
      en: [
        "Rawr! You got this!",
        "Let's crush this test!",
        "Great job, explorer!",
        "One step at a time!",
        "Dinosaur power!",
      ],
    },
    ragePhrases: {
      vi: ["Tui múc á!!"],
      en: ["I'm gonna scoop you!!"],
    },
    rageParticles: ["🔥", "💥", "⚡", "💢"],
    particles: ["✦", "✧", "⋆", "◈"],
    glow: "drop-shadow(0 5px 12px rgba(74,222,186,0.42)) drop-shadow(0 0 14px rgba(56,189,248,0.25))",
    rageGlow:
      "drop-shadow(0 4px 14px rgba(239,68,68,0.75)) drop-shadow(0 0 16px rgba(249,115,22,0.55))",
  },
  vice: {
    src: "/mascots/peppy.png",
    name: "Peppy",
    emoji: "🐷",
    alt: "Peppy mascot",
    defaultFacingLeft: false,
    phrases: {
      vi: [
        "Ụt ịt! Sẵn sàng tỏa sáng chưa?",
        "Bạn làm tốt quá trời!",
        "Giữ vững chuỗi streak nha!",
        "Tự hào về bạn ghê!",
        "Năng lượng màu hồng bật lên!",
      ],
      en: [
        "Oink! Ready to shine?",
        "You're doing amazing!",
        "Pink power activated!",
        "Keep up the streak!",
        "So proud of you!",
      ],
    },
    ragePhrases: {
      vi: ["Tui múc á!!"],
      en: ["I'm gonna scoop you!!"],
    },
    rageParticles: ["💨", "💢", "💥", "😤"],
    particles: ["♥", "✦", "♪", "★"],
    glow: "drop-shadow(0 5px 12px rgba(255,77,141,0.45)) drop-shadow(0 0 14px rgba(255,138,76,0.28))",
    rageGlow:
      "drop-shadow(0 4px 14px rgba(244,63,94,0.8)) drop-shadow(0 0 18px rgba(251,113,133,0.55))",
  },
  cloud9: {
    src: "/mascots/cloud.png",
    name: "Cloudy",
    emoji: "☁️",
    alt: "Cloudy mascot",
    defaultFacingLeft: true,
    phrases: {
      vi: [
        "Bay cao hôm nay nào!",
        "Bông xù & thông minh!",
        "Hít thở sâu rồi làm bài nhé!",
        "Bạn tỏa sáng lấp lánh luôn!",
        "Nhà vô địch trên mây!",
      ],
      en: [
        "Yay! Fly high today!",
        "So fluffy & smart!",
        "You sparkle bright!",
        "Take a deep breath!",
        "Cloud 9 champion!",
      ],
    },
    ragePhrases: {
      vi: ["Tui múc á!!"],
      en: ["I'm gonna scoop you!!"],
    },
    rageParticles: ["⚡", "🌩️", "💨", "💢"],
    particles: ["★", "✦", "✿", "◌"],
    glow: "drop-shadow(0 6px 14px rgba(14,165,233,0.34)) drop-shadow(0 0 14px rgba(245,158,11,0.22))",
    rageGlow:
      "drop-shadow(0 4px 14px rgba(99,102,241,0.75)) drop-shadow(0 0 16px rgba(250,204,21,0.55))",
  },
  kitsune: {
    src: "/mascots/kitsune.png",
    name: "Kitsune",
    emoji: "🦊",
    alt: "Kitsune mascot",
    defaultFacingLeft: false,
    phrases: {
      vi: [
        "Kon kon! Hôm nay học siêu đỉnh!",
        "Bình tĩnh và tự tin nha!",
        "May mắn ở đền hoa anh đào!",
        "Từng câu một, làm chắc nhé!",
        "Tinh thần cáo trắng tỉnh táo!",
      ],
      en: [
        "Kon kon! You got this!",
        "Stay calm & shine bright!",
        "Shrine luck is with you!",
        "One question at a time!",
        "Sharp fox focus!",
      ],
    },
    ragePhrases: {
      vi: ["Tui múc á!!"],
      en: ["I'm gonna scoop you!!"],
    },
    rageParticles: ["🔥", "⛩️", "💢", "💥"],
    particles: ["🌸", "✦", "✿", "⋆"],
    glow: "drop-shadow(0 6px 14px rgba(234,88,12,0.34)) drop-shadow(0 0 14px rgba(245,158,11,0.28))",
    rageGlow:
      "drop-shadow(0 4px 14px rgba(220,38,38,0.78)) drop-shadow(0 0 18px rgba(249,115,22,0.52))",
  },
};

const SHARED_PHRASES = {
  annoyed: {
    vi: ["Ê, nhột nha!", "Chọc nhẹ thôi!", "Từ từ nào bạn ơi!"],
    en: ["Hey, easy there!", "Watch the pokes!", "Whoa, slow down!"],
  },
  furious: {
    vi: ["Đừng bấm nữa!!", "Sắp nổi quạu rồi đó!", "Cảnh báo lần cuối nha!"],
    en: ["Stop poking me!!", "Patience running low!", "Last warning!!"],
  },
  dizzy: {
    vi: ["Đất trời quay cuồng rồi...", "Ối chóng mặt quá...", "Sao bay đầy đầu luôn..."],
    en: ["Whoa, the room is spinning...", "So dizzy...", "Seeing stars right now..."],
  },
  wallBonk: {
    vi: ["Ái da! Đụng tường rồi!", "Ui da, nhẹ tay thôi!", "Bẹp mặt vô kính luôn!"],
    en: ["Bonk! Watch the wall!", "Oof! Tough glass!", "Splat right into the wall!"],
  },
  pancake: {
    vi: ["Bẹp dí như bánh kếp luôn!", "Boing!! Phồng lại rồi!", "Ép gì mà ép dữ vậy!"],
    en: ["Flattened like a pancake!", "Boing!! Back to shape!", "Squished to the max!"],
  },
  petting: {
    vi: ["Ưm~ xoa đầu đã quá!", "Hết giận rồi nè ♥", "Dễ chịu quá đi~"],
    en: ["Aww, that's nice~", "All calm now ♥", "Best head pats ever~"],
  },
  startled: {
    vi: ["Ơ... em đang học bài mà!", "Á! Đang mơ đạt 10 điểm!", "Hả?! Tỉnh rồi tỉnh rồi!"],
    en: ["Huh?! I wasn't sleeping!", "Whoa! Dreaming of full marks!", "I'm awake! I'm awake!"],
  },
  dodge: {
    vi: ["Hụt rồi nha! 😜", "Bắt không được đâu!", "Đừng hòng chọc nữa!"],
    en: ["Missed me! 😜", "Too slow!", "Can't poke me now!"],
  },
};

function getTimeGreeting(isVi: boolean): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) {
    return isVi ? "Chào buổi sáng! Khởi động nhẹ nha ☀️" : "Good morning! Ready to warm up? ☀️";
  }
  if (hour >= 12 && hour < 18) {
    return isVi ? "Buổi chiều vui vẻ! Làm 1 đề nhé ✨" : "Good afternoon! Ready for a test? ✨";
  }
  if (hour >= 18 && hour < 22) {
    return isVi ? "Buổi tối học nhẹ nhàng nhé 🌙" : "Good evening! Let's review a bit 🌙";
  }
  return isVi ? "Khuya rồi, làm nốt 1 bài rồi ngủ nha 🌙" : "Late night study? Rest soon! 🌙";
}

interface Particle {
  id: number;
  glyph: string;
  dx: number;
  dy: number;
  rotate: number;
}

interface WallCrack {
  id: number;
  x: number;
  y: number;
  rotate: number;
  variant: 1 | 2;
  scale: number;
}

const MINIMIZED_KEY = "nexis.hub.mascot.minimized";
const SOUND_KEY = "nexis.hub.mascot.sound";
const POS_KEY = "nexis.hub.mascot.pos";

// ---- Lightweight Web Audio Synth ----
function withAudioCtx(fn: (ctx: AudioContext) => void) {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    fn(ctx);
    window.setTimeout(() => ctx.close().catch(() => {}), 500);
  } catch {
    // Audio playback blocked or unavailable.
  }
}

function playBoop(combo: number) {
  withAudioCtx((ctx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    const baseFreq = 340 + Math.min(combo, 10) * 30;
    osc.frequency.setValueAtTime(baseFreq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.45, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.075, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
  });
}

function playThud(intensity: number) {
  withAudioCtx((ctx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    const vol = Math.min(0.14, 0.03 + intensity * 0.09);
    osc.frequency.setValueAtTime(140 + intensity * 40, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(48, ctx.currentTime + 0.11);
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.13);
  });
}

function playGlassCrack() {
  withAudioCtx((ctx) => {
    const duration = 0.16;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const env = Math.pow(1 - i / bufferSize, 2.4);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.setValueAtTime(2400, ctx.currentTime);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.13, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
  });
}

function playSpring() {
  withAudioCtx((ctx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(220, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(640, ctx.currentTime + 0.16);
    osc.frequency.exponentialRampToValueAtTime(420, ctx.currentTime + 0.26);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.29);
  });
}

function playDizzy() {
  withAudioCtx((ctx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    const t = ctx.currentTime;
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.linearRampToValueAtTime(340, t + 0.09);
    osc.frequency.linearRampToValueAtTime(560, t + 0.18);
    osc.frequency.linearRampToValueAtTime(300, t + 0.28);
    gain.gain.setValueAtTime(0.065, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(t + 0.32);
  });
}

function playGrowl() {
  withAudioCtx((ctx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    const t = ctx.currentTime;
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.linearRampToValueAtTime(95, t + 0.22);
    gain.gain.setValueAtTime(0.06, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(t + 0.26);
  });
}

function playPurr() {
  withAudioCtx((ctx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    const t = ctx.currentTime;
    osc.frequency.setValueAtTime(440, t);
    osc.frequency.exponentialRampToValueAtTime(660, t + 0.12);
    gain.gain.setValueAtTime(0.055, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(t + 0.22);
  });
}

function pickRandom<T>(arr: readonly T[], seed?: number): T {
  if (seed !== undefined) return arr[Math.abs(seed) % arr.length] ?? arr[0];
  return arr[Math.floor(Math.random() * arr.length)] ?? arr[0];
}

function getMascotSize(): number {
  if (typeof window === "undefined") return 74;
  return window.innerWidth >= 640 ? 74 : 64;
}

function getMargin(): number {
  if (typeof window === "undefined") return 24;
  return window.innerWidth >= 640 ? 24 : 16;
}

export default function MascotFidget() {
  const { theme, setTheme } = useHubTheme();
  const { locale } = useLocale();
  const isVi = locale === "vi";
  const mascot = MASCOTS[theme];

  const [minimized, setMinimized] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [mood, setMood] = useState<MascotMood>("happy");
  const [squishing, setSquishing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [waddling, setWaddling] = useState(false);
  const [facingLeft, setFacingLeft] = useState(mascot.defaultFacingLeft);
  const [speech, setSpeech] = useState<string | null>(null);
  const [particles, setParticles] = useState<Particle[]>([]);
  const [cracks, setCracks] = useState<WallCrack[]>([]);
  const [startledBadge, setStartledBadge] = useState(false);

  // DOM refs for 60fps transform updates without React re-renders
  const containerRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);

  // Physics & interaction refs
  const physRef = useRef({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    rot: 0,
    vRot: 0,
    sx: 1,
    sy: 1,
    targetSx: 1,
    targetSy: 1,
    grounded: true,
    initialized: false,
    waddleTargetX: null as number | null,
  });

  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;
  const moodRef = useRef<MascotMood>(mood);
  moodRef.current = mood;
  const isViRef = useRef(isVi);
  isViRef.current = isVi;
  const mascotRef = useRef(mascot);
  mascotRef.current = mascot;
  const themeRef = useRef(theme);
  themeRef.current = theme;

  const comboRef = useRef(0);
  const rageScoreRef = useRef(0);
  const dodgesLeftRef = useRef(0);
  const particleIdRef = useRef(0);
  const crackIdRef = useRef(0);
  const lastActivityRef = useRef(0);
  const greetedRef = useRef(false);
  const prevThemeRef = useRef<HubThemeId>(theme);

  const speechTimerRef = useRef<number | null>(null);
  const squishTimerRef = useRef<number | null>(null);
  const moodTimerRef = useRef<number | null>(null);
  const pancakeTimerRef = useRef<number | null>(null);
  const pancakeStartRef = useRef<number | null>(null);
  const isPancakeRef = useRef(false);

  // Petting tracker (gentle hover movement without clicking)
  const petRef = useRef({
    lastX: 0,
    lastY: 0,
    accumDist: 0,
    lastTime: 0,
    cooldownUntil: 0,
  });

  // Drag & shake tracker
  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startPx: number;
    startPy: number;
    startX: number;
    startY: number;
    moved: boolean;
    history: Array<{ x: number; y: number; t: number }>;
    lastSignX: number;
    lastSignY: number;
    flips: number[];
  } | null>(null);

  const showSpeech = useCallback((text: string, duration = 2400) => {
    setSpeech(text);
    if (speechTimerRef.current) window.clearTimeout(speechTimerRef.current);
    speechTimerRef.current = window.setTimeout(() => setSpeech(null), duration);
  }, []);

  const spawnParticles = useCallback((glyphs: readonly string[], count = 5) => {
    const burst: Particle[] = Array.from({ length: count }, (_, idx) => {
      particleIdRef.current += 1;
      const angle = -Math.PI / 2 + (idx - (count - 1) / 2) * 0.45 + (Math.random() - 0.5) * 0.25;
      const dist = 36 + Math.random() * 24;
      return {
        id: particleIdRef.current,
        glyph: glyphs[idx % glyphs.length] ?? "✦",
        dx: Math.cos(angle) * dist,
        dy: Math.sin(angle) * dist,
        rotate: (Math.random() - 0.5) * 70,
      };
    });
    setParticles((prev) => [...prev.slice(-12), ...burst]);
    window.setTimeout(() => {
      const ids = new Set(burst.map((p) => p.id));
      setParticles((prev) => prev.filter((p) => !ids.has(p.id)));
    }, 760);
  }, []);

  const spawnCrack = useCallback((x: number, y: number, intensity = 1) => {
    crackIdRef.current += 1;
    const id = crackIdRef.current;
    const rotate = Math.round(Math.random() * 360);
    const variant: 1 | 2 = Math.random() < 0.5 ? 1 : 2;
    const scale = Math.max(0.85, Math.min(1.35, 0.8 + intensity * 0.45));
    setCracks((prev) => [...prev.slice(-3), { id, x, y, rotate, variant, scale }]);
    if (soundOnRef.current) playGlassCrack();
    window.setTimeout(() => {
      setCracks((prev) => prev.filter((c) => c.id !== id));
    }, 2850);
  }, []);

  const persistPosition = useCallback((x: number, y: number) => {
    try {
      const size = getMascotSize();
      const maxX = Math.max(1, window.innerWidth - size);
      const maxY = Math.max(1, window.innerHeight - size);
      window.localStorage.setItem(
        POS_KEY,
        JSON.stringify({
          rx: Math.max(0, Math.min(1, x / maxX)),
          ry: Math.max(0, Math.min(1, y / maxY)),
        }),
      );
    } catch {
      // Ignore storage errors.
    }
  }, []);

  // Load persisted minimized, sound, and position
  useEffect(() => {
    lastActivityRef.current = Date.now();
    try {
      if (window.localStorage.getItem(MINIMIZED_KEY) === "1") {
        setMinimized(true);
      }
      if (window.localStorage.getItem(SOUND_KEY) === "1") {
        setSoundOn(true);
      }
    } catch {
      // Ignore storage errors.
    }

    const size = getMascotSize();
    const margin = getMargin();
    let initX = window.innerWidth - size - margin;
    let initY = window.innerHeight - size - margin;

    try {
      const raw = window.localStorage.getItem(POS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { rx?: number; ry?: number };
        if (typeof parsed.rx === "number" && typeof parsed.ry === "number") {
          initX = Math.max(margin, Math.min(window.innerWidth - size - margin, parsed.rx * (window.innerWidth - size)));
          initY = Math.max(margin, Math.min(window.innerHeight - size - margin, parsed.ry * (window.innerHeight - size)));
        }
      }
    } catch {
      // Use default bottom-right.
    }

    physRef.current.x = initX;
    physRef.current.y = initY;
    physRef.current.initialized = true;
    if (containerRef.current) {
      containerRef.current.style.transform = `translate3d(${initX}px, ${initY}px, 0)`;
    }
  }, []);

  // Handle theme/mascot swap: drop in from above with a cute bounce
  useEffect(() => {
    if (prevThemeRef.current === theme) return;
    prevThemeRef.current = theme;
    setFacingLeft(MASCOTS[theme].defaultFacingLeft);
    rageScoreRef.current = 0;
    setMood("happy");

    const p = physRef.current;
    if (p.initialized && !minimized) {
      p.y = Math.max(16, p.y - 95);
      p.vy = 80;
      p.vx = (Math.random() - 0.5) * 90;
      p.grounded = false;
      spawnParticles(MASCOTS[theme].particles, 6);
      if (soundOnRef.current) playSpring();
    }
  }, [theme, minimized, spawnParticles]);

  // Keep mascot inside viewport on window resize
  useEffect(() => {
    function onResize() {
      const p = physRef.current;
      if (!p.initialized) return;
      const size = getMascotSize();
      const margin = getMargin();
      p.x = Math.max(margin, Math.min(window.innerWidth - size - margin, p.x));
      p.y = Math.max(margin, Math.min(window.innerHeight - size - margin, p.y));
    }
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Cursor tracking: face towards nearby cursor when idle
  useEffect(() => {
    if (minimized) return;
    function onMouseMove(e: MouseEvent) {
      if (dragRef.current?.active || moodRef.current === "sleeping" || moodRef.current === "dizzy") return;
      const p = physRef.current;
      const size = getMascotSize();
      const cx = p.x + size / 2;
      const cy = p.y + size / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      if (Math.hypot(dx, dy) < 280 && Math.abs(dx) > 16) {
        setFacingLeft(dx < 0);
      }
    }
    window.addEventListener("mousemove", onMouseMove, { passive: true });
    return () => window.removeEventListener("mousemove", onMouseMove);
  }, [minimized]);

  // Rage decay + idle sleep + autonomous stroll timer
  useEffect(() => {
    if (minimized) return;
    const interval = window.setInterval(() => {
      // Decay rage gradually
      if (rageScoreRef.current > 0 && moodRef.current !== "rage") {
        rageScoreRef.current = Math.max(0, rageScoreRef.current - 1);
        if (rageScoreRef.current === 0 && (moodRef.current === "annoyed" || moodRef.current === "furious")) {
          setMood("happy");
        }
      }

      const idleMs = Date.now() - lastActivityRef.current;
      const p = physRef.current;

      // Fall asleep after 25s of inactivity
      if (
        idleMs > 25000 &&
        moodRef.current === "happy" &&
        !dragRef.current?.active &&
        p.grounded
      ) {
        setMood("sleeping");
        p.waddleTargetX = null;
        setWaddling(false);
        return;
      }

      // Autonomous stroll every ~14-20s when awake and grounded
      if (
        idleMs > 8000 &&
        idleMs < 24000 &&
        moodRef.current === "happy" &&
        !dragRef.current?.active &&
        p.grounded &&
        p.waddleTargetX === null &&
        Math.random() < 0.22
      ) {
        const size = getMascotSize();
        const margin = getMargin();
        const floorY = window.innerHeight - size - margin;
        if (Math.abs(p.y - floorY) < 12) {
          const shift = (Math.random() < 0.5 ? -1 : 1) * (80 + Math.random() * 110);
          const nextX = Math.max(margin, Math.min(window.innerWidth - size - margin, p.x + shift));
          if (Math.abs(nextX - p.x) > 35) {
            p.waddleTargetX = nextX;
            setFacingLeft(nextX < p.x);
            setWaddling(true);
          }
        }
      }
    }, 2200);

    return () => window.clearInterval(interval);
  }, [minimized]);

  // Main 60fps Physics Loop (Gravity, Wall Bounce + Crack, Ledge Perch, Squash/Stretch, Waddle)
  useEffect(() => {
    if (minimized) return;
    let rafId = 0;
    let lastTime = performance.now();

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function findLedgeUnder(x: number, prevY: number, nextY: number, size: number): number | null {
      const centerX = x + size / 2;
      const prevBottom = prevY + size;
      const nextBottom = nextY + size;
      const candidates = document.querySelectorAll("header, [data-mascot-ledge]");
      for (const el of candidates) {
        const rect = el.getBoundingClientRect();
        if (rect.width < 80 || rect.top < 40 || rect.top > window.innerHeight - size - 24) continue;
        if (centerX >= rect.left + 8 && centerX <= rect.right - 8) {
          if (prevBottom <= rect.top + 10 && nextBottom >= rect.top) {
            return rect.top - size;
          }
        }
      }
      return null;
    }

    function tick(now: number) {
      const dt = Math.min(0.032, (now - lastTime) / 1000);
      lastTime = now;

      const p = physRef.current;
      const size = getMascotSize();
      const margin = getMargin();
      const minX = 8;
      const maxX = Math.max(minX, window.innerWidth - size - 8);
      const minY = 8;
      const floorY = Math.max(minY, window.innerHeight - size - margin);

      // Progressive pancake squish while long-pressing
      if (pancakeStartRef.current !== null && !dragRef.current?.moved) {
        const heldMs = now - pancakeStartRef.current;
        if (heldMs > 280) {
          const t = Math.min(1, (heldMs - 280) / 700);
          p.targetSx = 1 + t * 0.48;
          p.targetSy = 1 - t * 0.56;
          if (heldMs > 460) {
            isPancakeRef.current = true;
          }
        }
      } else {
        // Spring squash/stretch back to (1, 1)
        p.targetSx = moodRef.current === "rage" && themeRef.current === "vice" ? 1.22 : 1;
        p.targetSy = moodRef.current === "rage" && themeRef.current === "vice" ? 1.18 : 1;
      }

      // Smoothly interpolate squash/stretch
      const springRate = Math.min(1, dt * 14);
      p.sx += (p.targetSx - p.sx) * springRate;
      p.sy += (p.targetSy - p.sy) * springRate;

      if (!dragRef.current?.active && !reducedMotion) {
        // Autonomous waddle along floor
        if (p.grounded && p.waddleTargetX !== null) {
          const diff = p.waddleTargetX - p.x;
          const step = Math.sign(diff) * Math.min(Math.abs(diff), 68 * dt);
          p.x += step;
          if (Math.abs(p.waddleTargetX - p.x) < 2) {
            p.x = p.waddleTargetX;
            p.waddleTargetX = null;
            setWaddling(false);
            persistPosition(p.x, p.y);
          }
        } else if (!p.grounded) {
          // Gravity & kinematics
          const prevY = p.y;
          p.vy += 1850 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.rot += p.vRot * dt;
          p.vRot *= Math.pow(0.96, dt * 60);

          // Check soft ledge perch when falling gently
          if (p.vy > 0 && p.vy < 460 && Math.abs(p.vx) < 260) {
            const ledgeY = findLedgeUnder(p.x, prevY, p.y, size);
            if (ledgeY !== null) {
              p.y = ledgeY;
              p.vy = 0;
              p.vx *= 0.3;
              p.vRot = 0;
              p.rot = 0;
              p.sx = 1.18;
              p.sy = 0.84;
              p.grounded = true;
              persistPosition(p.x, p.y);
            }
          }

          // Left / Right wall bounce
          if (p.x <= minX || p.x >= maxX) {
            const hitLeft = p.x <= minX;
            p.x = hitLeft ? minX : maxX;
            const impactSpeed = Math.abs(p.vx);
            p.vx = -p.vx * 0.6;
            p.vRot += (hitLeft ? 1 : -1) * impactSpeed * 0.25;
            p.sx = 0.72;
            p.sy = 1.28;

            if (impactSpeed > 180 && soundOnRef.current) {
              playThud(Math.min(1, impactSpeed / 900));
            }
            if (impactSpeed > 440) {
              spawnCrack(
                hitLeft ? 20 : window.innerWidth - 20,
                p.y + size / 2,
                impactSpeed / 900,
              );
              spawnParticles(["💥", "✦", "⋆"], 5);
              showSpeech(
                pickRandom(isViRef.current ? SHARED_PHRASES.wallBonk.vi : SHARED_PHRASES.wallBonk.en),
                2000,
              );
            }
          }

          // Top ceiling bounce
          if (p.y <= minY) {
            p.y = minY;
            const impactSpeed = Math.abs(p.vy);
            p.vy = -p.vy * 0.55;
            p.sx = 1.28;
            p.sy = 0.72;
            if (impactSpeed > 180 && soundOnRef.current) {
              playThud(Math.min(1, impactSpeed / 900));
            }
            if (impactSpeed > 440) {
              spawnCrack(p.x + size / 2, 20, impactSpeed / 900);
              spawnParticles(["💥", "✦", "⋆"], 5);
              showSpeech(
                pickRandom(isViRef.current ? SHARED_PHRASES.wallBonk.vi : SHARED_PHRASES.wallBonk.en),
                2000,
              );
            }
          }

          // Floor bounce & settle
          if (p.y >= floorY) {
            p.y = floorY;
            const impactSpeed = Math.abs(p.vy);
            if (impactSpeed > 140) {
              p.vy = -p.vy * 0.52;
              p.vx *= 0.78;
              p.vRot *= 0.65;
              p.sx = 1 + Math.min(0.32, impactSpeed / 1800);
              p.sy = 1 - Math.min(0.28, impactSpeed / 2000);
              if (soundOnRef.current) {
                playThud(Math.min(1, impactSpeed / 950));
              }
              if (impactSpeed > 560) {
                spawnCrack(p.x + size / 2, window.innerHeight - 20, impactSpeed / 950);
                spawnParticles(["💥", "✦", "⋆"], 5);
              }
            } else {
              p.vy = 0;
              p.vx *= Math.pow(0.75, dt * 60);
              p.vRot = 0;
              if (Math.abs(p.vx) < 12) {
                p.vx = 0;
                p.grounded = true;
                // Gentle snap near left/right edge
                if (p.x < margin + 32) p.x = margin;
                else if (p.x > window.innerWidth - size - margin - 32) {
                  p.x = window.innerWidth - size - margin;
                }
                persistPosition(p.x, p.y);
              }
            }
          }
        } else {
          // Grounded: ease rotation back to 0 smoothly
          p.rot += (0 - p.rot) * Math.min(1, dt * 12);
          if (Math.abs(p.rot) < 0.2) p.rot = 0;
        }
      }

      // Apply GPU transforms directly
      if (containerRef.current) {
        containerRef.current.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
      }
      if (bodyRef.current) {
        bodyRef.current.style.transform = `rotate(${p.rot.toFixed(1)}deg) scale(${p.sx.toFixed(3)}, ${p.sy.toFixed(3)})`;
      }

      rafId = window.requestAnimationFrame(tick);
    }

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [minimized, persistPosition, showSpeech, spawnCrack, spawnParticles]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (speechTimerRef.current) window.clearTimeout(speechTimerRef.current);
      if (squishTimerRef.current) window.clearTimeout(squishTimerRef.current);
      if (moodTimerRef.current) window.clearTimeout(moodTimerRef.current);
      if (pancakeTimerRef.current) window.clearTimeout(pancakeTimerRef.current);
    };
  }, []);

  function toggleMinimized(next: boolean) {
    setMinimized(next);
    try {
      window.localStorage.setItem(MINIMIZED_KEY, next ? "1" : "0");
    } catch {
      // Ignore storage errors.
    }
  }

  function toggleSound() {
    setSoundOn((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SOUND_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage errors.
      }
      return next;
    });
  }

  function cycleTheme() {
    const idx = THEME_ORDER.indexOf(theme);
    const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length] ?? "nordic";
    setTheme(next);
  }

  function triggerDizzy() {
    lastActivityRef.current = Date.now();
    setMood("dizzy");
    if (soundOnRef.current) playDizzy();
    spawnParticles(["★", "✦", "💫"], 6);
    showSpeech(
      pickRandom(isVi ? SHARED_PHRASES.dizzy.vi : SHARED_PHRASES.dizzy.en),
      3200,
    );
    if (moodTimerRef.current) window.clearTimeout(moodTimerRef.current);
    moodTimerRef.current = window.setTimeout(() => {
      setMood("happy");
    }, 3500);
  }

  function triggerTap() {
    lastActivityRef.current = Date.now();
    const p = physRef.current;
    p.waddleTargetX = null;
    setWaddling(false);

    // Waking up from sleep → startled jump!
    if (moodRef.current === "sleeping") {
      setMood("happy");
      setStartledBadge(true);
      window.setTimeout(() => setStartledBadge(false), 1100);
      p.vy = -440;
      p.vx = (Math.random() - 0.5) * 120;
      p.grounded = false;
      if (soundOnRef.current) playSpring();
      spawnParticles(["!", "✦", "⋆"], 5);
      showSpeech(
        pickRandom(isVi ? SHARED_PHRASES.startled.vi : SHARED_PHRASES.startled.en),
        2400,
      );
      return;
    }

    // Increment combo & rage meter
    comboRef.current += 1;
    rageScoreRef.current += 1;

    setSquishing(false);
    requestAnimationFrame(() => setSquishing(true));
    if (squishTimerRef.current) window.clearTimeout(squishTimerRef.current);
    squishTimerRef.current = window.setTimeout(() => setSquishing(false), 360);

    const rage = rageScoreRef.current;

    if (rage >= 12) {
      // RAGE MODE!
      setMood("rage");
      dodgesLeftRef.current = 3;
      if (soundOnRef.current) playGrowl();
      spawnParticles(mascot.rageParticles, 8);
      showSpeech(
        pickRandom(isVi ? mascot.ragePhrases.vi : mascot.ragePhrases.en),
        3200,
      );
      // Little angry hop
      p.vy = -340;
      p.vx = (Math.random() < 0.5 ? -1 : 1) * 180;
      p.grounded = false;

      if (moodTimerRef.current) window.clearTimeout(moodTimerRef.current);
      moodTimerRef.current = window.setTimeout(() => {
        rageScoreRef.current = 0;
        dodgesLeftRef.current = 0;
        setMood("happy");
      }, 5000);
      return;
    }

    if (rage >= 8) {
      setMood("furious");
      dodgesLeftRef.current = Math.max(dodgesLeftRef.current, 1);
      if (soundOnRef.current) playGrowl();
      spawnParticles(["💢", "💨", "⚡"], 5);
      showSpeech(
        pickRandom(isVi ? SHARED_PHRASES.furious.vi : SHARED_PHRASES.furious.en),
        2200,
      );
      return;
    }

    if (rage >= 4) {
      setMood("annoyed");
      if (soundOnRef.current) playBoop(comboRef.current);
      spawnParticles(["💢", "✦"], 4);
      showSpeech(
        pickRandom(isVi ? SHARED_PHRASES.annoyed.vi : SHARED_PHRASES.annoyed.en),
        2000,
      );
      return;
    }

    // Normal happy tap
    if (soundOnRef.current) playBoop(comboRef.current);
    spawnParticles(mascot.particles, 5);

    if (!greetedRef.current) {
      greetedRef.current = true;
      showSpeech(getTimeGreeting(isVi), 2800);
    } else {
      const bank = isVi ? mascot.phrases.vi : mascot.phrases.en;
      showSpeech(pickRandom(bank, comboRef.current), 2200);
    }
  }

  // Hover handler: either dodge (when furious/rage) or gentle petting (calm down!)
  function handleMascotPointerMoveHover(event: ReactPointerEvent<HTMLButtonElement>) {
    if (dragRef.current?.active) return;

    // Dodge away when furious or in rage!
    if ((moodRef.current === "rage" || moodRef.current === "furious") && dodgesLeftRef.current > 0) {
      dodgesLeftRef.current -= 1;
      const p = physRef.current;
      const size = getMascotSize();
      const margin = getMargin();
      const goLeft = p.x > window.innerWidth / 2;
      p.vx = (goLeft ? -1 : 1) * (340 + Math.random() * 140);
      p.vy = -320;
      p.grounded = false;
      p.x = Math.max(margin, Math.min(window.innerWidth - size - margin, p.x));
      if (soundOnRef.current) playSpring();
      showSpeech(
        pickRandom(isVi ? SHARED_PHRASES.dodge.vi : SHARED_PHRASES.dodge.en),
        1600,
      );
      return;
    }

    // Gentle petting detection (hovering back & forth without clicking)
    const now = performance.now();
    const pet = petRef.current;
    if (now < pet.cooldownUntil) return;

    if (now - pet.lastTime > 450) {
      pet.accumDist = 0;
    } else {
      const dist = Math.hypot(event.clientX - pet.lastX, event.clientY - pet.lastY);
      if (dist > 1 && dist < 35) {
        pet.accumDist += dist;
      }
    }
    pet.lastX = event.clientX;
    pet.lastY = event.clientY;
    pet.lastTime = now;

    if (pet.accumDist > 110) {
      pet.accumDist = 0;
      pet.cooldownUntil = now + 2600;
      lastActivityRef.current = Date.now();
      rageScoreRef.current = 0;
      dodgesLeftRef.current = 0;
      setMood("petting");
      if (soundOnRef.current) playPurr();
      spawnParticles(["♥", "♡", "✦"], 6);
      showSpeech(
        pickRandom(isVi ? SHARED_PHRASES.petting.vi : SHARED_PHRASES.petting.en),
        2400,
      );
      if (moodTimerRef.current) window.clearTimeout(moodTimerRef.current);
      moodTimerRef.current = window.setTimeout(() => {
        setMood("happy");
      }, 2000);
    }
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) return;
    lastActivityRef.current = Date.now();
    event.currentTarget.setPointerCapture(event.pointerId);

    const p = physRef.current;
    p.vx = 0;
    p.vy = 0;
    p.vRot = 0;
    p.waddleTargetX = null;
    setWaddling(false);

    pancakeStartRef.current = performance.now();
    isPancakeRef.current = false;

    dragRef.current = {
      active: true,
      pointerId: event.pointerId,
      startPx: event.clientX,
      startPy: event.clientY,
      startX: p.x,
      startY: p.y,
      moved: false,
      history: [{ x: event.clientX, y: event.clientY, t: performance.now() }],
      lastSignX: 0,
      lastSignY: 0,
      flips: [],
    };
    setDragging(true);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag || !drag.active) {
      handleMascotPointerMoveHover(event);
      return;
    }

    const now = performance.now();
    const dx = event.clientX - drag.startPx;
    const dy = event.clientY - drag.startPy;

    if (!drag.moved && Math.hypot(dx, dy) > 6) {
      drag.moved = true;
      pancakeStartRef.current = null;
      isPancakeRef.current = false;
      if (moodRef.current === "sleeping") setMood("happy");
    }

    if (!drag.moved) return;

    const size = getMascotSize();
    const p = physRef.current;
    const nextX = Math.max(8, Math.min(window.innerWidth - size - 8, drag.startX + dx));
    const nextY = Math.max(8, Math.min(window.innerHeight - size - 8, drag.startY + dy));

    const prevSample = drag.history[drag.history.length - 1];
    const stepDx = prevSample ? event.clientX - prevSample.x : 0;
    const stepDy = prevSample ? event.clientY - prevSample.y : 0;

    p.x = nextX;
    p.y = nextY;
    p.grounded = false;

    // Pendulum dangle tilt while dragging
    p.rot = Math.max(-38, Math.min(38, stepDx * 1.6));
    if (Math.abs(stepDx) > 3) {
      setFacingLeft(stepDx < 0);
    }

    // Track velocity history (last 90ms)
    drag.history.push({ x: event.clientX, y: event.clientY, t: now });
    while (drag.history.length > 2 && now - drag.history[0].t > 90) {
      drag.history.shift();
    }

    // Detect rapid shaking → Dizzy!
    const signX = Math.abs(stepDx) > 10 ? Math.sign(stepDx) : 0;
    const signY = Math.abs(stepDy) > 10 ? Math.sign(stepDy) : 0;
    let flipped = false;
    if (signX !== 0 && drag.lastSignX !== 0 && signX !== drag.lastSignX) {
      flipped = true;
    }
    if (signY !== 0 && drag.lastSignY !== 0 && signY !== drag.lastSignY) {
      flipped = true;
    }
    if (signX !== 0) drag.lastSignX = signX;
    if (signY !== 0) drag.lastSignY = signY;

    if (flipped) {
      drag.flips.push(now);
      drag.flips = drag.flips.filter((t) => now - t < 1100);
      if (drag.flips.length >= 4 && moodRef.current !== "dizzy") {
        drag.flips = [];
        triggerDizzy();
      }
    }
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    dragRef.current = null;
    pancakeStartRef.current = null;
    setDragging(false);

    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore if already released.
    }

    if (!drag) return;
    const p = physRef.current;

    // Released from Pancake long press → boing launch!
    if (!drag.moved && isPancakeRef.current) {
      isPancakeRef.current = false;
      p.vy = -560;
      p.vx = (Math.random() - 0.5) * 140;
      p.sx = 0.72;
      p.sy = 1.35;
      p.grounded = false;
      if (soundOnRef.current) playSpring();
      spawnParticles(mascot.particles, 6);
      showSpeech(
        pickRandom(isVi ? SHARED_PHRASES.pancake.vi : SHARED_PHRASES.pancake.en),
        2200,
      );
      return;
    }

    isPancakeRef.current = false;

    if (!drag.moved) {
      triggerTap();
      return;
    }

    // Throw / Flick velocity from recent drag history
    const first = drag.history[0];
    const last = drag.history[drag.history.length - 1];
    const dtSec = first && last ? Math.max(0.016, (last.t - first.t) / 1000) : 0.05;
    const rawVx = first && last ? (last.x - first.x) / dtSec : 0;
    const rawVy = first && last ? (last.y - first.y) / dtSec : 0;

    // Clamp max launch speed for controllable fun
    p.vx = Math.max(-1600, Math.min(1600, rawVx * 0.92));
    p.vy = Math.max(-1600, Math.min(1600, rawVy * 0.92));

    // Flick spin if thrown briskly
    const speed = Math.hypot(p.vx, p.vy);
    if (speed > 450) {
      p.vRot = Math.sign(p.vx || 1) * Math.min(900, speed * 0.65);
    }
    p.grounded = false;
  }

  if (minimized) {
    return (
      <button
        type="button"
        onClick={() => toggleMinimized(false)}
        aria-label={`Show ${mascot.name}`}
        title={`Show ${mascot.name}`}
        className="fixed right-4 bottom-4 z-40 inline-flex items-center gap-1.5 rounded-xl border border-hub-border bg-hub-surface/95 px-2.5 py-1.5 text-xs font-semibold text-hub-text shadow-lg backdrop-blur-sm transition-all duration-150 hover:border-hub-accent swiss-active-glow"
      >
        <span aria-hidden="true">{mascot.emoji}</span>
        <span>{mascot.name}</span>
      </button>
    );
  }

  // Determine image flip & filter based on mood and facing direction
  const shouldFlipX = facingLeft !== mascot.defaultFacingLeft;
  const moodFilter =
    mood === "rage"
      ? theme === "cloud9" || theme === "kitsune"
        ? `brightness(0.68) contrast(1.25) ${mascot.rageGlow}`
        : `saturate(1.35) hue-rotate(-14deg) ${mascot.rageGlow}`
      : mood === "furious"
        ? `saturate(1.2) ${mascot.rageGlow}`
        : mood === "sleeping"
          ? `brightness(0.88) saturate(0.85) ${mascot.glow}`
          : mascot.glow;

  const animClass = squishing
    ? "mascot-squish"
    : dragging
      ? ""
      : mood === "rage" || mood === "furious"
        ? "mascot-rage-shake"
        : mood === "dizzy"
          ? "mascot-dizzy-wobble"
          : mood === "sleeping"
            ? "mascot-sleep"
            : waddling
              ? "mascot-waddle"
              : "mascot-float";

  return (
    <>
      {/* Realistic shattered-glass VFX overlay on hard wall impacts (1/3 size) */}
      {cracks.map((c) => {
        const w = Math.round(93 * c.scale);
        const h = Math.round(60 * c.scale);
        return (
          <div
            key={c.id}
            aria-hidden="true"
            className="pointer-events-none fixed z-30 select-none"
            style={{
              left: c.x - w / 2,
              top: c.y - h / 2,
              width: w,
              height: h,
              transform: `rotate(${c.rotate}deg)`,
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/vfx/crack-${c.variant}.png`}
              alt=""
              draggable={false}
              className="mascot-crack-fade h-full w-full object-contain"
              style={{
                filter:
                  theme === "cloud9" || theme === "kitsune"
                    ? "brightness(0.16) drop-shadow(0 0 2px rgba(255,255,255,0.9))"
                    : "drop-shadow(0 0 4px rgba(186,230,253,0.65)) drop-shadow(0 1px 2px rgba(0,0,0,0.75))",
              }}
            />
          </div>
        );
      })}

      {/* Floating Physics Mascot Wrapper */}
      <div
        ref={containerRef}
        className="group pointer-events-none fixed top-0 left-0 z-40 select-none will-change-transform"
      >
        {/* Speech bubble anchored above mascot */}
        {speech && (
          <div
            key={speech}
            role="status"
            aria-live="polite"
            className="mascot-pop absolute bottom-[calc(100%+26px)] left-1/2 -translate-x-1/2 whitespace-nowrap rounded-xl border border-hub-accent/50 bg-hub-surface/95 px-2.5 py-1 text-center text-[11px] font-semibold text-hub-text shadow-lg backdrop-blur-sm swiss-active-glow"
          >
            {speech}
          </div>
        )}

        {/* Mini utility bar (appears clearly on hover) */}
        <div className="pointer-events-auto absolute bottom-[calc(100%+2px)] left-1/2 flex -translate-x-1/2 items-center gap-0.5 opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-within:opacity-100">
          <button
            type="button"
            onClick={cycleTheme}
            aria-label={isVi ? "Đổi mascot" : "Switch mascot"}
            title={isVi ? "Đổi mascot" : "Switch mascot"}
            className="flex h-5 w-5 items-center justify-center rounded-md border border-hub-border bg-hub-surface/95 text-[10px] text-hub-muted transition-colors hover:border-hub-accent hover:text-hub-text"
          >
            {mascot.emoji}
          </button>
          <button
            type="button"
            onClick={toggleSound}
            aria-label={soundOn ? "Mute mascot sound" : "Enable mascot sound"}
            title={soundOn ? (isVi ? "Tắt âm thanh" : "Mute sound") : isVi ? "Bật âm thanh" : "Enable sound"}
            className="flex h-5 w-5 items-center justify-center rounded-md border border-hub-border bg-hub-surface/95 text-[10px] text-hub-muted transition-colors hover:border-hub-accent hover:text-hub-text"
          >
            {soundOn ? "🔊" : "🔇"}
          </button>
          <button
            type="button"
            onClick={() => toggleMinimized(true)}
            aria-label={`Hide ${mascot.name}`}
            title={isVi ? `Ẩn ${mascot.name}` : `Hide ${mascot.name}`}
            className="flex h-5 w-5 items-center justify-center rounded-md border border-hub-border bg-hub-surface/95 text-[10px] font-bold text-hub-muted transition-colors hover:border-hub-accent hover:text-hub-text"
          >
            −
          </button>
        </div>

        {/* Mascot body with physics rotation/squash & overlays */}
        <div ref={bodyRef} className="relative origin-bottom will-change-transform">
          {/* Particle burst */}
          {particles.map((pt) => (
            <span
              key={pt.id}
              aria-hidden="true"
              className="mascot-particle pointer-events-none absolute top-1/2 left-1/2 text-xs font-bold text-hub-accent-tertiary"
              style={
                {
                  "--dx": `${pt.dx}px`,
                  "--dy": `${pt.dy}px`,
                  "--rot": `${pt.rotate}deg`,
                } as React.CSSProperties
              }
            >
              {pt.glyph}
            </span>
          ))}

          {/* Dizzy orbiting stars overlay */}
          {mood === "dizzy" && (
            <div
              aria-hidden="true"
              className="mascot-orbit pointer-events-none absolute -top-3 left-1/2 h-8 w-14 -translate-x-1/2"
            >
              <span className="absolute top-0 left-1 text-[11px] text-amber-400">★</span>
              <span className="absolute top-2 right-0 text-[10px] text-sky-400">✦</span>
              <span className="absolute bottom-0 left-1/2 text-[9px] text-yellow-300">★</span>
            </div>
          )}

          {/* Annoyed / Furious / Rage vein badge */}
          {(mood === "annoyed" || mood === "furious" || mood === "rage") && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-1.5 -right-1 text-xs drop-shadow"
            >
              {mood === "rage" ? (theme === "cloud9" ? "⚡" : theme === "nordic" ? "🔥" : "💢") : "💢"}
            </span>
          )}

          {/* Angry spoon prop ("tui múc á") */}
          {mood === "rage" && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src="/vfx/spoon.png"
              alt=""
              aria-hidden="true"
              draggable={false}
              className={`mascot-spoon-swing pointer-events-none absolute top-1 z-10 h-11 w-11 object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)] ${
                facingLeft ? "-left-7 -scale-x-100" : "-right-7"
              }`}
            />
          )}

          {/* Sleeping Zzz floating overlay */}
          {mood === "sleeping" && (
            <div aria-hidden="true" className="pointer-events-none absolute -top-2 right-0">
              <span className="mascot-zzz block text-[11px] font-bold text-hub-accent">Zzz</span>
            </div>
          )}

          {/* Startled wakeup badge */}
          {startledBadge && (
            <span
              aria-hidden="true"
              className="mascot-pop pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 text-sm font-black text-amber-400 drop-shadow"
            >
              !
            </span>
          )}

          {/* Interactive Mascot Button (2/3 of previous size: 64px mobile / 74px desktop) */}
          <button
            type="button"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            aria-label={`Interact with ${mascot.name}`}
            title={
              isVi
                ? `Chọc · Giữ lâu ép bẹp · Kéo quăng / lắc · Xoa đầu ${mascot.name}`
                : `Tap · Hold to squish · Drag, throw or shake · Pet ${mascot.name}`
            }
            className={`pointer-events-auto relative flex h-16 w-16 touch-none items-center justify-center rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hub-accent sm:h-[74px] sm:w-[74px] ${
              dragging ? "cursor-grabbing" : "cursor-grab"
            } ${animClass}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={theme}
              src={mascot.src}
              alt={mascot.alt}
              draggable={false}
              className="mascot-swap h-full w-full object-contain transition-transform duration-150"
              style={{
                filter: moodFilter,
                transform: shouldFlipX ? "scaleX(-1)" : undefined,
              }}
            />
          </button>
        </div>
      </div>
    </>
  );
}
