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

  // 2. Sparse, quiet starlight in upper sky
  vec2 starUv = (uv + parallax * 0.25) * vec2(aspect * 44.0, 44.0);
  vec2 starCell = floor(starUv);
  vec2 starF = fract(starUv) - 0.5;
  float starRnd = hash(starCell);
  if (starRnd > 0.982 && uv.y > 0.36) {
    float d = length(starF);
    float twinkle = 0.55 + 0.45 * sin(u_time * (1.1 + fract(starRnd * 73.1) * 1.4) + starRnd * 40.0);
    float starBright = smoothstep(0.14, 0.01, d) * twinkle * smoothstep(0.36, 0.68, uv.y);
    vec3 starTint = mix(vec3(0.72, 0.96, 0.88), vec3(0.90, 0.96, 1.0), fract(starRnd * 19.3));
    col += starTint * starBright * (0.42 + 0.16 * u_scenic);
  }

  // 3. Slow, breathing Aurora Borealis curtains (unhurried & serene)
  float t = u_time * 0.085;
  float windBoost = 1.0 + u_impulse * 0.35;
  vec2 aUv = vec2(uv.x * 2.4 + parallax.x * 0.8, uv.y);

  // Primary emerald-teal curtain
  float wave1 = sin(aUv.x * 2.2 + t * 1.2) * 0.085 + cos(aUv.x * 1.2 - t * 0.8) * 0.055;
  float band1Y = uv.y - (0.66 + wave1);
  float curtain1 = exp(-abs(band1Y) * 6.5) * smoothstep(0.30, 0.64, uv.y);
  float streak1 = fbm(vec2(aUv.x * 2.8 - t * 1.0, uv.y * 1.5 + t * 0.25));
  float rays1 = 0.55 + 0.45 * sin(aUv.x * 11.0 + streak1 * 5.0 - t * 1.4);
  float aurora1 = curtain1 * smoothstep(0.24, 0.84, streak1) * (0.65 + 0.35 * rays1);

  // Secondary high cyan-violet ribbon
  float wave2 = cos(aUv.x * 2.0 - t * 0.9) * 0.07 + sin(aUv.x * 3.1 + t * 0.6) * 0.035;
  float band2Y = uv.y - (0.76 + wave2);
  float curtain2 = exp(-abs(band2Y) * 8.4) * smoothstep(0.42, 0.74, uv.y);
  float streak2 = fbm(vec2(aUv.x * 2.2 + t * 0.75, uv.y * 2.0 - t * 0.3));
  float aurora2 = curtain2 * smoothstep(0.30, 0.88, streak2);

  vec3 emerald = vec3(0.11, 0.84, 0.54);
  vec3 teal = vec3(0.18, 0.76, 0.86);
  vec3 violet = vec3(0.52, 0.42, 0.90);

  vec3 auroraCol1 = mix(emerald, teal, smoothstep(0.0, 0.25, band1Y + 0.1));
  vec3 auroraCol2 = mix(teal, violet, smoothstep(-0.04, 0.16, band2Y));

  float auroraIntensity = (0.28 + 0.12 * u_scenic) * windBoost;
  col += auroraCol1 * aurora1 * auroraIntensity;
  col += auroraCol2 * aurora2 * auroraIntensity * 0.55;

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
 * PEPPY — EDITORIAL MIAMI TWILIGHT OCEAN SHADER
 * Clean segmented retro sunset sun resting on a still horizon + calm glassy
 * ocean with gentle, in-place breathing sunlight shimmer (zero 3D grid!).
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
  float horizon = 0.34;

  // Off-center right in Hub mode; centered gracefully in Scenic Mode
  float sunScreenX = mix(0.76, 0.50, u_scenic) - u_mouse.x * 0.012;
  vec2 sunPos = vec2(sunScreenX * aspect, horizon + 0.145);
  vec2 p = vec2(uv.x * aspect, uv.y);

  // 1. Editorial twilight sky gradient (deep plum -> muted rose -> warm peach)
  vec3 skyZenith = vec3(0.052, 0.032, 0.088);
  vec3 skyMid = vec3(0.135, 0.048, 0.175);
  vec3 skyHor = vec3(0.340, 0.105, 0.235);
  float skyT = clamp((uv.y - horizon) / (1.0 - horizon), 0.0, 1.0);
  vec3 col = mix(skyHor, skyMid, smoothstep(0.0, 0.38, skyT));
  col = mix(col, skyZenith, smoothstep(0.28, 0.95, skyT));

  // Soft atmospheric sunset bloom behind the sun
  float sunDist = length(p - sunPos);
  col += vec3(0.98, 0.32, 0.52) * exp(-sunDist * 2.6) * 0.22;
  col += vec3(1.0, 0.58, 0.30) * exp(-sunDist * 5.4) * 0.18;

  // 2. Clean segmented sunset sun (static slices — poised & timeless)
  float sunR = mix(0.165, 0.21, u_scenic);
  if (uv.y >= horizon) {
    // Very sparse, quiet evening stars
    vec2 starUv = uv * vec2(aspect * 38.0, 38.0);
    vec2 sc = floor(starUv);
    vec2 sf = fract(starUv) - 0.5;
    float sr = hash(sc);
    if (sr > 0.984 && skyT > 0.28) {
      float tw = 0.55 + 0.45 * sin(u_time * 1.4 + sr * 50.0);
      float sb = smoothstep(0.13, 0.01, length(sf)) * tw * smoothstep(0.28, 0.68, skyT);
      col += mix(vec3(0.65, 0.92, 0.98), vec3(1.0, 0.78, 0.88), fract(sr * 13.7)) * sb * 0.45;
    }

    float disc = smoothstep(sunR + 0.003, sunR - 0.002, sunDist);
    if (disc > 0.001) {
      float sunGradT = clamp((p.y - (sunPos.y - sunR)) / (sunR * 2.0), 0.0, 1.0);
      vec3 sunCol = mix(vec3(0.98, 0.28, 0.52), vec3(1.0, 0.56, 0.28), smoothstep(0.06, 0.54, sunGradT));
      sunCol = mix(sunCol, vec3(1.0, 0.90, 0.50), smoothstep(0.50, 0.94, sunGradT));

      // Crisp, steady classic sunset slices on lower half
      float sliceMask = 1.0;
      if (sunGradT < 0.52) {
        float slicePhase = fract(sunGradT * 9.5);
        float gapWidth = mix(0.38, 0.06, smoothstep(0.0, 0.52, sunGradT));
        sliceMask = smoothstep(gapWidth - 0.025, gapWidth + 0.025, slicePhase);
      }
      col = mix(col, sunCol, disc * sliceMask * 0.92);
    }
  } else {
    // 3. Calm, glassy twilight ocean (gentle in-place shimmer, ZERO 3D grid)
    float depth = max(0.003, horizon - uv.y); // 0 at horizon -> 0.34 at bottom
    float t = u_time * 0.35;

    // Deep mirror-like ocean gradient
    vec3 seaFar = vec3(0.19, 0.062, 0.165);
    vec3 seaNear = vec3(0.048, 0.028, 0.072);
    col = mix(seaFar, seaNear, smoothstep(0.0, 0.32, depth));

    // Subtle horizontal water ripples gently breathing in place (no rushing!)
    float ripple1 = noise(vec2(p.x * 6.5 + t * 0.35, depth * 52.0 - t * 0.5));
    float ripple2 = noise(vec2(p.x * 14.0 - t * 0.25, depth * 95.0 + t * 0.3));
    float wave = ripple1 * 0.65 + ripple2 * 0.35;

    // Soft lateral swell swaying the sun reflection gently left/right
    float sway = (wave - 0.5) * (0.018 + depth * 0.09);
    float dx = abs(p.x - sunPos.x + sway);
    float colWidth = sunR * (0.58 + depth * 0.95);
    float reflEnvelope = exp(-pow(dx / max(0.015, colWidth), 2.0) * 3.8);

    // Delicate horizontal water-glint streaks along the reflection column
    float glintBand = smoothstep(0.42, 0.78, wave);
    float fineLines = 0.6 + 0.4 * sin(depth * 140.0 - t * 1.6 + ripple1 * 4.0);
    float fadeDown = 1.0 - smoothstep(0.06, 0.33, depth) * 0.78;

    vec3 reflCol = mix(vec3(1.0, 0.88, 0.52), vec3(1.0, 0.50, 0.34), smoothstep(0.0, 0.14, depth));
    reflCol = mix(reflCol, vec3(0.92, 0.30, 0.52), smoothstep(0.12, 0.30, depth));
    col += reflCol * reflEnvelope * (0.28 + 0.32 * glintBand * fineLines) * fadeDown * (0.95 + 0.18 * u_impulse);

    // Whisper-soft twilight sheen across the calm surface
    float softSheen = smoothstep(0.58, 0.86, ripple2) * (1.0 - smoothstep(0.02, 0.26, depth));
    col += vec3(0.88, 0.45, 0.68) * softSheen * 0.06;
  }

  // Thin, serene horizon line
  float horizonLine = exp(-abs(uv.y - horizon) * 180.0);
  col += mix(vec3(0.95, 0.34, 0.56), vec3(1.0, 0.84, 0.52), exp(-abs(p.x - sunPos.x) * 3.5)) * horizonLine * 0.42;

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
