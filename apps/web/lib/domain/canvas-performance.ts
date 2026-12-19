/**
 * Pure Domain Module: Binary Full-vs-Static Canvas Capability Policy (ADR-0031).
 *
 * Either the device can comfortably run the FULL original 36-strand, 18-ring,
 * 18-photon HeroWaveCanvas at 60fps, OR (on weak CPUs/low RAM/reduced motion)
 * we disable the heavy animation loop completely rather than showing a degraded
 * stuttery version.
 */

import type {
  CanvasQualityConfig,
  CanvasQualityTier,
  DeviceCapabilitySignals,
} from "@/types/canvas";

export type { CanvasQualityConfig, CanvasQualityTier, DeviceCapabilitySignals };

export const STATIC_CANVAS_CONFIG: CanvasQualityConfig = {
  tier: "static",
  animate: false,
  backStrands: 0,
  frontStrands: 0,
  samples: 0,
  wingLines: 0,
  incomingPhotons: 0,
  outgoingPhotons: 0,
  maxDpr: 1,
  targetFps: 0,
};

export const FULL_ORIGINAL_CANVAS_CONFIG: CanvasQualityConfig = {
  tier: "high",
  animate: true,
  backStrands: 14,
  frontStrands: 22,
  samples: 200,
  wingLines: 18,
  incomingPhotons: 18,
  outgoingPhotons: 4,
  maxDpr: 2,
  targetFps: 60,
};

export function selectCanvasQualityTier(
  signals: DeviceCapabilitySignals
): CanvasQualityConfig {
  if (signals.prefersReducedMotion) {
    return STATIC_CANVAS_CONFIG;
  }

  const cores = signals.hardwareConcurrency ?? 8;
  const ramGb = signals.deviceMemoryGb ?? 8;
  const isWeakCpu = cores > 0 && cores <= 4;
  const isLowMemory = ramGb > 0 && ramGb <= 4;

  if (isWeakCpu || isLowMemory) {
    return STATIC_CANVAS_CONFIG;
  }

  return FULL_ORIGINAL_CANVAS_CONFIG;
}

/**
 * Runtime self-protection: if a machine unexpectedly struggles (sustained frame
 * cost > 32ms), cleanly stop the heavy loop and fall back to static SVG rather
 * than rendering a choppy degraded animation.
 */
export function shouldDegradeQualityTier(
  avgFrameDurationMs: number,
  currentTier: CanvasQualityTier
): CanvasQualityTier {
  if (currentTier === "high" && avgFrameDurationMs > 32) {
    return "static";
  }
  return currentTier;
}
