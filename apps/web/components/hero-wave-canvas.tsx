"use client";

import React, { useEffect, useRef, useState } from "react";
import { useTheme } from "@/lib/theme/context";
import {
  LOW_POWER_CANVAS_CONFIG,
  selectCanvasQualityTier,
  shouldDegradeQualityTier,
  type CanvasQualityConfig,
} from "@/lib/domain/canvas-performance";

interface StrandSpec {
  layer: "back" | "front";
  u: number;
  phase: number;
  freqOffset: number;
  ampScale: number;
  spreadScale: number;
  lineWidth: number;
  baseAlpha: number;
}

interface IncomingPhoton {
  strandIndex: number;
  t: number;
  speed: number;
  size: number;
  brightness: number;
}

interface OutgoingPhoton {
  t: number;
  speed: number;
  size: number;
}

interface SpriteBank {
  photonSprite: HTMLCanvasElement;
  focalSprite: HTMLCanvasElement;
}

/** Deterministic pseudo-random helper so SSR/hydration and initial frames are clean */
function seeded(i: number): number {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function createStrands(backCount: number, frontCount: number): StrandSpec[] {
  const list: StrandSpec[] = [];

  for (let i = 0; i < backCount; i++) {
    const u = backCount > 1 ? i / (backCount - 1) - 0.5 : 0;
    list.push({
      layer: "back",
      u,
      phase: u * 2.85 + 0.65,
      freqOffset: 0.14 * (u >= 0 ? 1 : -1) + (seeded(i + 3) - 0.5) * 0.12,
      ampScale: 0.78 + (1 - Math.abs(u) * 1.15) * 0.42,
      spreadScale: 1.24,
      lineWidth: 2.0 - Math.abs(u) * 0.7,
      baseAlpha: 0.2 + (1 - Math.abs(u) * 1.4) * 0.26,
    });
  }

  for (let i = 0; i < frontCount; i++) {
    const u = frontCount > 1 ? i / (frontCount - 1) - 0.5 : 0;
    const isCore = Math.abs(u) < 0.16;
    list.push({
      layer: "front",
      u,
      phase: u * 2.15,
      freqOffset: (seeded(i + 41) - 0.5) * 0.08,
      ampScale: 0.62 + (1 - Math.abs(u) * 1.28) * 0.56,
      spreadScale: 0.94,
      lineWidth: isCore ? 1.55 : 0.95 + (1 - Math.abs(u) * 1.4) * 0.35,
      baseAlpha: 0.38 + (1 - Math.abs(u) * 1.5) * 0.6,
    });
  }

  return list;
}

function createIncomingPhotons(
  count: number,
  backCount: number,
  frontCount: number
): IncomingPhoton[] {
  const photons: IncomingPhoton[] = [];
  const total = Math.max(1, backCount + frontCount);
  for (let i = 0; i < count; i++) {
    const strandIndex =
      i < Math.max(1, Math.floor(count / 4)) && backCount > 0
        ? Math.floor(seeded(i + 11) * backCount)
        : (backCount + Math.floor(seeded(i + 29) * Math.max(1, frontCount))) % total;
    photons.push({
      strandIndex,
      t: seeded(i + 71),
      speed: 0.085 + seeded(i + 103) * 0.115,
      size: 1.8 + seeded(i + 137) * 1.4,
      brightness: 0.68 + seeded(i + 173) * 0.32,
    });
  }
  return photons;
}

function createOutgoingPhotons(count: number): OutgoingPhoton[] {
  const photons: OutgoingPhoton[] = [];
  for (let i = 0; i < count; i++) {
    photons.push({
      t: i / Math.max(1, count) + seeded(i + 211) * 0.12,
      speed: 0.22 + seeded(i + 241) * 0.09,
      size: 1.9 + seeded(i + 263) * 0.9,
    });
  }
  return photons;
}

/**
 * Pre-renders radial gradients ONCE onto tiny offscreen canvases (ADR-0031),
 * eliminating 22+ per-frame `createRadialGradient()` heap allocations.
 */
function createSpriteBank(isDark: boolean): SpriteBank {
  const photonSprite = document.createElement("canvas");
  photonSprite.width = 48;
  photonSprite.height = 48;
  const pCtx = photonSprite.getContext("2d");
  if (pCtx) {
    const g = pCtx.createRadialGradient(24, 24, 0, 24, 24, 24);
    if (isDark) {
      g.addColorStop(0, "rgba(255, 255, 255, 1)");
      g.addColorStop(0.22, "rgba(247, 254, 231, 0.9)");
      g.addColorStop(0.45, "rgba(163, 230, 53, 0.45)");
      g.addColorStop(1, "rgba(16, 185, 129, 0)");
    } else {
      g.addColorStop(0, "rgba(255, 255, 255, 0.95)");
      g.addColorStop(0.25, "rgba(5, 150, 105, 0.72)");
      g.addColorStop(0.55, "rgba(16, 185, 129, 0.25)");
      g.addColorStop(1, "rgba(16, 185, 129, 0)");
    }
    pCtx.fillStyle = g;
    pCtx.fillRect(0, 0, 48, 48);
  }

  const focalSprite = document.createElement("canvas");
  focalSprite.width = 256;
  focalSprite.height = 256;
  const fCtx = focalSprite.getContext("2d");
  if (fCtx) {
    const outer = fCtx.createRadialGradient(128, 128, 0, 128, 128, 128);
    if (isDark) {
      outer.addColorStop(0, "rgba(255, 255, 255, 1)");
      outer.addColorStop(0.1, "rgba(247, 254, 231, 0.92)");
      outer.addColorStop(0.26, "rgba(163, 230, 53, 0.42)");
      outer.addColorStop(0.58, "rgba(16, 185, 129, 0.14)");
      outer.addColorStop(1, "rgba(6, 182, 212, 0)");
    } else {
      outer.addColorStop(0, "rgba(255, 255, 255, 1)");
      outer.addColorStop(0.14, "rgba(16, 185, 129, 0.68)");
      outer.addColorStop(0.38, "rgba(101, 163, 13, 0.22)");
      outer.addColorStop(0.68, "rgba(16, 185, 129, 0.08)");
      outer.addColorStop(1, "rgba(16, 185, 129, 0)");
    }
    fCtx.fillStyle = outer;
    fCtx.fillRect(0, 0, 256, 256);
  }

  return { photonSprite, focalSprite };
}

/**
 * Adaptive Zero-Jank Generative Light-Wave Ribbon for Shomer+ (ADR-0031):
 * - Auto-pauses when scrolled off-screen (IntersectionObserver) or tab hidden
 * - Zero per-frame radial gradient allocations (uses pre-rendered offscreen sprites)
 * - Adapts density, DPR, and FPS automatically for weak CPUs / low-RAM laptops
 * - Falls back to zero-CPU crisp static SVG for prefers-reduced-motion
 */
export function HeroWaveCanvas({
  isRtl = false,
  className,
}: {
  isRtl?: boolean;
  className?: string;
}) {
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

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const nav = navigator as Navigator & { deviceMemory?: number };
    let quality: CanvasQualityConfig = selectCanvasQualityTier({
      prefersReducedMotion: prefersReduced,
      hardwareConcurrency: nav.hardwareConcurrency,
      deviceMemoryGb: nav.deviceMemory,
      viewportWidth: window.innerWidth,
    });

    // Reduced motion: keep crisp zero-CPU SSR SVG with zero RAF loop
    if (!quality.animate) {
      return;
    }

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const isDark = theme === "dark";
    const sprites = createSpriteBank(isDark);

    let rafId = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let isVisible = true;
    let isTabVisible = !document.hidden;

    let strands = createStrands(quality.backStrands, quality.frontStrands);
    let incomingPhotons = createIncomingPhotons(
      quality.incomingPhotons,
      quality.backStrands,
      quality.frontStrands
    );
    let outgoingPhotons = createOutgoingPhotons(quality.outgoingPhotons);

    // Cached gradients (rebuilt ONLY on resize, never per frame)
    let backGrad: CanvasGradient | null = null;
    let frontGrad: CanvasGradient | null = null;
    let beamGlowGrad: CanvasGradient | null = null;
    let beamCoreGrad: CanvasGradient | null = null;

    const rebuildGradients = () => {
      const isMobile = width < 640;
      const centerY = height * 0.53;
      const focalX = isMobile
        ? isRtl
          ? width * 0.22
          : width * 0.78
        : isRtl
          ? width * 0.19
          : width * 0.81;
      const beamEndX = isRtl ? -8 : width + 8;

      const bg = ctx.createLinearGradient(isRtl ? width : 0, centerY, focalX, centerY);
      if (isDark) {
        bg.addColorStop(0.0, "rgba(6, 182, 212, 0.36)");
        bg.addColorStop(0.5, "rgba(20, 184, 166, 0.50)");
        bg.addColorStop(1.0, "rgba(217, 249, 157, 0.78)");
      } else {
        bg.addColorStop(0.0, "rgba(8, 145, 178, 0.24)");
        bg.addColorStop(0.5, "rgba(13, 148, 136, 0.34)");
        bg.addColorStop(1.0, "rgba(5, 150, 105, 0.56)");
      }
      backGrad = bg;

      const fg = ctx.createLinearGradient(isRtl ? width : 0, centerY, focalX, centerY);
      if (isDark) {
        fg.addColorStop(0.0, "rgba(16, 185, 129, 0.44)");
        fg.addColorStop(0.4, "rgba(16, 185, 129, 0.72)");
        fg.addColorStop(0.76, "rgba(163, 230, 53, 0.88)");
        fg.addColorStop(1.0, "rgba(255, 255, 255, 1)");
      } else {
        fg.addColorStop(0.0, "rgba(13, 148, 136, 0.32)");
        fg.addColorStop(0.42, "rgba(5, 150, 105, 0.58)");
        fg.addColorStop(0.8, "rgba(101, 163, 13, 0.76)");
        fg.addColorStop(1.0, "rgba(5, 150, 105, 1)");
      }
      frontGrad = fg;

      const bgg = ctx.createLinearGradient(focalX, centerY, beamEndX, centerY);
      if (isDark) {
        bgg.addColorStop(0, "rgba(217, 249, 157, 0.42)");
        bgg.addColorStop(0.38, "rgba(163, 230, 53, 0.16)");
        bgg.addColorStop(1, "rgba(16, 185, 129, 0)");
      } else {
        bgg.addColorStop(0, "rgba(16, 185, 129, 0.28)");
        bgg.addColorStop(0.45, "rgba(16, 185, 129, 0.10)");
        bgg.addColorStop(1, "rgba(16, 185, 129, 0)");
      }
      beamGlowGrad = bgg;

      const bcg = ctx.createLinearGradient(focalX, centerY, beamEndX, centerY);
      if (isDark) {
        bcg.addColorStop(0, "rgba(255, 255, 255, 0.98)");
        bcg.addColorStop(0.35, "rgba(247, 254, 231, 0.75)");
        bcg.addColorStop(1, "rgba(16, 185, 129, 0)");
      } else {
        bcg.addColorStop(0, "rgba(5, 150, 105, 0.95)");
        bcg.addColorStop(0.42, "rgba(16, 185, 129, 0.55)");
        bcg.addColorStop(1, "rgba(16, 185, 129, 0)");
      }
      beamCoreGrad = bcg;
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const parentRect = container.getBoundingClientRect();
      const measuredW = rect.width > 1 ? rect.width : parentRect.width || window.innerWidth;
      const measuredH = rect.height > 1 ? rect.height : parentRect.height || 300;
      dpr = Math.min(window.devicePixelRatio || 1, quality.maxDpr);
      width = Math.max(1, measuredW);
      height = Math.max(1, measuredH);
      const nextW = Math.round(width * dpr);
      const nextH = Math.round(height * dpr);
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      rebuildGradients();
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerRef.current.targetX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      pointerRef.current.targetY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)) - 0.5;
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
    let lastDrawTime = startTime;
    let slowFrameWindowMs = 0;
    let slowFrameCount = 0;

    const applyLowTierDowngrade = () => {
      if (quality.tier !== "high") return;
      quality = LOW_POWER_CANVAS_CONFIG;
      strands = createStrands(quality.backStrands, quality.frontStrands);
      incomingPhotons = createIncomingPhotons(
        quality.incomingPhotons,
        quality.backStrands,
        quality.frontStrands
      );
      outgoingPhotons = createOutgoingPhotons(quality.outgoingPhotons);
      resize();
    };

    const draw = (now: number) => {
      if (!isVisible || !isTabVisible) {
        rafId = 0;
        return;
      }

      const minIntervalMs = 1000 / Math.max(1, quality.targetFps);
      const deltaMs = now - lastDrawTime;
      if (deltaMs < minIntervalMs * 0.92) {
        rafId = window.requestAnimationFrame(draw);
        return;
      }

      const frameStart = performance.now();
      const dtSec = Math.min(0.05, Math.max(0.001, deltaMs / 1000));
      lastDrawTime = now;

      const elapsed = (now - startTime) * 0.00052;
      const isMobile = width < 640;

      const p = pointerRef.current;
      p.currentY += (p.targetY - p.currentY) * 0.06;
      p.currentX += (p.targetX - p.currentX) * 0.06;

      ctx.clearRect(0, 0, width, height);

      const centerY = height * 0.53;
      const breath = 1 + 0.05 * Math.sin(elapsed * 0.85);
      const focalX = isMobile
        ? isRtl
          ? width * 0.22
          : width * 0.78
        : isRtl
          ? width * 0.19
          : width * 0.81;
      const focalY =
        centerY +
        Math.sin(elapsed * 1.05) * (isMobile ? 3.5 : 5) +
        p.currentY * (isMobile ? 10 : 16);

      const pointerLift = p.currentY * (isMobile ? 32 : 56);
      const pointerPeak = isRtl ? 1 - p.currentX : p.currentX;
      const startX = isRtl ? width + 14 : -14;
      const spanX = focalX - startX;
      const baseAmp =
        (isMobile
          ? Math.min(height * 0.34, 84)
          : Math.min(height * 0.44, 176)) * breath;

      const evalStrandY = (strand: StrandSpec, t: number): number => {
        const isBack = strand.layer === "back";
        const invT = 1 - t;
        const pinch = isBack ? invT * Math.sqrt(invT) : invT * invT * 0.45 + invT * 0.55;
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
          (baseAmp * 0.22) *
          (0.42 + Math.abs(strand.u));

        const ribbonSpread =
          strand.u *
          height *
          (isMobile ? 0.34 : 0.44) *
          strand.spreadScale *
          invT *
          invT;

        const dist = t - pointerPeak;
        const hoverWarp =
          pointerLift !== 0
            ? pointerLift *
              Math.sin(t * Math.PI) *
              (0.55 + Math.exp(-dist * dist * 5.2) * 0.8) *
              (isBack ? 0.72 : 1.0)
            : 0;

        return (
          centerY +
          (focalY - centerY) * t +
          (wave1 + wave2 + hoverWarp) * pinch +
          ribbonSpread
        );
      };

      ctx.save();
      if (isDark) {
        ctx.globalCompositeOperation = "lighter";
      }

      // 1. Harmonic resonance rings around focal star (lightweight native ellipses)
      const wingCount = quality.wingLines;
      for (let w = 0; w < wingCount; w++) {
        const ratio = wingCount > 1 ? w / (wingCount - 1) : 0.5;
        const pulse = 1 + 0.04 * Math.sin(elapsed * 1.6 - ratio * 2.4);
        const rx = (42 + ratio * 88) * (isMobile ? 0.54 : 1) * pulse;
        const ry = (64 + ratio * 84) * (height / 350) * pulse;
        const alpha = Math.max(0.02, (isDark ? 0.14 : 0.11) * (1 - Math.abs(ratio - 0.48) * 1.2));

        ctx.beginPath();
        ctx.ellipse(focalX, focalY, rx, ry, 0, 0, Math.PI * 2);
        ctx.strokeStyle = isDark
          ? ratio < 0.35
            ? `rgba(20, 184, 166, ${alpha.toFixed(3)})`
            : `rgba(163, 230, 53, ${alpha.toFixed(3)})`
          : ratio < 0.35
            ? `rgba(13, 148, 136, ${alpha.toFixed(3)})`
            : `rgba(5, 150, 105, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 0.85;
        ctx.stroke();
      }

      // 2. Silk-smooth converging filaments
      const samples = quality.samples;
      for (let s = 0; s < strands.length; s++) {
        const strand = strands[s];
        ctx.beginPath();
        for (let i = 0; i <= samples; i++) {
          const t = i / samples;
          const x = startX + spanX * t;
          const y = evalStrandY(strand, t);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle =
          (strand.layer === "back" ? backGrad : frontGrad) || "#10b981";
        ctx.lineWidth = strand.lineWidth;
        ctx.globalAlpha = isDark ? strand.baseAlpha : strand.baseAlpha * 0.9;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // 3. Travelling photons stamped from offscreen sprite (ZERO gradient allocations!)
      for (let i = 0; i < incomingPhotons.length; i++) {
        const photon = incomingPhotons[i];
        photon.t += photon.speed * dtSec;
        if (photon.t >= 1) {
          photon.t -= 1;
          photon.strandIndex = (photon.strandIndex + 5) % strands.length;
        }
        const strand = strands[photon.strandIndex];
        if (!strand) continue;
        const t = photon.t;
        const px = startX + spanX * t;
        const py = evalStrandY(strand, t);
        const fade = Math.min(1, t * 7) * (t > 0.95 ? (1 - t) / 0.05 : 1);
        const drawR = photon.size * (3.6 + t * 2.2);

        ctx.globalAlpha = Math.max(0, Math.min(1, fade * photon.brightness));
        ctx.drawImage(sprites.photonSprite, px - drawR, py - drawR, drawR * 2, drawR * 2);
      }
      ctx.globalAlpha = 1;

      // 4. Clean unified outgoing light beam
      const beamEndX = isRtl ? -8 : width + 8;
      if (beamGlowGrad) {
        ctx.beginPath();
        ctx.moveTo(focalX, focalY);
        ctx.lineTo(beamEndX, focalY);
        ctx.strokeStyle = beamGlowGrad;
        ctx.lineWidth = isMobile ? 6 : 9;
        ctx.stroke();
      }
      if (beamCoreGrad) {
        ctx.beginPath();
        ctx.moveTo(focalX, focalY);
        ctx.lineTo(beamEndX, focalY);
        ctx.strokeStyle = beamCoreGrad;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // 5. Outgoing purified photons
      const beamSpanX = beamEndX - focalX;
      for (let i = 0; i < outgoingPhotons.length; i++) {
        const op = outgoingPhotons[i];
        op.t += op.speed * dtSec;
        if (op.t >= 1) op.t -= 1;
        const ox = focalX + beamSpanX * op.t;
        const drawR = op.size * 4.8;
        ctx.globalAlpha = Math.sin(op.t * Math.PI);
        ctx.drawImage(sprites.photonSprite, ox - drawR, focalY - drawR, drawR * 2, drawR * 2);
      }
      ctx.globalAlpha = 1;

      // 6. Volumetric focal star stamped from offscreen sprite
      const starBreath = 0.93 + 0.07 * Math.sin(elapsed * 2.1);
      const starR = (isDark ? (isMobile ? 82 : 128) : isMobile ? 56 : 84) * starBreath;
      ctx.drawImage(sprites.focalSprite, focalX - starR, focalY - starR, starR * 2, starR * 2);

      // Pinpoint optical core
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(focalX, focalY, isMobile ? 2.1 : 2.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // Adaptive runtime protection: step down automatically if frames take too long
      const frameCost = performance.now() - frameStart;
      if (quality.tier === "high") {
        slowFrameWindowMs += frameCost;
        slowFrameCount += 1;
        if (slowFrameCount >= 20) {
          const avg = slowFrameWindowMs / slowFrameCount;
          if (shouldDegradeQualityTier(avg, quality.tier) === "low") {
            applyLowTierDowngrade();
          }
          slowFrameWindowMs = 0;
          slowFrameCount = 0;
        }
      }

      rafId = window.requestAnimationFrame(draw);
    };

    const startLoop = () => {
      if (rafId === 0 && isVisible && isTabVisible) {
        lastDrawTime = performance.now();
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

    // Pause immediately when hero scrolls out of viewport (0% CPU below fold)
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
      className={
        className ??
        "relative mt-4 h-[250px] w-full select-none sm:mt-6 sm:h-[360px] lg:h-[440px]"
      }
      style={{
        maskImage:
          "linear-gradient(to right, transparent 0%, black 6%, black 94%, transparent 100%)",
        WebkitMaskImage:
          "linear-gradient(to right, transparent 0%, black 6%, black 94%, transparent 100%)",
      }}
    >
      {/* Instant SSR SVG Light-Wave Fallback: zero dead space & zero CPU on reduced-motion */}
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

        <g fill="none" stroke="url(#shomerWaveFallbackGrad)" strokeLinecap="round">
          <path d="M 0 130 C 260 40, 520 320, 820 190 C 960 135, 1080 185, 1166 205" strokeWidth="1.4" opacity="0.55" />
          <path d="M 0 165 C 280 70, 540 300, 840 198 C 980 150, 1090 192, 1166 205" strokeWidth="1.6" opacity="0.72" />
          <path d="M 0 200 C 300 95, 560 285, 860 205 C 995 168, 1095 198, 1166 205" strokeWidth="1.9" opacity="0.92" />
          <path d="M 0 235 C 320 125, 580 270, 880 212 C 1010 182, 1100 202, 1166 205" strokeWidth="1.6" opacity="0.76" />
          <path d="M 0 270 C 340 155, 600 255, 900 220 C 1025 196, 1105 204, 1166 205" strokeWidth="1.3" opacity="0.52" />
        </g>

        <g fill="none" stroke="#a3e635" strokeWidth="0.9">
          <ellipse cx="1166" cy="205" rx="46" ry="86" opacity="0.22" />
          <ellipse cx="1166" cy="205" rx="74" ry="118" opacity="0.16" />
          <ellipse cx="1166" cy="205" rx="104" ry="144" opacity="0.10" />
        </g>

        <line x1="1166" y1="205" x2="1440" y2="205" stroke="url(#shomerBeamFallbackGrad)" strokeWidth="6" opacity="0.45" />
        <line x1="1166" y1="205" x2="1440" y2="205" stroke="url(#shomerBeamFallbackGrad)" strokeWidth="2" />
        <circle cx="1166" cy="205" r="78" fill="url(#shomerFocalStarFallback)" />
        <circle cx="1166" cy="205" r="3" fill="#ffffff" />
      </svg>

      <canvas ref={canvasRef} className="relative z-10 block h-full w-full" />
    </div>
  );
}
