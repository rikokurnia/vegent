"use client";

import { useEffect, useRef } from "react";
import styles from "./landing.module.css";

interface CobaltFieldCanvasProps {
  variant?: "hero" | "footer";
  paused?: boolean;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  speed: number;
  lane: number;
  size: number;
  isAnomaly: boolean;
  phase: number;
}

const VERTEX_SHADER_SRC = `#version 300 es
precision highp float;

in vec2 aPos;
out vec2 vUv;

void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

// 3D perspective cobalt lattice + undulating optical ledger waves + audit gate focal energy
const FRAGMENT_SHADER_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform float uTime;
uniform vec2 uResolution;
uniform vec2 uPointer;
uniform float uScroll;
uniform float uVariant;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

  // Subtle 3D camera shift from pointer + bidirectional scroll
  vec2 cam = (uPointer - 0.5) * vec2(0.14, 0.09);
  float scrollTilt = (uScroll - 0.25) * 0.16;

  // Perspective projected 3D floor grid plane receding toward horizon
  float horizon = mix(0.62, 0.45, uVariant) - cam.y * 0.35 - scrollTilt * 0.18;
  float dy = horizon - uv.y;
  float depthMask = smoothstep(0.02, 0.36, abs(dy));
  float perspectiveZ = 0.24 / (abs(dy) + 0.055);
  float perspectiveX = (uv.x - 0.5 - cam.x * 0.45) * perspectiveZ * 2.4;

  // Gentle flowing wave along Z driven by absolute time + scroll scrub
  float flowZ = perspectiveZ - uTime * 0.42 - uScroll * 2.6;
  float wave = sin(perspectiveX * 1.4 + uTime * 0.7) * 0.06;

  vec2 gridCoord = vec2(perspectiveX, flowZ + wave);
  vec2 gridCell = abs(fract(gridCoord - 0.5) - 0.5) / max(fwidth(gridCoord), vec2(0.002));
  float lineDist = min(gridCell.x, gridCell.y);
  float gridLine = 1.0 - smoothstep(0.0, 1.5, lineDist);

  // Soft distance fade on the 3D lattice so it stays atmospheric, never noisy
  float zFade = 1.0 - smoothstep(1.2, 7.5, perspectiveZ);
  float lowerMask = smoothstep(-0.08, 0.22, dy);
  float topMask = smoothstep(0.98, 0.55, uv.y);
  float gridAlpha = gridLine * zFade * depthMask * mix(0.22, 0.14, uVariant) * mix(0.35, 1.0, lowerMask) * topMask;

  // Flowing cobalt optical data ribbons centered around the Titanium Gate plane
  float ribbon1 = exp(-pow((uv.y - (0.34 + sin(uv.x * 5.2 - uTime * 0.85 + uScroll * 3.0) * 0.045 - cam.y * 0.12)) * 18.0, 2.0));
  float ribbon2 = exp(-pow((uv.y - (0.28 + cos(uv.x * 4.1 - uTime * 0.65 - uScroll * 2.2) * 0.055 - cam.y * 0.08)) * 22.0, 2.0));
  float scanWave = smoothstep(0.2, 0.8, sin(uv.x * 6.5 - uTime * 1.65) * 0.5 + 0.5);
  float ribbonGlow = (ribbon1 * 0.17 + ribbon2 * 0.12) * (0.45 + 0.55 * scanWave) * (1.0 - uVariant * 0.55) * topMask;

  // Interactive cobalt focal halo tracking the pointer slightly around the Titanium Gate
  vec2 gateCenter = vec2(0.5 + cam.x * 0.55, mix(0.68, 0.5, uVariant) - cam.y * 0.35);
  float dGate = length((uv - gateCenter) * vec2(aspect * 0.65, 1.15));
  float gateHalo = (1.0 - smoothstep(0.0, 0.68, dGate)) * mix(0.32, 0.22, uVariant);

  // Subtle amber shimmer on the upper-left ejection arc of the hero gate
  vec2 ejectCenter = vec2(0.36 + cam.x * 0.25, 0.62 - cam.y * 0.2);
  float dEject = length((uv - ejectCenter) * vec2(aspect * 1.1, 1.5));
  float ejectPulse = 0.65 + 0.35 * sin(uTime * 1.5);
  float amberGlow = (1.0 - smoothstep(0.0, 0.26, dEject)) * 0.11 * ejectPulse * (1.0 - uVariant);

  // Fine shimmering starlight nodes aligned to grid intersections
  vec2 cellId = floor(gridCoord);
  float sparkSeed = hash21(cellId);
  float spark = step(0.93, sparkSeed) * (1.0 - smoothstep(0.0, 0.22, length(fract(gridCoord) - 0.5)));
  float sparkBlink = 0.4 + 0.6 * sin(uTime * 2.2 + sparkSeed * 25.0);
  float nodeGlow = spark * sparkBlink * zFade * 0.32 * topMask;

  vec3 cobaltLight = vec3(0.38, 0.64, 1.0);
  vec3 iceCyan = vec3(0.70, 0.85, 1.0);
  vec3 amberTint = vec3(0.99, 0.72, 0.25);

  vec3 color = cobaltLight * (gridAlpha + gateHalo) + iceCyan * (ribbonGlow + nodeGlow) + amberTint * amberGlow;
  float alpha = clamp(gridAlpha + ribbonGlow + gateHalo * 0.65 + amberGlow + nodeGlow, 0.0, 0.78);

  // Fade cleanly before the hero melts into the ice-white audit section
  float bottomFade = mix(smoothstep(0.03, 0.26, uv.y), 1.0, uVariant);
  fragColor = vec4(color * bottomFade, alpha * bottomFade);
}
`;

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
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

