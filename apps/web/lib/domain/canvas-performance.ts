/**
 * Pure Domain Module: Adaptive Canvas Quality & Performance Policy (ADR-0031).
 *
 * Selects rendering density, DPR cap, and frame-rate budget based on device
 * capability signals so HeroWaveCanvas stays silky smooth (< 5% CPU) even on
 * weak laptops and budget phones, with zero React/DOM dependencies.
 */

export type CanvasQualityTier = "static" | "low" | "high";

export interface DeviceCapabilitySignals {
  prefersReducedMotion: boolean;
  hardwareConcurrency?: number | null;
  deviceMemoryGb?: number | null;
  viewportWidth: number;
}

export interface CanvasQualityConfig {
  tier: CanvasQualityTier;
  animate: boolean;
  backStrands: number;
  frontStrands: number;
  samples: number;
  wingLines: number;
  incomingPhotons: number;
  outgoingPhotons: number;
  maxDpr: number;
  targetFps: number;
}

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

export const LOW_POWER_CANVAS_CONFIG: CanvasQualityConfig = {
  tier: "low",
  animate: true,
  backStrands: 4,
  frontStrands: 8,
  samples: 48,
  wingLines: 5,
  incomingPhotons: 6,
  outgoingPhotons: 2,
  maxDpr: 1,
  targetFps: 30,
};

export const HIGH_QUALITY_CANVAS_CONFIG: CanvasQualityConfig = {
  tier: "high",
  animate: true,
  backStrands: 8,
  frontStrands: 14,
  samples: 84,
  wingLines: 10,
  incomingPhotons: 12,
  outgoingPhotons: 3,
  maxDpr: 1.5,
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
  const isNarrowMobile = signals.viewportWidth > 0 && signals.viewportWidth < 640;

  if (isWeakCpu || isLowMemory || isNarrowMobile) {
    return LOW_POWER_CANVAS_CONFIG;
  }

  return HIGH_QUALITY_CANVAS_CONFIG;
}

/**
 * Runtime self-protection: if average paint+frame duration exceeds 28ms
 * (dropping below ~35fps), automatically step down from high to low tier.
 */
export function shouldDegradeQualityTier(
  avgFrameDurationMs: number,
  currentTier: CanvasQualityTier
): CanvasQualityTier {
  if (currentTier === "high" && avgFrameDurationMs > 28) {
    return "low";
  }
  return currentTier;
}
