import { describe, expect, it } from "vitest";
import {
  HIGH_QUALITY_CANVAS_CONFIG,
  LOW_POWER_CANVAS_CONFIG,
  STATIC_CANVAS_CONFIG,
  selectCanvasQualityTier,
  shouldDegradeQualityTier,
} from "../lib/domain/canvas-performance";

describe("selectCanvasQualityTier (ADR-0031)", () => {
  it("returns static non-animated tier when prefers-reduced-motion is enabled", () => {
    const config = selectCanvasQualityTier({
      prefersReducedMotion: true,
      hardwareConcurrency: 16,
      deviceMemoryGb: 32,
      viewportWidth: 1440,
    });
    expect(config).toEqual(STATIC_CANVAS_CONFIG);
    expect(config.animate).toBe(false);
    expect(config.targetFps).toBe(0);
  });

  it("selects low-power tier on weak CPUs (<= 4 logical cores)", () => {
    const config = selectCanvasQualityTier({
      prefersReducedMotion: false,
      hardwareConcurrency: 4,
      deviceMemoryGb: 8,
      viewportWidth: 1366,
    });
    expect(config).toEqual(LOW_POWER_CANVAS_CONFIG);
    expect(config.targetFps).toBe(30);
    expect(config.maxDpr).toBe(1);
    expect(config.backStrands + config.frontStrands).toBe(12);
    expect(config.samples).toBe(48);
  });

  it("selects low-power tier on low-RAM machines (<= 4GB)", () => {
    const config = selectCanvasQualityTier({
      prefersReducedMotion: false,
      hardwareConcurrency: 8,
      deviceMemoryGb: 4,
      viewportWidth: 1440,
    });
    expect(config.tier).toBe("low");
  });

  it("selects low-power tier on mobile viewports (< 640px)", () => {
    const config = selectCanvasQualityTier({
      prefersReducedMotion: false,
      hardwareConcurrency: 8,
      deviceMemoryGb: 8,
      viewportWidth: 390,
    });
    expect(config.tier).toBe("low");
  });

  it("selects high-quality tier on capable desktop hardware", () => {
    const config = selectCanvasQualityTier({
      prefersReducedMotion: false,
      hardwareConcurrency: 12,
      deviceMemoryGb: 16,
      viewportWidth: 1440,
    });
    expect(config).toEqual(HIGH_QUALITY_CANVAS_CONFIG);
    expect(config.maxDpr).toBe(1.5);
    expect(config.samples).toBe(84);
  });
});

describe("shouldDegradeQualityTier", () => {
  it("steps down from high to low when average frame time exceeds 28ms", () => {
    expect(shouldDegradeQualityTier(32, "high")).toBe("low");
  });

  it("stays on high when frame time is healthy", () => {
    expect(shouldDegradeQualityTier(12, "high")).toBe("high");
  });

  it("never upgrades or alters low/static tiers", () => {
    expect(shouldDegradeQualityTier(40, "low")).toBe("low");
    expect(shouldDegradeQualityTier(40, "static")).toBe("static");
  });
});
