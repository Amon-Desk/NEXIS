"use client";

import { useEffect, useRef } from "react";

const VERTEX_SHADER_SRC = `
attribute vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

/**
 * DINO — NORDIC FOREST SHADER
 * Volumetric FBM Aurora Borealis + luminous rule-of-thirds Full Moon with
 * subtle lunar maria, icy atmospheric halo, and starfield.
 */
export const NORDIC_AURORA_FRAGMENT = `
precision mediump float;
uniform vec2 u_resolution;
uniform float u_time;
uniform vec2 u_mouse;
uniform float u_impulse;
uniform float u_scenic;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = rot * p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution.xy;
  float aspect = u_resolution.x / max(1.0, u_resolution.y);
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
  vec2 parallax = u_mouse * 0.018;

  // 1. Arctic midnight sky gradient (zenith deep pine-obsidian -> horizon teal mist)
  vec3 skyTop = vec3(0.020, 0.055, 0.048);
  vec3 skyMid = vec3(0.032, 0.115, 0.095);
  vec3 skyHor = vec3(0.055, 0.185, 0.145);
  vec3 col = mix(skyHor, skyMid, smoothstep(0.08, 0.52, uv.y));
  col = mix(col, skyTop, smoothstep(0.45, 0.96, uv.y));

  // 2. Subtle procedural starfield in upper sky
  vec2 starUv = (uv + parallax * 0.35) * vec2(aspect * 52.0, 52.0);
  vec2 starCell = floor(starUv);
  vec2 starF = fract(starUv) - 0.5;
  float starRnd = hash(starCell);
  if (starRnd > 0.968 && uv.y > 0.32) {
    float d = length(starF);
    float twinkle = 0.45 + 0.55 * sin(u_time * (1.8 + fract(starRnd * 73.1) * 2.8) + starRnd * 40.0);
    float starBright = smoothstep(0.16, 0.01, d) * twinkle * smoothstep(0.32, 0.65, uv.y);
    vec3 starTint = mix(vec3(0.68, 0.96, 0.85), vec3(0.85, 0.95, 1.0), fract(starRnd * 19.3));
    col += starTint * starBright * (0.48 + 0.22 * u_scenic);
  }

  // 3. Volumetric Aurora Borealis curtains (2 layered ribbons with wind impulse flare)
  float t = u_time * 0.14;
  float windBoost = 1.0 + u_impulse * 0.85;
  vec2 aUv = vec2(uv.x * 2.6 + parallax.x * 1.4, uv.y);

  // Primary emerald-teal curtain
  float wave1 = sin(aUv.x * 2.4 + t * 1.4) * 0.09 + cos(aUv.x * 1.3 - t * 0.9) * 0.06;
  float band1Y = uv.y - (0.66 + wave1);
  float curtain1 = exp(-abs(band1Y) * 6.8) * smoothstep(0.28, 0.62, uv.y);
  float streak1 = fbm(vec2(aUv.x * 3.1 - t * 1.2, uv.y * 1.6 + t * 0.35));
  float rays1 = 0.5 + 0.5 * sin(aUv.x * 14.0 + streak1 * 6.0 - t * 2.0);
  float aurora1 = curtain1 * smoothstep(0.22, 0.84, streak1) * (0.62 + 0.38 * rays1);

  // Secondary high cyan-violet ribbon
  float wave2 = cos(aUv.x * 2.1 - t * 1.1) * 0.08 + sin(aUv.x * 3.4 + t * 0.7) * 0.04;
  float band2Y = uv.y - (0.76 + wave2);
  float curtain2 = exp(-abs(band2Y) * 8.2) * smoothstep(0.40, 0.72, uv.y);
  float streak2 = fbm(vec2(aUv.x * 2.5 + t * 0.9, uv.y * 2.2 - t * 0.4));
  float aurora2 = curtain2 * smoothstep(0.28, 0.88, streak2);

  vec3 emerald = vec3(0.11, 0.86, 0.55);
  vec3 teal = vec3(0.18, 0.78, 0.88);
  vec3 violet = vec3(0.54, 0.42, 0.92);

  vec3 auroraCol1 = mix(emerald, teal, smoothstep(0.0, 0.25, band1Y + 0.1));
  vec3 auroraCol2 = mix(teal, violet, smoothstep(-0.04, 0.16, band2Y));

  float auroraIntensity = (0.34 + 0.16 * u_scenic) * windBoost;
  col += auroraCol1 * aurora1 * auroraIntensity;
  col += auroraCol2 * aurora2 * auroraIntensity * 0.65;

  // 4. Hero Full Moon (rule of thirds upper-right, crisp lunar craters + icy halo)
  vec2 moonCenter = vec2(mix(0.31, 0.27, u_scenic) * aspect, 0.27) - parallax * 0.6;
  vec2 mp = p - moonCenter;
  float mDist = length(mp);
  float moonR = mix(0.082, 0.098, u_scenic);

  // Outer atmospheric silver-emerald corona
  float outerHalo = exp(-mDist * 4.4) * 0.28 + exp(-mDist * 11.0) * 0.34;
  col += vec3(0.58, 0.95, 0.84) * outerHalo * (0.9 + 0.2 * u_impulse);

  // Crisp luminous moon disc with soft limb darkening & subtle lunar maria
  float disc = smoothstep(moonR + 0.004, moonR - 0.002, mDist);
  if (disc > 0.001) {
    vec2 mUv = mp / moonR;
    float maria = fbm(mUv * 2.4 + vec2(3.1, 1.4));
    float craterShade = smoothstep(0.42, 0.76, maria) * 0.18;
    float limb = smoothstep(1.02, 0.35, length(mUv));
    vec3 moonBase = mix(vec3(0.84, 0.97, 0.94), vec3(0.98, 1.0, 0.98), limb);
    moonBase -= vec3(0.14, 0.12, 0.10) * craterShade;
    // Slight cool night-cloud wisp drifting across the moon face
    float cloudWisp = smoothstep(0.55, 0.85, fbm(vec2(mUv.x * 1.4 - t * 0.6, mUv.y * 2.0)));
    moonBase = mix(moonBase, vec3(0.45, 0.72, 0.66), cloudWisp * 0.16);
    col = mix(col, moonBase, disc * 0.94);
  }

  // Soft misty glow along lower horizon behind the pine silhouettes
  float horizonMist = exp(-abs(uv.y - 0.16) * 5.2);
  col += vec3(0.06, 0.28, 0.20) * horizonMist * 0.26;

  gl_FragColor = vec4(col, 1.0);
}
`;

/**
 * PEPPY — 80s OUTRUN SYNTHWAVE OCEAN SHADER
 * Massive segmented sunset sun resting on the horizon + 3D perspective
 * rippling ocean with real wave-distorted golden sun reflection & neon grid.
 */
export const VICE_OCEAN_FRAGMENT = `
precision mediump float;
uniform vec2 u_resolution;
uniform float u_time;
uniform vec2 u_mouse;
uniform float u_impulse;
uniform float u_scenic;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution.xy;
  float aspect = u_resolution.x / max(1.0, u_resolution.y);
  float horizon = 0.35; // 35% from bottom = 65% down from top

  // Sun sits off-center right in Hub mode so cards stay clear; centers gracefully in Scenic Mode
  float sunScreenX = mix(0.76, 0.50, u_scenic) - u_mouse.x * 0.02;
  vec2 sunPos = vec2(sunScreenX * aspect, horizon + 0.145);
  vec2 p = vec2(uv.x * aspect, uv.y);

  // 1. Twilight 80s sky gradient
  vec3 skyZenith = vec3(0.055, 0.035, 0.095);
  vec3 skyMid = vec3(0.145, 0.050, 0.190);
  vec3 skyHor = vec3(0.380, 0.105, 0.255);
  float skyT = clamp((uv.y - horizon) / (1.0 - horizon), 0.0, 1.0);
  vec3 col = mix(skyHor, skyMid, smoothstep(0.0, 0.36, skyT));
  col = mix(col, skyZenith, smoothstep(0.28, 0.95, skyT));

  // Warm sunset haze centered behind the sun
  float sunDist = length(p - sunPos);
  col += vec3(1.0, 0.32, 0.54) * exp(-sunDist * 2.5) * 0.26;
  col += vec3(1.0, 0.56, 0.28) * exp(-sunDist * 5.2) * 0.24;

  // 2. Massive segmented Outrun Sun (only above horizon)
  float sunR = mix(0.175, 0.225, u_scenic);
  if (uv.y >= horizon) {
    // Twinkling upper-sky stars
    vec2 starUv = uv * vec2(aspect * 46.0, 46.0);
    vec2 sc = floor(starUv);
    vec2 sf = fract(starUv) - 0.5;
    float sr = hash(sc);
    if (sr > 0.972 && skyT > 0.22) {
      float tw = 0.4 + 0.6 * sin(u_time * 2.4 + sr * 50.0);
      float sb = smoothstep(0.15, 0.01, length(sf)) * tw * smoothstep(0.22, 0.62, skyT);
      col += mix(vec3(0.15, 0.85, 0.95), vec3(1.0, 0.62, 0.80), fract(sr * 13.7)) * sb * 0.55;
    }

    float disc = smoothstep(sunR + 0.004, sunR - 0.003, sunDist);
    if (disc > 0.001) {
      float sunGradT = clamp((p.y - (sunPos.y - sunR)) / (sunR * 2.0), 0.0, 1.0);
      vec3 sunCol = mix(vec3(1.0, 0.26, 0.55), vec3(1.0, 0.54, 0.26), smoothstep(0.05, 0.55, sunGradT));
      sunCol = mix(sunCol, vec3(1.0, 0.91, 0.46), smoothstep(0.50, 0.95, sunGradT));

      // Iconic animated Outrun horizontal slice gaps on lower half of sun (slow & calm)
      float sliceMask = 1.0;
      if (sunGradT < 0.58) {
        float slicePhase = fract((sunGradT * 11.0) + u_time * 0.04);
        float gapWidth = mix(0.46, 0.08, smoothstep(0.0, 0.58, sunGradT));
        sliceMask = smoothstep(gapWidth - 0.03, gapWidth + 0.03, slicePhase);
      }
      col = mix(col, sunCol, disc * sliceMask * 0.90);
    }
  } else {
    // 3. Calm 3D Perspective Synthwave Ocean (slow dreamy drift, zero dizziness)
    float depth = max(0.004, horizon - uv.y); // 0 at horizon -> 0.35 at bottom
    float z = 0.24 / depth;                   // perspective depth
    float cruise = u_time * (0.28 + u_impulse * 0.48);

    // Gentle horizontal water ripple (subtle, non-strobing)
    float w1 = noise(vec2((p.x - sunPos.x) * 2.6, z * 1.15 - cruise * 0.55));
    float w2 = noise(vec2((p.x - sunPos.x) * 6.2 + 3.7, z * 2.1 - cruise * 0.85));
    float ripple = (w1 * 0.7 + w2 * 0.3) - 0.5;

    // Deep glossy twilight ocean base
    vec3 seaFar = vec3(0.20, 0.055, 0.185);
    vec3 seaNear = vec3(0.048, 0.030, 0.082);
    col = mix(seaFar, seaNear, smoothstep(0.0, 0.32, depth));

    // Delicate, thin perspective Outrun grid (calm opacity, crisp anti-aliased lines)
    float perspX = (uv.x - 0.5 + u_mouse.x * 0.025) * z * 1.85;
    float gridX = abs(fract(perspX) - 0.5);
    float gridZ = abs(fract(z * 0.52 - cruise * 0.36) - 0.5);
    // Keep line thickness visually slim even near the bottom edge
    float lineX = smoothstep(0.024, 0.003, gridX * (1.0 + depth * 3.2));
    float lineZ = smoothstep(0.028, 0.004, gridZ * (1.0 + depth * 1.6));
    float grid = max(lineX * 0.65, lineZ * 0.85);

    // Fade grid gently near horizon and bottom edge so it never feels overwhelming
    float edgeMask = mix(smoothstep(0.14, 0.44, abs(uv.x - 0.5)) * 0.65 + 0.35, 0.92, u_scenic);
    float horizonFade = smoothstep(0.004, 0.06, depth) * (1.0 - smoothstep(0.24, 0.35, depth) * 0.45);
    vec3 gridCol = mix(vec3(1.0, 0.32, 0.56), vec3(0.16, 0.76, 0.88), smoothstep(0.04, 0.30, depth));
    col += gridCol * grid * horizonFade * edgeMask * (0.14 + 0.06 * u_scenic + 0.08 * u_impulse);

    // 4. Silky, understated 80s sunset reflection path on the water
    float dx = abs(p.x - sunPos.x + ripple * (0.02 + depth * 0.11));
    float colWidth = sunR * (0.62 + depth * 1.25);
    float reflMask = exp(-pow(dx / max(0.02, colWidth), 2.0) * 3.4);
    // Fine horizontal water-bar shimmer instead of blotchy blobs
    float waveBars = 0.55 + 0.45 * sin(z * 7.5 - cruise * 2.2 + w1 * 3.5);
    float depthFade = 1.0 - smoothstep(0.08, 0.34, depth) * 0.72;

    vec3 reflCol = mix(vec3(1.0, 0.88, 0.48), vec3(1.0, 0.48, 0.34), smoothstep(0.0, 0.15, depth));
    reflCol = mix(reflCol, vec3(0.95, 0.28, 0.54), smoothstep(0.14, 0.32, depth));
    col += reflCol * reflMask * waveBars * depthFade * (0.34 + 0.12 * u_impulse);
  }

  // Crisp glowing horizon seam
  float horizonLine = exp(-abs(uv.y - horizon) * 140.0);
  col += mix(vec3(1.0, 0.32, 0.56), vec3(1.0, 0.88, 0.48), exp(-abs(p.x - sunPos.x) * 3.2)) * horizonLine * 0.65;

  gl_FragColor = vec4(col, 1.0);
}
`;

function isSoftwareRenderer(gl: WebGLRenderingContext): boolean {
  try {
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    if (!ext) return false;
    const renderer = String(
      gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? "",
    ).toLowerCase();
    return (
      renderer.includes("swiftshader") ||
      renderer.includes("llvmpipe") ||
      renderer.includes("software") ||
      renderer.includes("microsoft basic render")
    );
  } catch {
    return false;
  }
}

interface WebGLShaderLayerProps {
  fragmentShader: string;
  animate: boolean;
  scenicMode: boolean;
  onUnavailable?: () => void;
}

/**
 * Lightweight zero-dependency full-screen WebGL fragment shader layer.
 * - Capped DPR <= 1.25 and ~36fps throttle for cool battery & crisp INP.
 * - Automatically pauses when tab is hidden and falls back on software renderers.
 * - Reacts smoothly to pointer parallax, `nexis:bg-impulse`, and Scenic Mode.
 */
export default function WebGLShaderLayer({
  fragmentShader,
  animate,
  scenicMode,
  onUnavailable,
}: WebGLShaderLayerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scenicTargetRef = useRef(scenicMode ? 1 : 0);
  const onUnavailableRef = useRef(onUnavailable);

  useEffect(() => {
    scenicTargetRef.current = scenicMode ? 1 : 0;
  }, [scenicMode]);

  useEffect(() => {
    onUnavailableRef.current = onUnavailable;
  }, [onUnavailable]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
      preserveDrawingBuffer: false,
    });

    if (!gl || isSoftwareRenderer(gl)) {
      onUnavailableRef.current?.();
      return;
    }

    function compile(type: number, source: string): WebGLShader | null {
      if (!gl) return null;
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    }

    const vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, fragmentShader);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      onUnavailableRef.current?.();
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      onUnavailableRef.current?.();
      return;
    }

    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      onUnavailableRef.current?.();
      return;
    }

    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );

    const posLoc = gl.getAttribLocation(program, "a_position");
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uResolution = gl.getUniformLocation(program, "u_resolution");
    const uTime = gl.getUniformLocation(program, "u_time");
    const uMouse = gl.getUniformLocation(program, "u_mouse");
    const uImpulse = gl.getUniformLocation(program, "u_impulse");
    const uScenic = gl.getUniformLocation(program, "u_scenic");

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let rafId = 0;
    let lastDraw = 0;
    let lastFrameTime = performance.now();
    let elapsed = 0;
    let impulse = 0;
    let scenicCurrent = scenicTargetRef.current;
    let mouseTargetX = 0;
    let mouseTargetY = 0;
    let mouseX = 0;
    let mouseY = 0;

    // 36fps ambient budget keeps GPU cool while looking silky smooth
    const frameIntervalMs = 1000 / 36;

    function resize() {
      if (!canvas || !gl) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      const w = Math.max(1, Math.round(window.innerWidth * dpr));
      const h = Math.max(1, Math.round(window.innerHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
    }

    function onPointerMove(e: PointerEvent) {
      if (window.innerWidth <= 0 || window.innerHeight <= 0) return;
      mouseTargetX = (e.clientX / window.innerWidth) * 2 - 1;
      mouseTargetY = (e.clientY / window.innerHeight) * 2 - 1;
    }

    function onImpulse() {
      impulse = 1.0;
    }

    function render(now: number) {
      if (!gl || !canvas) return;
      const shouldLoop = animate && !prefersReduced;

      if (shouldLoop && now - lastDraw < frameIntervalMs) {
        rafId = window.requestAnimationFrame(render);
        return;
      }

      const dt = Math.min(0.08, Math.max(0.001, (now - lastFrameTime) / 1000));
      lastFrameTime = now;
      lastDraw = now;

      if (shouldLoop) {
        elapsed += dt;
      }
      impulse = Math.max(0, impulse - dt * 0.65);
      mouseX += (mouseTargetX - mouseX) * Math.min(1, dt * 4.5);
      mouseY += (mouseTargetY - mouseY) * Math.min(1, dt * 4.5);
      scenicCurrent +=
        (scenicTargetRef.current - scenicCurrent) * Math.min(1, dt * 4.0);

      gl.uniform2f(uResolution, canvas.width, canvas.height);
      gl.uniform1f(uTime, elapsed);
      gl.uniform2f(uMouse, mouseX, mouseY);
      gl.uniform1f(uImpulse, impulse);
      gl.uniform1f(uScenic, scenicCurrent);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      if (shouldLoop) {
        rafId = window.requestAnimationFrame(render);
      }
    }

    function onVisibility() {
      if (document.hidden) {
        window.cancelAnimationFrame(rafId);
      } else if (animate && !prefersReduced) {
        lastFrameTime = performance.now();
        rafId = window.requestAnimationFrame(render);
      }
    }

    resize();
    rafId = window.requestAnimationFrame(render);

    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("nexis:bg-impulse", onImpulse);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("nexis:bg-impulse", onImpulse);
      document.removeEventListener("visibilitychange", onVisibility);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [fragmentShader, animate]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 h-full w-full"
      aria-hidden="true"
    />
  );
}
