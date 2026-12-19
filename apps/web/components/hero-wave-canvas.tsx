"use client";

import React, { useEffect, useRef, useState } from "react";
import { useTheme } from "@/lib/theme/context";
import { selectCanvasQualityTier } from "@/lib/domain/canvas-performance";

interface StrandSpec {
  layer: "back" | "front";
  u: number; // -0.5 .. +0.5 within its layer
  phase: number;
  freqOffset: number;
  ampScale: number;
  spreadScale: number;
  lineWidth: number;
  baseAlpha: number;
}

interface IncomingPhoton {
  strandIndex: number;
  t: number; // 0 .. 1 along strand toward focal star
  speed: number;
  size: number;
  brightness: number;
}

interface OutgoingPhoton {
  t: number; // 0 .. 1 along outgoing beam
  speed: number;
  size: number;
}

const BACK_STRANDS = 14;
const FRONT_STRANDS = 22;
const STRANDS = BACK_STRANDS + FRONT_STRANDS; // 36 silk-smooth filaments
const SAMPLES = 200;
const WING_LINES = 18;
const INCOMING_PHOTON_COUNT = 18;
const OUTGOING_PHOTON_COUNT = 4;

/** Deterministic pseudo-random helper so SSR/hydration and initial frames are clean */
function seeded(i: number): number {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function createStrands(): StrandSpec[] {
  const list: StrandSpec[] = [];

  // Back atmospheric layer: softer, wider, cyan-teal depth filaments
  for (let i = 0; i < BACK_STRANDS; i++) {
    const u = i / (BACK_STRANDS - 1) - 0.5;
    list.push({
      layer: "back",
      u,
      phase: u * 2.85 + 0.65,
      freqOffset: 0.14 * (u >= 0 ? 1 : -1) + (seeded(i + 3) - 0.5) * 0.12,
      ampScale: 0.78 + (1 - Math.abs(u) * 1.15) * 0.42,
      spreadScale: 1.24,
      lineWidth: 2.1 - Math.abs(u) * 0.75,
      baseAlpha: 0.18 + (1 - Math.abs(u) * 1.45) * 0.24,
    });
  }

  // Foreground hero layer: crisp, luminous emerald -> electric-lime -> incandescent filaments
  for (let i = 0; i < FRONT_STRANDS; i++) {
    const u = i / (FRONT_STRANDS - 1) - 0.5;
    const isCore = Math.abs(u) < 0.14;
    list.push({
      layer: "front",
      u,
      phase: u * 2.15,
      freqOffset: (seeded(i + 41) - 0.5) * 0.08,
      ampScale: 0.62 + (1 - Math.abs(u) * 1.28) * 0.56,
      spreadScale: 0.94,
      lineWidth: isCore ? 1.55 : 0.92 + (1 - Math.abs(u) * 1.4) * 0.35,
      baseAlpha: 0.36 + (1 - Math.abs(u) * 1.55) * 0.62,
    });
  }

  return list;
}

function createIncomingPhotons(): IncomingPhoton[] {
  const photons: IncomingPhoton[] = [];
  for (let i = 0; i < INCOMING_PHOTON_COUNT; i++) {
    // Bias photons primarily onto foreground hero filaments with a few in the back layer
    const strandIndex =
      i < 4
        ? Math.floor(seeded(i + 11) * BACK_STRANDS)
        : BACK_STRANDS + Math.floor(seeded(i + 29) * FRONT_STRANDS);
    photons.push({
      strandIndex,
      t: seeded(i + 71),
      speed: 0.085 + seeded(i + 103) * 0.115,
      size: 1.7 + seeded(i + 137) * 1.5,
      brightness: 0.65 + seeded(i + 173) * 0.35,
    });
  }
  return photons;
}

function createOutgoingPhotons(): OutgoingPhoton[] {
  const photons: OutgoingPhoton[] = [];
  for (let i = 0; i < OUTGOING_PHOTON_COUNT; i++) {
    photons.push({
      t: i / OUTGOING_PHOTON_COUNT + seeded(i + 211) * 0.12,
      speed: 0.22 + seeded(i + 241) * 0.09,
      size: 1.9 + seeded(i + 263) * 0.9,
    });
  }
  return photons;
}

/**
 * 60fps HiDPI generative light-wave ribbon for Shomer+:
 * 36 depth-layered filaments (cyan-teal back layer + emerald-to-electric-lime hero layer),
 * spring-damped pointer physics, travelling light photons purified through an optical focal star,
 * 18 harmonic resonance rings, and a clean unified outgoing light beam.
 */
export function HeroWaveCanvas({ isRtl = false }: { isRtl?: boolean }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [canvasPainted, setCanvasPainted] = useState(false);
  const pointerRef = useRef({
    targetY: 0,
    currentY: 0,
    targetX: 0.5,
    currentX: 0.5,
    active: false,
  });
  const { theme } = useTheme();

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const nav = navigator as Navigator & { deviceMemory?: number };
    const quality = selectCanvasQualityTier({
      prefersReducedMotion: prefersReduced,
      hardwareConcurrency: nav.hardwareConcurrency,
      deviceMemoryGb: nav.deviceMemory,
      viewportWidth: window.innerWidth,
    });

    // Weak CPU / low RAM / reduced motion: disable heavy animation completely (clean static SVG)
    if (!quality.animate) {
      return;
    }

    let rafId = 0;
    let isVisible = true;
    let isTabVisible = !document.hidden;
    let width = 0;
    let height = 0;
    let dpr = 1;

    const strands = createStrands();
    const incomingPhotons = createIncomingPhotons();
    const outgoingPhotons = createOutgoingPhotons();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const parentRect = canvas.parentElement?.getBoundingClientRect();
      const measuredW = rect.width > 1 ? rect.width : parentRect?.width || window.innerWidth;
      const measuredH = rect.height > 1 ? rect.height : parentRect?.height || 360;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, measuredW);
      height = Math.max(1, measuredH);
      const nextW = Math.round(width * dpr);
      const nextH = Math.round(height * dpr);
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      pointerRef.current.targetX = nx;
      pointerRef.current.targetY = ny - 0.5;
      pointerRef.current.active = true;
    };

    const onPointerLeave = () => {
      pointerRef.current.targetY = 0;
      pointerRef.current.targetX = 0.5;
      pointerRef.current.active = false;
    };

    canvas.addEventListener("pointermove", onPointerMove, { passive: true });
    canvas.addEventListener("pointerleave", onPointerLeave, { passive: true });

    const startTime = performance.now();
    let lastTime = startTime;

    const draw = (now: number) => {
      if (!isVisible || !isTabVisible) {
        rafId = 0;
        return;
      }
      const dtSec = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const speedScale = prefersReduced ? 0.25 : 1.0;
      const elapsed = (now - startTime) * 0.00052 * speedScale;
      const isDark = theme === "dark";
      const isMobile = width < 640;

      // Spring-damped pointer physics: silky fluid inertia
      const p = pointerRef.current;
      p.currentY += (p.targetY - p.currentY) * 0.055;
      p.currentX += (p.targetX - p.currentX) * 0.055;

      ctx.clearRect(0, 0, width, height);

      // 0. Subtle architectural '+' micro-crosshair grid markers
      const cols = width > 1280 ? 9 : width > 768 ? 7 : 4;
      const rows = 3;
      ctx.strokeStyle = isDark
        ? "rgba(255, 255, 255, 0.10)"
        : "rgba(15, 23, 42, 0.10)";
      ctx.lineWidth = 1;
      for (let r = 0; r < rows; r++) {
        for (let c = 1; c < cols; c++) {
          const cx = (width / cols) * c;
          const cy = height * (0.14 + r * 0.36);
          ctx.beginPath();
          ctx.moveTo(cx - 3, cy);
          ctx.lineTo(cx + 3, cy);
          ctx.moveTo(cx, cy - 3);
          ctx.lineTo(cx, cy + 3);
          ctx.stroke();
        }
      }

      const centerY = height * 0.53;
      const breath = 1 + 0.055 * Math.sin(elapsed * 0.85);
      const focalX = isMobile
        ? isRtl
          ? width * 0.22
          : width * 0.78
        : isRtl
          ? width * 0.19
          : width * 0.81;
      const focalY =
        centerY +
        Math.sin(elapsed * 1.05) * (isMobile ? 3.5 : 5.5) +
        p.currentY * (isMobile ? 10 : 18);

      const pointerLift = p.currentY * (isMobile ? 36 : 64);
      const pointerPeak = isRtl ? 1 - p.currentX : p.currentX;

      const startX = isRtl ? width + 14 : -14;
      const spanX = focalX - startX;
      const baseAmp =
        (isMobile
          ? Math.min(height * 0.34, 86)
          : Math.min(height * 0.44, 188)) * breath;

      // Helper to evaluate a strand's exact Y coordinate at normalized t in [0, 1]
      const evalStrandY = (strand: StrandSpec, t: number): number => {
        const isBack = strand.layer === "back";
        const pinch = Math.pow(1 - t, isBack ? 1.24 : 1.34);
        const speedFactor = isBack ? 0.82 : 1.0;

        const wave1 =
          Math.sin(
            t * Math.PI * (2.48 + strand.freqOffset) -
              elapsed * 1.38 * speedFactor +
              strand.phase
          ) *
          baseAmp *
          strand.ampScale;

        const wave2 =
          Math.cos(
            t * Math.PI * (4.15 - strand.freqOffset * 0.8) +
              elapsed * 0.88 * speedFactor -
              strand.phase * 1.25
          ) *
          (baseAmp * (isBack ? 0.22 : 0.24)) *
          (0.42 + Math.abs(strand.u));

        const wave3 =
          Math.sin(
            t * Math.PI * 1.35 + elapsed * 0.55 + strand.u * 3.1
          ) *
          (baseAmp * 0.11);

        const ribbonSpread =
          strand.u *
          height *
          (isMobile ? 0.34 : 0.46) *
          strand.spreadScale *
          Math.pow(1 - t, 1.48);

        // Localized Gaussian-like pointer bend centered around horizontal cursor position
        const dist = t - pointerPeak;
        const localInfluence = Math.exp(-dist * dist * 5.2);
        const hoverWarp =
          pointerLift *
          Math.sin(t * Math.PI) *
          (0.55 + localInfluence * 0.85) *
          (isBack ? 0.72 : 1.0) *
          (0.7 + strand.u * 0.65);

        return (
          centerY +
          (focalY - centerY) * t +
          (wave1 + wave2 + wave3 + hoverWarp) * pinch +
          ribbonSpread
        );
      };

      ctx.save();
      if (isDark) {
        ctx.globalCompositeOperation = "lighter";
      }

      // 1. 18 Delicate concentric harmonic resonance wings around the focal convergence star
      for (let w = 0; w < WING_LINES; w++) {
        const ratio = w / (WING_LINES - 1);
        const pulse = 1 + 0.045 * Math.sin(elapsed * 1.6 - ratio * 2.4);
        const spreadX =
          (42 + ratio * 92) *
          (isMobile ? 0.54 : width > 1440 ? 1.16 : 1) *
          pulse;
        const spreadY = (68 + ratio * 88) * (height / 350) * pulse;
        const phase = elapsed * 1.25 + ratio * 1.95;

        ctx.beginPath();
        for (let i = 0; i <= 72; i++) {
          const theta = (i / 72) * Math.PI * 2;
          const rx =
            focalX +
            Math.sin(theta) *
              spreadX *
              (0.72 + 0.28 * Math.cos(theta * 2 + phase * 0.32));
          const ry =
            focalY +
            Math.cos(theta) * spreadY -
            Math.abs(Math.sin(theta)) *
              (isMobile ? 13 : 24) *
              Math.sin(phase * 0.48);
          if (i === 0) ctx.moveTo(rx, ry);
          else ctx.lineTo(rx, ry);
        }
        ctx.closePath();

        const ringWeight = 1 - Math.abs(ratio - 0.48) * 1.32;
        const alpha = Math.max(0.015, (isDark ? 0.135 : 0.115) * ringWeight);
        ctx.strokeStyle = isDark
          ? ratio < 0.35
            ? `rgba(20, 184, 166, ${alpha.toFixed(3)})`
            : `rgba(163, 230, 53, ${alpha.toFixed(3)})`
          : ratio < 0.35
            ? `rgba(13, 148, 136, ${alpha.toFixed(3)})`
            : `rgba(5, 150, 105, ${alpha.toFixed(3)})`;
        ctx.lineWidth = ratio > 0.35 && ratio < 0.65 ? 0.95 : 0.72;
        ctx.stroke();
      }

      // 2. Depth-layered gradients for back (cyan-teal) & front (emerald -> lime -> incandescent)
      const backGrad = ctx.createLinearGradient(
        isRtl ? width : 0,
        centerY,
        focalX,
        focalY
      );
      if (isDark) {
        backGrad.addColorStop(0.0, "rgba(6, 182, 212, 0.36)");
        backGrad.addColorStop(0.45, "rgba(20, 184, 166, 0.50)");
        backGrad.addColorStop(0.82, "rgba(16, 185, 129, 0.62)");
        backGrad.addColorStop(1.0, "rgba(217, 249, 157, 0.78)");
      } else {
        backGrad.addColorStop(0.0, "rgba(8, 145, 178, 0.24)");
        backGrad.addColorStop(0.5, "rgba(13, 148, 136, 0.34)");
        backGrad.addColorStop(1.0, "rgba(5, 150, 105, 0.56)");
      }

      const frontGrad = ctx.createLinearGradient(
        isRtl ? width : 0,
        centerY,
        focalX,
        focalY
      );
      if (isDark) {
        frontGrad.addColorStop(0.0, "rgba(16, 185, 129, 0.44)");
        frontGrad.addColorStop(0.36, "rgba(16, 185, 129, 0.72)");
        frontGrad.addColorStop(0.72, "rgba(163, 230, 53, 0.86)");
        frontGrad.addColorStop(0.94, "rgba(247, 254, 231, 0.96)");
        frontGrad.addColorStop(1.0, "rgba(255, 255, 255, 1)");
      } else {
        frontGrad.addColorStop(0.0, "rgba(13, 148, 136, 0.32)");
        frontGrad.addColorStop(0.4, "rgba(5, 150, 105, 0.58)");
        frontGrad.addColorStop(0.78, "rgba(101, 163, 13, 0.76)");
        frontGrad.addColorStop(0.95, "rgba(16, 185, 129, 0.92)");
        frontGrad.addColorStop(1.0, "rgba(5, 150, 105, 1)");
      }

      // 3. Draw all 36 silk-smooth filaments (back layer first, then foreground hero layer)
      for (let s = 0; s < STRANDS; s++) {
        const strand = strands[s];
        ctx.beginPath();
        for (let i = 0; i <= SAMPLES; i++) {
          const t = i / SAMPLES;
          const x = startX + spanX * t;
          const y = evalStrandY(strand, t);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }

        ctx.strokeStyle = strand.layer === "back" ? backGrad : frontGrad;
        ctx.lineWidth = strand.lineWidth;
        ctx.globalAlpha = isDark
          ? strand.baseAlpha
          : strand.baseAlpha * (strand.layer === "back" ? 0.88 : 0.92);
        ctx.stroke();
      }

      ctx.globalAlpha = 1;

      // 4. Travelling light photons gliding along filaments into the focal filter node
      for (let i = 0; i < incomingPhotons.length; i++) {
        const photon = incomingPhotons[i];
        photon.t += photon.speed * dtSec * speedScale;
        if (photon.t >= 1) {
          photon.t = photon.t - 1;
          // Reassign smoothly to another foreground or back strand on wrap
          photon.strandIndex = (photon.strandIndex + 7) % STRANDS;
        }

        const strand = strands[photon.strandIndex];
        const t = photon.t;
        const px = startX + spanX * t;
        const py = evalStrandY(strand, t);

        // Fade in gently at entry, intensify as photon approaches focal filter star
        const entryFade = Math.min(1, t * 7.5);
        const exitFade = t > 0.96 ? (1 - t) / 0.04 : 1;
        const focusBoost = 0.55 + Math.pow(t, 1.6) * 0.95;
        const alpha = entryFade * exitFade * photon.brightness;

        const haloR = photon.size * (3.8 + t * 2.6);
        const halo = ctx.createRadialGradient(px, py, 0, px, py, haloR);
        if (isDark) {
          halo.addColorStop(
            0,
            `rgba(247, 254, 231, ${(Math.min(1, alpha * focusBoost)).toFixed(3)})`
          );
          halo.addColorStop(
            0.35,
            t > 0.65
              ? `rgba(163, 230, 53, ${(alpha * 0.65).toFixed(3)})`
              : `rgba(16, 185, 129, ${(alpha * 0.55).toFixed(3)})`
          );
          halo.addColorStop(1, "rgba(16, 185, 129, 0)");
        } else {
          halo.addColorStop(
            0,
            `rgba(255, 255, 255, ${(Math.min(1, alpha * 0.95)).toFixed(3)})`
          );
          halo.addColorStop(
            0.38,
            `rgba(5, 150, 105, ${(alpha * 0.65).toFixed(3)})`
          );
          halo.addColorStop(1, "rgba(16, 185, 129, 0)");
        }

        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(px, py, haloR, 0, Math.PI * 2);
        ctx.fill();

        // Crisp luminous core
        ctx.fillStyle = isDark
          ? `rgba(255, 255, 255, ${(Math.min(1, alpha * 1.1)).toFixed(3)})`
          : `rgba(5, 150, 105, ${(Math.min(1, alpha * 0.95)).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, photon.size * (0.55 + t * 0.3), 0, Math.PI * 2);
        ctx.fill();
      }

      // 5. Clean unified outgoing light beam (ambient glow + crisp core)
      const beamEndX = isRtl ? -8 : width + 8;

      const beamGlowGrad = ctx.createLinearGradient(
        focalX,
        focalY,
        beamEndX,
        focalY
      );
      if (isDark) {
        beamGlowGrad.addColorStop(0, "rgba(217, 249, 157, 0.42)");
        beamGlowGrad.addColorStop(0.35, "rgba(163, 230, 53, 0.16)");
        beamGlowGrad.addColorStop(1, "rgba(16, 185, 129, 0)");
      } else {
        beamGlowGrad.addColorStop(0, "rgba(16, 185, 129, 0.28)");
        beamGlowGrad.addColorStop(0.45, "rgba(16, 185, 129, 0.10)");
        beamGlowGrad.addColorStop(1, "rgba(16, 185, 129, 0)");
      }
      ctx.beginPath();
      ctx.moveTo(focalX, focalY);
      ctx.lineTo(beamEndX, focalY);
      ctx.strokeStyle = beamGlowGrad;
      ctx.lineWidth = isMobile ? 6 : 9;
      ctx.stroke();

      const beamCoreGrad = ctx.createLinearGradient(
        focalX,
        focalY,
        beamEndX,
        focalY
      );
      if (isDark) {
        beamCoreGrad.addColorStop(0, "rgba(255, 255, 255, 0.98)");
        beamCoreGrad.addColorStop(0.28, "rgba(247, 254, 231, 0.78)");
        beamCoreGrad.addColorStop(0.65, "rgba(163, 230, 53, 0.35)");
        beamCoreGrad.addColorStop(1, "rgba(16, 185, 129, 0)");
      } else {
        beamCoreGrad.addColorStop(0, "rgba(5, 150, 105, 0.95)");
        beamCoreGrad.addColorStop(0.4, "rgba(16, 185, 129, 0.55)");
        beamCoreGrad.addColorStop(1, "rgba(16, 185, 129, 0)");
      }
      ctx.beginPath();
      ctx.moveTo(focalX, focalY);
      ctx.lineTo(beamEndX, focalY);
      ctx.strokeStyle = beamCoreGrad;
      ctx.lineWidth = 2;
      ctx.stroke();

      // 6. Pure-white outgoing photons streaming effortlessly along the clean unified beam
      const beamSpanX = beamEndX - focalX;
      for (let i = 0; i < outgoingPhotons.length; i++) {
        const op = outgoingPhotons[i];
        op.t += op.speed * dtSec * speedScale;
        if (op.t >= 1) op.t -= 1;
        const ox = focalX + beamSpanX * op.t;
        const oy = focalY;
        const fade = Math.sin(op.t * Math.PI);
        const haloR = op.size * 5.2;

        const outHalo = ctx.createRadialGradient(ox, oy, 0, ox, oy, haloR);
        if (isDark) {
          outHalo.addColorStop(0, `rgba(255, 255, 255, ${(fade * 0.95).toFixed(3)})`);
          outHalo.addColorStop(0.35, `rgba(247, 254, 231, ${(fade * 0.52).toFixed(3)})`);
          outHalo.addColorStop(1, "rgba(163, 230, 53, 0)");
        } else {
          outHalo.addColorStop(0, `rgba(255, 255, 255, ${(fade * 0.95).toFixed(3)})`);
          outHalo.addColorStop(0.42, `rgba(16, 185, 129, ${(fade * 0.55).toFixed(3)})`);
          outHalo.addColorStop(1, "rgba(16, 185, 129, 0)");
        }
        ctx.fillStyle = outHalo;
        ctx.beginPath();
        ctx.arc(ox, oy, haloR, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = isDark
          ? `rgba(255, 255, 255, ${(fade * 1.0).toFixed(3)})`
          : `rgba(5, 150, 105, ${(fade * 0.95).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(ox, oy, op.size * 0.72, 0, Math.PI * 2);
        ctx.fill();
      }

      // 7. Multi-layered volumetric radial glow at the optical focal star
      const starBreath = 0.92 + 0.08 * Math.sin(elapsed * 2.15);

      // Outer atmospheric bloom
      const outerRadius = (isDark ? (isMobile ? 84 : 132) : isMobile ? 54 : 82) * starBreath;
      const outerGlow = ctx.createRadialGradient(
        focalX,
        focalY,
        0,
        focalX,
        focalY,
        outerRadius
      );
      if (isDark) {
        outerGlow.addColorStop(0, "rgba(163, 230, 53, 0.34)");
        outerGlow.addColorStop(0.42, "rgba(16, 185, 129, 0.14)");
        outerGlow.addColorStop(0.75, "rgba(6, 182, 212, 0.04)");
        outerGlow.addColorStop(1, "rgba(6, 182, 212, 0)");
      } else {
        outerGlow.addColorStop(0, "rgba(16, 185, 129, 0.28)");
        outerGlow.addColorStop(0.5, "rgba(101, 163, 13, 0.10)");
        outerGlow.addColorStop(1, "rgba(16, 185, 129, 0)");
      }
      ctx.fillStyle = outerGlow;
      ctx.beginPath();
      ctx.arc(focalX, focalY, outerRadius, 0, Math.PI * 2);
      ctx.fill();

      // Inner incandescent core flare
      const coreRadius = (isDark ? (isMobile ? 42 : 64) : isMobile ? 28 : 42) * starBreath;
      const coreFlare = ctx.createRadialGradient(
        focalX,
        focalY,
        0,
        focalX,
        focalY,
        coreRadius
      );
      if (isDark) {
        coreFlare.addColorStop(0, "rgba(255, 255, 255, 1)");
        coreFlare.addColorStop(0.14, "rgba(247, 254, 231, 0.94)");
        coreFlare.addColorStop(0.38, "rgba(163, 230, 53, 0.36)");
        coreFlare.addColorStop(1, "rgba(16, 185, 129, 0)");
      } else {
        coreFlare.addColorStop(0, "rgba(255, 255, 255, 1)");
        coreFlare.addColorStop(0.22, "rgba(16, 185, 129, 0.72)");
        coreFlare.addColorStop(0.55, "rgba(101, 163, 13, 0.18)");
        coreFlare.addColorStop(1, "rgba(16, 185, 129, 0)");
      }
      ctx.fillStyle = coreFlare;
      ctx.beginPath();
      ctx.arc(focalX, focalY, coreRadius, 0, Math.PI * 2);
      ctx.fill();

      // 8. Razor-sharp 4-point optical star cross-glint that breathes softly
      const glintX = (isMobile ? 18 : 30) * starBreath;
      const glintY = (isMobile ? 14 : 22) * starBreath;

      const hGrad = ctx.createLinearGradient(
        focalX - glintX,
        focalY,
        focalX + glintX,
        focalY
      );
      const vGrad = ctx.createLinearGradient(
        focalX,
        focalY - glintY,
        focalX,
        focalY + glintY
      );
      const glintColor = isDark
        ? "rgba(255, 255, 255, 0.96)"
        : "rgba(5, 150, 105, 0.9)";
      const glintEdge = isDark
        ? "rgba(255, 255, 255, 0)"
        : "rgba(5, 150, 105, 0)";

      hGrad.addColorStop(0, glintEdge);
      hGrad.addColorStop(0.5, glintColor);
      hGrad.addColorStop(1, glintEdge);

      vGrad.addColorStop(0, glintEdge);
      vGrad.addColorStop(0.5, glintColor);
      vGrad.addColorStop(1, glintEdge);

      ctx.lineWidth = 1.35;
      ctx.strokeStyle = hGrad;
      ctx.beginPath();
      ctx.moveTo(focalX - glintX, focalY);
      ctx.lineTo(focalX + glintX, focalY);
      ctx.stroke();

      ctx.strokeStyle = vGrad;
      ctx.beginPath();
      ctx.moveTo(focalX, focalY - glintY);
      ctx.lineTo(focalX, focalY + glintY);
      ctx.stroke();

      // Subtle hot pinpoint center
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(focalX, focalY, isMobile ? 2.1 : 2.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      rafId = window.requestAnimationFrame(draw);
    };

    const startLoop = () => {
      if (rafId === 0 && isVisible && isTabVisible) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(draw);
      }
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const handleResize = () => {
      stopLoop();
      resize();
      draw(performance.now());
      setCanvasPainted(true);
    };

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
        if (isVisible && isTabVisible) startLoop();
        else stopLoop();
      },
      { threshold: 0.01 }
    );
    io.observe(container);

    const onVisibilityChange = () => {
      isTabVisible = !document.hidden;
      if (isVisible && isTabVisible) startLoop();
      else stopLoop();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    handleResize();
    const ro = new ResizeObserver(handleResize);
    ro.observe(canvas);
    window.addEventListener("resize", handleResize, { passive: true });

    return () => {
      stopLoop();
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("resize", handleResize);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [theme, isRtl]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="relative mt-4 h-[250px] w-full select-none sm:mt-6 sm:h-[360px] lg:h-[440px]"
      style={{
        maskImage:
          "linear-gradient(to right, transparent 0%, black 6%, black 94%, transparent 100%)",
        WebkitMaskImage:
          "linear-gradient(to right, transparent 0%, black 6%, black 94%, transparent 100%)",
      }}
    >
      {/* Instant SSR SVG Light-Wave Fallback: guarantees zero dead space before JS/Canvas paints or if Canvas is unavailable */}
      <svg
        viewBox="0 0 1440 400"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-500"
        style={{
          opacity: canvasPainted ? 0 : 1,
          transform: isRtl ? "scaleX(-1)" : undefined,
        }}
      >
        <defs>
          <linearGradient id="shomerWaveFallbackGrad" x1="0%" y1="50%" x2="82%" y2="50%">
            <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.35" />
            <stop offset="45%" stopColor="#10b981" stopOpacity="0.72" />
            <stop offset="80%" stopColor="#a3e635" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="1" />
          </linearGradient>
          <linearGradient id="shomerBeamFallbackGrad" x1="81%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
            <stop offset="35%" stopColor="#a3e635" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="shomerFocalStarFallback" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="22%" stopColor="#d9f99d" stopOpacity="0.85" />
            <stop offset="55%" stopColor="#10b981" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Converging luminous silk filaments */}
        <g fill="none" stroke="url(#shomerWaveFallbackGrad)" strokeLinecap="round">
          <path d="M 0 130 C 260 40, 520 320, 820 190 C 960 135, 1080 185, 1166 205" strokeWidth="1.4" opacity="0.55" />
          <path d="M 0 165 C 280 70, 540 300, 840 198 C 980 150, 1090 192, 1166 205" strokeWidth="1.6" opacity="0.72" />
          <path d="M 0 200 C 300 95, 560 285, 860 205 C 995 168, 1095 198, 1166 205" strokeWidth="1.9" opacity="0.92" />
          <path d="M 0 235 C 320 125, 580 270, 880 212 C 1010 182, 1100 202, 1166 205" strokeWidth="1.6" opacity="0.76" />
          <path d="M 0 270 C 340 155, 600 255, 900 220 C 1025 196, 1105 204, 1166 205" strokeWidth="1.3" opacity="0.52" />
          <path d="M 0 95 C 240 210, 500 80, 800 225 C 950 280, 1075 215, 1166 205" strokeWidth="1.1" opacity="0.42" />
          <path d="M 0 305 C 260 240, 520 110, 820 232 C 970 275, 1080 212, 1166 205" strokeWidth="1.1" opacity="0.42" />
        </g>

        {/* Harmonic resonance ellipses around focal star */}
        <g fill="none" stroke="#a3e635" strokeWidth="0.9">
          <ellipse cx="1166" cy="205" rx="46" ry="86" opacity="0.22" />
          <ellipse cx="1166" cy="205" rx="74" ry="118" opacity="0.16" />
          <ellipse cx="1166" cy="205" rx="104" ry="144" opacity="0.10" />
        </g>

        {/* Outgoing unified purified light beam */}
        <line x1="1166" y1="205" x2="1440" y2="205" stroke="url(#shomerBeamFallbackGrad)" strokeWidth="6" opacity="0.45" />
        <line x1="1166" y1="205" x2="1440" y2="205" stroke="url(#shomerBeamFallbackGrad)" strokeWidth="2" />

        {/* Optical focal convergence star */}
        <circle cx="1166" cy="205" r="78" fill="url(#shomerFocalStarFallback)" />
        <circle cx="1166" cy="205" r="3" fill="#ffffff" />
      </svg>

      <canvas ref={canvasRef} className="relative z-10 block h-full w-full" />
    </div>
  );
}
