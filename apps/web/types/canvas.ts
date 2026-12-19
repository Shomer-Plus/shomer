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