function createProgram(gl: WebGL2RenderingContext): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
  if (!vs || !fs) return null;
  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

function seedParticles(count: number): Particle[] {
  const items: Particle[] = [];
  for (let i = 0; i < count; i++) {
    const lane = (i % 5) - 2;
    items.push({
      x: (i / count) * 1.15 - 0.08,
      y: 0.56 + lane * 0.055 + ((i * 37) % 100) * 0.0004,
      z: 0.35 + ((i * 19) % 100) / 150,
      speed: 0.075 + ((i * 29) % 100) * 0.0009,
      lane,
      size: 1.5 + ((i * 13) % 10) * 0.22,
      isAnomaly: i % 4 === 0,
      phase: ((i * 53) % 100) * 0.0628,
    });
  }
  return items;
}

export function CobaltFieldCanvas({ variant = "hero", paused = false }: CobaltFieldCanvasProps) {
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const particleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pausedRef = useRef(paused);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    const glCanvas = glCanvasRef.current;
    const pCanvas = particleCanvasRef.current;
    if (!glCanvas || !pCanvas) return;

    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isHero = variant === "hero";
    const particles = seedParticles(isHero ? 64 : 26);

    const pointer = { x: 0.5, y: 0.48, tx: 0.5, ty: 0.48 };
    let scrollNorm = 0;
    let isVisible = true;
    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 1.8;

    // Initialize WebGL2 shader layer (gracefully skipped if unavailable)
    const gl = glCanvas.getContext("webgl2", {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
      premultipliedAlpha: true,
    });

    let program: WebGLProgram | null = null;
    let vao: WebGLVertexArrayObject | null = null;
    let buffer: WebGLBuffer | null = null;
    let uTimeLoc: WebGLUniformLocation | null = null;
    let uResLoc: WebGLUniformLocation | null = null;
    let uPtrLoc: WebGLUniformLocation | null = null;
    let uScrollLoc: WebGLUniformLocation | null = null;
    let uVariantLoc: WebGLUniformLocation | null = null;

    if (gl) {
      program = createProgram(gl);
      if (program) {
        vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
          gl.STATIC_DRAW
        );
        const aPos = gl.getAttribLocation(program, "aPos");
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
        gl.bindVertexArray(null);

        uTimeLoc = gl.getUniformLocation(program, "uTime");
        uResLoc = gl.getUniformLocation(program, "uResolution");
        uPtrLoc = gl.getUniformLocation(program, "uPointer");
        uScrollLoc = gl.getUniformLocation(program, "uScroll");
        uVariantLoc = gl.getUniformLocation(program, "uVariant");
      }
    }

    const ctx2d = pCanvas.getContext("2d");

    const resize = () => {
      const rect = glCanvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      if (glCanvas.width !== w || glCanvas.height !== h) {
        glCanvas.width = w;
        glCanvas.height = h;
      }
      if (pCanvas.width !== w || pCanvas.height !== h) {
        pCanvas.width = w;
        pCanvas.height = h;
      }
      if (gl) {
        gl.viewport(0, 0, w, h);
      }
    };

    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(glCanvas);

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { rootMargin: "120px" }
    );
    io.observe(glCanvas);

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const rect = glCanvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointer.tx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      pointer.ty = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    };

    const onScroll = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      scrollNorm = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    const drawFrame = (dt: number) => {
      const w = pCanvas.width;
      const h = pCanvas.height;
      if (w <= 1 || h <= 1) return;

      pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 4.5);
      pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 4.5);

      // 1. Render GPU 3D perspective lattice & optical flow shader
      if (gl && program && vao) {
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(program);
        gl.bindVertexArray(vao);
        gl.uniform1f(uTimeLoc, elapsed % 600);
        gl.uniform2f(uResLoc, w, h);
        gl.uniform2f(uPtrLoc, pointer.x, 1.0 - pointer.y);
        gl.uniform1f(uScrollLoc, scrollNorm);
        gl.uniform1f(uVariantLoc, isHero ? 0.0 : 1.0);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        gl.bindVertexArray(null);
      }

      // 2. Render 3D projected payment-packet particles entering the gate & filtering anomalies
      if (ctx2d) {
        ctx2d.clearRect(0, 0, w, h);
        const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
        const gateX = 0.48 + (pointer.x - 0.5) * 0.03;
        const gateY = (isHero ? 0.69 : 0.45) - scrollNorm * (isHero ? 0.06 : 0.02);

        for (let i = 0; i < particles.length; i++) {
          const pt = particles[i];
          if (!prefersReduced && !pausedRef.current) {
            pt.x += pt.speed * dt;
            if (pt.x > 1.08) {
              pt.x = -0.06;
            }
          }

          let px = pt.x;
          let py = pt.y + Math.sin(elapsed * 1.1 + pt.phase + pt.x * 5.0) * 0.018;
          let alpha = 0.55 * pt.z;

          if (isHero) {
            // Converge particles vertically toward the Titanium Audit Gate center
            const distToGate = px - gateX;
            if (pt.isAnomaly) {
              if (distToGate > -0.14) {
                // Deflect bad charges upward along an arc matching the ejected golden receipt
                const t = Math.max(0, (distToGate + 0.14) * 3.8);
                px = gateX - 0.14 + t * 0.075;
                py = gateY - 0.04 - t * 0.24 - t * t * 0.06;
                alpha = Math.max(0, (1 - t * 0.88) * 0.72);
              } else {
                const pull = Math.max(0, 1 + distToGate * 2.2);
                py = py + (gateY - py) * pull * 0.55;
                alpha = Math.min(0.65, (px + 0.06) * 2.4) * pt.z;
              }
            } else {
              // Verified cobalt packets tighten cleanly into one calm stream past the gate
              if (distToGate < 0) {
                const pull = Math.max(0, 1 + distToGate * 1.9);
                py = py + (gateY - py) * pull * 0.6;
              } else {
                py = gateY - 0.03 + Math.sin(px * 7.0 - elapsed * 1.4 + pt.phase) * 0.022 * (1 - distToGate * 0.4);
              }
              const edgeFade = Math.min(1, (px + 0.06) * 4.0) * Math.min(1, (1.06 - px) * 3.2);
              alpha = Math.max(0, edgeFade * 0.58 * pt.z);
            }
          } else {
            py = 0.18 + ((i * 23) % 68) * 0.01 + Math.sin(elapsed * 0.8 + pt.phase) * 0.025;
            alpha = 0.28 * pt.z * Math.min(1, (px + 0.05) * 3.5) * Math.min(1, (1.05 - px) * 3.5);
          }

          if (alpha <= 0.01) continue;

          const sx = (px + (pointer.x - 0.5) * 0.025 * pt.z) * w;
          const sy = (py + (pointer.y - 0.5) * 0.02 * pt.z) * h;
          const r = pt.size * pt.z * dpr;

          // Subtle trailing vector streak showing directional payment flow
          const trailLen = (pt.isAnomaly && isHero && px > gateX - 0.15 ? 7 : 18) * pt.z * dpr;
          const grad = ctx2d.createLinearGradient(sx - trailLen, sy, sx, sy);
          if (pt.isAnomaly && isHero) {
            grad.addColorStop(0, "rgba(245, 166, 35, 0)");
            grad.addColorStop(1, `rgba(255, 200, 92, ${alpha.toFixed(3)})`);
          } else {
            grad.addColorStop(0, "rgba(130, 182, 255, 0)");
            grad.addColorStop(1, `rgba(218, 234, 255, ${alpha.toFixed(3)})`);
          }

          ctx2d.strokeStyle = grad;
          ctx2d.lineWidth = Math.max(1, r * 0.72);
          ctx2d.lineCap = "round";
          ctx2d.beginPath();
          ctx2d.moveTo(sx - trailLen, sy);
          ctx2d.lineTo(sx, sy);
          ctx2d.stroke();

          ctx2d.fillStyle =
            pt.isAnomaly && isHero
              ? `rgba(255, 214, 128, ${Math.min(1, alpha * 1.25).toFixed(3)})`
              : `rgba(235, 244, 255, ${Math.min(1, alpha * 1.2).toFixed(3)})`;
          ctx2d.beginPath();
          ctx2d.arc(sx, sy, r * 0.85, 0, Math.PI * 2);
          ctx2d.fill();
        }
      }
    };

    // Draw initial crisp frame immediately
    drawFrame(0.016);

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      if (isVisible && !document.hidden && !pausedRef.current && !prefersReduced) {
        elapsed += dt;
        drawFrame(dt);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    if (!prefersReduced) {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("scroll", onScroll);
      if (gl) {
        if (buffer) gl.deleteBuffer(buffer);
        if (vao) gl.deleteVertexArray(vao);
        if (program) gl.deleteProgram(program);
      }
    };
  }, [variant]);

  return (
    <div className={styles.webglBackdrop} aria-hidden="true">
      <canvas ref={glCanvasRef} className={styles.webglCanvas} />
      <canvas ref={particleCanvasRef} className={styles.particleCanvas} />
    </div>
  );
}
